/**
 * SP-04 First sound: a picture floats up on a lily pad ("sun"); the child taps
 * the letter the word starts with.
 *
 * L1: 2 letters that sound very different. L2: 3 letters. L3: 4 letters, one
 * of them a similar sound (b/p, d/t, f/v, m/n, g/c).
 * The answer is the word's first sound, not just its first letter: words that
 * start with two letters for one sound (ship) are left out, and no other
 * choice makes the same sound (c, k and q all say "k").
 * Stays at L1 until the sounds are recorded (phonics.ts).
 */

import type { Mode } from '../../progress';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame, type ChoiceRound } from './choice';
import { playableLevels } from './phonics';
import { CVC_WORDS, FOUR_WORDS, LEVELS, levelFor, type Word } from './words';

/** Letters that make the same first sound. */
const SAME_SOUND: readonly (readonly string[])[] = [['c', 'k', 'q']];
/** Letters whose sounds are easy to mix up. */
export const SIMILAR: Readonly<Record<string, string>> = { b: 'p', p: 'b', d: 't', t: 'd', f: 'v', v: 'f', m: 'n', n: 'm', g: 'c', c: 'g' };
/** Consonants offered as choices (the vowels are left for later). */
const CHOICE_LETTERS = 'bcdfghjklmnprstvw'.split('');

/** Words whose first letter is their first sound (no "sh", "ch", "th", "kn"). */
export const FIRST_SOUND_WORDS: readonly Word[] = [...CVC_WORDS, ...FOUR_WORDS].filter((w) => !/^(sh|ch|th|kn|wh|ph)/.test(w.word));

/** Two letters that make the same sound. */
export function sameSound(a: string, b: string): boolean {
  return a === b || SAME_SOUND.some((g) => g.includes(a) && g.includes(b));
}

export interface FirstSoundRound extends ChoiceRound {
  word: Word;
}

export class FirstSound extends ChoiceGame<FirstSoundRound> {
  readonly config: ReturnType<typeof levelFor<'first-sound'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const max = playableLevels('first-sound', LEVELS['first-sound'].length);
    const c = (this.config = levelFor('first-sound', mode, Math.min(level ?? (mode === 'hard' ? max : 1), max)));
    // Words with different first letters, so no two rounds in a row sound alike.
    const words: Word[] = [];
    for (const w of shuffle(rng, FIRST_SOUND_WORDS)) {
      if (words.some((o) => o.word[0] === w.word[0])) continue;
      words.push(w);
      if (words.length === c.rounds) break;
    }
    this.rounds = words.map((word) => {
      const answer = word.word[0];
      const partner = SIMILAR[answer];
      const others = shuffle(
        rng,
        CHOICE_LETTERS.filter((l) => !sameSound(l, answer) && !(partner && sameSound(l, partner))),
      ).slice(0, c.choices - 1);
      if (c.similar && partner) others[0] = partner;
      return { word, answer, choices: shuffle(rng, [answer, ...others]) };
    });
  }
}
