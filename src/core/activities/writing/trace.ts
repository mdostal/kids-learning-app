/**
 * The Doodle Path trace engine (docs/plan/activities.md, "Tracing"). No
 * Phaser here, so every rule is unit tested; the views hand it points in
 * screen pixels and draw what it says.
 *
 * - checkStroke: one traced line against one model stroke. The child must
 *   start near the start dot, stay inside the corridor, go the right way and
 *   cover most of the path. The level sets the corridor half-width, the start
 *   radius and the share of the path to cover; they tighten level by level.
 * - checkTrace: the same, with the order hint: a line that misses the stroke
 *   due now but matches a later one gets "order".
 * - PathFollower: live tracing (the ladybug in WR-01 sits at the furthest
 *   point reached and waits there when the finger leaves the path).
 * - freeMatch: free writing with no model. A point-cloud match (both clouds
 *   moved to the same box and size), plus the stroke count and each stroke's
 *   direction for letters and numerals; shapes check the cloud only.
 * - PenGate: palm rejection. A pen down claims the page: touches are ignored
 *   while a pen is down, and a pen landing cancels a touch line in progress
 *   (that line was most likely the palm).
 */

export interface Point {
  x: number;
  y: number;
}

export type Stroke = readonly Point[];

/** Level settings for tracing, in screen pixels. */
export interface Tolerance {
  /** Half the corridor's width: how far from the model line a finger may wander. */
  corridor: number;
  /** How near the start dot a line must begin. */
  start: number;
  /** Share of the path to cover, 0 to 1. */
  cover: number;
}

export type StrokeVerdict = 'ok' | 'start' | 'direction' | 'off' | 'short';
export type TraceVerdict = StrokeVerdict | 'order';

/** Share of a line's points that may stray outside the corridor before it is "off". */
export const MAX_OFF = 0.25;

export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(pts: Stroke): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i]);
  return n;
}

/** A closed path ends where it starts (O, 0, a circle, a square). */
export function isClosed(pts: Stroke): boolean {
  return pts.length > 2 && dist(pts[0], pts[pts.length - 1]) <= Math.max(1e-6, pathLength(pts) * 0.02);
}

/** n points evenly spaced along the path (n >= 2). */
export function resample(pts: Stroke, n: number): Point[] {
  if (pts.length === 0) return [];
  const total = pathLength(pts);
  if (pts.length === 1 || total === 0) return Array.from({ length: n }, () => ({ ...pts[0] }));
  const step = total / (n - 1);
  const out: Point[] = [{ ...pts[0] }];
  let need = step;
  let walked = 0;
  for (let i = 1; i < pts.length && out.length < n; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const seg = dist(a, b);
    while (seg > 0 && walked + seg >= need - 1e-9 && out.length < n) {
      const t = (need - walked) / seg;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      need += step;
    }
    walked += seg;
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out;
}

/** Points no more than `step` apart (a fast finger leaves gaps between move events). */
export function densify(pts: Stroke, step: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) {
      const a = pts[i - 1];
      const b = pts[i];
      const n = Math.ceil(dist(a, b) / step);
      for (let j = 1; j < n; j++) out.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n });
    }
    out.push({ ...pts[i] });
  }
  return out;
}

export interface Projection {
  /** Distance from the point to the path. */
  dist: number;
  /** How far along the path the nearest point is. */
  at: number;
  point: Point;
}

/** The nearest point on the path, optionally only between `from` and `to` along it. */
export function project(path: Stroke, p: Point, from = -Infinity, to = Infinity): Projection {
  let best: Projection = { dist: Infinity, at: 0, point: path[0] };
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const seg = dist(a, b);
    const lo = Math.max(0, from - walked);
    const hi = Math.min(seg, to - walked);
    if (hi >= lo && seg > 0) {
      let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (seg * seg);
      t = Math.min(hi / seg, Math.max(lo / seg, t));
      const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const d = dist(p, q);
      if (d < best.dist) best = { dist: d, at: walked + t * seg, point: q };
    }
    walked += seg;
  }
  if (path.length === 1) best = { dist: dist(p, path[0]), at: 0, point: path[0] };
  return best;
}

/** The point `at` pixels along the path. */
export function pointAt(path: Stroke, at: number): Point {
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const seg = dist(path[i - 1], path[i]);
    if (walked + seg >= at && seg > 0) {
      const t = (at - walked) / seg;
      return { x: path[i - 1].x + (path[i].x - path[i - 1].x) * t, y: path[i - 1].y + (path[i].y - path[i - 1].y) * t };
    }
    walked += seg;
  }
  return { ...path[path.length - 1] };
}

/**
 * Follows a finger along a model path. Progress only moves forward, and only
 * by looking a little ahead of where it is, so a finger going the wrong way
 * round a closed path never counts, and a finger that cuts across the page
 * does not jump the progress.
 */
export class PathFollower {
  readonly length: number;
  /** Pixels along the path reached so far. */
  progress = 0;

  constructor(
    readonly path: Stroke,
    readonly corridor: number,
  ) {
    this.length = pathLength(path);
  }

  /** The finger is at p. True when p is inside the corridor near the progress point (the line grows). */
  feed(p: Point): boolean {
    const ahead = this.corridor * 1.5;
    // A sharp corner (the V of an N, the point of an A) cut inside the corridor: the finger is
    // still near where the line got to, but the path has gone round the corner and on, past
    // the usual look-ahead, and the stroke before the corner is nearer. Let the progress catch
    // up, a little way only: a finger that cuts across the page is far from the progress point.
    if (dist(p, this.point) <= ahead) {
      const corner = project(this.path, p, this.progress + ahead, this.progress + this.corridor * 3);
      if (corner.dist <= this.corridor) {
        this.progress = corner.at;
        return true;
      }
    }
    const near = project(this.path, p, this.progress - this.corridor, this.progress + ahead);
    if (near.dist > this.corridor) return false;
    this.progress = Math.max(this.progress, near.at);
    return true;
  }

  /** Feed a line, filling gaps first. */
  feedAll(line: Stroke): void {
    for (const p of densify(line, Math.max(2, this.corridor / 3))) this.feed(p);
  }

  get share(): number {
    return this.length === 0 ? 1 : this.progress / this.length;
  }

  /** Where the progress point is (where the ladybug waits). */
  get point(): Point {
    return pointAt(this.path, this.progress);
  }
}

/** Did the line, taken as a whole, run backwards along the model? */
function ranBackwards(model: Stroke, line: Point[], total: number): boolean {
  const closed = isClosed(model);
  let net = 0;
  let prev = project(model, line[0]).at;
  for (let i = 1; i < line.length; i++) {
    const at = project(model, line[i]).at;
    let d = at - prev;
    if (closed) {
      if (d > total / 2) d -= total;
      if (d < -total / 2) d += total;
    }
    net += d;
    prev = at;
  }
  return net < -total * 0.3;
}

/** One traced line against one model stroke. */
export function checkStroke(model: Stroke, drawn: Stroke, tol: Tolerance): StrokeVerdict {
  if (drawn.length === 0) return 'short';
  const total = pathLength(model);
  const first = drawn[0];
  if (dist(first, model[0]) > tol.start) {
    // Begun at the far end of an open stroke: the child is going the wrong way.
    if (!isClosed(model) && dist(first, model[model.length - 1]) <= tol.start && pathLength(drawn) > tol.start) return 'direction';
    return 'start';
  }
  const line = densify(drawn, Math.max(2, tol.corridor / 3));
  const off = line.filter((p) => project(model, p).dist > tol.corridor).length;
  if (off / line.length > MAX_OFF) return 'off';
  const follow = new PathFollower(model, tol.corridor);
  for (const p of line) follow.feed(p);
  if (follow.share >= tol.cover) return 'ok';
  if (line.length > 1 && ranBackwards(model, line, total)) return 'direction';
  return 'short';
}

/**
 * A line traced while stroke `index` is due. A line that misses it but
 * matches a later stroke is "order" (the order hint).
 */
export function checkTrace(strokes: readonly Stroke[], index: number, drawn: Stroke, tol: Tolerance): TraceVerdict {
  const v = checkStroke(strokes[index], drawn, tol);
  if (v === 'ok') return v;
  for (let j = index + 1; j < strokes.length; j++) if (checkStroke(strokes[j], drawn, tol) === 'ok') return 'order';
  return v;
}

/** Free writing settings, in units of the letter's size (its box's longer side is 1). */
export interface FreeTolerance {
  /** How near a point must be to the other cloud to count as fitting. */
  radius: number;
  /** Share of each cloud that must fit, 0 to 1. */
  fit: number;
}

export type FreeVerdict = 'ok' | 'shape' | 'count' | 'direction';

const CLOUD = 48;

interface Cloud {
  pts: Point[];
  /** Each stroke's first and last point, normalised like the cloud. */
  ends: [Point, Point][];
}

/** All strokes as one cloud of evenly spaced points, moved into a box of size 1 centred on 0. */
function cloud(strokes: readonly Stroke[]): Cloud {
  const all = strokes.flat();
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(maxX - minX, maxY - minY, 1e-6);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const norm = (p: Point): Point => ({ x: (p.x - cx) / size, y: (p.y - cy) / size });
  const lengths = strokes.map((s) => pathLength(s));
  const total = lengths.reduce((a, b) => a + b, 0);
  const pts: Point[] = [];
  strokes.forEach((s, i) => {
    const n = Math.max(2, Math.round((CLOUD * (total === 0 ? 1 / strokes.length : lengths[i] / total)) | 0));
    pts.push(...resample(s, n).map(norm));
  });
  return { pts, ends: strokes.map((s) => [norm(s[0]), norm(s[s.length - 1])]) };
}

/** Share of `a`'s points within `radius` of some point of `b`. */
function fitShare(a: Point[], b: Point[], radius: number): number {
  const fits = a.filter((p) => b.some((q) => dist(p, q) <= radius)).length;
  return a.length === 0 ? 0 : fits / a.length;
}

/**
 * Free writing: the child's strokes against the model's. Letters and numerals
 * (`strokesMatter`) must also have the right number of strokes, each begun
 * nearer the model stroke's start than its end.
 */
export function freeMatch(model: readonly Stroke[], drawn: readonly Stroke[], tol: FreeTolerance, strokesMatter = true): FreeVerdict {
  const lines = drawn.filter((s) => s.length > 0);
  if (lines.length === 0) return 'shape';
  const m = cloud(model);
  const d = cloud(lines);
  if (fitShare(m.pts, d.pts, tol.radius) < tol.fit || fitShare(d.pts, m.pts, tol.radius) < tol.fit) return 'shape';
  if (!strokesMatter) return 'ok';
  if (lines.length !== model.length) return 'count';
  for (let i = 0; i < model.length; i++) {
    if (isClosed(model[i])) continue;
    const [start, end] = m.ends[i];
    const begun = d.ends[i][0];
    if (dist(begun, start) > dist(begun, end)) return 'direction';
  }
  return 'ok';
}

export type PointerKind = 'pen' | 'touch' | 'mouse';
/** What a pointer going down may do: draw, be ignored, or draw and cancel the line in progress. */
export type GateVerdict = 'draw' | 'ignore' | 'replace';

/**
 * Palm rejection. One line is drawn at a time. A pen always wins: while a
 * pen is down every touch is ignored, and a pen landing on a touch line in
 * progress replaces it (the palm got there first).
 */
export class PenGate {
  private readonly pens = new Set<number>();
  /** The pointer drawing the line in progress. */
  private owner: { id: number; kind: PointerKind } | undefined;

  down(id: number, kind: PointerKind): GateVerdict {
    if (kind === 'pen') {
      this.pens.add(id);
      if (this.owner && this.owner.kind === 'pen') return 'ignore';
      const had = this.owner !== undefined;
      this.owner = { id, kind };
      return had ? 'replace' : 'draw';
    }
    if (this.pens.size > 0 || this.owner) return 'ignore';
    this.owner = { id, kind };
    return 'draw';
  }

  /** Is this pointer the one drawing? Moves and ups from any other pointer are ignored. */
  owns(id: number): boolean {
    return this.owner?.id === id;
  }

  up(id: number): void {
    this.pens.delete(id);
    if (this.owner?.id === id) this.owner = undefined;
  }

  /** Forget every pointer (a round ended, the scene closed). */
  reset(): void {
    this.pens.clear();
    this.owner = undefined;
  }

  get penDown(): boolean {
    return this.pens.size > 0;
  }
}
