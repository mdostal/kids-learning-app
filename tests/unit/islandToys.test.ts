import { describe, expect, it } from 'vitest';
import { critterSpots } from '../../src/core/activities/finds/everywhere';
import { SPOT_CRITTERS, spotCritterNode, toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { STAGE_SEATS } from '../../src/core/lantern/islandThings';
import { OLIVE_TREES } from '../../src/core/lantern/oliveTrees';
import { insideOutline } from '../../src/core/lantern/paintedGround';
import { STONE_CROSSINGS, StoneSteps } from '../../src/core/lantern/stoneNotes';
import { tileAt } from '../../src/core/lantern/worldMap';
import { pickAt, WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { WORLD_TREASURES } from '../../src/core/lantern/worldTreasures';
import { GAME_HEIGHT } from '../../src/core/layout';
import { WORLDS } from '../../src/core/worlds';

/* More to touch on the islands (ow-23). What needs a browser is in tests/e2e/island-toys.spec.ts. */

/** The guide's feet along these junctions, every `px` painting pixels. */
function walk(nodes: readonly TrailNode[], px = 3.3): Pt[] {
  const out: Pt[] = [];
  nodes.slice(1).forEach((id, i) => {
    const [a, b] = [TRAIL_NODES[nodes[i]!], TRAIL_NODES[id]];
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / px));
    for (let k = 0; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  });
  return out;
}
const notes = (steps: StoneSteps, path: readonly Pt[]): number[] => path.flatMap((p) => steps.step(p) ?? []).map((s) => s.note);
const CROSSINGS: [string, TrailNode, TrailNode][] = [['first', 'skipStones', 'islandOne'], ['second', 'islandHouses', 'islandTwo'], ['hamlet', 'islandWest', 'hamlet']];

describe('the stones over the sea sound under his feet (AC2)', () => {
  it.each(CROSSINGS)('%s: the notes rise one by one, whichever way he goes', (id, a, b) => {
    const there = notes(new StoneSteps(), walk(trailBetween(a, b)));
    expect(there.length, 'notes').toBeGreaterThanOrEqual(5);
    expect(there.length, 'notes').toBeLessThanOrEqual(8);
    expect(there).toEqual(there.map((_, i) => i));
    expect(notes(new StoneSteps(), walk(trailBetween(b, a)))).toEqual(there);
    expect(STONE_CROSSINGS.some((c) => c.id === id)).toBe(true);
  });

  it('the notes come no faster than four a second at his walking pace, and never two at once', () => {
    for (const [, a, b] of CROSSINGS) {
      const steps = new StoneSteps();
      const path = walk(trailBetween(a, b), 1);
      const at = path.flatMap((p, i) => (steps.step(p) ? [i] : []));
      // He goes 198 painting px a second.
      for (let i = 1; i < at.length; i++) expect((at[i]! - at[i - 1]!) / 198, `${a} to ${b}`).toBeGreaterThanOrEqual(0.24);
    }
  });

  it('standing still says nothing more; turning back goes down again; a start in the middle rises both ways', () => {
    const path = walk(trailBetween('skipStones', 'islandOne'));
    const half = path.slice(0, Math.floor(path.length * 0.6));
    const steps = new StoneSteps();
    const up = notes(steps, half);
    expect(notes(steps, Array.from({ length: 50 }, () => half.at(-1)!))).toEqual([]);
    const top = up.at(-1)!;
    expect(notes(steps, [...half].reverse())).toEqual(Array.from({ length: top }, (_, i) => top - 1 - i));
    for (const way of [path.slice(half.length), [...half].reverse()]) {
      const from = notes(new StoneSteps(), way);
      expect(from.length).toBeGreaterThan(1);
      expect(from).toEqual(from.map((_, i) => i));
    }
  });

  it('nothing sounds anywhere else on the trails, nor while his feet are off the ground', () => {
    const over = new Set(CROSSINGS.flatMap(([, a, b]) => { const w = trailBetween(a, b); return w.slice(1).map((id, i) => [w[i]!, id].sort().join()); }));
    for (const [a, b] of TRAIL_EDGES) if (!over.has([a, b].sort().join())) expect(notes(new StoneSteps(), walk([a, b])), `${a} to ${b}`).toEqual([]);
    const steps = new StoneSteps();
    expect(steps.step(null)).toBeNull();
  });
});

describe('the seats of the round stage (AC1)', () => {
  const rows = [...new Set(STAGE_SEATS.parts.map((p) => p.note!))];

  it('each row has its own note, higher the further up it is', () => {
    expect(STAGE_SEATS.tap).toBe('note');
    expect(WORLD_THINGS).toContain(STAGE_SEATS);
    expect(rows).toHaveLength(4);
    /** The rows by how far up they are behind the middle of the floor. */
    const middle = rows.map((note) => ({ note, y: STAGE_SEATS.parts.find((p) => p.note === note && p.id.endsWith('-middle'))!.at.y }));
    expect(middle.sort((a, b) => b.y - a.y).map((r) => r.note)).toEqual([...rows].sort((a, b) => a - b));
  });

  it('a press anywhere on a row plays that row: each part lies on its own painted seats, and they light up', () => {
    for (const part of STAGE_SEATS.parts) {
      expect(part.pane!.length, part.id).toBeGreaterThanOrEqual(4);
      expect(insideOutline(part.at, part.pane!), part.id).toBe(true);
      expect(insideOutline(part.at, STAGE_SEATS.outline!), part.id).toBe(true);
      expect(pickAt(STAGE_SEATS, part.at, new Set())!.note).toBe(part.note);
      // Under the top bar from the junction it is seen from.
      expect(GAME_HEIGHT / 2 + toScreen(part.at).y - toScreen(TRAIL_NODES[STAGE_SEATS.node]).y, part.id).toBeGreaterThan(118 + 20);
    }
  });
});

describe('the olive trees (AC1)', () => {
  it('stand on both islands, in the hamlet and by the pier, and let olives fall', () => {
    for (const t of OLIVE_TREES) {
      expect(t.tap, t.id).toBe('shake');
      expect(t.drops, t.id).toBe('olives');
      expect(WORLD_THINGS).toContain(t);
      for (const part of t.parts) expect(insideOutline(part.at, part.outline!), t.id).toBe(true);
    }
    const tiles = new Set(OLIVE_TREES.map((t) => `${tileAt(t.area).col},${tileAt(t.area).row}`));
    for (const tile of ['4,1', '6,0', '6,-1', '5,-1']) expect(tiles, tile).toContain(tile);
  });
});

describe('finds on the islands (AC3)', () => {
  const ISLANDS = { first: [6, 0], second: [6, -1] } as const;
  const on = (p: Pt, [col, row]: readonly [number, number]): boolean => tileAt(p).col === col && tileAt(p).row === row;

  it.each(Object.entries(ISLANDS))('the %s island has a treasure and a shy critter, each in view of a junction there', (_, tile) => {
    const gold = WORLD_TREASURES.filter((t) => on(t.at, tile));
    const shy = SPOT_CRITTERS.filter((c) => on(c.at, tile));
    expect(gold).toHaveLength(1);
    expect(shy).toHaveLength(1);
    expect(on(TRAIL_NODES[spotCritterNode(shy[0]!)], tile)).toBe(true);
  });

  it('the critters are ones the game already counts, so the parade has as many as before', () => {
    expect(critterSpots(WORLDS)).toHaveLength(27);
  });

  it('there is a treasure by the hamlet too, and as many coins as rings and stars', () => {
    expect(WORLD_TREASURES.filter((t) => on(t.at, [5, -1]))).toHaveLength(1);
    const by = (kind: string): number => WORLD_TREASURES.filter((t) => t.kind === kind).length;
    expect([by('coin'), by('ring'), by('star')]).toEqual([7, 7, 7]);
  });
});
