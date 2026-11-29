/**
 * Bead patterns in the Kwanzaa colors: red, black and green. A string of
 * beads repeats a pattern with one bead missing; the child taps the bead that
 * goes in the gap. Every color also has its own shape (red round, black
 * square, green triangle), so the game works without telling colors apart.
 *
 * Easy: two colors taking turns (AB), the gap at the end.
 * Hard: longer patterns (ABC, AAB, ABB, AABB), the gap anywhere after the
 * first whole pattern.
 */

import type { Mode } from '../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from './rules';

export const BEADS = ['red', 'black', 'green'] as const;
export type Bead = (typeof BEADS)[number];

/** Pattern shapes as indexes into the round's colors (0 = A, 1 = B, 2 = C). */
export const UNITS: Record<Mode, readonly (readonly number[])[]> = {
  easy: [[0, 1]],
  hard: [
    [0, 1, 2],
    [0, 0, 1],
    [0, 1, 1],
    [0, 0, 1, 1],
  ],
};

export const PATTERN = {
  easy: { rounds: 3, length: 6 },
  hard: { rounds: 3, length: 9 },
} as const;

export interface PatternRound {
  /** The repeating part, as bead colors. */
  unit: Bead[];
  /** The whole string, left to right, with the right bead still in it. */
  beads: Bead[];
  /** Which bead is missing. */
  gap: number;
}

export class PatternGame extends Activity {
  readonly rounds: PatternRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng) {
    super(mode);
    const c = PATTERN[mode];
    const units = UNITS[mode];
    // Hard plays three different pattern shapes; Easy repeats AB with new colors.
    const shapes = shuffle(rng, units);
    this.rounds = Array.from({ length: c.rounds }, (_, i) => {
      const shape = shapes[i % shapes.length];
      const colors = shuffle(rng, BEADS);
      const unit = shape.map((k) => colors[k]);
      // Whole repeats only, so the string ends where the pattern ends (AABB: 8 beads).
      const length = Math.floor(c.length / unit.length) * unit.length;
      const beads = Array.from({ length }, (_, j) => unit[j % unit.length]);
      const gap = mode === 'easy' ? length - 1 : randInt(rng, unit.length, length - 1);
      return { unit, beads, gap };
    });
  }

  get current(): PatternRound | undefined {
    return this.rounds[this.round];
  }

  /** The bead that belongs in the gap. */
  get answer(): Bead | undefined {
    const r = this.current;
    return r ? r.beads[r.gap] : undefined;
  }

  /** Tap one of the three beads to put in the gap. */
  pick(b: Bead): Outcome {
    const r = this.current;
    if (this.done || !r || !BEADS.includes(b)) return IGNORED;
    if (b !== r.beads[r.gap]) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}
