/**
 * SP-16 Blend it: a robot says a word's sounds slowly ("c ... a ... t"); the
 * child taps the picture of the word.
 *
 * L1: 2 pictures. L2: 3. L3: 3, with four-sound words (f-r-o-g).
 * In L1 the other picture starts with a different sound; from L2 on it may
 * share the first sound (cat, cup), so the child has to blend the whole word.
 * Stays at L1 until the sounds are recorded (phonics.ts).
 */

import type { Mode } from '../../progress';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame, type ChoiceRound } from './choice';
import { playableLevels } from './phonics';
import { CVC_WORDS, FOUR_WORDS, LEVELS, levelFor, type Word } from './words';

/** Words whose letters are each one sound: they can be said sound by sound. */
export const BLEND_WORDS: readonly Word[] = [...CVC_WORDS, ...FOUR_WORDS, { word: 'crab', picture: 'crab' }].filter(
  (w) => !/sh|ch|th|ck|ke$|ar|ee/.test(w.word) && !w.word.includes('x'),
);

export interface BlendRound extends ChoiceRound {
  word: Word;
  /** The sounds the robot says: one letter each. */
  sounds: string[];
}

export class BlendIt extends ChoiceGame<BlendRound> {
  readonly config: ReturnType<typeof levelFor<'blend-it'>>;
  private readonly byWord = new Map(BLEND_WORDS.map((w) => [w.word, w]));

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const max = playableLevels('blend-it', LEVELS['blend-it'].length);
    const c = (this.config = levelFor('blend-it', mode, Math.min(level ?? (mode === 'hard' ? max : 1), max)));
    const answers = shuffle(
      rng,
      BLEND_WORDS.filter((w) => w.word.length === c.sounds),
    ).slice(0, c.rounds);
    this.rounds = answers.map((word) => {
      // L1 pictures start with different sounds; later the others may share it (cat, cup).
      const others = shuffle(
        rng,
        BLEND_WORDS.filter((w) => w.word !== word.word && (c.pictures > 2 || w.word[0] !== word.word[0])),
      )
        .slice(0, c.pictures - 1)
        .map((w) => w.word);
      return { word, sounds: word.word.split(''), answer: word.word, choices: shuffle(rng, [word.word, ...others]) };
    });
  }

  /** The picture of a choice. */
  word(w: string): Word {
    return this.byWord.get(w)!;
  }
}
