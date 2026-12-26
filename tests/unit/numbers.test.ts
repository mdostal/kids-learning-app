import { describe, expect, it } from 'vitest';
import { seededRng, type Outcome } from '../../src/core/activities/rules';
import { MODES } from '../../src/core/progress';
import { NUMBER_LEVELS, levelFor, numberChoices, varied, type NumbersActivity } from '../../src/core/activities/numbers/levels';
import { hopCounts, makeStory } from '../../src/core/activities/numbers/hop';
import { CRAB_CELLS, CountTap, FlyAway, HopIn, MatchAmount, MoreOrLess, SEATS, TenFrame, seatAt } from '../../src/core/activities/numbers/games';
import * as L from '../../src/scenes/activities/numbers/layout';
import { ACTIVITY_AREA, QUESTION_NOTE } from '../../src/core/layout';

const SEEDS = [1, 2, 3, 42, 1234, 99999];
const levelsOf = (a: NumbersActivity) => NUMBER_LEVELS[a].map((_, i) => i + 1);

/** Right/wrong/hint/points/done for any activity: wrong says twice, then shows on the third; right adds a point; done only once. */
function checkLadder(first: Outcome, second: Outcome, third: Outcome): void {
  expect(first).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
  expect(second).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
  expect(third).toMatchObject({ verdict: 'wrong', hint: 'show', done: false });
}

describe('number levels and helpers', () => {
  it('Easy plays level 1, Hard the last; explicit levels are clamped', () => {
    expect(levelFor('count-tap', 'easy')).toBe(NUMBER_LEVELS['count-tap'][0]);
    expect(levelFor('count-tap', 'hard')).toBe(NUMBER_LEVELS['count-tap'][2]);
    expect(levelFor('count-tap', 'easy', 2)).toBe(NUMBER_LEVELS['count-tap'][1]);
    expect(levelFor('count-tap', 'easy', 9)).toBe(NUMBER_LEVELS['count-tap'][2]);
  });

  it.each(SEEDS)('seed %i: choices are distinct, in range, sorted, and hold the answer exactly once', (seed) => {
    const rng = seededRng(seed);
    for (let n = 1; n <= 20; n++)
      for (const count of [3, 4]) {
        const c = numberChoices(rng, n, 1, 20, count);
        expect(c).toHaveLength(count);
        expect(new Set(c).size).toBe(count);
        expect(c.filter((k) => k === n)).toHaveLength(1);
        expect([...c].sort((a, b) => a - b)).toEqual(c);
        for (const k of c) {
          expect(k).toBeGreaterThanOrEqual(1);
          expect(k).toBeLessThanOrEqual(20);
        }
      }
  });

  it.each(SEEDS)('seed %i: varied numbers never repeat back to back', (seed) => {
    const v = varied(seededRng(seed), 1, 3, 30);
    for (let i = 1; i < v.length; i++) expect(v[i]).not.toBe(v[i - 1]);
  });
});

describe('MA-01 count and tap', () => {
  it.each(SEEDS)('seed %i: every level stays in range; choices hold the answer once; L3 is a messy group', (seed) => {
    for (const lv of levelsOf('count-tap')) {
      const g = new CountTap('easy', seededRng(seed), lv);
      const c = g.config;
      expect(g.rounds).toHaveLength(c.rounds);
      for (const r of g.rounds) {
        expect(r.n).toBeGreaterThanOrEqual(c.min);
        expect(r.n).toBeLessThanOrEqual(c.max);
        expect(r.choices).toHaveLength(c.choices);
        expect(r.choices.filter((k) => k === r.n)).toHaveLength(1);
        expect(r.cells).toHaveLength(r.n);
        expect(new Set(r.cells).size).toBe(r.n);
        for (const cell of r.cells) expect(cell).toBeLessThan(CRAB_CELLS);
        if (!c.messy) expect(r.cells).toEqual([...Array(r.n).keys()]);
      }
    }
    expect(new CountTap('easy', seededRng(seed), 1).answers).toBe('dots');
    expect(new CountTap('hard', seededRng(seed)).answers).toBe('numerals');
  });

  it('a crab counts once; counting gives no points', () => {
    const g = new CountTap('easy', seededRng(7));
    const n = g.current!.n;
    expect(g.countCrab(0)).toBe(1);
    expect(g.countCrab(0)).toBeNull();
    expect(g.count).toBe(1);
    expect(g.nextCrab).toBe(n > 1 ? 1 : null);
    expect(g.countCrab(n)).toBeNull();
    for (let i = 1; i < n; i++) expect(g.countCrab(i)).toBe(i + 1);
    expect(g.nextCrab).toBeNull();
    expect(g.points).toBe(0);
  });

  it('wrong says twice, then shows on the third, and costs nothing; right earns a point and a new round; done once', () => {
    const g = new CountTap('easy', seededRng(11));
    const wrongPick = () => g.current!.choices.find((k) => k !== g.current!.n)!;
    checkLadder(g.answer(wrongPick()), g.answer(wrongPick()), g.answer(wrongPick()));
    expect(g.points).toBe(0);
    expect(g.answer(99).verdict).toBe('ignored');
    g.countCrab(0);
    const total = g.rounds.length;
    for (let i = 0; i < total; i++) {
      const out = g.answer(g.current!.n);
      expect(out).toMatchObject({ verdict: 'right', roundDone: true, done: i === total - 1 });
      expect(g.count).toBe(0); // the next round starts uncounted
      // the hint ladder starts again each round
      if (i < total - 1) expect(g.answer(wrongPick()).hint).toBe('say');
    }
    expect(g.points).toBe(total);
    expect(g.done).toBe(true);
    expect(g.answer(1)).toMatchObject({ verdict: 'ignored', done: false });
  });
});

describe('MA-02 match the amount', () => {
  it.each(SEEDS)('seed %i: buckets hold different amounts in range; each flag fits one bucket', (seed) => {
    for (const lv of levelsOf('match-amount')) {
      const g = new MatchAmount('easy', seededRng(seed), lv);
      const c = g.config;
      for (const r of g.rounds) {
        expect(r.amounts).toHaveLength(c.buckets);
        expect(new Set(r.amounts).size).toBe(c.buckets);
        for (const a of r.amounts) {
          expect(a).toBeGreaterThanOrEqual(c.min);
          expect(a).toBeLessThanOrEqual(c.max);
        }
        expect([...r.flags].sort()).toEqual([...r.amounts].sort());
        expect(r.flags).not.toEqual(r.amounts); // flags never wait right under their buckets
      }
    }
  });

  it('a wrong bucket sends the flag back with a hint (twice, then the glow on the third); each right flag is a point; done once', () => {
    const g = new MatchAmount('easy', seededRng(5));
    const flag = g.nextFlag!;
    const wrongBucket = g.current!.amounts.findIndex((a) => a !== flag);
    checkLadder(g.place(flag, wrongBucket), g.place(flag, wrongBucket), g.place(flag, wrongBucket));
    expect(g.isPlaced(flag)).toBe(false);
    expect(g.place(flag, 9).verdict).toBe('ignored');
    let points = 0;
    while (!g.done) {
      const f = g.nextFlag!;
      const out = g.place(f, g.bucketFor(f));
      expect(out.verdict).toBe('right');
      expect(g.points).toBe(++points);
    }
    expect(points).toBe(g.rounds.reduce((s, r) => s + r.flags.length, 0));
    expect(g.place(1, 0).verdict).toBe('ignored');
  });

  it('a filled bucket or a placed flag is ignored', () => {
    const g = new MatchAmount('hard', seededRng(8));
    const f = g.nextFlag!;
    const b = g.bucketFor(f);
    g.place(f, b);
    expect(g.place(f, b).verdict).toBe('ignored');
    const other = g.nextFlag!;
    expect(g.place(other, b).verdict).toBe('ignored');
  });
});

describe('MA-04 ten-frame boats', () => {
  it('seats fill left to right, top row first', () => {
    expect([0, 4, 5, 9].map(seatAt)).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 4 },
      { row: 1, col: 0 },
      { row: 1, col: 4 },
    ]);
  });

  it.each(SEEDS)('seed %i: L1 makes 1-5, L2 makes 6-10, L3 fills the boat', (seed) => {
    const ranges = [
      [1, 5],
      [6, 10],
    ];
    for (const lv of [1, 2]) {
      const g = new TenFrame('easy', seededRng(seed), lv);
      for (const r of g.rounds) {
        expect(r.task).toBe('make');
        expect(r.answer).toBe(r.n);
        expect(r.n).toBeGreaterThanOrEqual(ranges[lv - 1][0]);
        expect(r.n).toBeLessThanOrEqual(ranges[lv - 1][1]);
      }
    }
    const g = new TenFrame('hard', seededRng(seed));
    expect(g.seated).toBe(g.current!.n);
    for (const r of g.rounds) {
      expect(r.task).toBe('fill');
      expect(r.answer).toBe(SEATS - r.n);
      expect(r.answer).toBeGreaterThan(0);
      expect(r.choices.filter((k) => k === r.answer)).toHaveLength(1);
    }
  });

  it('seat, unseat and go: the wrong number gives a hint (twice, then the glow on the third); the right one sails; done once', () => {
    const g = new TenFrame('easy', seededRng(3));
    expect(g.go().verdict).toBe('ignored'); // an empty boat does not sail
    expect(g.unseat()).toBeNull();
    const n = g.current!.n;
    for (let i = 0; i <= n; i++) expect(g.seat()).toBe(i);
    checkLadder(g.go(), g.go(), g.go());
    expect(g.seated).toBe(n + 1); // a wrong go leaves the friends in their seats
    expect(g.unseat()).toBe(n);
    expect(g.points).toBe(0);
    let total = 0;
    while (!g.done) {
      const target = g.current!.n;
      while (g.seated < target) g.seat();
      expect(g.go().verdict).toBe('right');
      total++;
      expect(g.seated).toBe(0);
    }
    expect(g.points).toBe(total);
    expect(g.seat()).toBeNull();
    expect(g.go().verdict).toBe('ignored');
  });

  it('a full boat takes no more; fill rounds only take number answers', () => {
    const g = new TenFrame('easy', seededRng(4), 2);
    for (let i = 0; i < SEATS; i++) g.seat();
    expect(g.seat()).toBeNull();
    const f = new TenFrame('hard', seededRng(4));
    expect(f.seat()).toBeNull();
    expect(f.go().verdict).toBe('ignored');
    const wrongPick = f.current!.choices.find((k) => k !== f.current!.answer)!;
    expect(f.answer(wrongPick)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(f.answer(f.current!.answer).verdict).toBe('right');
    expect(f.seated).toBe(f.current!.n); // the next boat comes with its passengers
  });
});

describe('the hop-counting engine', () => {
  it.each(SEEDS)('seed %i: stories stay in range and never go below zero', (seed) => {
    const rng = seededRng(seed);
    for (let i = 0; i < 300; i++) {
      for (const max of [5, 10, 20]) {
        const add = makeStory(rng, 'add', { max, minLeft: 1 });
        expect(add.start).toBeGreaterThanOrEqual(1);
        expect(add.change).toBeGreaterThanOrEqual(1);
        expect(add.answer).toBe(add.start + add.change);
        expect(add.answer).toBeLessThanOrEqual(max);
        for (const minLeft of [0, 1]) {
          const take = makeStory(rng, 'take', { max, minLeft });
          expect(take.start).toBeLessThanOrEqual(max);
          expect(take.change).toBeGreaterThanOrEqual(1);
          expect(take.answer).toBe(take.start - take.change);
          expect(take.answer).toBeGreaterThanOrEqual(minLeft);
        }
      }
    }
  });

  it('Nubbin counts each hop: the start, then one more (or one fewer) each time', () => {
    expect(hopCounts({ op: 'add', start: 3, change: 2, answer: 5 })).toEqual([3, 4, 5]);
    expect(hopCounts({ op: 'take', start: 5, change: 3, answer: 2 })).toEqual([5, 4, 3, 2]);
  });
});

describe.each([
  ['hop-in', HopIn],
  ['fly-away', FlyAway],
] as const)('%s', (kind, Game) => {
  it.each(SEEDS)('seed %i: every level stays in range; choices hold the answer once; never negative', (seed) => {
    for (const lv of levelsOf(kind)) {
      const g = new Game('easy', seededRng(seed), lv);
      const c = levelFor(kind, 'easy', lv);
      expect(g.rounds).toHaveLength(c.rounds);
      for (let i = 0; i < g.rounds.length; i++) {
        const { story, choices } = g.rounds[i];
        expect(story.op).toBe(kind === 'hop-in' ? 'add' : 'take');
        expect(Math.max(story.start, story.answer)).toBeLessThanOrEqual(c.max);
        expect(story.answer).toBeGreaterThanOrEqual(kind === 'hop-in' ? 2 : c.minLeft);
        expect(choices.filter((k) => k === story.answer)).toHaveLength(1);
        for (const k of choices) expect(k).toBeGreaterThanOrEqual(0);
        if (i > 0) expect(story.answer).not.toBe(g.rounds[i - 1].story.answer);
      }
    }
    expect(new Game('easy', seededRng(seed)).look).toBe('dots');
    expect(new Game('hard', seededRng(seed)).look).toBe('numerals');
  });

  it('wrong says twice, then shows on the third; right is a point per story; done once', () => {
    const g = new Game('easy', seededRng(21));
    const wrongPick = () => g.current!.choices.find((k) => k !== g.current!.story.answer)!;
    checkLadder(g.answer(wrongPick()), g.answer(wrongPick()), g.answer(wrongPick()));
    expect(g.points).toBe(0);
    while (!g.done) expect(g.answer(g.current!.story.answer).verdict).toBe('right');
    expect(g.points).toBe(g.rounds.length);
    expect(g.answer(1).verdict).toBe('ignored');
  });
});

describe('MA-10 more or less', () => {
  it.each(SEEDS)('seed %i: L1 very different, L2 close, L3 fewer with one "same" round', (seed) => {
    for (const lv of levelsOf('more-or-less')) {
      const g = new MoreOrLess('easy', seededRng(seed), lv);
      const c = g.config;
      expect(g.rounds.filter((r) => r.answer === 'same')).toHaveLength(c.same);
      for (const r of g.rounds) {
        expect(r.ask).toBe(c.ask);
        for (const n of [r.left, r.right]) {
          expect(n).toBeGreaterThanOrEqual(c.min);
          expect(n).toBeLessThanOrEqual(c.max);
        }
        expect(r.choices).toHaveLength(c.same > 0 ? 3 : 2);
        if (r.answer === 'same') {
          expect(r.left).toBe(r.right);
          continue;
        }
        const gap = Math.abs(r.left - r.right);
        expect(gap).toBeGreaterThanOrEqual(c.minGap);
        expect(gap).toBeLessThanOrEqual(c.maxGap);
        const bigger = r.left > r.right ? 'left' : 'right';
        expect(r.answer === bigger).toBe(r.ask === 'more');
      }
    }
  });

  it('the bigger net is not always on one side', () => {
    const sides = new Set<string>();
    for (const seed of SEEDS) for (const r of new MoreOrLess('easy', seededRng(seed)).rounds) sides.add(r.answer);
    expect(sides).toEqual(new Set(['left', 'right']));
  });

  it('wrong says twice, then shows on the third; right is a point; "same" is only a choice on L3; done once', () => {
    const g = new MoreOrLess('easy', seededRng(2));
    expect(g.answer('same').verdict).toBe('ignored');
    const other = () => (g.current!.answer === 'left' ? 'right' : 'left');
    checkLadder(g.answer(other()), g.answer(other()), g.answer(other()));
    while (!g.done) expect(g.answer(g.current!.answer).verdict).toBe('right');
    expect(g.points).toBe(g.rounds.length);
    expect(g.answer('left').verdict).toBe('ignored');
    const hard = new MoreOrLess('hard', seededRng(2));
    while (!hard.done) expect(hard.answer(hard.current!.answer).verdict).toBe('right');
  });

  it('modes exist for every activity', () => {
    for (const m of MODES) for (const a of Object.keys(NUMBER_LEVELS).filter((k) => k !== 'about')) expect(levelFor(a as NumbersActivity, m)).toBeTruthy();
  });
});

/** Band A targets: at least 96 px each way, at least 24 px apart, inside the panel. */
function checkTargets(boxes: L.Box[]): void {
  for (const b of boxes) {
    expect(b.width).toBeGreaterThanOrEqual(96);
    expect(b.height).toBeGreaterThanOrEqual(96);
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

describe('Counting Cove layout (band A targets)', () => {
  it('count and tap: every crab spot and the answer buttons', () => {
    checkTargets([...Array.from({ length: CRAB_CELLS }, (_, c) => box(L.crabCell(c), L.CRAB)), ...choices(4)]);
    checkTargets([...Array.from({ length: CRAB_CELLS }, (_, c) => box(L.crabCell(c), L.CRAB)), ...choices(3)]);
  });

  it('match the amount: buckets and flags for 2, 3 and 4 buckets', () => {
    for (const n of [2, 3, 4])
      checkTargets([...Array.from({ length: n }, (_, i) => box(L.bucketAt(i, n), L.BUCKET)), ...Array.from({ length: n }, (_, i) => box(L.flagAt(i, n), L.FLAG))]);
  });

  it('match the amount: every shell lies on the bucket\'s side, clear of the next shell, for 1 to 10 shells', () => {
    const at = L.bucketAt(0, 4);
    // BUCKET_SIDE is measured on the bucket's picture at its own size (200 px), which is how the view draws it.
    expect(L.BUCKET.width).toBe(200);
    const { width: w, height: h } = L.BUCKET_SHELL;
    for (let n = 1; n <= 10; n++) {
      const shells = Array.from({ length: n }, (_, k) => L.shellAt(at, k, n));
      for (const [i, p] of shells.entries()) {
        const dy = p.y - at.y;
        expect(dy - h / 2).toBeGreaterThanOrEqual(L.BUCKET_SIDE.top);
        expect(dy + h / 2).toBeLessThanOrEqual(L.BUCKET_SIDE.bottom);
        // The side narrows on the way down: the shell's lower corners are the ones to check.
        expect(Math.abs(p.x - at.x) + w / 2).toBeLessThanOrEqual(L.BUCKET_SIDE.halfWidthAt(dy + h / 2));
        for (const q of shells.slice(i + 1)) expect(Math.abs(p.x - q.x) >= w || Math.abs(p.y - q.y) >= h).toBe(true);
      }
    }
  });

  it('ten-frame: the number card, the hull and the sail stand side by side, none on another', () => {
    const gap = 8;
    const hullLeft = L.BOAT.x - L.HULL.width / 2;
    const hullRight = L.BOAT.x + L.HULL.width / 2;
    expect(L.ASK_FLAG.x - L.ASK_FLAG.width / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
    expect(L.ASK_FLAG.x + L.ASK_FLAG.width / 2 + gap).toBeLessThanOrEqual(hullLeft);
    expect(hullRight + gap).toBeLessThanOrEqual(L.SAIL.x - L.SAIL.width / 2);
    expect(L.SAIL.x + L.SAIL.width / 2).toBeLessThanOrEqual(ACTIVITY_AREA.right);
  });

  it('measuring: the picture of what is asked stays inside its card', () => {
    const { w, h } = QUESTION_NOTE.bar;
    const inside = { x: w / 2 - QUESTION_NOTE.border, y: h / 2 - QUESTION_NOTE.border };
    const A = L.MEASURE_ASK;
    // Longer or shorter: two bars on one line, the long one clearly longer, and room between them.
    expect(A.bars.long.w).toBeGreaterThanOrEqual(A.bars.short.w * 2);
    expect(A.bars.short.x - A.bars.short.w / 2).toBeGreaterThanOrEqual(-inside.x);
    expect(A.bars.long.x + A.bars.long.w / 2).toBeLessThanOrEqual(inside.x);
    expect(A.bars.long.x - A.bars.long.w / 2 - (A.bars.short.x + A.bars.short.w / 2)).toBeGreaterThanOrEqual(12);
    expect(A.bars.dy + A.bars.thick / 2).toBeLessThanOrEqual(inside.y);
    // The hand stands over its bar, inside the card, and does not reach over the other bar.
    expect(A.hand.dy - A.hand.size / 2).toBeGreaterThanOrEqual(-inside.y);
    expect(A.hand.dy + A.hand.size / 2).toBeLessThanOrEqual(A.bars.dy - A.bars.thick / 2);
    expect(A.bars.short.x + A.hand.wide / 2).toBeLessThanOrEqual(A.bars.long.x - A.bars.long.w / 2);
    // Plants: three bars that grow, on one ground line, each with its number above it inside the card.
    const P = A.plants;
    expect([...P.heights]).toEqual([...P.heights].sort((a, b) => a - b));
    expect(P.base).toBeLessThanOrEqual(inside.y);
    expect(P.base - Math.max(...P.heights) - P.number - 11).toBeGreaterThanOrEqual(-inside.y);
    expect(P.xs[0] - P.width / 2).toBeGreaterThanOrEqual(-inside.x);
    expect(P.xs[2] + P.width / 2).toBeLessThanOrEqual(inside.x);
    // The block picture leaves room for its outline inside the note's picture box.
    expect(A.block.w).toBeLessThan(0.9);
    expect(A.block.h).toBeLessThan(A.block.w);
  });

  it('more or less: two dot piles and the hand stay inside the card, the hand over one pile only', () => {
    const { w, h } = QUESTION_NOTE.bar;
    const inside = { x: w / 2 - QUESTION_NOTE.border, y: h / 2 - QUESTION_NOTE.border };
    const A = L.MORE_ASK;
    const span = (p: { x: number; n: number }) => [p.x - L.morePileWidth(p.n) / 2, p.x + L.morePileWidth(p.n) / 2] as const;
    const [fewL, fewR] = span(A.piles.few);
    const [manyL, manyR] = span(A.piles.many);
    // Few on the left, many on the right, a clear gap between, all inside the card.
    expect(A.piles.many.n).toBeGreaterThanOrEqual(A.piles.few.n * 2);
    expect(fewL).toBeGreaterThanOrEqual(-inside.x);
    expect(manyR).toBeLessThanOrEqual(inside.x);
    expect(manyL - fewR).toBeGreaterThanOrEqual(16);
    expect(A.dy + A.dot.r).toBeLessThanOrEqual(inside.y);
    // The hand sits above the dots, inside the card, and over either pile it stays clear of the other.
    expect(A.hand.dy - A.hand.size / 2).toBeGreaterThanOrEqual(-inside.y);
    expect(A.hand.dy + A.hand.size / 2).toBeLessThanOrEqual(A.dy - A.dot.r);
    expect(A.piles.few.x + A.hand.wide / 2).toBeLessThan(manyL);
    expect(A.piles.many.x - A.hand.wide / 2).toBeGreaterThan(fewR);
  });

  it('heavier or lighter: the little balance and its hand stay inside the card', () => {
    const { w, h } = QUESTION_NOTE.bar;
    const inside = { x: w / 2 - QUESTION_NOTE.border, y: h / 2 - QUESTION_NOTE.border };
    const B = L.BALANCE_ASK;
    // The beam tips: the low pan (on whichever side the big balance sank) sits clearly lower.
    expect(B.pan.low - B.pan.high).toBeGreaterThanOrEqual(12);
    expect(B.pan.x + B.pan.w / 2).toBeLessThanOrEqual(inside.x);
    expect(B.pan.low + B.pan.thick / 2).toBeLessThanOrEqual(inside.y);
    expect(B.post.foot).toBeLessThanOrEqual(inside.y);
    // Over either pan the hand's top stays inside the card and it does not reach the middle post.
    for (const panY of [B.pan.low, B.pan.high]) {
      const tip = panY - B.pan.thick / 2 - B.hand.gap;
      expect(tip - B.hand.size).toBeGreaterThanOrEqual(-inside.y);
    }
    expect(B.pan.x - B.hand.wide / 2).toBeGreaterThan(B.post.w / 2);
  });

  it('ten-frame: ten seats, the sail and the fill answers', () => {
    const seats = Array.from({ length: SEATS }, (_, i) => box(L.seatPos(i), L.SEAT));
    checkTargets([...seats, L.SAIL]);
    checkTargets([...seats, ...choices(3, L.FILL_CHOICE_Y)]);
  });

  it('hop in and fly away: answer buttons', () => {
    checkTargets(choices(3));
    checkTargets(choices(4));
  });

  it('more or less: two nets and "the same"', () => {
    checkTargets([box(L.NETS.left, L.NET), box(L.NETS.right, L.NET), L.SAME]);
  });
});
