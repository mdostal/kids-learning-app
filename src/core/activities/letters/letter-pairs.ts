/**
 * SP-02 Big and little letters: a capital sits on each pot; the child drags
 * the small-letter seed into the pot with its capital, and it sprouts.
 *
 * L1: 2 pots, pairs that look alike (C c, O o, S s, W w).
 * L2: 3 pots, any pair except b, d, p and q.
 * L3: 4 pots, pairs that look different (A a, G g, R r); b, d, p, q only here.
 */

import type { Mode } from '../../progress';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame, type ChoiceRound } from './choice';
import { ALPHABET, levelFor } from './words';

/** Small letters shaped like their capitals. */
export const ALIKE = ['c', 'k', 'o', 's', 'u', 'v', 'w', 'x', 'z'] as const;
/** Small letters that are easy to flip: never together before L3. */
export const FLIPS = ['b', 'd', 'p', 'q'] as const;
/** Small letters that look nothing like their capitals. */
export const DIFFERENT = ['a', 'b', 'd', 'e', 'g', 'h', 'n', 'q', 'r', 't'] as const;

const SETS = {
  alike: [...ALIKE],
  any: ALPHABET.filter((l) => !(FLIPS as readonly string[]).includes(l)),
  different: [...DIFFERENT],
} as const;

/** One seed (the answer, a small letter) and the pots (capitals) it can go in. */
export interface PairRound extends ChoiceRound {
  /** The small letter on the seed. */
  answer: string;
  /** The small letters whose capitals are on the pots, in order. */
  choices: string[];
}

export class LetterPairs extends ChoiceGame<PairRound> {
  readonly config: ReturnType<typeof levelFor<'letter-pairs'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('letter-pairs', mode, level));
    const set: readonly string[] = SETS[c.letters as keyof typeof SETS];
    const pool = c.letters === 'different' ? ALPHABET : set;
    const targets = shuffle(rng, set).slice(0, c.rounds);
    this.rounds = targets.map((answer) => {
      const others = shuffle(
        rng,
        pool.filter((l) => l !== answer),
      ).slice(0, c.pots - 1);
      return { answer, choices: shuffle(rng, [answer, ...others]) };
    });
  }
}
