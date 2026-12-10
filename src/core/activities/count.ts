/**
 * Count the ornaments. Some ornaments hang on a little tree; the child taps
 * how many there are. A wrong answer gets "let's count together", then the
 * guide counts each ornament out loud while it bounces.
 *
 * Easy: 1 to 5, three choices, each number shown with dots under it.
 * Hard: 3 to 10, four choices, numbers only.
 */

import { contentOf, type Mode } from '../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from './rules';

export const COUNT = {
  easy: { min: 1, max: 5, choices: 3, rounds: 3, dots: true },
  hard: { min: 3, max: 10, choices: 4, rounds: 3, dots: false },
} as const;

export interface CountRound {
  n: number;
  /** Number buttons, smallest first, one of them is n. */
  choices: number[];
}

/**
 * Number buttons for an answer n: `count` different numbers from min to max,
 * smallest first, one of them n. One is a near miss (n - 1 or n + 1) when it
 * fits, so it's real counting, not guessing by size.
 */
export function numberChoices(rng: Rng, n: number, min: number, max: number, count: number): number[] {
  const all = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const others = shuffle(
    rng,
    all.filter((k) => k !== n),
  ).slice(0, count - 1);
  const near = n + (randInt(rng, 0, 1) === 0 ? -1 : 1);
  if (near >= min && near <= max && !others.includes(near)) others[0] = near;
  return [n, ...others].sort((a, b) => a - b);
}

export class CountGame extends Activity {
  readonly rounds: CountRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng) {
    super(mode);
    const c = contentOf(COUNT, mode);
    const all = Array.from({ length: c.max - c.min + 1 }, (_, i) => c.min + i);
    // Different amounts each round, so it's never the same tree twice in a row.
    const ns = shuffle(rng, all).slice(0, c.rounds);
    this.rounds = ns.map((n) => ({ n, choices: numberChoices(rng, n, c.min, c.max, c.choices) }));
  }

  get showDots(): boolean {
    return contentOf(COUNT, this.mode).dots;
  }

  get current(): CountRound | undefined {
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
