/**
 * SP-17 Bigger words (Block Bridge): plays as Spin the blocks (SP-06), with
 * 4- and 5-letter words that start or end with two consonants side by side
 * (frog, milk, stop, plant).
 *
 * L1: the word is shown, 4 letters. L2: the word hides after a peek, 4
 * letters. L3: 5 letters, hidden after a peek.
 */

import big from '../../../../content/words/big.json';
import type { Mode } from '../../progress';
import type { Rng } from '../rules';
import { SpinGame } from './spin-blocks';
import { levelFor, type Word } from './words';

export const BIG_WORDS: readonly Word[] = big.words;

export class BigBlocks extends SpinGame {
  constructor(mode: Mode, rng: Rng, level?: number) {
    const c = levelFor('big-blocks', mode, level);
    super(
      mode,
      rng,
      BIG_WORDS.filter((w) => w.word.length === c.letters),
      c,
    );
  }
}
