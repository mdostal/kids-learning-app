/**
 * Shared rules for every learning activity (README Structure: "no failure
 * screens. Wrong answers get a gentle hint and retry").
 *
 * An activity is plain logic with no Phaser: the scene asks it what a tap
 * means and gets an Outcome back. A right answer earns a point; a wrong one
 * never takes anything away, it only climbs the hint ladder: first a spoken
 * hint, then the hint plus "show me" (the right answer glows). Finishing the
 * activity earns its star (the scene saves it with Progress.complete).
 */

import type { Mode } from '../progress';

export type Verdict = 'right' | 'wrong' | 'ignored';

/** How much help to give after a wrong answer. */
export type HintLevel = 'none' | 'say' | 'show';

export interface Outcome {
  verdict: Verdict;
  hint: HintLevel;
  /** The whole activity is finished: time for the star. */
  done: boolean;
  /** The current round was just finished (activities with rounds). */
  roundDone: boolean;
}

export const IGNORED: Outcome = { verdict: 'ignored', hint: 'none', done: false, roundDone: false };

/** Counts wrong tries within one round: 1st wrong says a hint, 2nd and later also show the answer. */
export class HintLadder {
  private wrongs = 0;

  wrong(): HintLevel {
    this.wrongs++;
    return this.wrongs >= 2 ? 'show' : 'say';
  }

  /** Play: the glow is on from the first wrong tap. */
  show(): HintLevel {
    this.wrongs++;
    return 'show';
  }

  reset(): void {
    this.wrongs = 0;
  }

  get tries(): number {
    return this.wrongs;
  }
}

/** Base for activities: points, hints and the star. */
export abstract class Activity {
  readonly hints = new HintLadder();
  /** One point per right answer. Wrong answers never take points away. */
  points = 0;
  done = false;

  constructor(readonly mode: Mode) {}

  /** A star is earned once the activity is done. */
  get star(): boolean {
    return this.done;
  }

  protected right(roundDone: boolean, done: boolean): Outcome {
    this.points++;
    if (roundDone) this.hints.reset();
    if (done) this.done = true;
    return { verdict: 'right', hint: 'none', done, roundDone };
  }

  protected wrong(): Outcome {
    const hint = this.mode === 'play' ? this.hints.show() : this.hints.wrong();
    return { verdict: 'wrong', hint, done: false, roundDone: false };
  }
}

/** A small seeded random generator (mulberry32), so rounds are testable. */
export type Rng = () => number;

export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Colors the Christmas activities use, each one a palette color with a spoken name. */
export const XMAS_COLORS = ['red', 'blue', 'yellow', 'purple', 'orange'] as const;
export type XmasColor = (typeof XMAS_COLORS)[number];
