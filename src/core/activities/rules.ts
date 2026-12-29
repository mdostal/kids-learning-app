/**
 * Shared rules for every learning activity (README Structure: "no failure
 * screens. Wrong answers get a gentle hint and retry").
 *
 * An activity is plain logic with no Phaser: the scene asks it what a tap
 * means and gets an Outcome back. A right answer earns a point; a wrong one
 * never takes anything away, it only climbs the hint ladder: a spoken hint on
 * the first and second wrong tries, and from the third the hint plus "show me"
 * (the right answer glows). Finishing the activity earns its star (the scene
 * saves it with Progress.complete).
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

/**
 * A game that cannot load what it needs, for a child a grown-up has locked to that one game: it
 * opens again by itself this many times at most, this far apart, and then closes as after the X
 * (a game she can leave closes at once).
 */
export const CANNOT_LOAD = { reopens: 3, waitMs: 2000 } as const;

/**
 * How many wrong tries in a round before the right answer is shown (it glows). Founder, 2026-12-25:
 * "they have to get it wrong three times before we're going to give them a hint", after a child
 * found that fast wrong taps lit the answer up (in Play on the first wrong tap, else on the second).
 * The same in every way of playing: Easy, Hard and Play.
 */
export const WRONGS_BEFORE_SHOW = 3;

/**
 * The writing games keep their own count: what glows there is not an answer to pick but where the
 * pencil starts and which way it goes, and a child has to draw the stroke either way. The first
 * not-yet says the hint, the second shows the model, the third counts once the model has drawn itself.
 */
export const WRITING_TRIES_BEFORE_SHOW = 2;

/**
 * The spin games judge by themselves: a block left resting on a wrong letter is a try, though nobody
 * tapped. Two unasked "hmm"s before any help would be a long wait for a child who is stuck, so the
 * first rest says the hint and the second shows the letter, as before.
 */
export const RESTING_TRIES_BEFORE_SHOW = 2;

/**
 * For the child's record (which level comes next), a round counts as "needed the answer shown" from
 * the second wrong try, as it always has. Showing the answer moved to the third try; the record did
 * not move with it, or a child who finds every answer by trying each in turn would look as if she
 * knew it, and the game would never get easier for her.
 */
export const WRONGS_THAT_COUNT_AS_SHOWN = 2;

/** Counts wrong tries within one round: the 1st and 2nd say a hint, the 3rd and later also show the answer. */
export class HintLadder {
  private wrongs = 0;

  constructor(private readonly showAt: number = WRONGS_BEFORE_SHOW) {}

  wrong(): HintLevel {
    this.wrongs++;
    return this.wrongs >= this.showAt ? 'show' : 'say';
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
  readonly hints: HintLadder;
  /** One point per right answer. Wrong answers never take points away. */
  points = 0;
  done = false;

  /** `showAt`: the wrong try on which the answer is shown (the writing games pass their own). */
  constructor(readonly mode: Mode, showAt: number = WRONGS_BEFORE_SHOW) {
    this.hints = new HintLadder(showAt);
  }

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
    const hint = this.hints.wrong();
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
