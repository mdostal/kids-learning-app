/**
 * Count the ornaments. Some ornaments hang on a little tree; the child taps
 * how many there are. A wrong answer gets "let's count together", then the
 * guide counts each ornament out loud while it bounces.
 *
 * Easy: 1 to 5, three choices, each number shown with dots under it.
 * Hard: 3 to 10, four choices, numbers only.
 */

import type { Mode } from '../progress';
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

export class CountGame extends Activity {
  readonly rounds: CountRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng) {
    super(mode);
    const c = COUNT[mode];
    const all = Array.from({ length: c.max - c.min + 1 }, (_, i) => c.min + i);
    // Different amounts each round, so it's never the same tree twice in a row.
    const ns = shuffle(rng, all).slice(0, c.rounds);
    this.rounds = ns.map((n) => {
      const others = shuffle(
        rng,
        all.filter((k) => k !== n),
      ).slice(0, c.choices - 1);
      // Keep one near miss in the choices so it's real counting, not guessing by size.
      const near = n + (randInt(rng, 0, 1) === 0 ? -1 : 1);
      if (near >= c.min && near <= c.max && !others.includes(near)) others[0] = near;
      return { n, choices: [n, ...others].sort((a, b) => a - b) };
    });
  }

  get showDots(): boolean {
    return COUNT[this.mode].dots;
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
