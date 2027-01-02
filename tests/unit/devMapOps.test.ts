import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_VILLAGE_TREES, edgeKey, effectiveTrailGraph, emptyDevMapPatch, parseDevMapPatch, type DevMapPatch } from '../../src/core/lantern/devMapEditor';
import {
  clampScale,
  DevMapHistory,
  deleteTrailPoint,
  fitStrokes,
  linkTrailPoints,
  listPatchChanges,
  moveTrailPoint,
  nextCustomId,
  normalizeRotation,
  placePart,
  poseOf,
  propEdit,
  reachableFrom,
  rebaseDevMapPatch,
  resamplePath,
  rotateAbout,
  samePose,
  simplifyPath,
  traceStrokeIntoPatch,
  unplacePart,
} from '../../src/core/lantern/devMapOps';
import { BAKED_LAYOUT, BAKED_PROPS, devMapBaseline } from '../../src/core/lantern/devMapBaseline';
import { HIDDEN_EDGES, HOME_PLAYS, HOME_SPOTS, HOME_START, TRAIL_EDGES, TRAIL_NODES, gameNode, spotNode, type Pt } from '../../src/core/lantern/homeMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { WORLD_TREASURES } from '../../src/core/lantern/worldTreasures';
import { friendsAtHome } from '../../src/core/lantern/friends';
import { COCOA_KETTLE, SLED_TOYS } from '../../src/core/lantern/cocoa';
import { SECRET_ERRANDS } from '../../src/core/lantern/errands';

const d = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
const FOUNDER = 'content/devmap/exports/2026-12-19.json';
const founderPatch = (): DevMapPatch => parseDevMapPatch(JSON.parse(readFileSync(FOUNDER, 'utf8')));

describe('drawn strokes into walk paths (devMapOps.fitStrokes)', () => {
  // A plain cross: junctions A (0,0) and B (400,0) joined straight, C (200,-300) alone.
  const nodes = { A: { x: 0, y: 0 }, B: { x: 400, y: 0 }, C: { x: 200, y: -300 } };
  const edges: [string, string][] = [['A', 'B']];
  const wobbly = (from: Pt, to: Pt, n = 40): Pt[] =>
    Array.from({ length: n + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / n + (i % 2 ? 1.5 : -1.5), y: from.y + ((to.y - from.y) * i) / n + 30 * Math.sin((Math.PI * i) / n) }));

  it('smooths a hand-drawn line and resamples it about every 50 px', () => {
    const line = wobbly({ x: 0, y: 0 }, { x: 400, y: 0 });
    const simple = simplifyPath(line, 4);
    expect(simple.length).toBeLessThan(line.length);
    const pts = resamplePath(simple, 50);
    for (let i = 1; i < pts.length; i++) expect(d(pts[i - 1]!, pts[i]!)).toBeLessThanOrEqual(52);
  });

  it('joins a stroke to the junctions at its ends and drops the straight trail it follows', () => {
    const fit = fitStrokes({ nodes, edges }, [{ id: 's', points: wobbly({ x: 5, y: 4 }, { x: 396, y: -3 }) }], (si, k) => `s${si + 1}p${k}`);
    const chain = fit.chains.s!;
    expect(chain[0]).toBe('A');
    expect(chain.at(-1)).toBe('B');
    expect(chain.length).toBeGreaterThan(5);
    expect(fit.removed.map(([a, b]) => edgeKey(a, b))).toEqual([edgeKey('A', 'B')]);
    // Every new point is joined; A still reaches B along the new path.
    const all = [...edges.filter(([a, b]) => edgeKey(a, b) !== edgeKey('A', 'B')), ...fit.edges];
    expect(reachableFrom('A', all).has('B')).toBe(true);
    for (const id of Object.keys(fit.nodes)) expect(reachableFrom('A', all).has(id), id).toBe(true);
  });

  it('meets a crossing stroke at a shared point, and reaches a loose end to a near junction', () => {
    const across = { id: 'a', points: wobbly({ x: 0, y: 0 }, { x: 400, y: 0 }) };
    const down = { id: 'b', points: [{ x: 200, y: -260 }, { x: 200, y: 120 }] };
    const fit = fitStrokes({ nodes, edges }, [across, down], (si, k) => (si === 2 ? `x${k}` : `s${si + 1}p${k}`));
    expect(Object.keys(fit.nodes).some((id) => id.startsWith('x'))).toBe(true);
    // The stroke's top end (40 px from C) joins C.
    expect(fit.chains.b![0]).toBe('C');
    const all = [...edges, ...fit.edges];
    expect(reachableFrom('A', all).has('C')).toBe(true);
  });

  it('keeps a pulled junction where it was put, with a spur to the path beside it', () => {
    const near = { ...nodes, D: { x: 200, y: 100 } };
    const fit = fitStrokes({ nodes: near, edges, pull: new Set(['D']) }, [{ id: 's', points: wobbly({ x: 0, y: 0 }, { x: 400, y: 0 }) }], (_si, k) => `p${k}`);
    expect(fit.nodes.D).toBeUndefined();
    expect(fit.spurs.some(([a]) => a === 'D')).toBe(true);
  });
});

describe("the founder's baked map (2026-12-19)", () => {
  const walk = reachableFrom(HOME_START, [...TRAIL_EDGES, ...HIDDEN_EDGES]);

  it('every junction can be walked to, and every point on the drawn paths is joined', () => {
    for (const id of Object.keys(TRAIL_NODES)) expect(walk.has(id), id).toBe(true);
    const open = reachableFrom(HOME_START, TRAIL_EDGES);
    for (const id of Object.keys(TRAIL_NODES)) if (/^(s\d+p\d+|x\d+n\d+)$/.test(id)) expect(open.has(id), id).toBe(true);
  });

  it('the guide can still reach every sign, game, friend, thing, treasure, toy and secret spot', () => {
    const open = reachableFrom(HOME_START, TRAIL_EDGES);
    for (const s of HOME_SPOTS) expect(open.has(spotNode(s)), `sign ${s.id}`).toBe(true);
    for (const play of HOME_PLAYS) for (const g of play.games) expect(open.has(gameNode(play, g)), `game ${play.placeId}/${g.activityId}`).toBe(true);
    for (const t of WORLD_THINGS) expect(open.has(t.node), `thing ${t.id}`).toBe(true);
    for (const t of WORLD_TREASURES) expect(open.has(t.node), `treasure ${t.id}`).toBe(true);
    for (const t of [COCOA_KETTLE, ...SLED_TOYS]) expect(open.has(t.node), `toy ${t.id}`).toBe(true);
    for (const e of SECRET_ERRANDS) for (const s of e.spots) if (s.node) expect(walk.has(s.node), `secret ${s.id}`).toBe(true);
    // Each friend stands in view of some junction the guide can walk to.
    for (const f of friendsAtHome()) expect(Object.keys(TRAIL_NODES).some((n) => open.has(n) && d(TRAIL_NODES[n as keyof typeof TRAIL_NODES], f.at) < 420), `friend ${f.id}`).toBe(true);
  });

  it('the Letters path follows his drawing: its old straight trails are gone and it joins the Writing path', () => {
    const keys = new Set(TRAIL_EDGES.map(([a, b]) => edgeKey(a, b)));
    expect(keys.has(edgeKey('southWestBend', 'letters'))).toBe(false);
    expect(keys.has(edgeKey('letters', 'swMeadow'))).toBe(false);
    expect(keys.has(edgeKey('writing', 'swMeadow'))).toBe(false);
    // Since 12-20 round 2 the Writing stop stands at the shelf's foot, where his path ends (s5p4 folded into it).
    expect(keys.has(edgeKey('s5p2', 'writing'))).toBe(true);
    // The Letters sign stands beside the Letters junction, not on a path, and below it: the cocoa sled
    // waits on its rope level with the guide (either side), so a sign beside the guide would be covered.
    const sign = HOME_SPOTS.find((s) => s.id === 'letters')!.sign;
    expect(d(sign, TRAIL_NODES.letters)).toBeLessThan(160);
    expect(sign.y - TRAIL_NODES.letters.y).toBeGreaterThan(110);
  });

  it('keeps the founder export, the proposals and the fixes archived, and every stroke and pin as a note', () => {
    expect(BAKED_LAYOUT.bakes.map((b) => b.export)).toEqual([
      'content/devmap/exports/2026-12-19.json',
      'content/devmap/exports/2026-12-19-proposals.json',
      'content/devmap/exports/2026-12-20-fixes.json',
      'content/devmap/exports/2026-12-20-paths.json',
      'content/devmap/exports/2026-12-20-tidy.json',
      'content/devmap/exports/2026-12-20-follow.json',
      'content/devmap/exports/2026-12-22-treasures.json',
      'content/devmap/exports/2026-12-22-bridge-north.json',
      'content/devmap/exports/2026-12-29-south.json',
      'content/devmap/exports/2026-12-30-west.json',
      'content/devmap/exports/2026-12-31-orchard.json',
      'content/devmap/exports/2027-01-01-coast.json',
      'content/devmap/exports/2027-01-02-islands.json',
    ]);
    const notes = JSON.parse(readFileSync('content/devmap/notes.json', 'utf8')) as { strokes: { id: string }[]; comments: { id: string }[] };
    const exp = founderPatch();
    const paths = JSON.parse(readFileSync('content/devmap/exports/2026-12-20-paths.json', 'utf8')) as { strokes: { id: string }[]; comments: { id: string }[] };
    const south = JSON.parse(readFileSync('content/devmap/exports/2026-12-29-south.json', 'utf8')) as { strokes: { id: string }[] };
    const west = JSON.parse(readFileSync('content/devmap/exports/2026-12-30-west.json', 'utf8')) as { strokes: { id: string }[] };
    const orchard = JSON.parse(readFileSync('content/devmap/exports/2026-12-31-orchard.json', 'utf8')) as { strokes: { id: string }[] };
    const coast = JSON.parse(readFileSync('content/devmap/exports/2027-01-01-coast.json', 'utf8')) as { strokes: { id: string }[] };
    const islands = JSON.parse(readFileSync('content/devmap/exports/2027-01-02-islands.json', 'utf8')) as { strokes: { id: string }[] };
    expect(notes.strokes.map((s) => s.id)).toEqual([...exp.strokes, ...paths.strokes, ...south.strokes, ...west.strokes, ...orchard.strokes, ...coast.strokes, ...islands.strokes].map((s) => s.id));
    expect(notes.comments.map((c) => c.id)).toEqual([...new Set([...exp.comments, ...paths.comments].map((c) => c.id))]);
  });

  it('the third lantern post is in view from the second: a child lighting post 2 sees where to go next', () => {
    const [, post2, post3] = SECRET_ERRANDS.find((e) => e.id === 'lantern-shortcut')!.spots;
    // The guide stands at post 2's junction; the screen shows ~226 painting px above it under the top bar.
    const from = TRAIL_NODES[post2!.node!];
    expect(from.y - post3!.at.y).toBeLessThan(200);
    expect(Math.abs(from.x - post3!.at.x)).toBeLessThan(400);
  });

  it('bakes the footbridge where the founder put it (12-22), lantern posts 18% bigger', () => {
    // The 12-19 proposals had it turned 90° on the plaza's south spoke; on 12-20 the founder laid it flat on the trail from
    // the ring's south-west to Sled Hill (427, 560); on 12-22 he moved it a grid square north onto the cabin's lawn, turned
    // on the ground along a new trail from the west of the ring to Sled Hill (tests/unit/footbridge.test.ts checks the trail).
    expect(BAKED_PROPS['chime-bridge']).toEqual({ x: 451, y: 496, scale: 1.1, ground: -33 });
    const keys = new Set(TRAIL_EDGES.map(([a, b]) => edgeKey(a, b)));
    expect(keys.has(edgeKey('plazaW', 'sledHill'))).toBe(true);
    expect(keys.has(edgeKey('plazaSW', 'sledHill'))).toBe(false);
    // Each place it has been baked is kept as history, so a browser still holding an old one shows the map as it is now.
    expect(BAKED_LAYOUT.history['props/chime-bridge']).toEqual(expect.arrayContaining([{ x: 427, y: 560, scale: 1.1 }, { x: 451, y: 496, scale: 1.1, ground: -33 }]));
    for (const id of ['secret-post-1', 'secret-post-2', 'secret-post-3']) expect(BAKED_PROPS[id]?.scale, id).toBe(1.18);
  });
});

describe("loading a saved patch over the baked map (the founder's browser still holds his)", () => {
  it('his exact export is no change at all: nothing listed, nothing drawn twice', () => {
    const rebased = rebaseDevMapPatch(founderPatch(), devMapBaseline());
    expect(listPatchChanges(rebased)).toEqual([]);
    // Added trees whose ids are baked are moves of those trees; none is added again.
    expect(Object.values(rebased.trees).filter((t) => t.added)).toEqual([]);
    const drawn = new Set(DEFAULT_VILLAGE_TREES.map((t) => t.id));
    for (const id of Object.keys(rebased.trees)) expect(drawn.has(id)).toBe(true);
    expect(drawn.size).toBe(DEFAULT_VILLAGE_TREES.length);
  });

  it('an added tree whose id is baked is a move of that tree, and a no-op where it already stands', () => {
    const t = DEFAULT_VILLAGE_TREES[0]!;
    const p = emptyDevMapPatch();
    p.trees[t.id] = { id: t.id, x: t.x, y: t.y, kind: t.kind, h: t.h, flip: t.flip, added: true };
    expect(rebaseDevMapPatch(p, devMapBaseline()).trees).toEqual({});
    p.trees[t.id] = { ...p.trees[t.id]!, x: t.x + 40 };
    const moved = rebaseDevMapPatch(p, devMapBaseline()).trees[t.id]!;
    expect(moved.x).toBe(t.x + 40);
    expect(moved.added).toBeUndefined();
  });

  it('an added tree stacked on a baked one of the same kind and height is that tree', () => {
    const t = DEFAULT_VILLAGE_TREES[1]!;
    const p = emptyDevMapPatch();
    p.trees['tree-custom-new'] = { id: 'tree-custom-new', x: t.x + 3, y: t.y - 2, kind: t.kind, h: t.h, added: true };
    expect(rebaseDevMapPatch(p, devMapBaseline()).trees).toEqual({});
  });

  it('keeps real differences: a new move, a new tree, an edge the source lacks', () => {
    const p = emptyDevMapPatch();
    p.signs.letters = { x: 0, y: 0 };
    p.trees['tree-custom-far'] = { id: 'tree-custom-far', x: 2000, y: 1300, kind: 'fir', h: 140, added: true };
    p.addedEdges.push(['plaza', 'letters'], ['plaza', 'letters']);
    p.props['chime-bridge'] = { x: 764, y: 565, rotation: 90 }; // where it is baked: no change
    const r = rebaseDevMapPatch(p, devMapBaseline());
    expect(Object.keys(r.signs)).toEqual(['letters']);
    expect(Object.keys(r.trees)).toEqual(['tree-custom-far']);
    expect(r.addedEdges).toEqual([['plaza', 'letters']]);
    expect(r.props).toEqual({});
    expect(listPatchChanges(r)).toHaveLength(3);
  });
});

describe('editor path tools', () => {
  it('adds, moves, connects, cuts and deletes points; a point on a run heals its path', () => {
    const p = emptyDevMapPatch();
    const id = nextCustomId(p, TRAIL_NODES);
    expect(TRAIL_NODES).not.toHaveProperty(id);
    moveTrailPoint(p, id, { x: 800.4, y: 610.6 });
    expect(p.trailNodes[id]).toEqual({ x: 800, y: 611 });
    expect(linkTrailPoints(p, 'plazaSSE', id, TRAIL_EDGES)).toBe('added');
    expect(linkTrailPoints(p, id, 'plazaS', TRAIL_EDGES)).toBe('added');
    // Delete it: plazaSSE and plazaS are joined straight again (they already were, round the ring, so nothing is added).
    expect(deleteTrailPoint(p, id, TRAIL_NODES, TRAIL_EDGES)).toBe(true);
    expect(p.trailNodes[id]).toBeUndefined();
    expect(p.addedEdges).toEqual([]);
    // A baked waypoint on a run: deleted, its neighbours joined.
    const g = effectiveTrailGraph(p, TRAIL_NODES, TRAIL_EDGES);
    const run = Object.keys(TRAIL_NODES).find((n) => /^s\d+p\d+$/.test(n) && g.edges.filter(([a, b]) => a === n || b === n).length === 2)!;
    const [a, b] = g.edges.filter(([u, v]) => u === run || v === run).map(([u, v]) => (u === run ? v : u));
    deleteTrailPoint(p, run, TRAIL_NODES, TRAIL_EDGES);
    expect(p.removedNodes).toContain(run);
    const after = effectiveTrailGraph(p, TRAIL_NODES, TRAIL_EDGES);
    expect(after.nodes[run]).toBeUndefined();
    expect(after.edges.some(([u, v]) => edgeKey(u, v) === edgeKey(a!, b!))).toBe(true);
    expect(reachableFrom(HOME_START, [...after.edges, ...HIDDEN_EDGES]).size).toBe(Object.keys(after.nodes).length);
    // A junction kept for signs and games is not deleted.
    expect(deleteTrailPoint(p, 'plaza', TRAIL_NODES, TRAIL_EDGES, new Set(['plaza']))).toBe(false);
  });

  it('traces a drawing into a path joined to the trails it touches', () => {
    const p = emptyDevMapPatch();
    const from = TRAIL_NODES.plaza;
    const to = TRAIL_NODES.plazaS;
    const pts = Array.from({ length: 21 }, (_, i) => ({ x: from.x + 70 * Math.sin((Math.PI * i) / 20), y: from.y + ((to.y - from.y) * i) / 20 }));
    const made = traceStrokeIntoPatch(p, { id: 'stroke-1', points: pts }, TRAIL_NODES, TRAIL_EDGES);
    expect(made.length).toBeGreaterThan(0);
    for (const id of made) expect(id).toMatch(/^custom\d+$/);
    const g = effectiveTrailGraph(p, TRAIL_NODES, TRAIL_EDGES);
    const walk = reachableFrom(HOME_START, g.edges);
    for (const id of made) expect(walk.has(id), id).toBe(true);
  });
});

describe('editor pose ops (move, turn, resize a whole prop)', () => {
  it('normalizes turns and clamps sizes', () => {
    expect(normalizeRotation(375)).toBe(15);
    expect(normalizeRotation(-190)).toBe(170);
    expect(normalizeRotation(-0)).toBe(0);
    expect(clampScale(9)).toBe(2.5);
    expect(clampScale(0.1)).toBe(0.4);
    expect(propEdit({ x: 10.4, y: 20.6, rotation: 360, scale: 1 })).toEqual({ x: 10, y: 21 });
    expect(propEdit({ x: 1, y: 2, rotation: 90, scale: 1.18 })).toEqual({ x: 1, y: 2, rotation: 90, scale: 1.18 });
    expect(poseOf({ x: 1, y: 2 })).toEqual({ x: 1, y: 2, rotation: 0, scale: 1 });
    expect(samePose({ x: 1, y: 2, rotation: 0 }, { x: 1, y: 2 })).toBe(true);
    expect(samePose({ x: 1, y: 2, rotation: 90 }, { x: 1, y: 2 })).toBe(false);
  });

  it('places every part of a group about its drawn centre, and back again', () => {
    const centre = { x: 135, y: 535 };
    const plank = { x: 82, y: 535 };
    const pose = { x: 764, y: 565, rotation: 90, scale: 1.2 };
    const placed = placePart(plank, centre, pose);
    // 53 px left of the middle, turned a quarter clockwise and 1.2× bigger: 63.6 px above it.
    expect(placed.x).toBeCloseTo(764, 6);
    expect(placed.y).toBeCloseTo(565 - 63.6, 6);
    const back = unplacePart(placed, centre, pose);
    expect(back.x).toBeCloseTo(plank.x, 6);
    expect(back.y).toBeCloseTo(plank.y, 6);
    expect(rotateAbout({ x: 1, y: 0 }, { x: 0, y: 0 }, 90).y).toBeCloseTo(1, 9);
  });
});

describe('editor undo and redo', () => {
  it('steps back and forward through whole patches, screencaps left as they are', () => {
    const h = new DevMapHistory();
    let p = emptyDevMapPatch();
    expect(h.canUndo).toBe(false);
    h.record(p);
    p.signs.letters = { x: 1, y: 2 };
    h.record(p);
    p.props['chime-bridge'] = { x: 3, y: 4, rotation: 15 };
    p.snaps.push({ id: 'snap', label: 'x', centerX: 0, centerY: 0, tile: 'c0r0', dataUrl: 'data:', createdAt: '' });
    p = h.undo(p)!;
    expect(p.props).toEqual({});
    expect(p.signs.letters).toEqual({ x: 1, y: 2 });
    expect(p.snaps).toHaveLength(1);
    p = h.undo(p)!;
    expect(p.signs).toEqual({});
    expect(h.undo(p)).toBeNull();
    p = h.redo(p)!;
    expect(p.signs.letters).toEqual({ x: 1, y: 2 });
    p = h.redo(p)!;
    expect(p.props['chime-bridge']).toEqual({ x: 3, y: 4, rotation: 15 });
    expect(h.canRedo).toBe(false);
    // A new change after an undo drops the redo.
    p = h.undo(p)!;
    h.record(p);
    expect(h.canRedo).toBe(false);
  });
});
