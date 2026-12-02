/**
 * SP-20 Holiday words: the spin blocks, with words from the holiday worlds
 * (fir, gift, candle, corn). Each word's sign is in its own world's color,
 * and when the word is finished Nubbin says what it means.
 *
 * L1 (Easy): short words, 3 letters per block. L2: longer words, 4 letters per
 * block. L3 (Hard): as L2, and the word is only shown for a moment.
 */

import type { Mode } from '../../progress';
import type { Rng } from '../rules';
import { SpinGame } from './spin-blocks';
import { HOLIDAY_WORDS, levelFor, type HolidayWord } from './words';

export class HolidayWords extends SpinGame<HolidayWord> {
  constructor(mode: Mode, rng: Rng, level?: number) {
    const c = levelFor('holiday-words', mode, level);
    super(
      mode,
      rng,
      HOLIDAY_WORDS.filter((w) => w.level === c.level),
      c,
    );
  }
}
