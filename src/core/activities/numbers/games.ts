/**
 * Counting Cove rules (docs/plan/activities.md section 5.3), one class per
 * activity, no Phaser. Every problem comes from content/numbers/levels.json.
 *
 * MA-01 count-tap, MA-02 match-amount, MA-04 ten-frame, MA-05 hop-in,
 * MA-06 fly-away, MA-10 more-or-less.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';
import { HopGame } from './hop';
import { levelFor, numberChoices, varied, type AnswerLook } from './levels';

/** Spots crabs can stand on, in reading order (count-tap lays them out on this grid). */
export const CRAB_CELLS = 24;

export interface CountTapRound {
  n: number;
  choices: number[];
  /** Which grid cells the crabs stand on: in order on easy levels, scattered in a messy group on L3. */
  cells: number[];
}

/**
 * MA-01 Count and tap: crabs scuttle onto a rock; the child taps each crab
 * to count it (a crab counts once), then taps how many.
 */
export class CountTap extends Activity {
  readonly config: ReturnType<typeof levelFor<'count-tap'>>;
  readonly rounds: CountTapRound[];
  round = 0;
  /** Crabs counted in this round, by their index. */
  private readonly counted = new Set<number>();

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('count-tap', mode, level));
    this.rounds = varied(rng, c.min, c.max, c.rounds).map((n) => ({
      n,
      choices: numberChoices(rng, n, c.min, c.max, c.choices),
      cells: c.messy ? shuffle(rng, [...Array(CRAB_CELLS).keys()]).slice(0, n) : [...Array(n).keys()],
    }));
  }

  get answers(): AnswerLook {
    return this.config.answers as AnswerLook;
  }

  get current(): CountTapRound | undefined {
    return this.rounds[this.round];
  }

  /** How many crabs are counted so far. */
  get count(): number {
    return this.counted.size;
  }

  isCounted(i: number): boolean {
    return this.counted.has(i);
  }

  /** Tap crab i: returns the number Nubbin says, or null when it was already counted (no crab counts twice). */
  countCrab(i: number): number | null {
    const r = this.current;
    if (this.done || !r || i < 0 || i >= r.n || this.counted.has(i)) return null;
    this.counted.add(i);
    return this.counted.size;
  }

  /** The first crab not counted yet, or null. */
  get nextCrab(): number | null {
    const r = this.current;
    if (!r) return null;
    for (let i = 0; i < r.n; i++) if (!this.counted.has(i)) return i;
    return null;
  }

  answer(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.choices.includes(k)) return IGNORED;
    if (k !== r.n) return this.wrong();
    this.round++;
    this.counted.clear();
    return this.right(true, this.round >= this.rounds.length);
  }
}

export interface MatchRound {
  /** Shells in each bucket, left to right; all different. */
  amounts: number[];
  /** The numeral flags in the order they wait on the sand; one for each bucket. */
  flags: number[];
}

/** MA-02 Match the amount: drag each numeral flag to the bucket with that many shells. */
export class MatchAmount extends Activity {
  readonly config: ReturnType<typeof levelFor<'match-amount'>>;
  readonly rounds: MatchRound[];
  round = 0;
  /** Bucket index for each flag placed this round. */
  private readonly placed = new Map<number, number>();

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('match-amount', mode, level));
    const range = Array.from({ length: c.max - c.min + 1 }, (_, i) => c.min + i);
    const rounds: MatchRound[] = [];
    while (rounds.length < c.rounds) {
      const amounts = shuffle(rng, range).slice(0, c.buckets);
      const prev = rounds[rounds.length - 1];
      // A new set of buckets each round (with only three numbers, at least a new order).
      if (prev && prev.amounts.join() === amounts.join()) continue;
      let flags = shuffle(rng, amounts);
      if (flags.join() === amounts.join()) flags = [...flags.slice(1), flags[0]];
      rounds.push({ amounts, flags });
    }
    this.rounds = rounds;
  }

  get current(): MatchRound | undefined {
    return this.rounds[this.round];
  }

  isPlaced(flag: number): boolean {
    return this.placed.has(flag);
  }

  /** The bucket a flag belongs in. */
  bucketFor(flag: number): number {
    return this.current?.amounts.indexOf(flag) ?? -1;
  }

  /** The first flag still on the sand, or null. */
  get nextFlag(): number | null {
    return this.current?.flags.find((f) => !this.placed.has(f)) ?? null;
  }

  /** Drop a flag on a bucket. A wrong bucket sends the flag back; a full bucket or a placed flag is ignored. */
  place(flag: number, bucket: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.flags.includes(flag) || this.placed.has(flag)) return IGNORED;
    if (bucket < 0 || bucket >= r.amounts.length || [...this.placed.values()].includes(bucket)) return IGNORED;
    if (r.amounts[bucket] !== flag) return this.wrong();
    this.placed.set(flag, bucket);
    const roundDone = this.placed.size === r.flags.length;
    if (roundDone) {
      this.round++;
      this.placed.clear();
    }
    return this.right(roundDone, roundDone && this.round >= this.rounds.length);
  }
}

/** Ten seats in two rows of five. */
export const SEATS = 10;
export const SEATS_PER_ROW = 5;

/** Seat i's row and column: seats fill left to right, top row first. */
export function seatAt(i: number): { row: number; col: number } {
  return { row: Math.floor(i / SEATS_PER_ROW), col: i % SEATS_PER_ROW };
}

export interface TenFrameRound {
  /** make: seat n passengers. fill: n are seated; how many more fill the boat? */
  task: 'make' | 'fill';
  n: number;
  /** The answer: n for make, 10 - n for fill. */
  answer: number;
  /** Number buttons for fill rounds. */
  choices: number[];
}

/**
 * MA-04 Ten-frame boats: a boat has 10 seats in two rows of 5. L1 and L2:
 * tap seats to seat the number Nubbin asks for (a tap on an empty seat seats
 * the next passenger, left to right, top row first; a tap on a passenger
 * sends the last one off), then tap the sail to go. L3: some are seated;
 * tap how many more fill the boat.
 */
export class TenFrame extends Activity {
  readonly config: ReturnType<typeof levelFor<'ten-frame'>>;
  readonly rounds: TenFrameRound[];
  round = 0;
  /** Passengers seated in the boat this round. */
  seated = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('ten-frame', mode, level));
    const task = c.task as 'make' | 'fill';
    this.rounds = varied(rng, c.min, c.max, c.rounds).map((n) => {
      const answer = task === 'make' ? n : SEATS - n;
      return { task, n, answer, choices: task === 'fill' ? numberChoices(rng, answer, 1, SEATS - 1, c.choices) : [] };
    });
    this.seated = this.current?.task === 'fill' ? this.current.n : 0;
  }

  get current(): TenFrameRound | undefined {
    return this.rounds[this.round];
  }

  /** Seat the next passenger; returns the seat it took, or null when the boat is full or this is a fill round. */
  seat(): number | null {
    const r = this.current;
    if (this.done || !r || r.task !== 'make' || this.seated >= SEATS) return null;
    return this.seated++;
  }

  /** Send the last passenger back; returns the seat it left, or null. */
  unseat(): number | null {
    const r = this.current;
    if (this.done || !r || r.task !== 'make' || this.seated === 0) return null;
    return --this.seated;
  }

  /** Tap the sail: right when the boat has just the passengers asked for. */
  go(): Outcome {
    const r = this.current;
    if (this.done || !r || r.task !== 'make' || this.seated === 0) return IGNORED;
    if (this.seated !== r.answer) return this.wrong();
    return this.next();
  }

  /** Fill rounds: tap how many more fill the boat. */
  answer(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || r.task !== 'fill' || !r.choices.includes(k)) return IGNORED;
    if (k !== r.answer) return this.wrong();
    return this.next();
  }

  private next(): Outcome {
    this.round++;
    const r = this.current;
    this.seated = r?.task === 'fill' ? r.n : 0;
    return this.right(true, this.round >= this.rounds.length);
  }
}

/** MA-05 Hop in: frogs on a log, more hop on one by one; how many now? */
export class HopIn extends HopGame {
  readonly look: AnswerLook;

  constructor(mode: Mode, rng: Rng, level?: number) {
    const c = levelFor('hop-in', mode, level);
    super(mode, rng, 'add', c);
    this.look = c.answers as AnswerLook;
  }
}

/** MA-06 Fly away: birds on a wire, some fly away one by one; how many are left? Never below zero. */
export class FlyAway extends HopGame {
  readonly look: AnswerLook;

  constructor(mode: Mode, rng: Rng, level?: number) {
    const c = levelFor('fly-away', mode, level);
    super(mode, rng, 'take', c);
    this.look = c.answers as AnswerLook;
  }
}

export type Net = 'left' | 'right' | 'same';

export interface MoreLessRound {
  left: number;
  right: number;
  ask: 'more' | 'fewer';
  /** What the child can tap: the two nets, and "the same" on L3. */
  choices: Net[];
  answer: Net;
}

/**
 * MA-10 More or less: two nets of fish; tap the one with more (or fewer).
 * L1 very different amounts, L2 close ones, L3 asks for fewer and adds "the
 * same" as a third choice (one round has the same in both nets).
 */
export class MoreOrLess extends Activity {
  readonly config: ReturnType<typeof levelFor<'more-or-less'>>;
  readonly rounds: MoreLessRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('more-or-less', mode, level));
    const ask = c.ask as 'more' | 'fewer';
    const choices: Net[] = c.same > 0 ? ['left', 'right', 'same'] : ['left', 'right'];
    const sameRounds = new Set(shuffle(rng, [...Array(c.rounds).keys()]).slice(0, c.same));
    this.rounds = [];
    for (let i = 0; i < c.rounds; i++) {
      if (sameRounds.has(i)) {
        const n = randInt(rng, c.min, c.max);
        this.rounds.push({ left: n, right: n, ask, choices, answer: 'same' });
        continue;
      }
      const gap = randInt(rng, c.minGap, Math.min(c.maxGap, c.max - c.min));
      const small = randInt(rng, c.min, c.max - gap);
      const big = small + gap;
      // The answer net moves around so it is not always on one side.
      const bigLeft = rng() < 0.5;
      const [left, right] = bigLeft ? [big, small] : [small, big];
      const answer: Net = (ask === 'more') === bigLeft ? 'left' : 'right';
      this.rounds.push({ left, right, ask, choices, answer });
    }
  }

  get current(): MoreLessRound | undefined {
    return this.rounds[this.round];
  }

  answer(choice: Net): Outcome {
    const r = this.current;
    if (this.done || !r || !r.choices.includes(choice)) return IGNORED;
    if (choice !== r.answer) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}
