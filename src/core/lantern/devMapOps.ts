/**
 * Pure editing operations for the Dev Map Editor (`🛠 Dev Mode`) and its bake tool
 * (`npm run devmap:apply`, tools/devmap/apply.mjs). No Phaser and no DOM: every operation here is
 * unit-tested (tests/unit/devMapOps.test.ts).
 *
 * - Trails from drawn paths: a freehand stroke becomes a chain of walk points (`fitStrokes`), joined
 *   to the junctions it passes and to the other strokes it meets; old straight trails it replaces go.
 * - Path tools on a patch: add a point on a path, move, connect or disconnect two points, delete a
 *   point (healing the path through it), and trace a stroke into a path.
 * - Props: a pose is where a thing stands, how it is turned and how big it is.
 * - Rebase: a patch saved in a browser before its moves were baked into the source changes nothing
 *   once loaded over the baked layout (`rebaseDevMapPatch`); `listPatchChanges` names what is left.
 * - Undo and redo (`DevMapHistory`).
 */

import { edgeKey, effectiveTrailGraph, normalizeEdge, roundPt, toggleTrailEdge, type DevMapPatch, type DevPropEdit, type DevStroke, type DevTreeEdit, type VillageTreeDef } from './devMapEditor';
import { GROUND_RATIO, type Pt } from './homeMap';

// ── Geometry ────────────────────────────────────────────────────────────────

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function polylineLength(pts: readonly Pt[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1]!, pts[i]!);
  return len;
}

/** Distance from `p` to the segment a–b, and where along it (0..1) the nearest point is. */
export function toSegment(p: Pt, a: Pt, b: Pt): { d: number; t: number; at: Pt } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const at = { x: a.x + dx * t, y: a.y + dy * t };
  return { d: dist(p, at), t, at };
}

/** Ramer–Douglas–Peucker: drop points within `tolerance` px of the line through their neighbours (hand wobble). */
export function simplifyPath(pts: readonly Pt[], tolerance: number): Pt[] {
  if (pts.length <= 2) return pts.map((p) => ({ x: p.x, y: p.y }));
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = true;
  keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [i, j] = stack.pop()!;
    let worst = -1;
    let worstD = tolerance;
    for (let k = i + 1; k < j; k++) {
      const d = toSegment(pts[k]!, pts[i]!, pts[j]!).d;
      if (d > worstD) {
        worst = k;
        worstD = d;
      }
    }
    if (worst > 0) {
      keep[worst] = true;
      stack.push([i, worst], [worst, j]);
    }
  }
  return pts.filter((_, i) => keep[i]).map((p) => ({ x: p.x, y: p.y }));
}

/** Points every `spacing` px along a polyline (evenly spread), both ends kept. */
export function resamplePath(pts: readonly Pt[], spacing: number): Pt[] {
  if (pts.length === 0) return [];
  const total = polylineLength(pts);
  if (total === 0) return [{ ...pts[0]! }];
  const count = Math.max(1, Math.round(total / spacing));
  const step = total / count;
  const out: Pt[] = [{ ...pts[0]! }];
  let seg = 1;
  let segStart = 0;
  for (let k = 1; k < count; k++) {
    const want = k * step;
    while (seg < pts.length - 1 && segStart + dist(pts[seg - 1]!, pts[seg]!) < want) {
      segStart += dist(pts[seg - 1]!, pts[seg]!);
      seg++;
    }
    const a = pts[seg - 1]!;
    const b = pts[seg]!;
    const len = dist(a, b);
    const t = len === 0 ? 0 : (want - segStart) / len;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  out.push({ ...pts[pts.length - 1]! });
  return out;
}

/** Where two segments cross, if they do (ends included). */
export function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + r.x * t, y: a.y + r.y * t };
}

// ── Trails from drawn strokes ───────────────────────────────────────────────

export interface FitOptions {
  /** Hand wobble dropped before resampling (px). */
  readonly smooth: number;
  /** Distance between walk points along a stroke (px). */
  readonly spacing: number;
  /** A junction this close to a stroke joins it there (px). */
  readonly snap: number;
  /** A stroke end this close to a junction or another stroke joins it (px). */
  readonly join: number;
  /** An old trail is replaced when every point on it lies this close to the new path between its ends (px). */
  readonly corridor: number;
  /** A loose stroke end with nothing within `join` reaches this far for a junction (px). */
  readonly endReach: number;
}

export const FIT_DEFAULTS: FitOptions = { smooth: 4, spacing: 50, snap: 46, join: 80, corridor: 110, endReach: 160 };

export interface FitInput {
  readonly nodes: Readonly<Record<string, Pt>>;
  readonly edges: readonly (readonly [string, string])[];
  /** Junctions a stroke may join (default: every node). */
  readonly joinable?: ReadonlySet<string>;
  /** Edges (as `edgeKey`s) that may be replaced (default: every edge). */
  readonly replaceable?: ReadonlySet<string>;
  /**
   * Junctions to reach out from to a stroke within `join` px (a short spur to its nearest point):
   * ones just placed by hand beside a drawn path. They stay exactly where they were put.
   */
  readonly pull?: ReadonlySet<string>;
}

export interface FitResult {
  /** New walk points (rounded painting px). */
  nodes: Record<string, Pt>;
  /** New edges, every one joining two points of the graph after the fit. */
  edges: [string, string][];
  /** Old edges the strokes replace. */
  removed: [string, string][];
  /** Spurs from `FitInput.pull` junctions to the stroke point beside them (also listed in `edges`). */
  spurs: [string, string][];
  /** For each stroke (by id), its chain of point ids from end to end. */
  chains: Record<string, string[]>;
}

interface ChainPt {
  id: string | null;
  at: Pt;
  /** Distance along the stroke. */
  s: number;
}

/**
 * Turn drawn strokes into trails: each stroke is smoothed and resampled into walk points every
 * `spacing` px; a junction within `snap` px of the stroke takes the place of the points around it;
 * strokes that cross meet at a shared point; a loose stroke end within `join` px of a junction or
 * another stroke is joined to it. Old edges are dropped where the new path between their ends
 * follows them (every point of the old straight line within `corridor` px of the new path, which
 * is at most 1.8 times as long). `idFor(strokeIndex, k)` names the k-th new point of a stroke;
 * crossings are named `idFor(strokes.length, k)`.
 */
export function fitStrokes(
  input: FitInput,
  strokes: readonly Pick<DevStroke, 'id' | 'points'>[],
  idFor: (strokeIndex: number, k: number) => string,
  opts: FitOptions = FIT_DEFAULTS,
): FitResult {
  const nodes: Record<string, Pt> = {};
  const all: Record<string, Pt> = { ...input.nodes };
  const joinable = input.joinable ?? new Set(Object.keys(input.nodes));
  const chains: ChainPt[][] = [];
  const spurFrom: { id: string; chain: number; s: number }[] = [];

  // 1. Smooth, resample and attach junctions along each stroke.
  for (const stroke of strokes) {
    const pts = resamplePath(simplifyPath(stroke.points, opts.smooth), opts.spacing);
    if (pts.length < 2) {
      chains.push([]);
      continue;
    }
    const cum: number[] = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + dist(pts[i - 1]!, pts[i]!));
    const total = cum[cum.length - 1]!;
    let chain: ChainPt[] = pts.map((at, i) => ({ id: null, at, s: cum[i]! }));
    const hits: ChainPt[] = [];
    for (const id of joinable) {
      const n = all[id];
      if (!n) continue;
      const reach = input.pull?.has(id) ? opts.join : opts.snap;
      let best: { d: number; s: number } | null = null;
      for (let i = 1; i < pts.length; i++) {
        const seg = toSegment(n, pts[i - 1]!, pts[i]!);
        if (seg.d <= reach && (!best || seg.d < best.d)) best = { d: seg.d, s: cum[i - 1]! + seg.t * dist(pts[i - 1]!, pts[i]!) };
      }
      if (!best) continue;
      if (best.d > opts.snap) spurFrom.push({ id, chain: chains.length, s: best.s });
      else hits.push({ id, at: n, s: best.s });
    }
    const clear = opts.spacing * 0.6;
    for (const h of hits) chain = chain.filter((c) => Math.abs(c.s - h.s) > (c.s === 0 || c.s === total ? clear * 0.5 : clear));
    chain.push(...hits);
    chain.sort((a, b) => a.s - b.s);
    chains.push(chain);
  }

  // 2. Strokes that cross meet at a shared point.
  let crossN = 0;
  for (let i = 0; i < chains.length; i++) {
    for (let j = i + 1; j < chains.length; j++) {
      const A = chains[i]!;
      const B = chains[j]!;
      for (let a = 1; a < A.length; a++) {
        for (let b = 1; b < B.length; b++) {
          const x = segmentsCross(A[a - 1]!.at, A[a]!.at, B[b - 1]!.at, B[b]!.at);
          if (!x) continue;
          const ends = [A[a - 1]!, A[a]!, B[b - 1]!, B[b]!].filter((p) => dist(p.at, x) < opts.spacing * 0.35);
          ends.sort((p, q) => dist(p.at, x) - dist(q.at, x));
          const near = ends[0];
          let shared: ChainPt;
          if (near) {
            if (!near.id) near.id = idFor(strokes.length, crossN++);
            shared = near;
          } else {
            shared = { id: idFor(strokes.length, crossN++), at: roundPt(x), s: 0 };
          }
          if (!A.some((p) => p.id === shared.id)) A.splice(a, 0, { id: shared.id, at: shared.at, s: (A[a - 1]!.s + A[a]!.s) / 2 });
          if (!B.some((p) => p.id === shared.id)) B.splice(b, 0, { id: shared.id, at: shared.at, s: (B[b - 1]!.s + B[b]!.s) / 2 });
          a++;
          break;
        }
      }
    }
  }

  // 3. Name the new points.
  chains.forEach((chain, si) => {
    let k = 0;
    for (const c of chain) {
      if (c.id) {
        if (!all[c.id]) {
          all[c.id] = roundPt(c.at);
          nodes[c.id] = roundPt(c.at);
        }
        c.at = all[c.id]!;
        continue;
      }
      let id = idFor(si, k++);
      while (all[id]) id = idFor(si, k++);
      c.id = id;
      c.at = roundPt(c.at);
      all[id] = c.at;
      nodes[id] = c.at;
    }
  });

  // 4. Chains become edges; loose stroke ends join the nearest junction or other stroke point.
  const edges: [string, string][] = [];
  const have = new Set<string>(input.edges.map(([a, b]) => edgeKey(a, b)));
  const addEdge = (a: string, b: string): void => {
    if (a === b) return;
    const k = edgeKey(a, b);
    if (have.has(k)) return;
    have.add(k);
    edges.push(normalizeEdge(a, b));
  };
  for (const chain of chains) for (let i = 1; i < chain.length; i++) addEdge(chain[i - 1]!.id!, chain[i]!.id!);
  const spurs: [string, string][] = [];
  for (const spur of spurFrom) {
    const chain = chains[spur.chain] ?? [];
    let near: ChainPt | undefined;
    for (const c of chain) if (!near || dist(c.at, all[spur.id]!) < dist(near.at, all[spur.id]!)) near = c;
    if (!near || near.id === spur.id) continue;
    addEdge(spur.id, near.id!);
    spurs.push(normalizeEdge(spur.id, near.id!));
  }
  const degree = (id: string): number => {
    let n = 0;
    for (const [a, b] of input.edges) if (a === id || b === id) n++;
    for (const [a, b] of edges) if (a === id || b === id) n++;
    return n;
  };
  chains.forEach((chain, si) => {
    if (chain.length === 0) return;
    for (const end of [chain[0]!, chain[chain.length - 1]!]) {
      if (joinable.has(end.id!) || degree(end.id!) > 1) continue;
      const own = new Set(chain.map((c) => c.id));
      let best: string | null = null;
      let bestD = opts.join;
      for (const id of joinable) {
        const p = all[id];
        if (p && !own.has(id) && dist(p, end.at) < bestD) {
          best = id;
          bestD = dist(p, end.at);
        }
      }
      chains.forEach((other, oi) => {
        if (oi === si) return;
        for (const c of other) {
          if (!own.has(c.id) && dist(c.at, end.at) < bestD) {
            best = c.id;
            bestD = dist(c.at, end.at);
          }
        }
      });
      if (!best) {
        let reach = opts.endReach;
        for (const id of joinable) {
          const p = all[id];
          if (p && !own.has(id) && dist(p, end.at) < reach) {
            best = id;
            reach = dist(p, end.at);
          }
        }
      }
      if (best) addEdge(end.id!, best);
    }
  });

  // 5. Old trails the new paths replace.
  const graph = new Map<string, { to: string; len: number }[]>();
  for (const [a, b] of edges) {
    const len = dist(all[a]!, all[b]!);
    graph.set(a, [...(graph.get(a) ?? []), { to: b, len }]);
    graph.set(b, [...(graph.get(b) ?? []), { to: a, len }]);
  }
  const removed: [string, string][] = [];
  for (const [a, b] of input.edges) {
    if (input.replaceable && !input.replaceable.has(edgeKey(a, b))) continue;
    if (!graph.has(a) || !graph.has(b)) continue;
    const path = shortestPath(graph, a, b);
    if (!path) continue;
    const pts = path.map((id) => all[id]!);
    const A = all[a]!;
    const B = all[b]!;
    if (polylineLength(pts) > dist(A, B) * 1.8 + 1) continue;
    let follows = true;
    for (let k = 0; k <= 10 && follows; k++) {
      const p = { x: A.x + ((B.x - A.x) * k) / 10, y: A.y + ((B.y - A.y) * k) / 10 };
      let near = Infinity;
      for (let i = 1; i < pts.length; i++) near = Math.min(near, toSegment(p, pts[i - 1]!, pts[i]!).d);
      if (near > opts.corridor) follows = false;
    }
    if (follows) removed.push(normalizeEdge(a, b));
  }

  const out: Record<string, string[]> = {};
  chains.forEach((chain, i) => {
    out[strokes[i]!.id] = chain.map((c) => c.id!);
  });
  return { nodes, edges, removed, spurs, chains: out };
}

// ── Knots where drawn paths meet ────────────────────────────────────────────

export interface MergeResult {
  /** Each merged point and the point it became. */
  into: Record<string, string>;
  /** Where the points that took others in now stand (walk points move to the middle of their knot). */
  moved: Record<string, Pt>;
}

/**
 * Drawn paths that meet near one spot leave a knot of crossings and loose ends a few px apart (the
 * market's star of paths left seven; the Letters crossing five). Every walk point where trails meet
 * (three or more edges) or end (one edge) within `radius` px of another such point merges with it
 * into one point in their middle; a knot within `radius` of a named junction (`isWalk` false) merges
 * into the junction, which stays where it is. Two named junctions never merge.
 */
export function mergeKnots(
  nodes: Readonly<Record<string, Pt>>,
  edges: readonly (readonly [string, string])[],
  isWalk: (id: string) => boolean,
  radius = 50,
): MergeResult {
  const degree = new Map<string, number>();
  for (const [a, b] of edges) {
    degree.set(a, (degree.get(a) ?? 0) + 1);
    degree.set(b, (degree.get(b) ?? 0) + 1);
  }
  const loose = Object.keys(nodes).filter((id) => isWalk(id) && degree.has(id) && degree.get(id) !== 2);
  const named = Object.keys(nodes).filter((id) => !isWalk(id) && degree.has(id));
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let r = id;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  const namedIn = new Map<string, string>();
  const join = (a: string, b: string): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    const na = namedIn.get(ra);
    const nb = namedIn.get(rb);
    if (na && nb && na !== nb) return;
    parent.set(rb, ra);
    if (nb) namedIn.set(ra, nb);
  };
  for (const id of named) namedIn.set(id, id);
  for (let i = 0; i < loose.length; i++) {
    for (let j = i + 1; j < loose.length; j++) if (dist(nodes[loose[i]!]!, nodes[loose[j]!]!) <= radius) join(loose[i]!, loose[j]!);
  }
  // Each knot goes to its nearest named junction in reach, if any.
  for (const id of loose) {
    let best: string | null = null;
    for (const n of named) if (dist(nodes[id]!, nodes[n]!) <= radius && (!best || dist(nodes[id]!, nodes[n]!) < dist(nodes[id]!, nodes[best]!))) best = n;
    if (best) join(best, id);
  }
  const groups = new Map<string, string[]>();
  for (const id of [...loose, ...named]) {
    const r = find(id);
    groups.set(r, [...(groups.get(r) ?? []), id]);
  }
  const into: Record<string, string> = {};
  const moved: Record<string, Pt> = {};
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    // A named junction takes the knot in; else a crossing (x…n…), else the first point by name.
    const keepId = members.find((m) => !isWalk(m)) ?? [...members].sort((a, b) => Number(!a.startsWith('x')) - Number(!b.startsWith('x')) || a.localeCompare(b, 'en', { numeric: true }))[0]!;
    if (isWalk(keepId)) {
      const mid = { x: members.reduce((t, m) => t + nodes[m]!.x, 0) / members.length, y: members.reduce((t, m) => t + nodes[m]!.y, 0) / members.length };
      moved[keepId] = roundPt(mid);
    }
    for (const m of members) if (m !== keepId) into[m] = keepId;
  }
  return { into, moved };
}

/**
 * A drawn path that ends on another trail (its last point within `reach` px of that trail, but not
 * at one of its points) is joined to it there: the end moves onto the trail and splits it, so the
 * two paths meet instead of the end dangling beside the other one.
 */
export function joinEnds(
  nodes: Readonly<Record<string, Pt>>,
  edges: readonly (readonly [string, string])[],
  isEnd: (id: string) => boolean,
  reach = 40,
): { moved: Record<string, Pt>; cut: [string, string][]; added: [string, string][] } {
  const next = new Map<string, string[]>();
  for (const [a, b] of edges) {
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  }
  const moved: Record<string, Pt> = {};
  const cut: [string, string][] = [];
  const added: [string, string][] = [];
  const used = new Set<string>();
  for (const id of Object.keys(nodes)) {
    if (next.get(id)?.length !== 1 || !isEnd(id)) continue;
    const own = next.get(id)![0]!;
    let best: { d: number; at: Pt; a: string; b: string } | null = null;
    for (const [a, b] of edges) {
      if (a === id || b === id || a === own || b === own || used.has(edgeKey(a, b))) continue;
      const seg = toSegment(nodes[id]!, nodes[a]!, nodes[b]!);
      if (seg.d <= reach && (!best || seg.d < best.d)) best = { d: seg.d, at: seg.at, a, b };
    }
    if (!best) continue;
    used.add(edgeKey(best.a, best.b));
    moved[id] = roundPt(best.at);
    cut.push(normalizeEdge(best.a, best.b));
    added.push(normalizeEdge(best.a, id), normalizeEdge(id, best.b));
  }
  return { moved, cut, added };
}

// ── Steps across a tile corner ────────────────────────────────────────────

/**
 * A new walk point on the drawn path one end of a step belongs to: `s<N>p<next>` after the path's
 * last point (or `x<N>n<next>` for a crossing batch), never an id `nodes` has. Dev Mode's own new
 * points are `custom<N>`, so a baked point never takes one of those.
 */
export function nextPointId(nodes: Readonly<Record<string, Pt>>, a: string, b: string): string {
  for (const end of [a, b]) {
    const m = end.match(/^(s\d+p|x\d+n)\d+$/);
    if (!m) continue;
    let n = 0;
    for (const id of Object.keys(nodes)) if (id.startsWith(m[1]!) && /^\d+$/.test(id.slice(m[1]!.length))) n = Math.max(n, Number(id.slice(m[1]!.length)) + 1);
    return `${m[1]}${n}`;
  }
  let n = 1;
  while (nodes[`s0p${n}`]) n++;
  return `s0p${n}`;
}

export interface CornerSplit {
  /** New walk points, where the step crosses a tile that shares an edge with both ends' tiles. */
  points: Record<string, Pt>;
  cut: [string, string][];
  added: [string, string][];
}

/**
 * A straight step from one world tile to a tile that only touches it at a corner (the window
 * streams tiles that share an edge, tests/unit/worldMap.test.ts) gets a point in the middle of the
 * stretch it runs through a tile beside both, so the walk stays on its line and every step joins
 * edge-sharing tiles. Steps further apart than that are left alone (none should be).
 */
export function splitCornerSteps(
  nodes: Readonly<Record<string, Pt>>,
  edges: readonly (readonly [string, string])[],
  tileOf: (p: Pt) => { col: number; row: number },
  newId?: (a: string, b: string) => string,
): CornerSplit {
  const out: CornerSplit = { points: {}, cut: [], added: [] };
  for (const [a, b] of edges) {
    const pa = nodes[a];
    const pb = nodes[b];
    if (!pa || !pb) continue;
    const ta = tileOf(pa);
    const tb = tileOf(pb);
    if (Math.abs(ta.col - tb.col) !== 1 || Math.abs(ta.row - tb.row) !== 1) continue;
    // Walk the step in small slices; the longest stretch in a side tile holds the new point.
    const SLICES = 200;
    let best: { from: number; to: number } | null = null;
    let run: { from: number; to: number } | null = null;
    for (let k = 0; k <= SLICES; k++) {
      const t = k / SLICES;
      const p = { x: pa.x + (pb.x - pa.x) * t, y: pa.y + (pb.y - pa.y) * t };
      const c = tileOf(p);
      const side = (c.col === ta.col && c.row === tb.row) || (c.col === tb.col && c.row === ta.row);
      if (side) run = run ? { from: run.from, to: t } : { from: t, to: t };
      else run = null;
      if (run && (!best || run.to - run.from > best.to - best.from)) best = { ...run };
    }
    if (!best) continue;
    const t = (best.from + best.to) / 2;
    const id = newId ? newId(a, b) : nextPointId({ ...nodes, ...out.points }, a, b);
    out.points[id] = roundPt({ x: pa.x + (pb.x - pa.x) * t, y: pa.y + (pb.y - pa.y) * t });
    out.cut.push(normalizeEdge(a, b));
    out.added.push(normalizeEdge(a, id), normalizeEdge(id, b));
  }
  return out;
}

// ── Fewer walk points ─────────────────────────────────────────────────────

export interface ThinOptions {
  /** A walk point this close (px) to the straight line between the points kept either side of it goes. */
  readonly tolerance: number;
  /** No straight step between kept points longer than this (px): a long run keeps points along it. */
  readonly maxStep: number;
  /** No step shorter than this (px): a point this close to the one before it goes, unless it ends the run. */
  readonly minStep: number;
  /**
   * May a straight step join these two points? Steps it refuses keep a point between them, as a step
   * longer than `maxStep` does (the bake refuses steps across corner-touching world tiles).
   */
  readonly allow?: (a: Pt, b: Pt) => boolean;
}

/** About the plaza ring's spacing: its eight points stand some 150 px apart. */
export const THIN_DEFAULTS: ThinOptions = { tolerance: 12, maxStep: 150, minStep: 32 };

export interface ThinResult {
  /** Walk points dropped. */
  removed: string[];
  /** Edges cut (every edge that touched a dropped point). */
  cut: [string, string][];
  /** Edges added between the points kept along each run. */
  added: [string, string][];
}

/**
 * Thin the walk points along the trails, as the plaza circle became an eight-sided ring: a drawn path
 * is fitted with a point every ~50 px (`fitStrokes`), more than the walk needs. Every run of plain
 * walk points between two points that stay (a junction where three or more trails meet, a trail end,
 * or any point `keep` names: named junctions and points the code or tests refer to) keeps only the
 * points needed to stay within `tolerance` of the drawn line (Ramer–Douglas–Peucker) and no step
 * longer than `maxStep` (nor one `allow` refuses). Runs keep their ends, so nothing is cut off and
 * no new dead end appears.
 */
export function thinTrails(
  nodes: Readonly<Record<string, Pt>>,
  edges: readonly (readonly [string, string])[],
  keep: (id: string) => boolean,
  opts: ThinOptions = THIN_DEFAULTS,
): ThinResult {
  const next = new Map<string, string[]>();
  const link = (a: string, b: string): void => {
    const list = next.get(a) ?? [];
    if (!list.includes(b)) list.push(b);
    next.set(a, list);
  };
  for (const [a, b] of edges) {
    if (a === b || !nodes[a] || !nodes[b]) continue;
    link(a, b);
    link(b, a);
  }
  const stays = (id: string): boolean => keep(id) || (next.get(id)?.length ?? 0) !== 2;
  const walked = new Set<string>();
  const runs: string[][] = [];
  const walkRun = (from: string, first: string): string[] => {
    const run = [from, first];
    walked.add(edgeKey(from, first));
    let prev = from;
    let here = first;
    while (!stays(here) && here !== from) {
      const on = next.get(here)!.find((n) => n !== prev)!;
      walked.add(edgeKey(here, on));
      run.push(on);
      prev = here;
      here = on;
    }
    return run;
  };
  for (const id of Object.keys(nodes)) {
    if (!next.has(id) || !stays(id)) continue;
    for (const n of next.get(id)!) if (!walked.has(edgeKey(id, n))) runs.push(walkRun(id, n));
  }
  // A loop of plain walk points with nothing that stays on it: its first point stays.
  for (const id of Object.keys(nodes)) {
    if (!next.has(id) || stays(id)) continue;
    for (const n of next.get(id)!) if (!walked.has(edgeKey(id, n))) runs.push(walkRun(id, n));
  }

  const have = new Set(edges.map(([a, b]) => edgeKey(a, b)));
  const removed = new Set<string>();
  const cut: [string, string][] = [];
  const added: [string, string][] = [];
  for (const run of runs) {
    if (run.length <= 2) continue;
    const pts = run.map((id) => nodes[id]!);
    const kept = new Set<number>([0, run.length - 1]);
    // Douglas–Peucker over the run's points (indices).
    const stack: [number, number][] = [[0, run.length - 1]];
    while (stack.length > 0) {
      const [i, j] = stack.pop()!;
      let worst = -1;
      let worstD = opts.tolerance;
      for (let k = i + 1; k < j; k++) {
        const d = toSegment(pts[k]!, pts[i]!, pts[j]!).d;
        if (d > worstD) {
          worst = k;
          worstD = d;
        }
      }
      if (worst > 0) {
        kept.add(worst);
        stack.push([i, worst], [worst, j]);
      }
    }
    // No step longer than maxStep: split a long one at the point nearest its middle, until none is.
    let order = [...kept].sort((a, b) => a - b);
    for (let changed = true; changed; ) {
      changed = false;
      for (let q = 1; q < order.length; q++) {
        const i = order[q - 1]!;
        const j = order[q]!;
        if (j - i < 2 || (dist(pts[i]!, pts[j]!) <= opts.maxStep && (opts.allow?.(pts[i]!, pts[j]!) ?? true))) continue;
        let along = 0;
        const cum = [0];
        for (let k = i + 1; k <= j; k++) cum.push((along += dist(pts[k - 1]!, pts[k]!)));
        let mid = i + 1;
        for (let k = i + 1; k < j; k++) if (Math.abs(cum[k - i]! - along / 2) < Math.abs(cum[mid - i]! - along / 2)) mid = k;
        kept.add(mid);
        changed = true;
      }
      order = [...kept].sort((a, b) => a - b);
    }
    // No step shorter than minStep: a point crowding the one before it (or the run's end) goes.
    for (let q = 1; q < order.length - 1; ) {
      const crowded = dist(pts[order[q - 1]!]!, pts[order[q]!]!) < opts.minStep || dist(pts[order[q]!]!, pts[order[q + 1]!]!) < opts.minStep;
      if (crowded && (opts.allow?.(pts[order[q - 1]!]!, pts[order[q + 1]!]!) ?? true)) order.splice(q, 1);
      else q++;
    }
    kept.clear();
    for (const k of order) kept.add(k);
    if (order.length === run.length) continue;
    for (let k = 1; k < run.length; k++) cut.push(normalizeEdge(run[k - 1]!, run[k]!));
    for (let k = 1; k < run.length - 1; k++) if (!kept.has(k)) removed.add(run[k]!);
    for (let q = 1; q < order.length; q++) {
      const a = run[order[q - 1]!]!;
      const b = run[order[q]!]!;
      const key = edgeKey(a, b);
      if (a === b) continue;
      if (order[q]! - order[q - 1]! === 1) {
        // An edge of the run kept as it was.
        const at = cut.findIndex(([u, v]) => edgeKey(u, v) === key);
        if (at >= 0) cut.splice(at, 1);
        continue;
      }
      if (have.has(key)) continue;
      have.add(key);
      added.push(normalizeEdge(a, b));
    }
  }
  return { removed: [...removed], cut, added };
}

function shortestPath(graph: ReadonlyMap<string, readonly { to: string; len: number }[]>, from: string, to: string): string[] | null {
  const cost = new Map<string, number>([[from, 0]]);
  const via = new Map<string, string>();
  const open = new Set([from]);
  while (open.size > 0) {
    let here: string | undefined;
    for (const n of open) if (here === undefined || cost.get(n)! < cost.get(here)!) here = n;
    if (here === undefined || here === to) break;
    open.delete(here);
    for (const e of graph.get(here) ?? []) {
      const c = cost.get(here)! + e.len;
      if (c < (cost.get(e.to) ?? Infinity)) {
        cost.set(e.to, c);
        via.set(e.to, here);
        open.add(e.to);
      }
    }
  }
  if (!cost.has(to)) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(via.get(path[0]!)!);
  return path;
}

/** Every node reachable from `start` along `edges`. */
export function reachableFrom(start: string, edges: readonly (readonly [string, string])[]): Set<string> {
  const next = new Map<string, string[]>();
  for (const [a, b] of edges) {
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  }
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    const here = queue.shift()!;
    for (const n of next.get(here) ?? []) {
      if (seen.has(n)) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return seen;
}

// ── Path tools on a patch ───────────────────────────────────────────────────

type Edges = readonly (readonly [string, string])[];

const CUSTOM_ID = /^custom(\d+)$/;

/** A new point id for a patch: `custom<N>`, never one the graph already has. */
export function nextCustomId(patch: DevMapPatch, baseNodes: Readonly<Record<string, Pt>>): string {
  let n = 1;
  for (const id of [...Object.keys(patch.trailNodes), ...Object.keys(baseNodes)]) {
    const m = id.match(CUSTOM_ID);
    if (m) n = Math.max(n, Number(m[1]) + 1);
  }
  return `custom${n}`;
}

/** Move a trail point (base or added). */
export function moveTrailPoint(patch: DevMapPatch, id: string, pt: Pt): void {
  patch.trailNodes[id] = roundPt(pt);
}

/** Connect two points, or disconnect them if they are joined: what happened. */
export function linkTrailPoints(patch: DevMapPatch, a: string, b: string, baseEdges: Edges): 'added' | 'removed' | 'noop' {
  return toggleTrailEdge(patch, a, b, baseEdges);
}

/**
 * Delete a trail point and its edges. A point on a run (two neighbours) is healed: its neighbours
 * are joined, so the path stays whole. `keep` lists points that may not go (the junctions signs,
 * games and things stand on). An added point is forgotten; a baked one is listed in `removedNodes`.
 */
export function deleteTrailPoint(
  patch: DevMapPatch,
  id: string,
  baseNodes: Readonly<Record<string, Pt>>,
  baseEdges: Edges,
  keep: ReadonlySet<string> = new Set(),
): boolean {
  if (keep.has(id)) return false;
  const graph = effectiveTrailGraph(patch, baseNodes, baseEdges);
  if (!graph.nodes[id]) return false;
  const neighbours = graph.edges.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
  for (const n of neighbours) {
    const k = edgeKey(id, n);
    if (baseEdges.some(([u, v]) => edgeKey(u, v) === k)) {
      if (!patch.removedEdges.some(([u, v]) => edgeKey(u, v) === k)) patch.removedEdges.push(normalizeEdge(id, n));
    } else {
      patch.addedEdges = patch.addedEdges.filter(([u, v]) => edgeKey(u, v) !== k);
    }
  }
  if (Object.hasOwn(baseNodes, id) && !patch.removedNodes.includes(id)) patch.removedNodes.push(id);
  delete patch.trailNodes[id];
  if (neighbours.length === 2) {
    const [a, b] = neighbours as [string, string];
    const after = effectiveTrailGraph(patch, baseNodes, baseEdges);
    if (!after.edges.some(([u, v]) => edgeKey(u, v) === edgeKey(a, b))) toggleTrailEdge(patch, a, b, baseEdges);
  }
  return true;
}

/**
 * "Trace a stroke into a path": the stroke becomes walk points joined to the trails it touches,
 * and old straight trails it follows are cut. Returns the new point ids (empty if it is too short).
 */
export function traceStrokeIntoPatch(
  patch: DevMapPatch,
  stroke: Pick<DevStroke, 'id' | 'points'>,
  baseNodes: Readonly<Record<string, Pt>>,
  baseEdges: Edges,
  opts: FitOptions = FIT_DEFAULTS,
): string[] {
  const graph = effectiveTrailGraph(patch, baseNodes, baseEdges);
  let n = Number(nextCustomId(patch, baseNodes).slice('custom'.length));
  const fit = fitStrokes({ nodes: graph.nodes, edges: graph.edges }, [stroke], () => `custom${n++}`, opts);
  for (const [id, pt] of Object.entries(fit.nodes)) patch.trailNodes[id] = pt;
  for (const [a, b] of fit.edges) toggleTrailEdge(patch, a, b, baseEdges);
  for (const [a, b] of fit.removed) toggleTrailEdge(patch, a, b, baseEdges);
  return Object.keys(fit.nodes);
}

// ── Props: pose (move, turn, size) ──────────────────────────────────────────

export interface DevPose {
  x: number;
  y: number;
  /** Degrees clockwise on the screen. */
  rotation: number;
  scale: number;
  /** A turn on the ground: degrees clockwise seen from above (left out or 0 = as drawn). See `groundTurn`. */
  ground?: number;
}

export const SCALE_LIMITS = { min: 0.4, max: 2.5 } as const;

/** A prop edit as a full pose (defaults filled in). */
export function poseOf(edit: DevPropEdit | Pt): DevPose {
  const e = edit as DevPropEdit;
  const pose: DevPose = { x: e.x, y: e.y, rotation: normalizeRotation(e.rotation ?? 0), scale: e.scale ?? 1 };
  const ground = normalizeRotation(e.ground ?? 0);
  if (ground !== 0) pose.ground = ground;
  return pose;
}

/** Degrees in -180 (excluded) .. 180, rounded to a whole degree. */
export function normalizeRotation(deg: number): number {
  let r = Math.round(deg) % 360;
  if (r > 180) r -= 360;
  if (r <= -180) r += 360;
  return r === 0 ? 0 : r; // never -0
}

export function clampScale(scale: number): number {
  return Math.round(Math.max(SCALE_LIMITS.min, Math.min(SCALE_LIMITS.max, scale)) * 100) / 100;
}

/** The stored form of a pose: x, y and only the parts that are not defaults. */
export function propEdit(pose: DevPose): DevPropEdit {
  const out: DevPropEdit = { x: Math.round(pose.x), y: Math.round(pose.y) };
  const rotation = normalizeRotation(pose.rotation);
  const scale = clampScale(pose.scale);
  const ground = normalizeRotation(pose.ground ?? 0);
  if (rotation !== 0) out.rotation = rotation;
  if (scale !== 1) out.scale = scale;
  if (ground !== 0) out.ground = ground;
  return out;
}

export function samePose(a: DevPropEdit | Pt, b: DevPropEdit | Pt): boolean {
  const p = poseOf(a);
  const q = poseOf(b);
  return (
    Math.round(p.x) === Math.round(q.x) &&
    Math.round(p.y) === Math.round(q.y) &&
    p.rotation === q.rotation &&
    Math.abs(p.scale - q.scale) < 0.005 &&
    (p.ground ?? 0) === (q.ground ?? 0)
  );
}

/** Turn a point about a centre by `deg` degrees clockwise (screen y points down). */
export function rotateAbout(p: Pt, centre: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  const dx = p.x - centre.x;
  const dy = p.y - centre.y;
  return { x: centre.x + dx * Math.cos(r) - dy * Math.sin(r), y: centre.y + dx * Math.sin(r) + dy * Math.cos(r) };
}

/**
 * A step on the map, turned on the ground by `deg` degrees clockwise seen from above. The painting shows
 * the ground squashed from front to back by `ratio` (`GROUND_RATIO`), so the step is stretched back to
 * the ground's own shape, turned there, and squashed again: P·R(deg)·P⁻¹ with P = diag(1, ratio). A
 * step east turned a quarter points south and is `ratio` as long on the map; a circle on the ground (an
 * ellipse on the map) turns onto itself. 0 is no turn: the step comes back as it is.
 */
export function groundTurn(v: Pt, deg: number, ratio: number = GROUND_RATIO): Pt {
  if (!deg) return v;
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return { x: v.x * cos - (v.y / ratio) * sin, y: v.x * ratio * sin + v.y * cos };
}

/** Which way a step on the map points on the ground: degrees clockwise from east, seen from above. */
export function groundBearing(v: Pt, ratio: number = GROUND_RATIO): number {
  return (Math.atan2(v.y / ratio, v.x) * 180) / Math.PI;
}

/** A step in a prop as drawn, as the pose shows it on the map: sized, turned on the ground, then turned on the screen. */
export function poseStep(v: Pt, pose: Pick<DevPose, 'rotation' | 'scale' | 'ground'>, ratio: number = GROUND_RATIO): Pt {
  const turned = groundTurn({ x: v.x * pose.scale, y: v.y * pose.scale }, pose.ground ?? 0, ratio);
  return pose.rotation ? rotateAbout(turned, { x: 0, y: 0 }, pose.rotation) : turned;
}

/** The inverse of `poseStep`: a step on the map, in the prop as drawn. */
export function unposeStep(v: Pt, pose: Pick<DevPose, 'rotation' | 'scale' | 'ground'>, ratio: number = GROUND_RATIO): Pt {
  const unturned = groundTurn(pose.rotation ? rotateAbout(v, { x: 0, y: 0 }, -pose.rotation) : v, -(pose.ground ?? 0), ratio);
  return { x: unturned.x / pose.scale, y: unturned.y / pose.scale };
}

/**
 * The ground turn that aims a prop's long axis (`axis`, a step in the prop as drawn) at the point `to`
 * on the map, from the prop's middle `mid`: what dragging the editor's aim knob sets. Whole degrees,
 * snapped to `snap` degrees (1 = every degree).
 */
export function aimGround(mid: Pt, to: Pt, axis: Pt, rotation: number, snap = 1, ratio: number = GROUND_RATIO): number {
  const v = rotateAbout({ x: to.x - mid.x, y: to.y - mid.y }, { x: 0, y: 0 }, -rotation);
  const deg = groundBearing(v, ratio) - groundBearing(axis, ratio);
  return normalizeRotation(Math.round(deg / snap) * snap);
}

const samePoint = (a: Pt, b: Pt): boolean => a.x === b.x && a.y === b.y;

/**
 * A part of a group placed by its pose. The pose's `x, y` is where the group's drawn centre stands when
 * it is not turned; the group is sized about that centre and turned about `pivot`, its visual middle
 * (the middle of the footbridge's deck), so a turn never swings it away from where it lies. A group
 * with no pivot of its own turns about its drawn centre.
 */
export function placePart(part: Pt, drawnCentre: Pt, pose: DevPose, pivot: Pt = drawnCentre): Pt {
  if (!pose.ground && (!pose.rotation || samePoint(pivot, drawnCentre))) {
    const scaled = { x: drawnCentre.x + (part.x - drawnCentre.x) * pose.scale, y: drawnCentre.y + (part.y - drawnCentre.y) * pose.scale };
    const turned = rotateAbout(scaled, drawnCentre, pose.rotation);
    return { x: turned.x + pose.x - drawnCentre.x, y: turned.y + pose.y - drawnCentre.y };
  }
  const step = poseStep({ x: part.x - pivot.x, y: part.y - pivot.y }, pose);
  return { x: pose.x + (pivot.x - drawnCentre.x) * pose.scale + step.x, y: pose.y + (pivot.y - drawnCentre.y) * pose.scale + step.y };
}

/** One picture of a group as drawn: its spot (painting px), own angle (degrees), size and depth (screen). */
export interface DrawnMember {
  readonly at: Pt;
  readonly angle: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly depth: number;
}

/**
 * How a picture of a group takes a turn on the ground:
 * - `flat` (the default): it lies on the ground (the footbridge's deck, its shadow, a plank), so it is
 *   turned and squashed with the ground;
 * - `hung`: it keeps its own shape and hangs from the flat picture (an icicle under the beam): its spot
 *   moves with the ground and it stays in the flat pictures' drawing order;
 * - `standing`: it keeps its own shape and stands on the ground by itself (the beaver on the bank): its
 *   spot moves with the ground and it sorts by where its feet now are.
 */
export type GroundStance = 'flat' | 'hung' | 'standing';

export interface MemberPlacing {
  /** The group's visual middle (painting px, as drawn), which turns pivot about. Default: the drawn centre. */
  readonly pivot?: Pt;
  readonly stance?: GroundStance;
  /**
   * A shadow cast by the picture at this spot of the group (painting px, as drawn): on a ground turn it
   * stays the same way from that spot, since the light does not turn with the prop.
   */
  readonly castFrom?: Pt;
}

/** One picture of a group as placed, on screen (design px). */
export interface PlacedMember {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly depth: number;
  /**
   * Set for a flat picture turned on the ground. It is then drawn as R(spin)·P·R(ground)·P⁻¹ over the
   * picture at its own `angle` and size, with P = diag(1, ratio): an outer holder turned `spin` degrees
   * with scaleY `ratio`, in it a holder turned `ground` degrees with scaleY 1/`ratio`, and in that the picture.
   */
  readonly skew?: { readonly spin: number; readonly ground: number; readonly ratio: number };
}

/**
 * A picture of a group placed by the group's pose exactly as one flat picture of the whole group is
 * moved, turned and sized (founder, 12-20): its spot turns about the group's middle and its own angle
 * turns by the same amount, it takes the group's size, and its depth keeps its drawn place against
 * the group's other pictures (offset from the group centre, sized) so the drawing order never changes
 * as the group turns. `mapScale` is the map's painting-to-screen scale (`HOME_MAP.scale`): it is the
 * same both ways, so a turn on the painting is the same turn on screen.
 *
 * A turn on the ground (`pose.ground`) moves every spot by `groundTurn`; a flat picture is drawn with
 * the same mapping (`skew`), one that hangs or stands keeps its shape (`GroundStance`).
 */
export function placeMember(m: DrawnMember, drawnCentre: Pt, pose: DevPose, mapScale: number, how: MemberPlacing = {}): PlacedMember {
  const pivot = how.pivot ?? drawnCentre;
  const ground = pose.ground ?? 0;
  if (!ground) {
    const at = placePart(m.at, drawnCentre, pose, pivot);
    return {
      x: at.x * mapScale,
      y: at.y * mapScale,
      angle: m.angle + pose.rotation,
      scaleX: m.scaleX * pose.scale,
      scaleY: m.scaleY * pose.scale,
      depth: pose.y * mapScale + (m.depth - drawnCentre.y * mapScale) * pose.scale,
    };
  }
  let at: Pt;
  if (how.castFrom) {
    const from = placePart(how.castFrom, drawnCentre, pose, pivot);
    const cast = poseStep({ x: m.at.x - how.castFrom.x, y: m.at.y - how.castFrom.y }, { rotation: pose.rotation, scale: pose.scale });
    at = { x: from.x + cast.x, y: from.y + cast.y };
  } else {
    at = placePart(m.at, drawnCentre, pose, pivot);
  }
  const stance = how.stance ?? 'flat';
  const groupDepth = pose.y * mapScale + (m.depth - drawnCentre.y * mapScale) * pose.scale;
  return {
    x: at.x * mapScale,
    y: at.y * mapScale,
    angle: stance === 'flat' ? m.angle : m.angle + pose.rotation,
    scaleX: m.scaleX * pose.scale,
    scaleY: m.scaleY * pose.scale,
    // A standing picture sorts by its feet, wherever the turn put them.
    depth: stance === 'standing' ? at.y * mapScale + (m.depth - m.at.y * mapScale) * pose.scale : groupDepth,
    ...(stance === 'flat' ? { skew: { spin: pose.rotation, ground, ratio: GROUND_RATIO } } : {}),
  };
}

/** A step in a flat picture's own frame (after its own angle and size), as a `skew` shows it on screen. */
export function skewStep(v: Pt, skew: NonNullable<PlacedMember['skew']>): Pt {
  return rotateAbout(groundTurn(v, skew.ground, skew.ratio), { x: 0, y: 0 }, skew.spin);
}

/** The inverse of `placePart`: where a point on the placed group was in the group as drawn. */
export function unplacePart(p: Pt, drawnCentre: Pt, pose: DevPose, pivot: Pt = drawnCentre): Pt {
  if (!pose.ground && (!pose.rotation || samePoint(pivot, drawnCentre))) {
    const back = { x: p.x - pose.x + drawnCentre.x, y: p.y - pose.y + drawnCentre.y };
    const unturned = rotateAbout(back, drawnCentre, -pose.rotation);
    return { x: drawnCentre.x + (unturned.x - drawnCentre.x) / pose.scale, y: drawnCentre.y + (unturned.y - drawnCentre.y) / pose.scale };
  }
  const step = unposeStep(
    { x: p.x - pose.x - (pivot.x - drawnCentre.x) * pose.scale, y: p.y - pose.y - (pivot.y - drawnCentre.y) * pose.scale },
    pose,
  );
  return { x: pivot.x + step.x, y: pivot.y + step.y };
}

// ── Rebase over the baked layout ────────────────────────────────────────────

/** The layout the game draws with no Dev Mode edits: the source data after every bake. */
export interface DevMapBaseline {
  readonly trees: readonly VillageTreeDef[];
  readonly signs: Readonly<Record<string, Pt>>;
  readonly games: Readonly<Record<string, Pt>>;
  readonly critters: Readonly<Record<string, Pt>>;
  readonly friends: Readonly<Record<string, Pt>>;
  /** Props whose resting pose is known (baked ones, and in the scene every prop). */
  readonly props: Readonly<Record<string, DevPropEdit>>;
  readonly trailNodes: Readonly<Record<string, Pt>>;
  readonly trailEdges: Edges;
  /** Drawn paths and comment pins already archived as notes (by id). */
  readonly noteIds: ReadonlySet<string>;
  /**
   * Every value an archived export set, by `<part>/<id>` (`trees/…`, `signs/…`, `props/…`): a saved
   * patch still holding one of them is history, even if a later bake moved the thing on.
   */
  readonly history?: Readonly<Record<string, readonly unknown[]>>;
}

const samePt = (a: Pt, b: Pt): boolean => Math.round(a.x) === Math.round(b.x) && Math.round(a.y) === Math.round(b.y);

/** A tree this close to another of the same kind and height is the same tree drawn twice (px). */
export const STACKED_TREE_PX = 6;

/**
 * Load a saved patch over the baked layout without drawing anything twice:
 * - an added tree (or trail point) whose id is now in the source is a move of that item;
 * - an added tree standing on a baked tree of the same kind and height is that tree (dropped);
 * - moves to where the item already stands, edges the source already has (or already lacks) and
 *   notes already archived are dropped.
 * Returns a new patch (the input is not changed) holding only the real differences.
 */
export function rebaseDevMapPatch(patch: DevMapPatch, base: DevMapBaseline): DevMapPatch {
  const out = JSON.parse(JSON.stringify(patch)) as DevMapPatch;
  out.removedNodes ??= [];
  const baked = (part: string, id: string, value: Pt | DevPropEdit | DevTreeEdit): boolean => {
    const seen = base.history?.[`${part}/${id}`];
    if (!seen) return false;
    if (part === 'trees') {
      const t = value as DevTreeEdit;
      return seen.some((v) => {
        const h = v as { x: number; y: number; kind: string; h: number; flip?: boolean; hidden?: boolean };
        return samePt(h, t) && h.kind === t.kind && Math.round(h.h) === Math.round(t.h) && Boolean(h.flip) === Boolean(t.flip) && Boolean(h.hidden) === Boolean(t.hidden);
      });
    }
    if (part === 'props') return seen.some((v) => samePose(v as DevPropEdit, value));
    return seen.some((v) => samePt(v as Pt, value));
  };

  const baseTrees = new Map(base.trees.map((t) => [t.id, t]));
  const trees: Record<string, DevTreeEdit> = {};
  for (const [id, edit] of Object.entries(out.trees)) {
    if (baked('trees', id, edit)) continue;
    const bakedTree = baseTrees.get(id);
    if (bakedTree) {
      const moved: DevTreeEdit = { ...edit, id };
      delete moved.added;
      const same =
        samePt(moved, bakedTree) &&
        moved.kind === bakedTree.kind &&
        Math.round(moved.h) === Math.round(bakedTree.h) &&
        Boolean(moved.flip) === Boolean(bakedTree.flip) &&
        !moved.hidden;
      if (!same) trees[id] = moved;
      continue;
    }
    if (!edit.added || edit.hidden) continue; // an edit of a tree the source no longer has, or added then removed
    const stacked = base.trees.some(
      (t) => !Object.hasOwn(trees, t.id) && t.kind === edit.kind && Math.round(t.h) === Math.round(edit.h) && dist(t, edit) <= STACKED_TREE_PX,
    );
    if (!stacked) trees[id] = edit;
  }
  out.trees = trees;

  const keepMoved = (part: string, moves: Record<string, Pt>, now: Readonly<Record<string, Pt>>): Record<string, Pt> => {
    const kept: Record<string, Pt> = {};
    for (const [id, pt] of Object.entries(moves)) if ((!now[id] || !samePt(pt, now[id]!)) && !baked(part, id, pt)) kept[id] = pt;
    return kept;
  };
  out.signs = keepMoved('signs', out.signs, base.signs);
  out.games = keepMoved('games', out.games, base.games);
  out.critters = keepMoved('critters', out.critters, base.critters);
  out.friends = keepMoved('friends', out.friends, base.friends);
  out.trailNodes = keepMoved('trailNodes', out.trailNodes, base.trailNodes);

  const props: Record<string, DevPropEdit> = {};
  for (const [id, edit] of Object.entries(out.props)) if ((!base.props[id] || !samePose(edit, base.props[id]!)) && !baked('props', id, edit)) props[id] = edit;
  out.props = props;

  out.removedNodes = out.removedNodes.filter((id) => Object.hasOwn(base.trailNodes, id));
  const baseEdgeKeys = new Set(base.trailEdges.map(([a, b]) => edgeKey(a, b)));
  const nodeExists = (id: string): boolean => (Object.hasOwn(base.trailNodes, id) && !out.removedNodes.includes(id)) || Object.hasOwn(out.trailNodes, id);
  const dedupe = (edges: [string, string][], keep: (k: string) => boolean): [string, string][] => {
    const seen = new Set<string>();
    return edges.filter(([a, b]) => {
      const k = edgeKey(a, b);
      if (seen.has(k) || !keep(k)) return false;
      seen.add(k);
      return true;
    });
  };
  out.addedEdges = dedupe(out.addedEdges, (k) => !baseEdgeKeys.has(k)).filter(([a, b]) => nodeExists(a) && nodeExists(b));
  out.removedEdges = dedupe(out.removedEdges, (k) => baseEdgeKeys.has(k));

  out.strokes = out.strokes.filter((s) => !base.noteIds.has(s.id));
  out.comments = out.comments.filter((c) => !base.noteIds.has(c.id));
  return out;
}

export type DevChangeKind = 'tree' | 'sign' | 'game' | 'critter' | 'friend' | 'prop' | 'point' | 'edge' | 'note';

export interface DevChange {
  kind: DevChangeKind;
  id: string;
  /** A few words for the "what changed" list. */
  text: string;
  /** Where to look, if it has a place. */
  at?: Pt;
}

/** Every difference a (rebased) patch makes, one line each, for the "what changed" list. */
export function listPatchChanges(patch: DevMapPatch): DevChange[] {
  const out: DevChange[] = [];
  const xy = (p: Pt): string => `(${Math.round(p.x)}, ${Math.round(p.y)})`;
  for (const t of Object.values(patch.trees)) {
    const what = t.hidden ? 'removed' : t.added ? `added ${t.kind}` : 'moved';
    out.push({ kind: 'tree', id: t.id, text: `Tree ${t.id}: ${what} ${xy(t)} h ${Math.round(t.h)}`, at: t });
  }
  const named: readonly [DevChangeKind, string, Record<string, Pt>][] = [
    ['sign', 'Sign', patch.signs],
    ['game', 'Game', patch.games],
    ['critter', 'Critter', patch.critters],
    ['friend', 'Friend', patch.friends],
  ];
  for (const [kind, word, rec] of named) for (const [id, p] of Object.entries(rec)) out.push({ kind, id, text: `${word} ${id} → ${xy(p)}`, at: p });
  for (const [id, p] of Object.entries(patch.props)) {
    const pose = poseOf(p);
    const extra = `${pose.ground ? ` · turned ${pose.ground}° on the ground` : ''}${pose.rotation ? ` · turned ${pose.rotation}°` : ''}${pose.scale !== 1 ? ` · ×${pose.scale}` : ''}`;
    out.push({ kind: 'prop', id, text: `Prop ${id} → ${xy(p)}${extra}`, at: p });
  }
  for (const [id, p] of Object.entries(patch.trailNodes)) out.push({ kind: 'point', id, text: `Path point ${id} → ${xy(p)}`, at: p });
  for (const id of patch.removedNodes) out.push({ kind: 'point', id, text: `Path point ${id} deleted` });
  for (const [a, b] of patch.addedEdges) out.push({ kind: 'edge', id: edgeKey(a, b), text: `Path ${a} ↔ ${b} connected` });
  for (const [a, b] of patch.removedEdges) out.push({ kind: 'edge', id: edgeKey(a, b), text: `Path ${a} ↔ ${b} cut` });
  for (const s of patch.strokes) out.push({ kind: 'note', id: s.id, text: `Drawn path (${s.points.length} points)`, at: s.points[0] });
  for (const c of patch.comments) out.push({ kind: 'note', id: c.id, text: `Pin #${c.number}: ${c.text.slice(0, 48)}`, at: c });
  return out;
}

// ── Undo / redo ─────────────────────────────────────────────────────────────

/**
 * Undo and redo for a patch, as whole snapshots (a patch is small; screencaps stay out of the
 * history and are kept as they are). Call `record(patch)` just before each change.
 */
export class DevMapHistory {
  private readonly past: string[] = [];
  private future: string[] = [];

  constructor(private readonly limit = 120) {}

  private static freeze(patch: DevMapPatch): string {
    return JSON.stringify({ ...patch, snaps: [], updatedAt: '' });
  }

  private static thaw(text: string, current: DevMapPatch): DevMapPatch {
    const p = JSON.parse(text) as DevMapPatch;
    p.snaps = current.snaps;
    p.updatedAt = current.updatedAt;
    return p;
  }

  record(patch: DevMapPatch): void {
    const snap = DevMapHistory.freeze(patch);
    if (this.past[this.past.length - 1] === snap) return;
    this.past.push(snap);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** The patch before the last change, or null when there is nothing to undo. */
  undo(current: DevMapPatch): DevMapPatch | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(DevMapHistory.freeze(current));
    return DevMapHistory.thaw(prev, current);
  }

  /** The patch the last undo went back from, or null. */
  redo(current: DevMapPatch): DevMapPatch | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(DevMapHistory.freeze(current));
    return DevMapHistory.thaw(next, current);
  }

  clear(): void {
    this.past.length = 0;
    this.future = [];
  }
}
