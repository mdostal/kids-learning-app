/**
 * Number sense (story K12, plan section 5.3): quick look, make five and ten,
 * number line jumps, missing numbers, the hungry fish, small to big and skip
 * counting. Plain rules with no Phaser, like games.ts: the views ask what a
 * tap means and get an Outcome back. Every problem is generated from
 * content/numbers/levels.json with a seeded random generator.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';
import { levelFor, numberChoices, varied, type AnswerLook } from './levels';

/** A right answer that finishes one part of a round: a point, and the next part starts its hints afresh. */
abstract class StepActivity extends Activity {
  protected stepDone(): Outcome {
    this.hints.reset();
    return this.right(false, false);
  }
}

/** A dot on the turtle's shell, in shell units: x and y from -1 to 1. */
export interface Dot {
  x: number;
  y: number;
}

/** How long the dots show before the turtle tucks in (doubled when calm, plan MA-03 A11y). */
export const LOOK_MS = 2000;
export function lookMs(calm: boolean): number {
  return calm ? LOOK_MS * 2 : LOOK_MS;
}

/** Dice faces 1 to 6 on a 3 x 3 grid (-1, 0, 1), the patterns children know from games. */
const DICE: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** Spots a scattered dot may take: a loose 4 x 3 grid, nudged, so dots never touch. */
const SCATTER: Dot[] = Array.from({ length: 12 }, (_, i) => ({ x: -0.75 + (i % 4) * 0.5, y: -0.6 + Math.floor(i / 4) * 0.6 }));

/** The smallest distance between two dot centres, in shell units (the view sizes dots under half of it). */
export const DOT_GAP = 0.3;

export function dicePattern(n: number, cx = 0, half = 0.5): Dot[] {
  return DICE[n].map(([x, y]) => ({ x: cx + x * half, y: y * half }));
}

/** n dots: a dice face, a scatter, or (n from 6 to 10) a five face and a second face side by side. */
export function dotPattern(rng: Rng, n: number, look: 'dice' | 'scatter' | 'groups'): Dot[] {
  if (look === 'dice') return dicePattern(n);
  if (look === 'scatter') {
    return shuffle(rng, SCATTER)
      .slice(0, n)
      .map((d) => ({ x: d.x + (rng() - 0.5) * 0.12, y: d.y + (rng() - 0.5) * 0.12 }));
  }
  if (n <= 5) return dicePattern(n);
  return [...dicePattern(5, -0.5, 0.3), ...dicePattern(n - 5, 0.5, 0.3)];
}

export interface QuickLookRound {
  n: number;
  dots: Dot[];
  choices: number[];
}

/** MA-03 Quick look: dots show on a turtle's shell, then it tucks in; tap how many. Peeking is free and unlimited. */
export class QuickLook extends Activity {
  readonly config: ReturnType<typeof levelFor<'quick-look'>>;
  readonly look: AnswerLook;
  readonly rounds: QuickLookRound[];
  round = 0;
  /** Peeks this round (they never cost anything; the grown-up report could show them later). */
  peeks = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('quick-look', mode, level));
    this.look = c.answers as AnswerLook;
    const pattern = c.look as 'dice' | 'scatter' | 'groups';
    this.rounds = varied(rng, c.min, c.max, c.rounds).map((n) => ({
      n,
      dots: dotPattern(rng, n, pattern),
      choices: numberChoices(rng, n, Math.max(1, c.min - 1), c.max, c.choices),
    }));
  }

  get current(): QuickLookRound | undefined {
    return this.rounds[this.round];
  }

  /** Tap the turtle: it peeks out again. */
  peek(): boolean {
    if (this.done || !this.current) return false;
    this.peeks++;
    return true;
  }

  answer(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.choices.includes(k)) return IGNORED;
    if (k !== r.n) return this.wrong();
    this.round++;
    this.peeks = 0;
    return this.right(true, this.round >= this.rounds.length);
  }
}

export interface MakeTenRound {
  task: 'drag' | 'numbers';
  /** The whole: 5 or 10. */
  total: number;
  /** Apples already in the first basket. */
  have: number;
  /** How many go with it: total - have. */
  need: number;
  /** Apples waiting by the balance (drag rounds: two more than needed, so the child has to stop at level). */
  pile: number;
  /** Number buttons (numbers rounds). */
  choices: number[];
}

/**
 * MA-07 Make five, make ten: one side of the balance holds the whole (5 or
 * 10), the other two baskets, one with some apples and one empty. Drag apples
 * into the empty basket until the balance is level; the round ends the moment
 * it is (an apple past level would be a wrong try, but play never gets there).
 * L3 asks the number that goes with one to make ten, numerals only.
 */
export class MakeTen extends Activity {
  readonly config: ReturnType<typeof levelFor<'make-ten'>>;
  readonly rounds: MakeTenRound[];
  round = 0;
  /** Apples in the empty basket this round. */
  added = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('make-ten', mode, level));
    const task = c.task as 'drag' | 'numbers';
    this.rounds = varied(rng, c.min, c.max, c.rounds).map((have) => {
      const need = c.total - have;
      return { task, total: c.total, have, need, pile: need + 2, choices: task === 'numbers' ? numberChoices(rng, need, 1, c.total - 1, c.choices) : [] };
    });
  }

  get current(): MakeTenRound | undefined {
    return this.rounds[this.round];
  }

  /** Which way the balance leans: below 0 the whole is heavier, above 0 the baskets are. */
  get lean(): number {
    const r = this.current;
    return r ? r.have + this.added - r.total : 0;
  }

  /** Put one more apple in the empty basket. Level ends the round (right); past level would be wrong. */
  add(): Outcome {
    const r = this.current;
    if (this.done || !r || r.task !== 'drag') return IGNORED;
    if (this.added >= r.need) return this.wrong();
    this.added++;
    if (this.added < r.need) return { verdict: 'right', hint: 'none', done: false, roundDone: false };
    return this.next();
  }

  /** Numbers rounds: tap the number that goes with `have` to make the whole. */
  answer(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || r.task !== 'numbers' || !r.choices.includes(k)) return IGNORED;
    if (k !== r.need) return this.wrong();
    return this.next();
  }

  private next(): Outcome {
    this.round++;
    this.added = 0;
    return this.right(true, this.round >= this.rounds.length);
  }
}

/** How many planks of the pier show at once (all of them at least 80 px wide, plan band B). */
export const PIER_PLANKS = 10;

export interface NumberLineRound {
  start: number;
  /** One or two jumps: positive forward, negative back. */
  jumps: number[];
  /** The first plank shown: planks lo to lo + PIER_PLANKS - 1 hold every spot the frog visits. */
  lo: number;
}

/** MA-08 Number line jumps: the frog stands on a plank; "jump 3 forward"; tap the plank it lands on. */
export class NumberLine extends StepActivity {
  readonly config: ReturnType<typeof levelFor<'number-line'>>;
  readonly rounds: NumberLineRound[];
  round = 0;
  /** The jump being asked within this round. */
  step = 0;
  /** Where the frog stands now. */
  at: number;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('number-line', mode, level));
    this.rounds = [];
    while (this.rounds.length < c.rounds) {
      const start = randInt(rng, 0, c.max);
      const jumps: number[] = [];
      let pos = start;
      for (let j = 0; j < c.jumps; j++) {
        const size = randInt(rng, c.minJump, c.maxJump);
        // Back jumps only from L2; then each jump goes whichever way fits, a coin toss when both do.
        const canBack = c.back && pos - size >= 0;
        const canForward = pos + size <= c.max;
        if (!canBack && !canForward) break;
        const back = canBack && (!canForward || rng() < 0.5);
        jumps.push(back ? -size : size);
        pos += back ? -size : size;
      }
      if (jumps.length < c.jumps) continue;
      const spots = [start, ...jumps.map((_, j) => start + jumps.slice(0, j + 1).reduce((a, b) => a + b, 0))];
      const min = Math.min(...spots);
      const max = Math.max(...spots);
      if (max - min > PIER_PLANKS - 1) continue;
      const prev = this.rounds[this.rounds.length - 1];
      if (prev && prev.start === start && prev.jumps.join() === jumps.join()) continue;
      this.rounds.push({ start, jumps, lo: Math.max(0, max - (PIER_PLANKS - 1)) });
    }
    this.at = this.rounds[0].start;
  }

  get current(): NumberLineRound | undefined {
    return this.rounds[this.round];
  }

  /** The jump asked now (signed), or 0 when done. */
  get jump(): number {
    return this.current?.jumps[this.step] ?? 0;
  }

  /** The plank the frog will land on. */
  get landing(): number {
    return this.at + this.jump;
  }

  /** The planks showing this round. */
  get planks(): number[] {
    const r = this.current;
    return r ? Array.from({ length: PIER_PLANKS }, (_, i) => r.lo + i) : [];
  }

  answer(plank: number): Outcome {
    const r = this.current;
    if (this.done || !r || !this.planks.includes(plank)) return IGNORED;
    if (plank !== this.landing) return this.wrong();
    this.at = plank;
    this.step++;
    if (this.step < r.jumps.length) return this.stepDone();
    this.round++;
    this.step = 0;
    if (this.current) this.at = this.current.start;
    return this.right(true, this.round >= this.rounds.length);
  }
}

export interface MissingRound {
  /** The numbers along the pier, in the order shown (counting up, or back on L3). */
  run: number[];
  /** Indexes in `run` that are gaps. */
  gaps: number[];
  /** Buoys to drag, left to right: the missing numbers and a few that don't fit. */
  buoys: number[];
}

/** Numbers near the answers (not shown on the pier) that make good wrong buoys. */
function decoys(rng: Rng, run: number[], answers: number[], count: number, min: number, max: number): number[] {
  const shown = new Set(run);
  const near = shuffle(rng, [...new Set(answers.flatMap((a) => [a - 2, a + 2, run[0] - 1, run[run.length - 1] + 1]))]).filter((k) => k >= min && k <= max && !shown.has(k));
  const far = shuffle(rng, Array.from({ length: max - min + 1 }, (_, i) => min + i)).filter((k) => !shown.has(k) && !near.includes(k));
  return [...near, ...far].slice(0, count);
}

/** MA-09 Missing numbers: a run of numbered planks with gaps; drag the right buoy into each gap. */
export class MissingNumber extends StepActivity {
  readonly config: ReturnType<typeof levelFor<'missing-number'>>;
  readonly rounds: MissingRound[];
  round = 0;
  private readonly filled = new Set<number>();

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('missing-number', mode, level));
    const back = c.order === 'down';
    this.rounds = [];
    while (this.rounds.length < c.rounds) {
      const first = randInt(rng, c.min, c.max - c.length + 1);
      const up = Array.from({ length: c.length }, (_, i) => first + i);
      const run = back ? up.reverse() : up;
      // Never the first plank: a child needs a number to count on from.
      const gaps = shuffle(rng, Array.from({ length: c.length - 1 }, (_, i) => i + 1))
        .slice(0, c.gaps)
        .sort((a, b) => a - b);
      if (gaps.some((g, i) => i > 0 && g === gaps[i - 1] + 1)) continue; // two gaps side by side are too hard
      const prev = this.rounds[this.rounds.length - 1];
      if (prev && prev.run[0] === run[0]) continue;
      const answers = gaps.map((g) => run[g]);
      const buoys = shuffle(rng, [...answers, ...decoys(rng, run, answers, c.decoys, c.min, c.max)]);
      this.rounds.push({ run, gaps, buoys });
    }
  }

  get current(): MissingRound | undefined {
    return this.rounds[this.round];
  }

  isFilled(gap: number): boolean {
    return this.filled.has(gap);
  }

  /** The first gap still empty (left to right), or -1. */
  get nextGap(): number {
    return this.current?.gaps.find((g) => !this.filled.has(g)) ?? -1;
  }

  /** Drop buoy `n` in gap `gap` (an index into the run). */
  place(n: number, gap: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.buoys.includes(n) || !r.gaps.includes(gap) || this.filled.has(gap)) return IGNORED;
    if (r.gaps.some((g) => this.filled.has(g) && r.run[g] === n)) return IGNORED;
    if (r.run[gap] !== n) return this.wrong();
    this.filled.add(gap);
    if (this.filled.size < r.gaps.length) return this.stepDone();
    this.filled.clear();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}

export interface FishRound {
  left: number;
  right: number;
  answer: 'left' | 'right';
}

/** MA-11 Bigger number: two numbers, and a hungry fish that always wants the bigger one. On L3 the fish becomes the sign. */
export class HungryFish extends Activity {
  readonly config: ReturnType<typeof levelFor<'hungry-fish'>>;
  readonly rounds: FishRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('hungry-fish', mode, level));
    this.rounds = [];
    let lastBigLeft: boolean | null = null;
    let sameSide = 0;
    while (this.rounds.length < c.rounds) {
      const a = randInt(rng, c.min, c.max);
      const b = randInt(rng, c.min, c.max);
      if (a === b) continue;
      const bigLeft = a > b;
      // The bigger number moves around: never on one side more than twice in a row.
      if (bigLeft === lastBigLeft && sameSide >= 2) continue;
      sameSide = bigLeft === lastBigLeft ? sameSide + 1 : 1;
      lastBigLeft = bigLeft;
      this.rounds.push({ left: a, right: b, answer: bigLeft ? 'left' : 'right' });
    }
  }

  get current(): FishRound | undefined {
    return this.rounds[this.round];
  }

  /** The sign between the two numbers (L3 shows it once the fish has eaten). */
  static sign(r: FishRound): '>' | '<' {
    return r.left > r.right ? '>' : '<';
  }

  answer(side: 'left' | 'right'): Outcome {
    const r = this.current;
    if (this.done || !r) return IGNORED;
    if (side !== r.answer) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}

export interface OrderRound {
  /** The numbers the seals hold, left to right. */
  balls: number[];
  /** The order they go in the row. */
  sorted: number[];
}

/** MA-12 Small to big: seals hold number balls; put them in a row, smallest first (L3 biggest first). */
export class OrderNumbers extends StepActivity {
  readonly config: ReturnType<typeof levelFor<'order-numbers'>>;
  readonly rounds: OrderRound[];
  round = 0;
  /** How many balls are in the row this round. */
  placed = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('order-numbers', mode, level));
    const down = c.order === 'down';
    this.rounds = [];
    while (this.rounds.length < c.rounds) {
      const picked = shuffle(rng, Array.from({ length: c.max - c.min + 1 }, (_, i) => c.min + i)).slice(0, c.count);
      const sorted = [...picked].sort((a, b) => (down ? b - a : a - b));
      // The seals never start in order already.
      if (picked.join() === sorted.join()) continue;
      this.rounds.push({ balls: picked, sorted });
    }
  }

  get current(): OrderRound | undefined {
    return this.rounds[this.round];
  }

  /** The ball that goes in the row next. */
  get next(): number | undefined {
    return this.current?.sorted[this.placed];
  }

  isPlaced(n: number): boolean {
    const r = this.current;
    return !!r && r.sorted.indexOf(n) >= 0 && r.sorted.indexOf(n) < this.placed;
  }

  /** Put ball `n` in the next place in the row. */
  place(n: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.balls.includes(n) || this.isPlaced(n)) return IGNORED;
    if (n !== this.next) return this.wrong();
    this.placed++;
    if (this.placed < r.sorted.length) return this.stepDone();
    this.placed = 0;
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}

export interface SkipRound {
  /** The numbers to tap, in order (step, 2 step, ... up to the last). */
  path: number[];
  /** Every stone, in grid order: the path and a few numbers that are not on it. */
  stones: number[];
}

/** Stones in the river: a grid of 6 x 2. */
export const SKIP_STONES = 12;

/** MA-16 Skip counting: stepping stones across the water; tap them in skip order (10, 20, 30) to cross. */
export class SkipCount extends StepActivity {
  readonly config: ReturnType<typeof levelFor<'skip-count'>>;
  readonly rounds: SkipRound[];
  round = 0;
  /** Stones crossed this round. */
  crossed = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('skip-count', mode, level));
    const path = Array.from({ length: Math.floor(c.to / c.step) }, (_, i) => (i + 1) * c.step);
    const off = Array.from({ length: c.to - 1 }, (_, i) => i + 1).filter((k) => k % c.step !== 0);
    this.rounds = Array.from({ length: c.rounds }, () => {
      const extra = shuffle(rng, off).slice(0, Math.min(c.decoys, SKIP_STONES - path.length));
      return { path, stones: shuffle(rng, [...path, ...extra]) };
    });
  }

  get current(): SkipRound | undefined {
    return this.rounds[this.round];
  }

  /** The number to tap next. */
  get next(): number | undefined {
    return this.current?.path[this.crossed];
  }

  isCrossed(n: number): boolean {
    const r = this.current;
    return !!r && r.path.indexOf(n) >= 0 && r.path.indexOf(n) < this.crossed;
  }

  tap(n: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.stones.includes(n) || this.isCrossed(n)) return IGNORED;
    if (n !== this.next) return this.wrong();
    this.crossed++;
    if (this.crossed < r.path.length) return this.stepDone();
    this.crossed = 0;
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}
