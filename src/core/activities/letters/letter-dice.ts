/**
 * SP-23 Letter dice (Block Bridge): three to six big dice tumble onto the
 * table, each showing a capital letter. Nubbin names one and the child taps
 * the die that shows it; the tapped die rolls over and the next ask comes
 * with a fresh roll. A wrong die is a hint (the name again, then the right
 * die glows), never a loss.
 *
 * L1: 3 dice, and the letter is shown on Nubbin's sign to match by shape.
 * L2: 4 dice, voice only. L3: 6 dice, with look-alikes (E/F, O/Q, M/W).
 * Never the same letter asked twice in a row; look-alikes only from L3.
 */

import type { Mode } from '../../progress';
import { UPPER } from '../../letters/strokes';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame, type ChoiceRound } from './choice';
import { LOOK_ALIKE } from './find-letter';
import { levelFor } from './words';

export interface DiceRound extends ChoiceRound {
  /** How far each die (same order as `choices`) is turned as it lands, in degrees, so the roll looks tossed. */
  tilts: number[];
}

/** Letters that have a look-alike, one of each pair. */
const PAIRS = ['E', 'O', 'M'];

export class LetterDice extends ChoiceGame<DiceRound> {
  readonly config: ReturnType<typeof levelFor<'letter-dice'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('letter-dice', mode, level));
    // In L3 some asks are a letter with a look-alike, so the pair really shows up on the table.
    const pairs = c.lookAlikes
      ? shuffle(rng, PAIRS)
          .slice(0, Math.min(2, c.rounds))
          .map((l) => (rng() < 0.5 ? l : LOOK_ALIKE[l]!))
      : [];
    const rest = shuffle(
      rng,
      UPPER.filter((l) => !pairs.includes(l) && (c.lookAlikes || !LOOK_ALIKE[l])),
    ).slice(0, c.rounds - pairs.length);
    // Every ask is a different letter, so the same one never comes twice in a row.
    const targets = shuffle(rng, [...pairs, ...rest]);
    this.rounds = targets.map((answer) => {
      const partner = LOOK_ALIKE[answer];
      // Below L3 no die on the table has a look-alike partner of another die.
      const pool = UPPER.filter((l) => l !== answer && l !== partner && (c.lookAlikes || !LOOK_ALIKE[l]));
      const others = shuffle(rng, pool).slice(0, c.dice - 1);
      if (c.lookAlikes && partner) others[0] = partner;
      const choices = shuffle(rng, [answer, ...others]);
      return { answer, choices, tilts: choices.map(() => Math.round((rng() - 0.5) * 24)) };
    });
  }

  /** Easy shows the letter on Nubbin's sign; harder levels only say it. */
  get showSign(): boolean {
    return this.config.sign;
  }
}
