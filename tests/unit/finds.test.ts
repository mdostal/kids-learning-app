import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { CollectGame, type CollectSetup } from '../../src/core/activities/finds/collect';
import { dailyRng, FIELD_START, FIND_SPOTS, FINDS_FIELD, FIXED_CHILD_ID, localDateKey, MIN_FIND_GAP, pickSpots, spawnSeed } from '../../src/core/activities/finds/daily';
import {
  CORN_LEVELS,
  cornForEach,
  DREIDEL_LETTERS,
  dreidelLetters,
  GELT_LEVELS,
  geltHunt,
  HARVEST_WALK_LEVELS,
  harvestWalk,
  LETTER_LEVELS,
  ORNAMENT_LEVELS,
  ornamentHunt,
  startLevel,
  WREATH_LEVELS,
  wreathWalk,
} from '../../src/core/activities/finds/holiday';
import { HUNT_LEVELS, huntSetup, SHELL_LEVELS, shellSetup, TIDE_LEVELS, tideSetup } from '../../src/core/activities/finds/shore';
import { FIREFLY_LEVELS, fireflySetup, LEAF_LEVELS, leafSetup } from '../../src/core/activities/finds/woods';
import {
  LETTER_LEAF_LEVELS,
  letterLeafSetup,
  RHYME_LEVELS,
  rhymeSetup,
  SEASON_SORT_LEVELS,
  seasonSetup,
  SHAPE_WALK_LEVELS,
  shapeWalkSetup,
  SOUND_HUNT_LEVELS,
  soundHuntSetup,
} from '../../src/core/activities/finds/walks';
import { CRITTER_SHELF, DAILY_SHELF, FIND_IDS, SHELF, shelfItem } from '../../src/core/finds';
import { WORLDS } from '../../src/core/worlds';

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const spotsOf = (g: CollectGame<string>) => g.finds.map((f) => `${f.at.x},${f.at.y}`).join(' ');

describe('daily spawns', () => {
  it('the day is the local calendar day', () => {
    expect(localDateKey(new Date(2026, 11, 10, 23, 59))).toBe('2026-12-10');
    expect(localDateKey(new Date(2026, 0, 2, 0, 1))).toBe('2026-01-02');
  });

  it('the seed is the same for the same day, child and activity, and changes with each', () => {
    const s = spawnSeed('2026-12-10', FIXED_CHILD_ID, 'christmas/ornament-hunt');
    expect(spawnSeed('2026-12-10', FIXED_CHILD_ID, 'christmas/ornament-hunt')).toBe(s);
    expect(spawnSeed('2026-12-11', FIXED_CHILD_ID, 'christmas/ornament-hunt')).not.toBe(s);
    expect(spawnSeed('2026-12-10', 'child-2', 'christmas/ornament-hunt')).not.toBe(s);
    expect(spawnSeed('2026-12-10', FIXED_CHILD_ID, 'christmas/wreath-walk')).not.toBe(s);
  });

  it('same day, same places; another day, other places', () => {
    const day = (d: number) => new CollectGame('easy', ornamentHunt(0, seededRng(1)), dailyRng('christmas/ornament-hunt', new Date(2026, 11, d, 9)));
    expect(spotsOf(day(10))).toBe(spotsOf(new CollectGame('easy', ornamentHunt(0, seededRng(1)), dailyRng('christmas/ornament-hunt', new Date(2026, 11, 10, 18)))));
    const week = new Set([10, 11, 12, 13, 14, 15, 16].map((d) => spotsOf(day(d))));
    expect(week.size).toBeGreaterThan(5);
  });

  it('find spots are inside the field, far enough apart to tap, and clear of where Nubbin starts', () => {
    for (const p of FIND_SPOTS) {
      expect(p.x - 50).toBeGreaterThanOrEqual(FINDS_FIELD.left);
      expect(p.x + 50).toBeLessThanOrEqual(FINDS_FIELD.right);
      expect(p.y - 60).toBeGreaterThanOrEqual(FINDS_FIELD.top);
      expect(p.y + 60).toBeLessThanOrEqual(FINDS_FIELD.bottom);
      expect(dist(p, FIELD_START)).toBeGreaterThan(MIN_FIND_GAP);
      for (const q of FIND_SPOTS) if (p !== q) expect(dist(p, q)).toBeGreaterThanOrEqual(MIN_FIND_GAP);
    }
  });

  it('picks distinct spots, and refuses more items than spots', () => {
    const picked = pickSpots(seededRng(3), 12);
    expect(new Set(picked.map((p) => `${p.x},${p.y}`)).size).toBe(12);
    expect(() => pickSpots(seededRng(3), FIND_SPOTS.length + 1)).toThrow();
  });
});

describe('CollectGame: in turn', () => {
  const setup: CollectSetup<'red' | 'blue'> = {
    style: 'in-turn',
    bins: [
      { kind: 'red', need: 2 },
      { kind: 'blue', need: 1 },
    ],
    finds: [{ kind: 'red' }, { kind: 'red' }, { kind: 'red' }, { kind: 'blue' }],
  };
  const game = () => new CollectGame('easy', setup, seededRng(5));

  it('right items go in the current bin, a full bin ends the round, the last bin the activity (once)', () => {
    const g = game();
    expect(g.collect(0)).toMatchObject({ verdict: 'right', roundDone: false, done: false });
    expect(g.collect(1)).toMatchObject({ verdict: 'right', roundDone: true, done: false });
    expect(g.bin?.kind).toBe('blue');
    expect(g.collect(3)).toMatchObject({ verdict: 'right', roundDone: true, done: true });
    expect(g.star).toBe(true);
    expect(g.points).toBe(3);
    expect(g.collect(2).verdict).toBe('ignored');
  });

  it('a wrong item stays in the field: a hint twice, then "show me" on the third; no points lost', () => {
    const g = game();
    expect(g.collect(3)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(3)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(3)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.isTaken(3)).toBe(false);
    expect(g.points).toBe(0);
    expect(g.next()).toEqual({ find: g.finds[0] });
  });

  it('a full bin takes no more: the spare of that color is wrong now', () => {
    const g = game();
    g.collect(0);
    g.collect(1);
    expect(g.collect(2).verdict).toBe('wrong');
    expect(g.left.map((f) => f.id)).toEqual([2, 3]);
  });

  it('a taken item can not be taken twice, and an item worth two counts two', () => {
    const g = new CollectGame('hard', { style: 'in-turn', bins: [{ kind: 'cone', need: 4 }], finds: [{ kind: 'cone', value: 2 }, { kind: 'cone', value: 2 }] }, seededRng(1));
    expect(g.collect(0).roundDone).toBe(false);
    expect(g.collect(0).verdict).toBe('ignored');
    expect(g.bin?.got).toBe(2);
    expect(g.collect(1).done).toBe(true);
  });

  it('refuses a setup that can not fill its bins', () => {
    expect(() => new CollectGame('easy', { style: 'in-turn', bins: [{ kind: 'a', need: 3 }], finds: [{ kind: 'a' }] }, seededRng(1))).toThrow();
  });
});

describe('CollectGame: sort', () => {
  const setup: CollectSetup<'fruit' | 'vegetable'> = {
    style: 'sort',
    bins: [
      { kind: 'fruit', need: 1 },
      { kind: 'vegetable', need: 1 },
    ],
    finds: [{ kind: 'fruit' }, { kind: 'vegetable' }],
  };

  it('pick up, then the right basket keeps it; the wrong basket gets a hint (twice, then the glow) and Nubbin keeps holding it', () => {
    const g = new CollectGame('hard', setup, seededRng(2));
    expect(g.drop(0).verdict).toBe('ignored');
    expect(g.pick(1)).toBe(true);
    expect(g.next()).toEqual({ bin: 1 });
    expect(g.drop(0)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.drop(0)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.drop(0)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.held?.id).toBe(1);
    expect(g.drop(1)).toMatchObject({ verdict: 'right', roundDone: true, done: false });
    expect(g.pick(1)).toBe(false);
    expect(g.pick(0)).toBe(true);
    expect(g.drop(0)).toMatchObject({ verdict: 'right', done: true });
    expect(g.points).toBe(2);
    expect(g.pick(0)).toBe(false);
  });

  it('picking another item puts the held one back', () => {
    const g = new CollectGame('hard', setup, seededRng(2));
    g.pick(0);
    g.pick(1);
    expect(g.held?.id).toBe(1);
    expect(g.left.map((f) => f.id)).toEqual([0]);
  });

  it('in-turn and sort moves do not mix', () => {
    const g = new CollectGame('hard', setup, seededRng(2));
    expect(g.collect(0).verdict).toBe('ignored');
    const t = new CollectGame('easy', { ...setup, style: 'in-turn' }, seededRng(2));
    expect(t.pick(0)).toBe(false);
  });
});

/** Play a game to the end by always doing what "show me" points at. */
function playThrough<K extends string>(g: CollectGame<K>): number {
  let moves = 0;
  for (; moves < 100 && !g.done; moves++) {
    const n = g.next();
    if (!n) throw new Error('stuck');
    if ('bin' in n) g.drop(n.bin);
    else if (g.style === 'sort') g.pick(n.find.id);
    else g.collect(n.find.id);
  }
  return moves;
}

describe('holiday finds: levels', () => {
  it('Easy starts at the first level, Hard at the last', () => {
    expect(startLevel('easy', 3)).toBe(0);
    expect(startLevel('hard', 3)).toBe(2);
  });

  const games: [string, number, (level: number, seed: number) => CollectSetup<string>][] = [
    ['ornament hunt', ORNAMENT_LEVELS.length, (l, s) => ornamentHunt(l, seededRng(s))],
    ['wreath walk', WREATH_LEVELS.length, (l) => wreathWalk(l)],
    ['gelt hunt', GELT_LEVELS.length, (l) => geltHunt(l)],
    ['dreidel letters', LETTER_LEVELS.length, (l, s) => dreidelLetters(l, seededRng(s))],
    ['harvest walk', HARVEST_WALK_LEVELS.length, (l) => harvestWalk(l)],
    ['corn for each', CORN_LEVELS.length, (l, s) => cornForEach(l, seededRng(s))],
  ];

  it.each(games)('%s: every level fits the field and can be played to its star', (_name, levels, make) => {
    for (let l = 0; l < levels; l++)
      for (let seed = 1; seed <= 20; seed++) {
        const setup = make(l, seed);
        expect(setup.finds.length).toBeLessThanOrEqual(FIND_SPOTS.length);
        const g = new CollectGame('easy', setup, seededRng(seed));
        playThrough(g);
        expect(g.done).toBe(true);
        expect(g.hints.tries).toBe(0);
      }
  });

  it('ornament hunt: L1 one color with others to skip; L2 two baskets; L3 counted, with a spare of each color', () => {
    const l1 = ornamentHunt(0, seededRng(4));
    expect(l1.bins).toHaveLength(1);
    expect(l1.finds.filter((f) => f.kind === l1.bins[0].kind)).toHaveLength(5);
    expect(l1.finds.some((f) => f.kind !== l1.bins[0].kind)).toBe(true);
    expect(ornamentHunt(1, seededRng(4)).finds).toHaveLength(10);
    const l3 = ornamentHunt(2, seededRng(4));
    expect(l3.bins.map((b) => b.need)).toEqual([3, 4]);
    expect(l3.finds).toHaveLength(10);
    for (const b of l3.bins) expect(l3.finds.filter((f) => f.kind === b.kind)).toHaveLength(b.need + 1);
    expect(new Set([1, 2, 3, 4, 5, 6].map((s) => ornamentHunt(0, seededRng(s)).bins[0].kind)).size).toBeGreaterThan(1);
  });

  it('wreath walk: 4 pinecones; then 6 and 3 holly; then 10 in twos', () => {
    expect(wreathWalk(0).bins).toEqual([{ kind: 'pinecone', need: 4 }]);
    expect(wreathWalk(1).bins).toEqual([
      { kind: 'pinecone', need: 6 },
      { kind: 'holly', need: 3 },
    ]);
    const l3 = wreathWalk(2);
    expect(l3.finds.every((f) => f.value === 2)).toBe(true);
    expect(l3.finds).toHaveLength(5);
  });

  it('gelt hunt: 5, 8 and 12 coins, some peeking out from L2, and a dreidel that is not gelt', () => {
    expect([0, 1, 2].map((l) => geltHunt(l).bins[0].need)).toEqual([5, 8, 12]);
    expect(geltHunt(0).finds.some((f) => f.peek)).toBe(false);
    expect(geltHunt(1).finds.filter((f) => f.peek).length).toBe(3);
    const g = new CollectGame('easy', geltHunt(0), seededRng(1));
    expect(g.collect(g.finds.findIndex((f) => f.kind === 'dreidel')).verdict).toBe('wrong');
  });

  it('dreidel letters: all four letters, any order at L1 and L2, the game order at L3', () => {
    expect(dreidelLetters(0, seededRng(1)).finds.map((f) => f.kind).sort()).toEqual([...DREIDEL_LETTERS].sort());
    expect(new Set([1, 2, 3, 4, 5, 6].map((s) => dreidelLetters(1, seededRng(s)).bins.map((b) => b.kind).join())).size).toBeGreaterThan(1);
    expect(dreidelLetters(2, seededRng(9)).bins.map((b) => b.kind)).toEqual(['nun', 'gimel', 'hei', 'shin']);
    expect(LETTER_LEVELS.map((l) => l.show)).toEqual([true, false, false]);
  });

  it('harvest walk: one basket in turn, then two and three baskets to sort into', () => {
    expect(harvestWalk(0)).toMatchObject({ style: 'in-turn', bins: [{ kind: 'fruit', need: 5 }] });
    expect(harvestWalk(1).style).toBe('sort');
    expect(harvestWalk(2).bins.map((b) => b.kind)).toEqual(['fruit', 'vegetable', 'grain']);
    expect(new Set(harvestWalk(1).finds.filter((f) => f.kind === 'fruit').map((f) => f.look)).size).toBe(2);
  });

  it('corn for each: 2 to 3 children, then 4 to 6, then the picture hides; one ear each, with spares to skip', () => {
    const counts = (l: number) => new Set(Array.from({ length: 40 }, (_, s) => cornForEach(l, seededRng(s)).children));
    expect([...counts(0)].sort()).toEqual([2, 3]);
    expect([...counts(1)].sort()).toEqual([4, 5, 6]);
    const c = cornForEach(2, seededRng(3));
    expect(c.hide).toBe(true);
    expect(c.bins[0].need).toBe(c.children);
    expect(c.finds.filter((f) => f.kind === 'corn').length).toBeGreaterThan(c.children);
  });
});

describe('the "My finds" shelf', () => {
  const games: [string, number, (level: number, seed: number) => CollectSetup<string>][] = [
    ['ornament-hunt', ORNAMENT_LEVELS.length, (l, s) => ornamentHunt(l, seededRng(s))],
    ['wreath-walk', WREATH_LEVELS.length, (l) => wreathWalk(l)],
    ['gelt-hunt', GELT_LEVELS.length, (l) => geltHunt(l)],
    ['dreidel-letters', LETTER_LEVELS.length, (l, s) => dreidelLetters(l, seededRng(s))],
    ['harvest-walk', HARVEST_WALK_LEVELS.length, (l) => harvestWalk(l)],
    ['corn-for-each', CORN_LEVELS.length, (l, s) => cornForEach(l, seededRng(s))],
    ['firefly-numbers', FIREFLY_LEVELS.length, (l) => fireflySetup(l)],
    ['leaf-sort', LEAF_LEVELS.length, (l, s) => leafSetup(l, seededRng(s))],
    ['shell-sort', SHELL_LEVELS.length, (l) => shellSetup(l)],
    ['tide-pool-count', TIDE_LEVELS.length, (l, s) => tideSetup(l, seededRng(s))],
    ['color-hunt', HUNT_LEVELS.length, (l, s) => huntSetup(l, seededRng(s))],
    ['letter-leaves', LETTER_LEAF_LEVELS.length, (l, s) => letterLeafSetup(l, seededRng(s))],
    ['shape-walk', SHAPE_WALK_LEVELS.length, (l, s) => shapeWalkSetup(l, seededRng(s))],
    ['rhyme-basket', RHYME_LEVELS.length, (l, s) => rhymeSetup(l, seededRng(s))],
    ['first-sound-hunt', SOUND_HUNT_LEVELS.length, (l, s) => soundHuntSetup(l, seededRng(s))],
    ['season-sort', SEASON_SORT_LEVELS.length, (l, s) => seasonSetup(l, seededRng(s))],
  ];

  // Color hunt's two-bucket level once laid out two toys with no bucket. Picked up, there was nowhere to
  // point, and the screen stopped for good (found 2026-12-25).
  it('in a sorting level every thing on the field has a basket to go in', () => {
    for (const [activity, levels, make] of games)
      for (let l = 0; l < levels; l++)
        for (let seed = 1; seed <= 20; seed++) {
          const setup = make(l, seed);
          if (setup.style !== 'sort') continue;
          const wanted = new Set(setup.bins.map((b) => b.kind));
          for (const f of setup.finds) expect(wanted.has(f.kind), `${activity} level ${l + 1}: a ${String(f.kind)} with no basket`).toBe(true);
        }
  });

  it('has one shelf per holiday world, and each item once', () => {
    for (const row of SHELF) expect(WORLDS.map((w) => w.id)).toContain(row.worldId);
    expect(new Set(FIND_IDS).size).toBe(FIND_IDS.length);
  });

  it('everything a hunt puts in a basket has a place on the shelf, and every place can be filled', () => {
    const reached = new Set<string>();
    for (const [activity, levels, make] of games)
      for (let l = 0; l < levels; l++)
        for (let seed = 1; seed <= 20; seed++) {
          const setup = make(l, seed);
          const wanted = new Set(setup.bins.map((b) => b.kind));
          for (const f of setup.finds) {
            if (!wanted.has(f.kind)) continue;
            const id = shelfItem(activity, f.kind, f.look ?? 0);
            if (id === null) continue;
            expect(FIND_IDS, `${activity} ${f.kind}`).toContain(id);
            reached.add(id);
          }
        }
    // The scavenger list and the treasure map aren't collect games: each keeps one thing when it is found or dug.
    for (const activity of ['scavenger-list', 'treasure-map']) {
      const id = shelfItem(activity, 'found');
      expect(FIND_IDS, activity).toContain(id);
      reached.add(id as string);
    }
    // The hub's daily finds and the critters are found outside an activity (findsEverywhere.test).
    const away = new Set([...DAILY_SHELF, ...CRITTER_SHELF]);
    expect([...reached].sort()).toEqual(FIND_IDS.filter((id) => !away.has(id)).sort());
  });

  it('a dreidel is not gelt, and fruit is not corn', () => {
    expect(shelfItem('gelt-hunt', 'dreidel')).toBeNull();
    expect(shelfItem('corn-for-each', 'fruit')).toBeNull();
    expect(shelfItem('harvest-walk', 'fruit', 1)).toBe('banana');
  });
});
