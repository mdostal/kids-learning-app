/**
 * SP-03 Letter sounds: a bee buzzes a sound ("sss") and the child taps the
 * letter that makes it. Tapping the bee plays the sound again.
 *
 * L1: continuous sounds (m, s, f, l, n, r). L2: stop sounds (b, d, t, p, k, g).
 * L3: short vowels (a, e, i, o, u). Three letters to choose from, all from the
 * level's set. Stays at L1 until the sounds are recorded (phonics.ts).
 */

import type { Mode } from '../../progress';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame } from './choice';
import { playableLevels } from './phonics';
import { LEVELS, levelFor } from './words';

export class LetterSounds extends ChoiceGame {
  readonly config: ReturnType<typeof levelFor<'letter-sounds'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const max = playableLevels('letter-sounds', LEVELS['letter-sounds'].length);
    const c = (this.config = levelFor('letter-sounds', mode, Math.min(level ?? (mode === 'easy' ? 1 : max), max)));
    let last = '';
    this.rounds = Array.from({ length: c.rounds }, () => {
      // Never the same sound twice in a row.
      const answer = shuffle(
        rng,
        c.letters.filter((l) => l !== last),
      )[0];
      last = answer;
      const others = shuffle(
        rng,
        c.letters.filter((l) => l !== answer),
      ).slice(0, c.choices - 1);
      return { answer, choices: shuffle(rng, [answer, ...others]) };
    });
  }
}
