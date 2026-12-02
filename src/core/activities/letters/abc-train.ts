/**
 * SP-05 ABC train: capital letters ride on train cars, some cars are empty;
 * the child drags the missing letters into place, then the train toots off
 * saying its letters in order.
 *
 * L1: 1 gap in a run of 4 (A B _ D). L2: 2 gaps in a run of 6.
 * L3: 5 letters, all shuffled, put in order.
 * Runs can start anywhere from A to V (and always end by Z).
 */

import type { Mode } from '../../progress';
import { UPPER } from '../../letters/strokes';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';
import { levelFor } from './words';

export interface TrainRound {
  /** The letters of the run, in order. */
  run: string[];
  /** Indexes of the empty cars. */
  gaps: number[];
  /** The loose letters to place, in the order shown. */
  loose: string[];
  /** Indexes of gaps already filled. */
  filled: Set<number>;
}

/** The last letter a run may start on. */
export const LAST_START = 'V';

export class AbcTrain extends Activity {
  readonly rounds: TrainRound[];
  readonly config: ReturnType<typeof levelFor<'abc-train'>>;
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('abc-train', mode, level));
    const lastStart = Math.min(UPPER.indexOf(LAST_START), UPPER.length - c.run);
    const starts = new Set<number>();
    this.rounds = Array.from({ length: c.rounds }, () => {
      let start = randInt(rng, 0, lastStart);
      for (let i = 0; i < 30 && starts.has(start); i++) start = randInt(rng, 0, lastStart);
      starts.add(start);
      const run = UPPER.slice(start, start + c.run);
      // A gap is never the first car, so there is always a letter to start from (except L3).
      const gaps = c.shuffled
        ? run.map((_, i) => i)
        : shuffle(
            rng,
            run.map((_, i) => i).slice(1),
          )
            .slice(0, c.gaps)
            .sort((a, b) => a - b);
      return { run, gaps, loose: shuffle(rng, gaps.map((i) => run[i])), filled: new Set<number>() };
    });
  }

  get current(): TrainRound | undefined {
    return this.rounds[this.round];
  }

  /** The gap the child should fill next: the first empty car. */
  get nextGap(): number | undefined {
    const r = this.current;
    return r?.gaps.find((g) => !r.filled.has(g));
  }

  /** Put a loose letter in a car. */
  place(letter: string, car: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.gaps.includes(car) || r.filled.has(car)) return IGNORED;
    if (!r.loose.includes(letter) || r.gaps.some((g) => r.filled.has(g) && r.run[g] === letter)) return IGNORED;
    if (r.run[car] !== letter) return this.wrong();
    r.filled.add(car);
    const roundDone = r.filled.size === r.gaps.length;
    if (roundDone) this.round++;
    return this.right(roundDone, roundDone && this.round >= this.rounds.length);
  }
}
