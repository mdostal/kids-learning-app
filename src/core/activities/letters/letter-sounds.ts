/**
 * SP-03 Letter sounds: a bee buzzes a sound ("sss") and the child taps the
 * letter that makes it. Tapping the bee plays the sound again.
 *
 * L1: continuous sounds (m, s, f, l, n, r). L2: stop sounds (b, d, t, p, k, g).
 * L3: short vowels (a, e, i, o, u). Three letters to choose from, all from the
 * level's set. Stays at L1 until the sounds are recorded (phonics.ts).
 *
 * Sound Bee in the Reading Cabin (PANT-2636) is the same game with one
 * phonics unit's letters (levels "sound-bee": SATPIN, 3 tiles on Easy, 4 on Hard).
 */

import type { Mode } from '../../progress';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame } from './choice';
import { playableLevels } from './phonics';
import { LEVELS, levelFor } from './words';

export type LetterSoundsKind = 'letter-sounds' | 'sound-bee';

export class LetterSounds extends ChoiceGame {
  readonly config: ReturnType<typeof levelFor<LetterSoundsKind>>;

  constructor(mode: Mode, rng: Rng, level?: number, kind: LetterSoundsKind = 'letter-sounds') {
    super(mode);
    const max = playableLevels(kind, LEVELS[kind].length);
    const c = (this.config = levelFor(kind, mode, Math.min(level ?? (mode === 'hard' ? max : 1), max)));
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
