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

  it('before it is found, the way from Letter Garden to Sled Hill goes round by the plaza', () => {
    const path = trailBetween('letters', 'sledHill');
    expect(path).toEqual(trailBetween('letters', 'sledHill', NO_HIDDEN));
    expect(path).toContain('southWestBend');
    expect(path).toContain('plazaSW');
    for (const n of SECRET) expect(path).not.toContain(n);
    // A closed secret junction cannot be walked to at all.
    expect(trailBetween('plaza', 'postsLow')).toEqual(['plaza']);
  });

  it('once found, the way winds up through the lantern posts, and it is shorter', () => {
    const before = trailBetween('letters', 'sledHill');
    const after = trailBetween('letters', 'sledHill', ALL_HIDDEN);
    expect(after).toEqual(['letters', 'southWestBend', 'postsLow', 'postsHigh', 'sledHill']);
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
    for (const a of nodes) {
      if (SECRET.includes(a)) continue;
      for (const b of nodes) {
        if (SECRET.includes(b)) continue;
        const before = trailBetween(a, b);
        const after = trailBetween(a, b, ALL_HIDDEN);
        if (after.some((n) => SECRET.includes(n))) expect(length(after), `${a}->${b}`).toBeLessThan(length(before));
        else expect(length(after), `${a}->${b}`).toBeCloseTo(length(before), 6);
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
