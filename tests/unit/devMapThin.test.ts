import { describe, expect, it } from 'vitest';
import { edgeKey } from '../../src/core/lantern/devMapEditor';
import { joinEnds, mergeKnots, nextPointId, reachableFrom, splitCornerSteps, thinTrails, THIN_DEFAULTS } from '../../src/core/lantern/devMapOps';
import { HIDDEN_EDGES, HOME_START, TRAIL_EDGES, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { tileAt } from '../../src/core/lantern/worldMap';

/**
 * The bake's tidy-up of drawn paths (tools/devmap/apply.mjs, stage "Knots and fewer walk points"):
 * knots of points where paths meet become one point, path ends beside a trail join it, and straight
 * runs keep only the points their shape needs (founder 12-20: "do most of the paths along the path
 * and then we can normalize and decrease the points between them", as the plaza ring became an
 * eight-sided ring).
 */

type Edge = readonly [string, string];
const WALK = /^(s\d+p\d+|x\d+n\d+|custom\d+)$/;
const walk = (id: string): boolean => WALK.test(id);
const keys = (edges: readonly Edge[]): string[] => edges.map(([a, b]) => edgeKey(a, b)).sort();
/** Apply a { removed, cut, added } result to a graph. */
const after = (edges: readonly Edge[], r: { cut: Edge[]; added: Edge[] }): Edge[] => {
  const cut = new Set(r.cut.map(([a, b]) => edgeKey(a, b)));
  return [...edges.filter(([a, b]) => !cut.has(edgeKey(a, b))), ...r.added];
};
const chain = (ids: string[]): Edge[] => ids.slice(1).map((id, i) => [ids[i]!, id] as const);

describe('thinTrails: fewer walk points along a drawn path', () => {
  // A straight path from A to B with a point every 20 px.
  const line: Record<string, Pt> = { A: { x: 0, y: 0 }, B: { x: 400, y: 0 } };
  for (let k = 1; k < 20; k++) line[`s1p${k}`] = { x: 20 * k, y: k % 2 ? 3 : -3 };
  const lineEdges = chain(['A', ...Array.from({ length: 19 }, (_, k) => `s1p${k + 1}`), 'B']);

  it('keeps the ends and no step longer than maxStep, and every kept step within tolerance of the line', () => {
    const r = thinTrails(line, lineEdges, (id) => !walk(id));
    const edges = after(lineEdges, r);
    const kept = Object.keys(line).filter((id) => !r.removed.includes(id));
    expect(kept).toContain('A');
    expect(kept).toContain('B');
    // 400 px at most 150 a step: at least three steps, and far fewer than the 20 drawn.
    expect(kept.length).toBeGreaterThanOrEqual(4);
    expect(kept.length).toBeLessThanOrEqual(6);
    for (const [a, b] of edges) {
      const len = Math.hypot(line[a]!.x - line[b]!.x, line[a]!.y - line[b]!.y);
      expect(len, `${a}-${b}`).toBeLessThanOrEqual(THIN_DEFAULTS.maxStep);
      expect(len, `${a}-${b}`).toBeGreaterThanOrEqual(THIN_DEFAULTS.minStep);
    }
    // Still one path from A to B.
    expect(reachableFrom('A', edges).has('B')).toBe(true);
    for (const id of kept) expect(reachableFrom('A', edges).has(id), id).toBe(true);
  });

  it('keeps the corner of a bend, junctions, and any point it is told to keep', () => {
    const nodes: Record<string, Pt> = { A: { x: 0, y: 0 }, C: { x: 100, y: 200 } };
    const ids = ['A'];
    for (let k = 1; k <= 8; k++) {
      ids.push(`s2p${k}`);
      nodes[`s2p${k}`] = k <= 4 ? { x: 25 * k, y: 0 } : { x: 100, y: 40 * (k - 4) };
    }
    ids.push('C');
    // A side path leaves from s2p2: it is a junction and stays.
    nodes.s3p1 = { x: 50, y: -100 };
    const edges = [...chain(ids), ['s2p2', 's3p1'] as const];
    const r = thinTrails(nodes, edges, (id) => !walk(id) || id === 's2p7');
    expect(r.removed).not.toContain('s2p4'); // the corner (100, 0)
    expect(r.removed).not.toContain('s2p2'); // the junction
    expect(r.removed).not.toContain('s2p7'); // kept on request
    expect(r.removed).not.toContain('s3p1'); // a path end
    expect(r.removed.length).toBeGreaterThan(0);
  });

  it('never makes a step `allow` refuses: the bake keeps steps between edge-sharing tiles', () => {
    const nodes: Record<string, Pt> = { A: { x: 0, y: 0 }, B: { x: 100, y: 100 } };
    const ids = ['A', 's4p1', 's4p2', 's4p3', 'B'];
    nodes.s4p1 = { x: 30, y: 25 };
    nodes.s4p2 = { x: 62, y: 50 };
    nodes.s4p3 = { x: 85, y: 80 };
    // Quadrants stand in for tiles: A and B only touch at a corner, s4p2 stands in a quadrant beside both.
    const quad = (p: Pt) => ({ col: p.x >= 61 ? 1 : 0, row: p.y >= 61 ? 1 : 0 });
    const allow = (a: Pt, b: Pt) => Math.abs(quad(a).col - quad(b).col) + Math.abs(quad(a).row - quad(b).row) <= 1;
    const free = thinTrails(nodes, chain(ids), (id) => !walk(id));
    expect(free.removed.sort()).toEqual(['s4p1', 's4p2', 's4p3']);
    const r = thinTrails(nodes, chain(ids), (id) => !walk(id), { ...THIN_DEFAULTS, allow });
    expect(r.removed).not.toContain('s4p2');
    for (const [a, b] of after(chain(ids), r)) expect(allow(nodes[a]!, nodes[b]!), `${a}-${b}`).toBe(true);
  });

  it('a run already as thin as it can be is left alone', () => {
    const nodes = { A: { x: 0, y: 0 }, s5p1: { x: 100, y: 60 }, B: { x: 200, y: 0 } };
    const r = thinTrails(nodes, chain(['A', 's5p1', 'B']), (id) => !walk(id));
    expect(r).toEqual({ removed: [], cut: [], added: [] });
  });
});

describe('mergeKnots and joinEnds: paths that meet become one point', () => {
  it('a knot of path ends and crossings a few px apart becomes one point in the middle', () => {
    const nodes: Record<string, Pt> = {
      s1p0: { x: 0, y: 0 },
      s1p3: { x: 200, y: 0 },
      s2p0: { x: 10, y: 10 },
      s2p3: { x: 0, y: 200 },
      x1n0: { x: -10, y: 5 },
      s3p0: { x: -200, y: 0 },
    };
    const edges: Edge[] = [['s1p0', 's1p3'], ['s2p0', 's2p3'], ['x1n0', 's3p0']];
    const r = mergeKnots(nodes, edges, walk);
    // The crossing keeps its id; the others merge into it.
    expect(r.into).toEqual({ s1p0: 'x1n0', s2p0: 'x1n0' });
    expect(r.moved.x1n0).toEqual({ x: 0, y: 5 });
  });

  it('a knot beside a named junction merges into it, which stays put; two junctions never merge', () => {
    const nodes: Record<string, Pt> = { plaza: { x: 0, y: 0 }, plazaS: { x: 30, y: 0 }, s1p0: { x: 5, y: 20 }, s1p4: { x: 5, y: 300 } };
    const edges: Edge[] = [['plaza', 'plazaS'], ['s1p0', 's1p4']];
    const r = mergeKnots(nodes, edges, walk);
    expect(Object.keys(r.into)).toEqual(['s1p0']);
    expect(['plaza', 'plazaS']).toContain(r.into.s1p0);
    expect(r.moved.plaza).toBeUndefined();
    expect(r.moved.plazaS).toBeUndefined();
  });

  it('a path end beside another trail moves onto it and splits it', () => {
    const nodes: Record<string, Pt> = { A: { x: 0, y: 0 }, B: { x: 300, y: 0 }, s1p0: { x: 150, y: 30 }, s1p2: { x: 150, y: 200 } };
    const edges: Edge[] = [['A', 'B'], ['s1p0', 's1p2']];
    const r = joinEnds(nodes, edges, walk);
    expect(r.moved.s1p0).toEqual({ x: 150, y: 0 });
    expect(keys(after(edges, r))).toEqual(keys([['A', 's1p0'], ['s1p0', 'B'], ['s1p0', 's1p2']]));
    // Out of reach: left alone.
    const far = joinEnds({ ...nodes, s1p0: { x: 150, y: 80 } }, edges, walk);
    expect(far.moved).toEqual({});
  });
});

describe('splitCornerSteps: no step across a tile corner', () => {
  const quad = (p: Pt) => ({ col: Math.floor(p.x / 100), row: Math.floor(p.y / 100) });

  it('puts a point on the step where it crosses a tile beside both ends, named after its path', () => {
    const nodes: Record<string, Pt> = { s7p0: { x: 50, y: 80 }, s7p2: { x: 150, y: 140 }, s7p4: { x: 150, y: 190 } };
    const r = splitCornerSteps(nodes, [['s7p0', 's7p2'], ['s7p2', 's7p4']], quad);
    expect(Object.keys(r.points)).toEqual(['s7p5']);
    const p = r.points.s7p5!;
    // On the line, in a tile that shares an edge with both ends' tiles.
    expect(Math.abs((p.y - 80) * 100 - (p.x - 50) * 60)).toBeLessThan(100);
    const t = quad(p);
    expect([`${t.col},${t.row}`]).toEqual(expect.arrayContaining([expect.stringMatching(/^(1,0|0,1)$/)]));
    expect(keys(r.cut)).toEqual(keys([['s7p0', 's7p2']]));
    expect(keys(r.added)).toEqual(keys([['s7p0', 's7p5'], ['s7p5', 's7p2']]));
  });

  it('leaves steps within a tile or across a shared edge alone', () => {
    const nodes = { s1p0: { x: 10, y: 10 }, s1p1: { x: 90, y: 90 }, s1p2: { x: 150, y: 90 } };
    expect(splitCornerSteps(nodes, [['s1p0', 's1p1'], ['s1p1', 's1p2']], quad).cut).toEqual([]);
  });

  it('new point ids never collide, and are never Dev Mode `custom` ids', () => {
    const nodes = { s3p0: { x: 0, y: 0 }, s3p9: { x: 1, y: 1 }, plaza: { x: 2, y: 2 }, x4n2: { x: 3, y: 3 } };
    expect(nextPointId(nodes, 's3p0', 'plaza')).toBe('s3p10');
    expect(nextPointId(nodes, 'plaza', 'x4n2')).toBe('x4n3');
    expect(nextPointId(nodes, 'plaza', 'house')).toBe('s0p1');
  });
});

describe('the baked trails after the 12-20 tidy', () => {
  const edges = [...TRAIL_EDGES, ...HIDDEN_EDGES];
  const NODES: Readonly<Record<string, Pt>> = TRAIL_NODES;
  const degree = new Map<string, number>();
  for (const [a, b] of edges) for (const n of [a, b]) degree.set(n, (degree.get(n) ?? 0) + 1);

  it('every junction and walk point is on a trail and can be walked to from the start', () => {
    const reach = reachableFrom(HOME_START, edges);
    for (const id of Object.keys(TRAIL_NODES)) expect(reach.has(id), id).toBe(true);
  });

  it('keeps few walk points: no two plain points of one path closer than minStep, none left over', () => {
    const plain = Object.keys(TRAIL_NODES).filter((id) => WALK.test(id) && degree.get(id) === 2);
    // The 24 paths of 12-20 were traced into 262 points; thinned, the map of that day held under 180. The west (ow-10) added
    // four tiles and four paths (s43 to s46), the coast (ow-18) eight and eight (s48 to s55), the islands (ow-22) twelve and thirteen (s57 to s69). Their own points are held to need, not to a number: thinned again, none goes.
    const walks = Object.keys(TRAIL_NODES).filter((id) => WALK.test(id));
    const added = walks.filter((id) => /^s(4[3-6]|4[89]|5[0-57-9]|6\d)p/.test(id));
    expect(walks.length - added.length).toBeLessThan(180);
    const nextTo = (a: Pt, b: Pt): boolean => Math.abs(tileAt(a).col - tileAt(b).col) + Math.abs(tileAt(a).row - tileAt(b).row) <= 1;
    expect(added.length).toBeGreaterThan(0);
    expect(thinTrails(NODES, edges, (id) => !added.includes(id), { ...THIN_DEFAULTS, allow: nextTo }).removed).toEqual([]);
    for (const [a, b] of TRAIL_EDGES) {
      if (!plain.includes(a) || !plain.includes(b)) continue;
      const len = Math.hypot(NODES[a].x - NODES[b].x, NODES[a].y - NODES[b].y);
      expect(len, `${a}-${b}`).toBeGreaterThanOrEqual(THIN_DEFAULTS.minStep - 1);
    }
  });

  it('no knot is left: no two trail ends or meeting points of the drawn paths within 30 px', () => {
    const loose = Object.keys(NODES).filter((id) => WALK.test(id) && degree.get(id) !== 2);
    for (const [i, a] of loose.entries()) {
      for (const b of loose.slice(i + 1)) {
        const d = Math.hypot(NODES[a].x - NODES[b].x, NODES[a].y - NODES[b].y);
        expect(d, `${a} ${b}`).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it('every step joins one tile or two that share an edge', () => {
    for (const [a, b] of edges) {
      const ta = tileAt(NODES[a]);
      const tb = tileAt(NODES[b]);
      expect(Math.abs(ta.col - tb.col) + Math.abs(ta.row - tb.row), `${a}-${b}`).toBeLessThanOrEqual(1);
    }
  });
});
