import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { seededRng } from '../../src/core/activities/rules';
import { CollectGame, type CollectSetup } from '../../src/core/activities/finds/collect';
import { FIND_SPOTS, MIN_FIND_GAP, FINDS_FIELD } from '../../src/core/activities/finds/daily';
import {
  CONTINUOUS_SOUNDS,
  LANDMARK_SPOTS,
  MOUND_SIZE,
  LANDMARKS,
  LETTER_LEAF_LEVELS,
  letterLeafSetup,
  PLACE_THINGS,
  RHYME_LEVELS,
  RHYME_WORDS,
  rhymeOf,
  rhymeSetup,
  ScavengerHunt,
  SCAVENGER_LEVELS,
  SEASON_SORT_LEVELS,
  SEASON_THINGS,
  SEASONS,
  seasonSetup,
  SHAPE_WALK_LEVELS,
  SHAPE_THINGS,
  shapeWalkSetup,
  SOUND_HUNT_LEVELS,
  SOUND_WORDS,
  soundHuntSetup,
  soundsClash,
  STOP_SOUNDS,
  TREASURE_LEVELS,
  TreasureHunt,
  yearFrom,
} from '../../src/core/activities/finds/walks';
import { CVC_WORDS, FOUR_WORDS } from '../../src/core/activities/letters/words';
import lines from '../../content/lines/words.json';

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const wordLines = new Set(Object.keys(lines.lines));

function playThrough<K extends string>(g: CollectGame<K>): void {
  for (let moves = 0; moves < 100 && !g.done; moves++) {
    const n = g.next();
    if (!n) throw new Error('stuck');
    if ('bin' in n) g.drop(n.bin);
    else if (g.style === 'sort') g.pick(n.find.id);
    else g.collect(n.find.id);
  }
}

const collectGames: [string, number, (level: number, seed: number) => CollectSetup<string>][] = [
  ['letter leaves', LETTER_LEAF_LEVELS.length, (l, s) => letterLeafSetup(l, seededRng(s))],
  ['shape walk', SHAPE_WALK_LEVELS.length, (l, s) => shapeWalkSetup(l, seededRng(s))],
  ['rhyme basket', RHYME_LEVELS.length, (l, s) => rhymeSetup(l, seededRng(s))],
  ['sound hunt', SOUND_HUNT_LEVELS.length, (l, s) => soundHuntSetup(l, seededRng(s))],
  ['four seasons', SEASON_SORT_LEVELS.length, (l, s) => seasonSetup(l, seededRng(s))],
];

describe('learning walks: the collect games', () => {
  it.each(collectGames)('%s: every level fits the field and plays to its star, with one point a find and no hints', (_n, levels, make) => {
    for (let l = 0; l < levels; l++)
      for (const seed of SEEDS) {
        const setup = make(l, seed);
        expect(setup.finds.length).toBeLessThanOrEqual(FIND_SPOTS.length);
        const g = new CollectGame('easy', setup, seededRng(seed));
        playThrough(g);
        expect(g.done).toBe(true);
        expect(g.star).toBe(true);
        expect(g.hints.tries).toBe(0);
        expect(g.points).toBe(setup.bins.length === 0 ? 0 : g.finds.filter((f) => g.isTaken(f.id)).length);
      }
  });

  it.each(collectGames)('%s: the same seed gives the same round, and seeds vary it', (_n, levels, make) => {
    for (let l = 0; l < levels; l++) {
      expect(JSON.stringify(make(l, 7))).toBe(JSON.stringify(make(l, 7)));
      expect(new Set(SEEDS.map((s) => JSON.stringify(make(l, s)))).size).toBeGreaterThan(1);
    }
  });

  it.each(collectGames)('%s: sort levels never lay out things that belong in no basket', (_n, levels, make) => {
    for (let l = 0; l < levels; l++)
      for (const seed of SEEDS) {
        const setup = make(l, seed);
        if (setup.style !== 'sort') continue;
        const kinds = new Set(setup.bins.map((b) => b.kind));
        for (const f of setup.finds) expect(kinds.has(f.kind)).toBe(true);
      }
  });
});

describe('CO-09 letter leaves', () => {
  it('L1 has only the word\'s letters; L2 two extras; L3 a 4-letter word with no picture until the end', () => {
    for (const seed of SEEDS) {
      const l1 = letterLeafSetup(0, seededRng(seed));
      expect(CVC_WORDS.map((w) => w.word)).toContain(l1.word.word);
      expect(l1.bins.map((b) => b.kind).join('')).toBe(l1.word.word);
      expect(l1.finds.map((f) => f.kind).join('')).toBe(l1.word.word);
      expect(l1.picture).toBe(true);
      const l2 = letterLeafSetup(1, seededRng(seed));
      expect(l2.finds).toHaveLength(5);
      const extras = l2.finds.slice(3).map((f) => f.kind);
      for (const x of extras) expect(l2.word.word).not.toContain(x);
      const l3 = letterLeafSetup(2, seededRng(seed));
      expect(FOUR_WORDS.map((w) => w.word)).toContain(l3.word.word);
      expect(l3.bins).toHaveLength(4);
      expect(l3.finds).toHaveLength(6);
      expect(l3.picture).toBe(false);
    }
  });

  it('letters go in order: the next letter is right, any other letter is wrong (hint twice, then glow on the third), and right never repeats', () => {
    const setup = letterLeafSetup(1, seededRng(3));
    const g = new CollectGame('easy', setup, seededRng(3));
    const word = setup.word.word;
    const extra = g.finds.find((f) => !word.includes(f.kind))!;
    expect(g.collect(extra.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(extra.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(extra.id)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.points).toBe(0);
    // A later letter of the word is wrong too, until its turn.
    const later = g.finds.find((f) => f.kind === word[2] && f.kind !== word[0])!;
    if (later) expect(g.collect(later.id).verdict).toBe('wrong');
    const first = g.finds.find((f) => f.kind === word[0])!;
    expect(g.collect(first.id)).toMatchObject({ verdict: 'right', roundDone: true, done: false });
    expect(g.collect(first.id).verdict).toBe('ignored');
    expect(g.hints.tries).toBe(0);
    playThrough(g);
    expect(g.done).toBe(true);
    expect(g.points).toBe(word.length);
  });
});

describe('CO-14 shape walk', () => {
  it('L1 circle or square, L2 triangle or rectangle, each with others to skip; L3 two shapes into two baskets', () => {
    for (const seed of SEEDS) {
      const l1 = shapeWalkSetup(0, seededRng(seed));
      expect(['circle', 'square']).toContain(l1.bins[0].kind);
      expect(l1).toMatchObject({ style: 'in-turn' });
      expect(l1.finds.filter((f) => f.kind !== l1.bins[0].kind)).toHaveLength(3);
      const l2 = shapeWalkSetup(1, seededRng(seed));
      expect(['triangle', 'rectangle']).toContain(l2.bins[0].kind);
      const l3 = shapeWalkSetup(2, seededRng(seed));
      expect(l3.style).toBe('sort');
      expect(new Set(l3.bins.map((b) => b.kind)).size).toBe(2);
      for (const f of [...l1.finds, ...l3.finds]) expect(SHAPE_THINGS[f.kind][f.look ?? 0]).toBeDefined();
    }
  });

  it('a thing of another shape is wrong, the wanted shape is right, and the walk ends with the third', () => {
    const setup = shapeWalkSetup(0, seededRng(5));
    const g = new CollectGame('easy', setup, seededRng(5));
    const want = setup.bins[0].kind;
    const other = g.finds.find((f) => f.kind !== want)!;
    expect(g.collect(other.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    const mine = g.finds.filter((f) => f.kind === want);
    expect(g.collect(mine[0].id)).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.collect(mine[1].id).done).toBe(false);
    expect(g.collect(mine[2].id)).toMatchObject({ verdict: 'right', roundDone: true, done: true });
    expect(g.points).toBe(3);
  });
});

describe('CO-15 rhyme basket', () => {
  it('every picture has a spoken word, and the families really rhyme', () => {
    for (const w of RHYME_WORDS) expect(wordLines.has(w.word), w.word).toBe(true);
    for (const w of RHYME_WORDS) {
      const r = rhymeOf(w.word);
      if (r !== 'other') expect(w.word.endsWith(r)).toBe(true);
      else expect(w.word.endsWith('og') || w.word.endsWith('at')).toBe(false);
    }
  });

  it('L1 two rhymes among four; L2 three among six; L3 two baskets with different rhymes', () => {
    for (const seed of SEEDS) {
      const l1 = rhymeSetup(0, seededRng(seed));
      expect(l1.finds).toHaveLength(4);
      expect(l1.finds.filter((f) => f.kind === l1.bins[0].kind)).toHaveLength(2);
      const l2 = rhymeSetup(1, seededRng(seed));
      expect(l2.bins).toEqual([{ kind: 'og', need: 3 }]);
      expect(l2.finds).toHaveLength(6);
      expect(l2.finds.filter((f) => f.kind === 'og')).toHaveLength(3);
      const l3 = rhymeSetup(2, seededRng(seed));
      expect(l3.bins.map((b) => b.kind).sort()).toEqual(['at', 'og']);
      // The basket's own word never lies on the sand.
      for (const s of [l1, l2, l3]) for (const f of s.finds) expect(s.basketWords).not.toContain(RHYME_WORDS[f.look ?? 0].word);
    }
  });

  it('a word that doesn\'t rhyme is wrong; one that does is right', () => {
    const setup = rhymeSetup(0, seededRng(2));
    const g = new CollectGame('easy', setup, seededRng(2));
    expect(g.collect(g.finds.find((f) => f.kind === 'other')!.id).verdict).toBe('wrong');
    expect(g.collect(g.finds.find((f) => f.kind !== 'other')!.id).verdict).toBe('right');
  });
});

describe('CO-16 sound hunt', () => {
  it('every picture has a spoken word and starts with its sound', () => {
    for (const w of SOUND_WORDS) {
      expect(wordLines.has(w.word), w.word).toBe(true);
      expect(w.word[0]).toBe(w.sound);
    }
  });

  it('L1 a sound you can hold, L2 a stop sound, never alongside a sound it could be mixed up with; L3 two sounds into two baskets', () => {
    for (const seed of SEEDS) {
      const l1 = soundHuntSetup(0, seededRng(seed));
      expect(CONTINUOUS_SOUNDS as readonly string[]).toContain(l1.bins[0].kind);
      const l2 = soundHuntSetup(1, seededRng(seed));
      expect(STOP_SOUNDS as readonly string[]).toContain(l2.bins[0].kind);
      for (const s of [l1, l2]) {
        const want = s.bins[0].kind;
        expect(s.finds.filter((f) => f.kind === want)).toHaveLength(3);
        for (const f of s.finds) if (f.kind !== want) expect(soundsClash(want, f.kind)).toBe(false);
      }
      const l3 = soundHuntSetup(2, seededRng(seed));
      expect(l3.style).toBe('sort');
      expect(soundsClash(l3.bins[0].kind, l3.bins[1].kind)).toBe(false);
    }
  });

  it('b and p clash, m and s don\'t', () => {
    expect(soundsClash('b', 'p')).toBe(true);
    expect(soundsClash('m', 'n')).toBe(true);
    expect(soundsClash('m', 's')).toBe(false);
  });
});

describe('CO-19 four seasons', () => {
  it('L1 winter and summer, L2 all four trees, L3 one thing a season around the year', () => {
    expect(seasonSetup(0, seededRng(1)).bins.map((b) => b.kind)).toEqual(['winter', 'summer']);
    expect(seasonSetup(1, seededRng(1)).bins.map((b) => b.kind)).toEqual([...SEASONS]);
    for (const seed of SEEDS) {
      const l3 = seasonSetup(2, seededRng(seed));
      expect(l3).toMatchObject({ style: 'in-turn', year: true });
      expect(l3.bins.map((b) => b.kind)).toEqual(yearFrom(l3.bins[0].kind));
      for (const f of l3.finds) expect(SEASON_THINGS[f.kind][f.look ?? 0]).toBeDefined();
    }
    expect(new Set(SEEDS.map((s) => seasonSetup(2, seededRng(s)).bins[0].kind)).size).toBe(4);
  });

  it('the year goes round: after winter comes spring', () => {
    expect(yearFrom('fall')).toEqual(['fall', 'winter', 'spring', 'summer']);
  });

  it('the wrong tree is a hint and Nubbin keeps holding it', () => {
    const g = new CollectGame('easy', seasonSetup(0, seededRng(4)), seededRng(4));
    const snow = g.finds.find((f) => f.kind === 'winter')!;
    expect(g.pick(snow.id)).toBe(true);
    expect(g.drop(1)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.held).toBe(snow);
    expect(g.drop(0)).toMatchObject({ verdict: 'right' });
  });
});

describe('CO-17 scavenger hunt', () => {
  function play(g: ScavengerHunt): void {
    for (let moves = 0; moves < 50 && !g.done; moves++) {
      const n = g.next();
      if (!n) throw new Error('stuck');
      if ('place' in n) expect(g.go(n.place)).toBe(true);
      else g.tap(n.thing.id);
    }
  }

  it('L1 four things in one place; L2 across two places; L3 six across all four, the list shown on tap', () => {
    for (const seed of SEEDS) {
      const l1 = new ScavengerHunt('easy', 0, seededRng(seed));
      expect(l1.places).toHaveLength(1);
      expect(l1.list).toHaveLength(4);
      const l2 = new ScavengerHunt('easy', 1, seededRng(seed));
      expect(new Set(l2.list.map((t) => t.place)).size).toBe(2);
      const l3 = new ScavengerHunt('easy', 2, seededRng(seed));
      expect(new Set(l3.list.map((t) => t.place)).size).toBe(4);
      expect(l3.list).toHaveLength(6);
      expect(l3.listAlways).toBe(false);
      for (const g of [l1, l2, l3]) {
        for (const t of g.things) expect(PLACE_THINGS[t.place]).toContain(t.item);
        // Things in one place are easy to tap apart.
        for (const a of g.things) for (const b of g.things) if (a !== b && a.place === b.place) expect(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y)).toBeGreaterThanOrEqual(MIN_FIND_GAP);
      }
    }
    expect(SCAVENGER_LEVELS.map((l) => l.listAlways)).toEqual([true, true, false]);
  });

  it('every level plays to its star; same seed, same hunt', () => {
    for (let l = 0; l < SCAVENGER_LEVELS.length; l++)
      for (const seed of SEEDS) {
        const g = new ScavengerHunt('easy', l, seededRng(seed));
        play(g);
        expect(g.done).toBe(true);
        expect(g.points).toBe(g.list.length);
        expect(g.hints.tries).toBe(0);
        expect(JSON.stringify(new ScavengerHunt('easy', l, seededRng(seed)).things)).toBe(JSON.stringify(g.things));
      }
  });

  it('a thing not on the list is a hint twice, then a glow on the third; a thing in another place is ignored; found things stay found', () => {
    const g = new ScavengerHunt('easy', 1, seededRng(8));
    const decoy = g.things.find((t) => t.place === g.place && !t.wanted)!;
    expect(g.tap(decoy.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.tap(decoy.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.tap(decoy.id)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.points).toBe(0);
    const away = g.things.find((t) => t.place !== g.place && t.wanted)!;
    expect(g.tap(away.id).verdict).toBe('ignored');
    const here = g.things.find((t) => t.place === g.place && t.wanted)!;
    expect(g.tap(here.id)).toMatchObject({ verdict: 'right', roundDone: true, done: false });
    expect(g.tap(here.id).verdict).toBe('ignored');
    expect(g.isFound(here.id)).toBe(true);
    expect(g.go(g.place)).toBe(false);
    expect(g.go(away.place)).toBe(true);
    expect(g.tap(away.id).verdict).toBe('right');
  });
});

describe('CO-20 treasure map', () => {
  function play(g: TreasureHunt): void {
    for (let moves = 0; moves < 20 && !g.done; moves++) {
      const n = g.next();
      if (!n) throw new Error('stuck');
      if ('place' in n) expect(g.go(n.place)).toBe(true);
      else g.dig(n.mound.id);
    }
  }

  it('a dug mound\'s pile of sand stays within the mound\'s width, so digging pushes nothing over the field\'s edge', () => {
    const { w, pile } = MOUND_SIZE;
    expect(Math.abs(pile.dx) + pile.w / 2).toBeLessThanOrEqual(w / 2);
  });

  it('mounds are easy to tap apart and stay in the field', () => {
    for (const lvl of [0, 2]) {
      const g = new TreasureHunt('easy', lvl, seededRng(1));
      for (const a of g.mounds) {
        // The whole mound, not only its middle, is inside the field (two used to hang over its edges).
        expect(a.at.x - MOUND_SIZE.w / 2).toBeGreaterThanOrEqual(FINDS_FIELD.left + 6);
        expect(a.at.x + MOUND_SIZE.w / 2).toBeLessThanOrEqual(FINDS_FIELD.right - 6);
        expect(a.at.y + MOUND_SIZE.h / 2).toBeLessThanOrEqual(FINDS_FIELD.bottom - 6);
        // With room to spare between neighbours, so the guide at one mound does not stand on the next.
        for (const b of g.mounds) if (a !== b && a.place === b.place) expect(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y)).toBeGreaterThanOrEqual(MIN_FIND_GAP + 20);
      }
    }
    expect(LANDMARKS.bay).toHaveLength(LANDMARK_SPOTS.length);
  });

  it('L1 one step on this screen; L2 two steps by different landmarks; L3 spoken steps with left and right, no map', () => {
    for (const seed of SEEDS) {
      const l1 = new TreasureHunt('easy', 0, seededRng(seed));
      expect(l1.steps).toHaveLength(1);
      expect(l1.steps[0].place).toBe('bay');
      expect(l1.mounds).toHaveLength(8);
      const l2 = new TreasureHunt('easy', 1, seededRng(seed));
      expect(l2.steps).toHaveLength(2);
      expect(l2.steps[0].landmark).not.toBe(l2.steps[1].landmark);
      const l3 = new TreasureHunt('easy', 2, seededRng(seed));
      expect(l3).toMatchObject({ sides: true, map: false });
      expect(l3.mounds).toHaveLength(16);
    }
    expect(new Set(SEEDS.map((s) => new TreasureHunt('easy', 1, seededRng(s)).steps[1].place)).size).toBe(2);
    expect(TREASURE_LEVELS.map((l) => l.map)).toEqual([true, true, false]);
  });

  it('every level plays to its star; same seed, same map', () => {
    for (let l = 0; l < TREASURE_LEVELS.length; l++)
      for (const seed of SEEDS) {
        const g = new TreasureHunt('easy', l, seededRng(seed));
        play(g);
        expect(g.done).toBe(true);
        expect(g.points).toBe(g.steps.length);
        expect(JSON.stringify(new TreasureHunt('easy', l, seededRng(seed)).steps)).toBe(JSON.stringify(g.steps));
      }
  });

  it('the wrong mound is a hint twice, then a glow on the third; a mound on the other screen is ignored; the last step opens the chest once', () => {
    const g = new TreasureHunt('easy', 2, seededRng(6));
    const s = g.current!;
    const wrong = g.mounds.find((m) => m.place === g.place && (m.landmark !== s.landmark || m.side !== s.side))!;
    expect(g.dig(wrong.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.dig(wrong.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.dig(wrong.id)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.current).toBe(s);
    const other = g.mounds.find((m) => m.place !== g.place)!;
    expect(g.dig(other.id).verdict).toBe('ignored');
    play(g);
    expect(g.done).toBe(true);
    expect(g.points).toBe(2);
    const last = g.steps[1];
    const m = g.mounds.find((x) => x.place === last.place && x.landmark === last.landmark && x.side === last.side)!;
    expect(g.dig(m.id).verdict).toBe('ignored');
    expect(g.points).toBe(2);
  });
});

describe('learning walks: every picture is loaded art', () => {
  const tex = new Set([...readFileSync('src/scenes/textures.ts', 'utf8').matchAll(/^ {2}[A-Za-z0-9]+: '([a-z0-9-]+)',$/gm)].map((m) => m[1]));
  it('sound hunt and rhyme basket pictures, scavenger things and landmarks', () => {
    const pics = [
      ...SOUND_WORDS.map((w) => w.picture),
      ...RHYME_WORDS.map((w) => w.picture),
      ...Object.values(PLACE_THINGS).flat(),
    ];
    for (const p of pics) expect(tex.has(p), `${p} is not a texture`).toBe(true);
  });
});
