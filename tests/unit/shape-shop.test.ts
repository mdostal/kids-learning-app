import { GAME_LIST } from '../../src/core/gameList';
import { describe, expect, it } from 'vitest';
import coinConfig from '../../content/numbers/coins.json';
import palette from '../../docs/art/palette.json';
import { seededRng, type Outcome } from '../../src/core/activities/rules';
import { NUMBER_LEVELS, type NumbersActivity } from '../../src/core/activities/numbers/levels';
import {
  Balance,
  COINS,
  Coins,
  CURRENCY,
  currencyWord,
  fewestCoins,
  fits,
  Measure,
  Patterns,
  SHAPES,
  ShapeHunt,
  ShapeSort,
  ShopChange,
  SIDES,
  SOUND_BEADS,
  TURN,
  unitOf,
  weightOf,
  WEIGHTS,
} from '../../src/core/activities/numbers/shop';
import { ACTIVITY_AREA } from '../../src/core/layout';
import { KINDS, SKILLS } from '../../src/core/skills';
import { allActivities, WORLDS, zonesOf } from '../../src/core/worlds';
import * as L from '../../src/scenes/activities/numbers/layout';

const SEEDS = [1, 2, 3, 42, 1234, 99999];
const levelsOf = (a: NumbersActivity) => NUMBER_LEVELS[a].map((_, i) => i + 1);

/** The shared hint ladder: the 1st and 2nd wrong tries say a hint, the 3rd also shows the answer. */
function checkLadder(first: Outcome, second: Outcome, third: Outcome): void {
  expect(first).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
  expect(second).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
  expect(third).toMatchObject({ verdict: 'wrong', hint: 'show', done: false });
}

describe('MA-13 find the shape', () => {
  it.each(SEEDS)('seed %i: the asked shape is on the shelf exactly once, among the level\'s shapes', (seed) => {
    for (const lv of levelsOf('shape-hunt')) {
      const g = new ShapeHunt('easy', seededRng(seed), lv);
      expect(g.rounds).toHaveLength(g.config.rounds);
      for (const r of g.rounds) {
        expect(r.items).toHaveLength(g.config.choices);
        expect(r.items.filter((it) => it.shape === r.target)).toHaveLength(1);
        expect(new Set(r.items.map((it) => it.shape)).size).toBe(r.items.length);
        for (const it of r.items) expect(g.config.shapes).toContain(it.shape);
      }
    }
  });

  it('L1 is circle, square and triangle; L2 adds rectangle and oval; L3 adds star, heart and diamond', () => {
    expect(NUMBER_LEVELS['shape-hunt'].map((l) => l.shapes.length)).toEqual([3, 5, 8]);
    expect(NUMBER_LEVELS['shape-hunt'][2].shapes).toEqual(expect.arrayContaining([...SHAPES]));
  });

  it('shapes only turn and stretch from L3, and a turned or stretched shape still counts', () => {
    for (const seed of SEEDS) {
      for (const lv of [1, 2]) for (const r of new ShapeHunt('easy', seededRng(seed), lv).rounds) for (const it of r.items) expect([it.turn, it.stretch]).toEqual([0, 1]);
      const g = new ShapeHunt('hard', seededRng(seed));
      const moved = g.rounds.flatMap((r) => r.items).filter((it) => it.turn !== 0 || it.stretch !== 1);
      expect(moved.length).toBeGreaterThan(0);
      for (const it of g.rounds.flatMap((r) => r.items)) {
        expect(Math.abs(it.turn)).toBeLessThanOrEqual(TURN[it.shape].turn);
        expect(it.stretch).toBeGreaterThanOrEqual(TURN[it.shape].stretch[0]);
        expect(it.stretch).toBeLessThanOrEqual(TURN[it.shape].stretch[1]);
      }
      // Play every round by tapping the target, turned or not: each is right.
      while (!g.done) expect(g.tap(g.answer).verdict).toBe('right');
    }
  });

  it('a square never turns far enough to look like a diamond, nor a circle stretch into an oval', () => {
    expect(TURN.square.turn).toBeLessThan(45 - 15);
    expect(TURN.circle.stretch).toEqual([1, 1]);
  });

  it('wrong says twice, then shows on the third; right is a point; done once', () => {
    const g = new ShapeHunt('easy', seededRng(5));
    const wrong = () => g.current!.items.findIndex((it) => it.shape !== g.current!.target);
    checkLadder(g.tap(wrong()), g.tap(wrong()), g.tap(wrong()));
    expect(g.points).toBe(0);
    expect(g.tap(9).verdict).toBe('ignored');
    while (!g.done) expect(g.tap(g.answer).verdict).toBe('right');
    expect(g.points).toBe(g.rounds.length);
    expect(g.tap(0).verdict).toBe('ignored');
  });
});

describe('MA-14 shape sorting', () => {
  it.each(SEEDS)('seed %i: every block has exactly one hole, and every hole gets a block', (seed) => {
    for (const lv of levelsOf('shape-sort')) {
      const g = new ShapeSort('easy', seededRng(seed), lv);
      for (const r of g.rounds) {
        expect(r.blocks).toHaveLength(g.config.blocks);
        for (const b of r.blocks) expect(r.bins.filter((bin) => fits(b, bin))).toHaveLength(1);
        for (const bin of r.bins) expect(r.blocks.some((b) => fits(b, bin))).toBe(true);
      }
    }
  });

  it('L1 has three holes, L2 four with mixed sizes and colors, L3 sorts into 3 sides, 4 sides and no corners', () => {
    const [l1, l2, l3] = levelsOf('shape-sort').map((lv) => new ShapeSort('easy', seededRng(8), lv));
    expect(l1.rounds[0].bins).toHaveLength(3);
    expect(l2.rounds[0].bins).toHaveLength(4);
    expect(l2.config.mixed).toBe(true);
    expect(l3.rounds[0].bins).toEqual([{ sides: 3 }, { sides: 4 }, { sides: 0 }]);
    for (const s of l3.config.shapes) expect(SIDES[s as keyof typeof SIDES]).not.toBeNull();
  });

  it('wrong hole says twice, then shows on the third; each right block is a point; done once', () => {
    const g = new ShapeSort('easy', seededRng(3));
    const b = g.next!;
    const wrongBin = (g.binOf(b) + 1) % g.current!.bins.length;
    checkLadder(g.drop(b, wrongBin), g.drop(b, wrongBin), g.drop(b, wrongBin));
    expect(g.drop(b, g.binOf(b))).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.drop(b, g.binOf(b)).verdict).toBe('ignored');
    while (!g.done) g.drop(g.next!, g.binOf(g.next!));
    expect(g.points).toBe(g.rounds.reduce((n, r) => n + r.blocks.length, 0));
  });
});

describe('MA-15 what comes next', () => {
  it.each(SEEDS)('seed %i: strings repeat whole units, the gap is a choice once, and L3 ends with a sound pattern', (seed) => {
    for (const lv of levelsOf('patterns')) {
      const g = new Patterns('easy', seededRng(seed), lv);
      const c = g.config;
      expect(g.rounds).toHaveLength(c.rounds);
      for (const r of g.rounds) {
        expect(r.beads.length % r.unit.length).toBe(0);
        r.beads.forEach((b, i) => expect(b).toBe(r.unit[i % r.unit.length]));
        expect(c.units.map((u) => unitOf(u).length)).toContain(r.unit.length);
        expect(r.choices.filter((b) => b === r.beads[r.gap])).toHaveLength(1);
        if (c.gap === 'end') expect(r.gap).toBe(r.beads.length - 1);
        else expect(r.gap).toBeGreaterThanOrEqual(r.unit.length);
        if (!r.sound) expect(r.choices).toHaveLength(c.beads);
      }
      expect(g.rounds.filter((r) => r.sound)).toHaveLength(c.sounds ? 1 : 0);
      for (const r of g.rounds.filter((x) => x.sound)) for (const b of r.beads) expect(SOUND_BEADS).toContain(b);
    }
  });

  it('levels follow the plan: AB; ABC and AAB; ABB and AABB with the gap anywhere', () => {
    expect(NUMBER_LEVELS.patterns.map((l) => l.units)).toEqual([['AB'], ['ABC', 'AAB'], ['ABB', 'AABB']]);
    expect(NUMBER_LEVELS.patterns.map((l) => l.gap)).toEqual(['end', 'end', 'any']);
    // Sound rounds have two sounds, so every unit on a sound level has two kinds of bead.
    for (const l of NUMBER_LEVELS.patterns.filter((x) => x.sounds)) for (const u of l.units) expect(new Set(u).size).toBe(2);
  });

  it('wrong says twice, then shows on the third; right is a point; done once', () => {
    const g = new Patterns('easy', seededRng(9));
    const wrong = () => g.current!.choices.find((b) => b !== g.answer)!;
    checkLadder(g.pick(wrong()), g.pick(wrong()), g.pick(wrong()));
    while (!g.done) expect(g.pick(g.answer!).verdict).toBe('right');
    expect(g.points).toBe(g.rounds.length);
  });
});

describe('MA-17 play coins', () => {
  it('coin values and the currency word come from config, and every level uses configured coins', () => {
    expect(COINS.map((c) => c.value)).toEqual(coinConfig.coins.map((c) => c.value));
    expect(CURRENCY).toEqual(coinConfig.currency);
    expect(currencyWord(1)).toBe(coinConfig.currency.one);
    expect(currencyWord(7)).toBe(coinConfig.currency.many);
    for (const l of NUMBER_LEVELS.coins) for (const v of l.coins) expect(COINS.map((c) => c.value)).toContain(v);
    for (const l of NUMBER_LEVELS.coins) expect(l.coins).toContain(1);
  });

  it('coins are our own: four sizes and four palette colors, bigger value bigger coin', () => {
    expect(new Set(COINS.map((c) => c.size)).size).toBe(COINS.length);
    expect(new Set(COINS.map((c) => c.color)).size).toBe(COINS.length);
    for (const c of COINS) expect(Object.keys(palette)).toContain(c.color);
    const bySize = [...COINS].sort((a, b) => a.size - b.size).map((c) => c.value);
    expect(bySize).toEqual([...bySize].sort((a, b) => a - b));
  });

  it.each(SEEDS)('seed %i: prices in range; paying exactly ends the round', (seed) => {
    for (const lv of levelsOf('coins')) {
      const g = new Coins('easy', seededRng(seed), lv);
      for (const r of g.rounds) {
        expect(r.price).toBeGreaterThanOrEqual(g.config.min);
        expect(r.price).toBeLessThanOrEqual(g.config.max);
      }
      while (!g.done) {
        const before = g.round;
        for (const v of fewestCoins(g.left, g.config.coins)) g.pay(v);
        expect(g.round).toBe(before + 1);
      }
      expect(g.points).toBe(g.rounds.length);
    }
  });

  it('a coin that pays too much says twice, then shows on the third, and is not taken; taking a coin back is free', () => {
    const g = new Coins('hard', seededRng(4));
    // Pay tens until a 25 is too much (prices are 10 to 50), so the ladder is checked whatever the price.
    while (g.left >= 25) expect(g.pay(10)).toMatchObject({ verdict: 'right', roundDone: false });
    const paid = g.total;
    checkLadder(g.pay(25), g.pay(25), g.pay(25));
    expect(g.total).toBe(paid);
    while (g.paid.length > 0) expect(g.takeBack(0)).toBe(true);
    expect(g.total).toBe(0);
    expect(g.pay(1)).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.points).toBe(0);
    expect(g.takeBack(0)).toBe(true);
    expect(g.total).toBe(0);
    expect(g.pay(3).verdict).toBe('ignored');
    expect(fewestCoins(37, [1, 5, 10, 25])).toEqual([25, 10, 1, 1]);
  });
});

describe('MA-18 shopkeeper', () => {
  it.each(SEEDS)('seed %i: prices add to the total; L3 change counts up to what was paid', (seed) => {
    for (const lv of levelsOf('shop-change')) {
      const g = new ShopChange('easy', seededRng(seed), lv);
      const c = g.config;
      for (const r of g.rounds) {
        expect(r.prices[0] + r.prices[1]).toBe(r.total);
        expect(Math.min(...r.prices)).toBeGreaterThanOrEqual(1);
        expect(c.paid).toContain(r.paid);
        if (r.paid > 0) {
          expect(r.total).toBeLessThan(r.paid);
          expect(r.total + r.change).toBe(r.paid);
          expect(r.changeChoices.filter((k) => k === r.change)).toHaveLength(1);
        } else expect(r.total).toBeLessThanOrEqual(c.max);
        expect(r.totalChoices.filter((k) => k === r.total)).toHaveLength(1);
      }
    }
    expect(NUMBER_LEVELS['shop-change'].map((l) => l.paid)).toEqual([[0], [0], [25, 50]]);
  });

  it('wrong says twice, then shows on the third; L3 is total then change, a point each; done once', () => {
    const g = new ShopChange('hard', seededRng(2));
    const wrong = () => g.choices.find((k) => k !== g.answer)!;
    checkLadder(g.answerWith(wrong()), g.answerWith(wrong()), g.answerWith(wrong()));
    expect(g.step).toBe(0);
    expect(g.answerWith(g.answer!)).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.step).toBe(1);
    expect(g.answerWith(g.answer!)).toMatchObject({ verdict: 'right', roundDone: true });
    while (!g.done) g.answerWith(g.answer!);
    expect(g.points).toBe(2 * g.rounds.length);
  });
});

describe('MA-19 measuring', () => {
  it.each(SEEDS)('seed %i: lengths differ by two blocks; longer and shorter both get asked', (seed) => {
    for (const lv of [1, 2]) {
      const g = new Measure('easy', seededRng(seed), lv);
      for (const r of g.rounds) {
        expect(r.lengths).toHaveLength(lv === 1 ? 2 : 3);
        for (let i = 0; i < r.lengths.length; i++) for (let j = i + 1; j < r.lengths.length; j++) expect(Math.abs(r.lengths[i] - r.lengths[j])).toBeGreaterThanOrEqual(2);
      }
    }
    const asks = new Measure('easy', seededRng(seed)).rounds.map((r) => r.ask);
    expect(asks).toContain('longer');
    expect(asks).toContain('shorter');
  });

  it('L2 is tapped shortest to tallest, a point per plant; a tapped plant is ignored', () => {
    const g = new Measure('easy', seededRng(6), 2);
    const r = g.current!;
    const order = [...r.lengths].sort((a, b) => a - b).map((n) => r.lengths.indexOf(n));
    // Out of order: a hint twice, then the glow on the third wrong tap.
    checkLadder(g.tap(order[2]), g.tap(order[2]), g.tap(order[1]));
    expect(g.tap(order[0])).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.tap(order[0]).verdict).toBe('ignored');
    expect(g.tap(order[1]).verdict).toBe('right');
    expect(g.tap(order[2])).toMatchObject({ verdict: 'right', roundDone: true });
  });

  it('L3: blocks start at the end of the ribbon and leave no gaps (slots 0, 1, 2, ...), then count', () => {
    for (const seed of SEEDS) {
      const g = new Measure('hard', seededRng(seed));
      while (!g.done) {
        const n = g.current!.lengths[0];
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(10);
        expect(g.count(n).verdict).toBe('ignored');
        const slots: number[] = [];
        for (let s = g.addBlock(); s >= 0; s = g.addBlock()) slots.push(s);
        expect(slots).toEqual(Array.from({ length: n }, (_, i) => i));
        expect(g.covered).toBe(true);
        expect(g.count(n)).toMatchObject({ verdict: 'right', roundDone: true });
      }
    }
  });

  it('wrong says twice, then shows on the third; done once', () => {
    const g = new Measure('easy', seededRng(5));
    const off = 1 - g.answer;
    checkLadder(g.tap(off), g.tap(off), g.tap(off));
    while (!g.done) expect(g.tap(g.answer).verdict).toBe('right');
    expect(g.tap(0).verdict).toBe('ignored');
  });
});

describe('MA-20 heavier or lighter', () => {
  it('weight groups never share a thing, so every pair is clear', () => {
    const all = WEIGHTS.flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it.each(SEEDS)('seed %i: things come from different groups; weights add up and the sum is a choice once', (seed) => {
    for (const lv of [1, 2]) {
      const g = new Balance('easy', seededRng(seed), lv);
      for (const r of g.rounds) {
        expect(r.things).toHaveLength(lv === 1 ? 2 : 3);
        expect(new Set(r.things.map(weightOf)).size).toBe(r.things.length);
      }
    }
    const g = new Balance('hard', seededRng(seed));
    for (const r of g.rounds) {
      expect(Math.min(...r.left)).toBeGreaterThanOrEqual(1);
      expect(r.left[0] + r.left[1]).toBeLessThanOrEqual(g.config.max);
      expect(r.choices.filter((k) => k === r.left[0] + r.left[1])).toHaveLength(1);
    }
  });

  it('L1 asks heavier and lighter; L2 is lightest to heaviest; L3 balances 4 + 3 with 7', () => {
    const l1 = new Balance('easy', seededRng(1));
    expect(new Set(l1.rounds.map((r) => r.ask))).toEqual(new Set(['heavier', 'lighter']));
    const l2 = new Balance('easy', seededRng(1), 2);
    const r = l2.current!;
    const order = r.things.map((t, i) => [weightOf(t), i]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    for (const i of order) expect(l2.tap(i).verdict).toBe('right');
    const l3 = new Balance('hard', seededRng(1));
    const sum = l3.current!.left[0] + l3.current!.left[1];
    expect(l3.answer).toBe(sum);
    expect(l3.weigh(sum)).toMatchObject({ verdict: 'right', roundDone: true });
  });

  it('wrong says twice, then shows on the third; done once', () => {
    const g = new Balance('hard', seededRng(12));
    const wrong = () => g.current!.choices.find((k) => k !== g.answer)!;
    checkLadder(g.weigh(wrong()), g.weigh(wrong()), g.weigh(wrong()));
    expect(g.points).toBe(0);
    while (!g.done) g.weigh(g.answer);
    expect(g.points).toBe(g.rounds.length);
    expect(g.weigh(5).verdict).toBe('ignored');
  });
});

describe('Shape Shop in Counting Cove', () => {
  const KINDS7 = ['shape-hunt', 'shape-sort', 'patterns', 'coins', 'shop-change', 'measure', 'balance'] as const;

  it("each kind feeds the catalog's skill and plays every level", () => {
    const skill = { 'shape-hunt': 'shapes', 'shape-sort': 'shapes', patterns: 'patterns', coins: 'money', 'shop-change': 'money', measure: 'measure', balance: 'measure' };
    for (const k of KINDS7) {
      expect(GAME_LIST[k].skill).toBe(skill[k]);
      expect(SKILLS[GAME_LIST[k].skill]).toBeTruthy();
      expect(KINDS[k].levels).toBe(NUMBER_LEVELS[k].length);
    }
  });

  it('Counting Cove has one spot for each: six in the new Shape Shop, heavier or lighter on Hop Dock', () => {
    const cove = WORLDS.find((w) => w.id === 'numbers')!;
    const kinds = allActivities(cove).map((a) => a.kind);
    for (const k of KINDS7) expect(kinds.filter((x) => x === k)).toHaveLength(1);
    const zones = zonesOf(cove);
    expect(zones.find((z) => z.id === 'shape-shop')!.activities.map((a) => a.kind)).toEqual(['shape-hunt', 'shape-sort', 'patterns', 'coins', 'shop-change', 'measure']);
    expect(zones.find((z) => z.id === 'hop-dock')!.activities.map((a) => a.kind)).toContain('balance');
  });
});

/** Targets for a band: at least `min` px, always 24 px apart and inside the panel. */
function checkTargets(boxes: L.Box[], min: number): void {
  for (const b of boxes) {
    expect(b.width).toBeGreaterThanOrEqual(min);
    expect(b.height).toBeGreaterThanOrEqual(min);
    expect(b.x - b.width / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
    expect(b.x + b.width / 2).toBeLessThanOrEqual(ACTIVITY_AREA.right);
    expect(b.y - b.height / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.top);
    expect(b.y + b.height / 2).toBeLessThanOrEqual(ACTIVITY_AREA.bottom);
  }
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const gapX = Math.abs(a.x - b.x) - (a.width + b.width) / 2;
      const gapY = Math.abs(a.y - b.y) - (a.height + b.height) / 2;
      expect(Math.max(gapX, gapY), `targets ${i} and ${j}`).toBeGreaterThanOrEqual(24);
    }
}
const box = (p: L.Pt, size: { width: number; height: number }): L.Box => ({ ...p, ...size });
const row = (n: number, at: (i: number, n: number) => L.Pt, size: { width: number; height: number }) => Array.from({ length: n }, (_, i) => box(at(i, n), size));
const choices = (n: number, y?: number) => Array.from({ length: n }, (_, i) => box(L.choiceAt(i, n, y), L.CHOICE));
/** Section 1: band A targets at least 96 px, band B 80, band C 64. Levels 1, 2 and 3 serve the activity's youngest band first. */
const A = 96;
const B = 80;
const C = 64;

describe('Shape Shop layout (targets per band)', () => {
  it('find the shape: 3 or 4 things on the shelf', () => {
    checkTargets(row(3, L.shelfAt, L.SHELF_ITEM), A);
    checkTargets(row(4, L.shelfAt, L.SHELF_ITEM), A);
  });

  it('shape sorting: every hole and every block (3 holes and 3 blocks, 4 and 5, 3 and 6)', () => {
    for (const [holes, blocks] of [[3, 3], [4, 5], [3, 6]]) checkTargets([...row(holes, L.holeAt, L.HOLE), ...row(blocks, L.blockAt, L.BLOCK)], A);
  });

  it('what comes next: 3 or 4 beads to pick; at L3 the string beads replay their sound', () => {
    checkTargets(row(3, L.beadChoiceAt, L.BEAD_CHOICE), A);
    checkTargets(row(4, L.beadChoiceAt, L.BEAD_CHOICE), A);
    const n = NUMBER_LEVELS.patterns[2].length;
    const tap = { width: L.beadTapWidth(n), height: L.BEAD_SIZE + 20 };
    checkTargets([...row(n, L.beadAt, tap), ...row(4, L.beadChoiceAt, L.BEAD_CHOICE)], C);
  });

  it('play coins: up to four tray coins, and the last coin paid (the only one that goes back)', () => {
    for (let k = 0; k < 24; k++) checkTargets([...row(4, L.trayAt, L.COIN_TAP), box(L.paidAt(k), { width: L.COIN_TAP.width * 0.8, height: L.COIN_TAP.height * 0.8 })], B);
  });

  it('shopkeeper: 3 or 4 number buttons', () => {
    checkTargets(choices(3), B);
    checkTargets(choices(4), C);
  });

  it('measuring: two ribbons of 2 to 10, three plants of 2 to 10, the block pile and its answers', () => {
    for (const [a, b] of [[2, 10], [10, 2], [2, 3]]) checkTargets([L.ribbonBox(0, a), L.ribbonBox(1, b)], A);
    checkTargets([L.plantBox(0, 3, 2), L.plantBox(1, 3, 10), L.plantBox(2, 3, 6)], B);
    checkTargets([L.BLOCK_PILE, ...choices(3, L.MEASURE_CHOICE_Y)], C);
  });

  it('heavier or lighter: the two pans, the three things to order, and the weight answers', () => {
    checkTargets([box(L.PANS.left, L.PAN_THING), box(L.PANS.right, L.PAN_THING)], B);
    checkTargets(row(3, L.orderThingAt, L.PAN_THING), B);
    checkTargets(choices(4, L.WEIGHT_CHOICE_Y), C);
  });
});
