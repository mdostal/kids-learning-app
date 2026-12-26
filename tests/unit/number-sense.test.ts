import { GAME_LIST } from '../../src/core/gameList';
import { describe, expect, it } from 'vitest';
import { seededRng, type Outcome } from '../../src/core/activities/rules';
import { NUMBER_LEVELS, type NumbersActivity } from '../../src/core/activities/numbers/levels';
import {
  DOT_GAP,
  HungryFish,
  LOOK_MS,
  MakeTen,
  MissingNumber,
  NumberLine,
  OrderNumbers,
  PIER_PLANKS,
  QuickLook,
  SKIP_STONES,
  SkipCount,
  lookMs,
} from '../../src/core/activities/numbers/sense';
import * as L from '../../src/scenes/activities/numbers/layout';
import { ACTIVITY_AREA } from '../../src/core/layout';
import { KINDS, SKILLS } from '../../src/core/skills';
import { allActivities, WORLDS, zonesOf } from '../../src/core/worlds';

const SEEDS = [1, 2, 3, 42, 1234, 99999];
const levelsOf = (a: NumbersActivity) => NUMBER_LEVELS[a].map((_, i) => i + 1);

/** The shared hint ladder: the 1st and 2nd wrong tries say a hint, the 3rd also shows the answer. */
function checkLadder(first: Outcome, second: Outcome, third: Outcome): void {
  expect(first).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
  expect(second).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
  expect(third).toMatchObject({ verdict: 'wrong', hint: 'show', done: false });
}

describe('MA-03 quick look', () => {
  it.each(SEEDS)('seed %i: amounts in range, dots never touch, the answer is a choice once', (seed) => {
    for (const lv of levelsOf('quick-look')) {
      const g = new QuickLook('easy', seededRng(seed), lv);
      expect(g.rounds).toHaveLength(g.config.rounds);
      for (const r of g.rounds) {
        expect(r.n).toBeGreaterThanOrEqual(g.config.min);
        expect(r.n).toBeLessThanOrEqual(g.config.max);
        expect(r.dots).toHaveLength(r.n);
        expect(r.choices).toHaveLength(g.config.choices);
        expect(r.choices.filter((k) => k === r.n)).toHaveLength(1);
        for (let i = 0; i < r.dots.length; i++) {
          const d = r.dots[i];
          expect(Math.abs(d.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(d.y)).toBeLessThanOrEqual(1);
          for (let j = i + 1; j < r.dots.length; j++) expect(Math.hypot(d.x - r.dots[j].x, d.y - r.dots[j].y)).toBeGreaterThanOrEqual(DOT_GAP - 1e-9);
        }
      }
    }
  });

  it('dots on the shell are drawn smaller than half the gap, so they never overlap', () => {
    expect(2 * L.QUICK_DOT_R).toBeLessThan(DOT_GAP * Math.min(L.SHELL.sx, L.SHELL.sy));
  });

  it('the look lasts 2 s, twice as long in calm mode', () => {
    expect(lookMs(false)).toBe(LOOK_MS);
    expect(lookMs(true)).toBe(2 * LOOK_MS);
  });

  it('peeking is free; wrong says twice, then shows on the third; right is a point; done once', () => {
    const g = new QuickLook('easy', seededRng(5));
    expect(g.peek()).toBe(true);
    expect(g.peek()).toBe(true);
    const wrong = () => g.current!.choices.find((k) => k !== g.current!.n)!;
    checkLadder(g.answer(wrong()), g.answer(wrong()), g.answer(wrong()));
    expect(g.points).toBe(0);
    while (!g.done) expect(g.answer(g.current!.n).verdict).toBe('right');
    expect(g.points).toBe(g.rounds.length);
    expect(g.peek()).toBe(false);
    expect(g.answer(1).verdict).toBe('ignored');
  });
});

describe('MA-07 make five, make ten', () => {
  it.each(SEEDS)('seed %i: have + need is the whole; the pile has two spare apples and fits', (seed) => {
    for (const lv of levelsOf('make-ten')) {
      const g = new MakeTen('easy', seededRng(seed), lv);
      for (const r of g.rounds) {
        expect(r.have + r.need).toBe(r.total);
        expect(r.have).toBeGreaterThanOrEqual(1);
        expect(r.need).toBeGreaterThanOrEqual(1);
        expect(r.pile).toBe(r.need + 2);
        expect(r.pile).toBeLessThanOrEqual(L.PILE_SPOTS);
        if (r.task === 'numbers') expect(r.choices.filter((k) => k === r.need)).toHaveLength(1);
      }
    }
  });

  it('the balance leans until level, and the round ends the moment it is level', () => {
    const g = new MakeTen('easy', seededRng(3));
    const r = g.current!;
    expect(g.lean).toBe(r.have - r.total);
    for (let k = 1; k < r.need; k++) expect(g.add()).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.lean).toBe(-1);
    expect(g.points).toBe(0);
    expect(g.add()).toMatchObject({ verdict: 'right', roundDone: true });
    expect(g.points).toBe(1);
    expect(g.added).toBe(0);
    expect(g.lean).toBe(g.current!.have - g.current!.total);
  });

  it('numbers rounds: wrong says twice, then shows on the third; only the number that makes ten; done once', () => {
    const n = new MakeTen('easy', seededRng(8), 3);
    expect(n.add().verdict).toBe('ignored');
    const wrong = () => n.current!.choices.find((k) => k !== n.current!.need)!;
    checkLadder(n.answer(wrong()), n.answer(wrong()), n.answer(wrong()));
    expect(n.points).toBe(0);
    while (!n.done) expect(n.answer(n.current!.need).verdict).toBe('right');
    expect(n.points).toBe(n.rounds.length);
    const d = new MakeTen('easy', seededRng(8), 1);
    expect(d.answer(1).verdict).toBe('ignored');
    while (!d.done) d.add();
    expect(d.points).toBe(d.rounds.length);
    expect(d.add().verdict).toBe('ignored');
  });
});

describe('MA-08 number line jumps', () => {
  it.each(SEEDS)('seed %i: every spot the frog visits is on the pier and inside the level', (seed) => {
    for (const lv of levelsOf('number-line')) {
      const g = new NumberLine('easy', seededRng(seed), lv);
      const c = g.config;
      expect(g.rounds).toHaveLength(c.rounds);
      for (const r of g.rounds) {
        expect(r.jumps).toHaveLength(c.jumps);
        let pos = r.start;
        const spots = [pos];
        for (const j of r.jumps) {
          expect(Math.abs(j)).toBeGreaterThanOrEqual(c.minJump);
          expect(Math.abs(j)).toBeLessThanOrEqual(c.maxJump);
          if (!c.back) expect(j).toBeGreaterThan(0);
          pos += j;
          spots.push(pos);
        }
        for (const s of spots) {
          expect(s).toBeGreaterThanOrEqual(Math.max(0, r.lo));
          expect(s).toBeLessThanOrEqual(Math.min(c.max, r.lo + PIER_PLANKS - 1));
        }
      }
    }
  });

  it('L3 asks two jumps from where the frog landed; wrong says twice, then shows on the third; done once', () => {
    const g = new NumberLine('hard', seededRng(4));
    const r = g.current!;
    expect(g.at).toBe(r.start);
    const wrong = () => g.planks.find((p) => p !== g.landing)!;
    checkLadder(g.answer(wrong()), g.answer(wrong()), g.answer(wrong()));
    expect(g.at).toBe(r.start); // a wrong plank never moves the frog
    const first = g.landing;
    expect(g.answer(first)).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.at).toBe(first);
    expect(g.landing).toBe(first + r.jumps[1]);
    expect(g.answer(g.landing)).toMatchObject({ verdict: 'right', roundDone: true });
    while (!g.done) g.answer(g.landing);
    // A point for every jump landed.
    expect(g.points).toBe(g.rounds.reduce((n, x) => n + x.jumps.length, 0));
    expect(g.answer(0).verdict).toBe('ignored');
  });
});

describe('MA-09 missing numbers', () => {
  it.each(SEEDS)('seed %i: runs count by one, gaps are never first or side by side, the buoys hold each answer once', (seed) => {
    for (const lv of levelsOf('missing-number')) {
      const g = new MissingNumber('easy', seededRng(seed), lv);
      const c = g.config;
      for (const r of g.rounds) {
        expect(r.run).toHaveLength(c.length);
        const step = c.order === 'down' ? -1 : 1;
        r.run.forEach((n, i) => i > 0 && expect(n - r.run[i - 1]).toBe(step));
        for (const n of r.run) {
          expect(n).toBeGreaterThanOrEqual(c.min);
          expect(n).toBeLessThanOrEqual(c.max);
        }
        expect(r.gaps).toHaveLength(c.gaps);
        expect(r.gaps).not.toContain(0);
        r.gaps.forEach((gp, i) => i > 0 && expect(gp - r.gaps[i - 1]).toBeGreaterThan(1));
        expect(r.buoys).toHaveLength(c.gaps + c.decoys);
        expect(new Set(r.buoys).size).toBe(r.buoys.length);
        for (const gp of r.gaps) expect(r.buoys.filter((b) => b === r.run[gp])).toHaveLength(1);
        // No wrong buoy shows a number already on the pier.
        for (const b of r.buoys) if (!r.gaps.some((gp) => r.run[gp] === b)) expect(r.run).not.toContain(b);
      }
    }
  });

  it('wrong says twice, then shows on the third; each gap is a step; the round is right when every gap is filled', () => {
    const g = new MissingNumber('easy', seededRng(6), 2);
    const r = g.current!;
    const gap = g.nextGap;
    const wrong = r.buoys.find((b) => b !== r.run[gap])!;
    checkLadder(g.place(wrong, gap), g.place(wrong, gap), g.place(wrong, gap));
    expect(g.isFilled(gap)).toBe(false);
    expect(g.place(r.run[gap], gap)).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.isFilled(gap)).toBe(true);
    expect(g.place(r.run[gap], gap).verdict).toBe('ignored');
    const second = g.nextGap;
    expect(g.place(r.run[second], second)).toMatchObject({ verdict: 'right', roundDone: true });
    while (!g.done) {
      const cur = g.current!;
      g.place(cur.run[g.nextGap], g.nextGap);
    }
    expect(g.points).toBe(g.rounds.reduce((n, x) => n + x.gaps.length, 0));
  });
});

describe('MA-11 bigger number', () => {
  it.each(SEEDS)('seed %i: never equal, in range, the bigger side moves around', (seed) => {
    for (const lv of levelsOf('hungry-fish')) {
      const g = new HungryFish('easy', seededRng(seed), lv);
      const c = g.config;
      let run = 0;
      let last = '';
      for (const r of g.rounds) {
        expect(r.left).not.toBe(r.right);
        for (const n of [r.left, r.right]) {
          expect(n).toBeGreaterThanOrEqual(c.min);
          expect(n).toBeLessThanOrEqual(c.max);
        }
        expect(r.answer).toBe(r.left > r.right ? 'left' : 'right');
        expect(HungryFish.sign(r)).toBe(r.left > r.right ? '>' : '<');
        run = r.answer === last ? run + 1 : 1;
        last = r.answer;
        expect(run).toBeLessThanOrEqual(2);
      }
    }
  });

  it('only L3 shows the signs; wrong says twice, then shows on the third; right is a point; done once', () => {
    expect(levelsOf('hungry-fish').map((lv) => new HungryFish('easy', seededRng(1), lv).config.signs)).toEqual([false, false, true]);
    const g = new HungryFish('easy', seededRng(2));
    const other = () => (g.current!.answer === 'left' ? 'right' : 'left');
    checkLadder(g.answer(other()), g.answer(other()), g.answer(other()));
    while (!g.done) expect(g.answer(g.current!.answer).verdict).toBe('right');
    expect(g.points).toBe(g.rounds.length);
    expect(g.answer('left').verdict).toBe('ignored');
  });
});

describe('MA-12 small to big', () => {
  it.each(SEEDS)('seed %i: distinct numbers in range, never already in order, sorted the level\'s way', (seed) => {
    for (const lv of levelsOf('order-numbers')) {
      const g = new OrderNumbers('easy', seededRng(seed), lv);
      const c = g.config;
      for (const r of g.rounds) {
        expect(r.balls).toHaveLength(c.count);
        expect(new Set(r.balls).size).toBe(c.count);
        for (const n of r.balls) {
          expect(n).toBeGreaterThanOrEqual(c.min);
          expect(n).toBeLessThanOrEqual(c.max);
        }
        expect(r.balls.join()).not.toBe(r.sorted.join());
        expect(r.sorted).toEqual([...r.balls].sort((a, b) => (c.order === 'down' ? b - a : a - b)));
      }
    }
  });

  it('wrong says twice, then shows on the third; each ball is a step; placed balls are ignored; done once', () => {
    const g = new OrderNumbers('easy', seededRng(9));
    const r = g.current!;
    const wrong = r.sorted[r.sorted.length - 1];
    checkLadder(g.place(wrong), g.place(wrong), g.place(wrong));
    expect(g.isPlaced(wrong)).toBe(false);
    expect(g.place(r.sorted[0])).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.isPlaced(r.sorted[0])).toBe(true);
    expect(g.place(r.sorted[0]).verdict).toBe('ignored');
    while (!g.done) g.place(g.next!);
    expect(g.points).toBe(g.rounds.reduce((n, x) => n + x.balls.length, 0));
    // L3 is biggest first.
    const hard = new OrderNumbers('hard', seededRng(9));
    expect(hard.next).toBe(Math.max(...hard.current!.balls));
  });
});

describe('MA-16 skip counting', () => {
  it.each(SEEDS)('seed %i: the path is every step up to the end; decoys are off the path; it fits the stones', (seed) => {
    for (const lv of levelsOf('skip-count')) {
      const g = new SkipCount('easy', seededRng(seed), lv);
      const c = g.config;
      for (const r of g.rounds) {
        expect(r.path).toEqual(Array.from({ length: c.to / c.step }, (_, i) => (i + 1) * c.step));
        expect(r.stones.length).toBeLessThanOrEqual(SKIP_STONES);
        expect(new Set(r.stones).size).toBe(r.stones.length);
        for (const p of r.path) expect(r.stones).toContain(p);
        for (const s of r.stones.filter((k) => !r.path.includes(k))) expect(s % c.step).not.toBe(0);
      }
    }
    expect(levelsOf('skip-count').map((lv) => new SkipCount('easy', seededRng(seed), lv).config.step)).toEqual([10, 5, 2]);
  });

  it('wrong says twice, then shows on the third; each stone is a step; done once', () => {
    const g = new SkipCount('easy', seededRng(7));
    const r = g.current!;
    const off = r.stones.find((k) => k !== r.path[0])!;
    checkLadder(g.tap(off), g.tap(off), g.tap(off));
    expect(g.tap(r.path[0])).toMatchObject({ verdict: 'right', roundDone: false });
    expect(g.tap(r.path[0]).verdict).toBe('ignored');
    while (!g.done) g.tap(g.next!);
    expect(g.points).toBe(g.rounds.reduce((n, x) => n + x.path.length, 0));
  });
});

describe('number sense: registered kinds, skills and the Number Pier', () => {
  const KINDS7 = ['quick-look', 'make-ten', 'number-line', 'missing-number', 'hungry-fish', 'order-numbers', 'skip-count'] as const;

  it('each kind feeds the catalog\'s skill and plays every level', () => {
    const skill = { 'quick-look': 'subitize', 'make-ten': 'number-bonds', 'number-line': 'number-line', 'missing-number': 'number-order', 'hungry-fish': 'compare-numerals', 'order-numbers': 'number-order', 'skip-count': 'skip-count' };
    for (const k of KINDS7) {
      expect(GAME_LIST[k].skill).toBe(skill[k]);
      expect(SKILLS[GAME_LIST[k].skill]).toBeTruthy();
      expect(KINDS[k].levels).toBe(NUMBER_LEVELS[k].length);
    }
  });

  it('Counting Cove has a spot for each, five of them on the new Number Pier', () => {
    const cove = WORLDS.find((w) => w.id === 'numbers')!;
    const kinds = allActivities(cove).map((a) => a.kind);
    for (const k of KINDS7) expect(kinds.filter((x) => x === k)).toHaveLength(1);
    const pier = zonesOf(cove).find((z) => z.id === 'number-pier')!;
    expect(pier.activities.map((a) => a.kind)).toEqual(['number-line', 'missing-number', 'hungry-fish', 'order-numbers', 'skip-count']);
  });
});

/** Targets for a band: band B at least 80 px, band C at least 64, always 24 px apart and inside the panel. */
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
const choices = (n: number, y?: number) => Array.from({ length: n }, (_, i) => box(L.choiceAt(i, n, y), L.CHOICE));
const B = 80;
const C = 64;

describe('number sense layout (band B and C targets)', () => {
  it('quick look: the turtle and 3 or 4 answers', () => {
    checkTargets([L.TURTLE, ...choices(3)], B);
    checkTargets([L.TURTLE, ...choices(4)], B);
  });

  it('make ten: every pile apple and the empty basket; the number answers', () => {
    checkTargets([...Array.from({ length: L.PILE_SPOTS }, (_, i) => box(L.pileAt(i), L.PILE_APPLE)), box(L.EMPTY_BASKET, L.BASKET)], B);
    checkTargets([box(L.EMPTY_BASKET, L.BASKET), ...choices(4)], B);
  });

  it('make ten: the loose apples lie below the stand, and the baskets hang beside it', () => {
    const { post, foot } = L.STAND;
    // The foot is on the end of the post, under its middle.
    expect(foot.y).toBeLessThanOrEqual(L.BEAM_Y + post.height);
    expect(foot.y + foot.height).toBeGreaterThanOrEqual(L.BEAM_Y + post.height);
    expect(foot.x + foot.width / 2).toBe(post.x + post.width / 2);
    for (let i = 0; i < L.PILE_SPOTS; i++) expect(L.pileAt(i).y - L.PILE_APPLE.height / 2 - (foot.y + foot.height)).toBeGreaterThanOrEqual(20);
    for (const basket of [L.WHOLE_BASKET, L.HAVE_BASKET, L.EMPTY_BASKET]) {
      const gap = Math.max(foot.x - (basket.x + L.BASKET.width / 2), basket.x - L.BASKET.width / 2 - (foot.x + foot.width));
      expect(gap).toBeGreaterThanOrEqual(12);
    }
  });

  it('number line: ten planks', () => {
    checkTargets(Array.from({ length: PIER_PLANKS }, (_, i) => box(L.plankAt(i), L.PLANK)), B);
  });

  it('missing numbers: gaps on runs of 5 and 6, and 3 buoys', () => {
    for (const n of [5, 6]) checkTargets([...Array.from({ length: n }, (_, i) => box(L.runPlankAt(i, n), L.RUN_PLANK)), ...Array.from({ length: 3 }, (_, i) => box(L.buoyAt(i, 3), L.BUOY))], B);
  });

  it('bigger number: two cards', () => {
    checkTargets([box(L.FISH_CARDS.left, L.FISH_CARD), box(L.FISH_CARDS.right, L.FISH_CARD)], C);
  });

  it('small to big: 3 to 5 balls and their places in the row', () => {
    for (const n of [3, 4, 5]) checkTargets([...Array.from({ length: n }, (_, i) => box(L.ballAt(i, n), L.BALL)), ...Array.from({ length: n }, (_, i) => box(L.slotAt(i, n), L.BALL))], B);
  });

  it('skip counting: twelve stones', () => {
    checkTargets(Array.from({ length: SKIP_STONES }, (_, i) => box(L.stoneAt(i), L.STONE)), C);
  });
});
