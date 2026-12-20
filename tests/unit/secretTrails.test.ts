import { describe, expect, it } from 'vitest';
import {
  ALL_HIDDEN,
  edgeKey,
  HIDDEN_EDGES,
  nearestNode,
  nearestTrailPoint,
  NO_HIDDEN,
  nodeOpen,
  restNode,
  TRAIL_EDGES,
  TRAIL_NODES,
  trailBetween,
  walkTo,
  type TrailNode,
} from '../../src/core/lantern/homeMap';
import { errandSpotsShown, LANTERN_SHORTCUT_ERRAND, openTrailEdges, TEA_PICNIC_ERRAND } from '../../src/core/lantern/errands';
import { MITTEN_DROP } from '../../src/core/lantern/stories';

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const length = (path: TrailNode[]) => path.slice(1).reduce((sum, n, i) => sum + dist(TRAIL_NODES[path[i]!], TRAIL_NODES[n]), 0);
const nodes = Object.keys(TRAIL_NODES) as TrailNode[];
const SECRET: TrailNode[] = ['postsLow', 'postsHigh'];

describe('the Winding Lantern-Post Shortcut (PANT-2652, plan §4.3)', () => {
  it('its edges are not on the open trails, join real junctions, and wind from the south-west bend to Sled Hill', () => {
    for (const [a, b] of HIDDEN_EDGES) {
      expect(TRAIL_EDGES.some(([x, y]) => edgeKey(x, y) === edgeKey(a, b)), `${a}-${b}`).toBe(false);
      expect(nodes).toContain(a);
      expect(nodes).toContain(b);
    }
    expect(HIDDEN_EDGES[0]![0]).toBe('southWestBend');
    expect(HIDDEN_EDGES.at(-1)![1]).toBe('sledHill');
    expect(edgeKey('postsLow', 'southWestBend')).toBe(edgeKey('southWestBend', 'postsLow'));
    // Clear of the Mitten Handoff drop by at least 60 px.
    for (const n of SECRET) expect(dist(TRAIL_NODES[n], MITTEN_DROP), n).toBeGreaterThanOrEqual(60);
  });

  it('before it is found, the way from Letter Garden to Sled Hill goes the long way round', () => {
    // Since the founder's 12-20 paths (his path squeezed between the Writing shelf and the shop is cut there)
    // that is along the south path past the shortcut's foot to the plaza and over the chime footbridge, not up through the posts.
    const path = trailBetween('letters', 'sledHill');
    expect(path).toEqual(trailBetween('letters', 'sledHill', NO_HIDDEN));
    expect(path).toContain('plazaSW');
    for (const n of SECRET) expect(path).not.toContain(n);
    // A closed secret junction cannot be walked to at all.
    expect(trailBetween('plaza', 'postsLow')).toEqual(['plaza']);
  });

  it('once found, the way winds up through the lantern posts, and it is shorter', () => {
    const before = trailBetween('letters', 'sledHill');
    const after = trailBetween('letters', 'sledHill', ALL_HIDDEN);
    // Since the founder's drawn paths (2026-12-19) the way from Letters follows the painted path to the bend.
    expect(after[0]).toBe('letters');
    expect(after.slice(-4)).toEqual(['southWestBend', 'postsLow', 'postsHigh', 'sledHill']);
    expect(length(after)).toBeLessThan(length(before));
    expect(walkTo(TRAIL_NODES.letters, 'sledHill', ALL_HIDDEN).at(-1)).toEqual(TRAIL_NODES.sledHill);
    expect(walkTo(TRAIL_NODES.letters, 'sledHill', ALL_HIDDEN)).toContainEqual(TRAIL_NODES.postsHigh);
  });

  it('opens a step at a time as the posts are lit', () => {
    const first = new Set([edgeKey('southWestBend', 'postsLow')]);
    expect(nodeOpen('postsLow', first)).toBe(true);
    expect(nodeOpen('postsHigh', first)).toBe(false);
    expect(trailBetween('southWestBend', 'postsLow', first)).toEqual(['southWestBend', 'postsLow']);
    expect(trailBetween('southWestBend', 'postsHigh', first)).toEqual(['southWestBend']);
    expect(trailBetween('letters', 'sledHill', first)).toEqual(trailBetween('letters', 'sledHill'));
  });

  it('a closed secret junction never comes from nearestNode, restNode or a landing', () => {
    for (const n of SECRET) {
      expect(nodeOpen(n)).toBe(false);
      expect(nearestNode(TRAIL_NODES[n])).not.toBe(n);
      expect(restNode(TRAIL_NODES[n])).not.toBe(n);
      expect(nearestNode(TRAIL_NODES[n], ALL_HIDDEN)).toBe(n);
      expect(restNode(TRAIL_NODES[n], ALL_HIDDEN)).toBe(n);
      // Released over a closed post, the guide lands on an open trail, not on the hidden path.
      expect(nearestTrailPoint(TRAIL_NODES[n])).not.toEqual(TRAIL_NODES[n]);
      expect(nearestTrailPoint(TRAIL_NODES[n], ALL_HIDDEN)).toEqual(TRAIL_NODES[n]);
    }
    for (const n of nodes) if (!SECRET.includes(n)) expect(nodeOpen(n), n).toBe(true);
  });

  it('finding it changes no way that does not get shorter through it', () => {
    // All-pairs lengths along the trails, with and without the shortcut (Floyd–Warshall: the walk
    // graph has ~150 points since the drawn paths, too many to walk every pair one by one).
    const ix = new Map(nodes.map((n, i) => [n, i]));
    const lengths = (edges: readonly (readonly [TrailNode, TrailNode])[]): Float64Array[] => {
      const d = nodes.map((_, i) => Float64Array.from(nodes, (__, j) => (i === j ? 0 : Infinity)));
      for (const [a, b] of edges) {
        const w = dist(TRAIL_NODES[a], TRAIL_NODES[b]);
        const [i, j] = [ix.get(a)!, ix.get(b)!];
        d[i]![j] = d[j]![i] = Math.min(d[i]![j]!, w);
      }
      for (let k = 0; k < nodes.length; k++) for (let i = 0; i < nodes.length; i++) for (let j = 0; j < nodes.length; j++) {
        const via = d[i]![k]! + d[k]![j]!;
        if (via < d[i]![j]!) d[i]![j] = via;
      }
      return d;
    };
    const before = lengths(TRAIL_EDGES);
    const after = lengths([...TRAIL_EDGES, ...HIDDEN_EDGES]);
    const secret = SECRET.map((n) => ix.get(n)!);
    for (const a of nodes) {
      if (SECRET.includes(a)) continue;
      for (const b of nodes) {
        if (SECRET.includes(b)) continue;
        const [i, j] = [ix.get(a)!, ix.get(b)!];
        const viaSecret = Math.min(...secret.map((k) => after[i]![k]! + after[k]![j]!));
        if (after[i]![j]! < before[i]![j]! - 1e-6) {
          // Shorter only through the posts, and that is the way the guide now takes.
          expect(viaSecret, `${a}->${b}`).toBeCloseTo(after[i]![j]!, 6);
          expect(trailBetween(a, b, ALL_HIDDEN).some((n) => SECRET.includes(n)), `${a}->${b}`).toBe(true);
        } else if (viaSecret < before[i]![j]! + 1e-6) {
          // A tie: the guide keeps the open way it walked before.
          const path = trailBetween(a, b, ALL_HIDDEN);
          expect(path.some((n) => SECRET.includes(n)), `${a}->${b} ties`).toBe(false);
          expect(length(path), `${a}->${b}`).toBeCloseTo(length(trailBetween(a, b)), 6);
        }
      }
    }
  });
});

describe('secret errands open the hidden trail (PANT-2652)', () => {
  it('opens one stretch per lantern post lit, and the whole path for good once finished', () => {
    expect(openTrailEdges(undefined).size).toBe(0);
    expect(openTrailEdges({}).size).toBe(0);
    expect([...openTrailEdges({ 'lantern-shortcut': { step: 1, done: false } })]).toEqual([edgeKey(...HIDDEN_EDGES[0])]);
    expect(openTrailEdges({ 'lantern-shortcut': { step: 2, done: false } }).size).toBe(2);
    expect(openTrailEdges({ 'lantern-shortcut': { step: 0, done: true } })).toEqual(ALL_HIDDEN);
    // A finished shortcut replayed from the start keeps its path open.
    const open = openTrailEdges({ 'lantern-shortcut': { step: 1, done: true } });
    expect(trailBetween('letters', 'sledHill', open)).toContain('postsHigh');
    // The tea picnic opens no path.
    expect(openTrailEdges({ 'tea-picnic': { step: 5, done: true } }).size).toBe(0);
  });

  it('shows each spot only once the steps before it are done', () => {
    expect(errandSpotsShown(TEA_PICNIC_ERRAND, 0).map((s) => s.id)).toEqual(['tuft-1']);
    expect(errandSpotsShown(TEA_PICNIC_ERRAND, 2).map((s) => s.id)).toEqual(['tuft-1', 'tuft-2', 'tuft-3', 'stump']);
    expect(errandSpotsShown(LANTERN_SHORTCUT_ERRAND, 3)).toHaveLength(3);
    expect(LANTERN_SHORTCUT_ERRAND.unlocksEdges).toBe(HIDDEN_EDGES);
  });
});
