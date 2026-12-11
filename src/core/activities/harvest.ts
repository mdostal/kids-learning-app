/**
 * The harvest mat. Ears of corn (muhindi) and fruit (part of the mazao, the
 * crops) lie on the mkeka mat; the child counts them and taps the number.
 * A wrong answer gets "let's count together", then the guide counts each one
 * out loud while it bounces, and the right number glows.
 *
 * Easy: only one kind on the mat, 1 to 5, three choices with dots under them.
 * Hard: corn and fruit mixed together; count only the kind the guide asks
 * for, 3 to 8 of it (plus 2 to 4 of the other kind), four choices, numbers only.
 */

import { contentOf, type Mode } from '../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from './rules';
import { numberChoices } from './count';

export type Crop = 'corn' | 'fruit';
export const CROPS: readonly Crop[] = ['corn', 'fruit'];

export const HARVEST = {
  easy: { min: 1, max: 5, choices: 3, rounds: 3, dots: true, others: [0, 0] },
  hard: { min: 3, max: 8, choices: 4, rounds: 3, dots: false, others: [2, 4] },
} as const;

/** Most things on the mat at once (Hard: 8 asked for + 4 others). */
export const HARVEST_MAX_ITEMS = 12;

export interface HarvestRound {
  /** What to count. */
  ask: Crop;
  n: number;
  /** How many of the other kind are mixed in (Hard only). */
  others: number;
  /** What lies on the mat, in the order it's laid out. */
  items: Crop[];
  /** Number buttons, smallest first, one of them is n. */
  choices: number[];
}

export class HarvestGame extends Activity {
  readonly rounds: HarvestRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng) {
    super(mode);
    const c = contentOf(HARVEST, mode);
    const all = Array.from({ length: c.max - c.min + 1 }, (_, i) => c.min + i);
    const ns = shuffle(rng, all).slice(0, c.rounds);
    // Corn and fruit take turns, starting with either one.
    const first = randInt(rng, 0, 1);
    this.rounds = ns.map((n, i) => {
      const ask = CROPS[(first + i) % 2];
      const other: Crop = ask === 'corn' ? 'fruit' : 'corn';
      const others = randInt(rng, c.others[0], c.others[1]);
      const items = shuffle(rng, [...Array<Crop>(n).fill(ask), ...Array<Crop>(others).fill(other)]);
      return { ask, n, others, items, choices: numberChoices(rng, n, c.min, c.max, c.choices) };
    });
  }

  get showDots(): boolean {
    return contentOf(HARVEST, this.mode).dots;
  }

  get current(): HarvestRound | undefined {
    return this.rounds[this.round];
  }

  answer(k: number): Outcome {
    const r = this.current;
    if (this.done || !r || !r.choices.includes(k)) return IGNORED;
    if (k !== r.n) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}
