/**
 * SP-10 Rhyme time: Nubbin says a word with its picture ("cat"); the child
 * taps the picture that rhymes (hat, not dog). No letters at all.
 *
 * L1: 2 pictures. L2: 3. L3: 3, and one of the others starts with the same
 * sound but does not rhyme (cat: hat, cup).
 */

import type { Mode } from '../../progress';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame, type ChoiceRound } from './choice';
import { CVC_WORDS, FOUR_WORDS, levelFor, type Word } from './words';

/** Words that rhyme with each other, all with pictures. */
export const RHYME_GROUPS: readonly (readonly string[])[] = [
  ['cat', 'hat'],
  ['dog', 'log', 'bog'],
  ['hen', 'pen'],
  ['pan', 'van'],
  ['fox', 'box'],
];

export const RHYME_WORDS: readonly Word[] = [...CVC_WORDS, ...FOUR_WORDS];
const BY_WORD = new Map(RHYME_WORDS.map((w) => [w.word, w]));

/** Two words rhyme when they end the same after the first sound. */
export function rhymes(a: string, b: string): boolean {
  const end = (w: string) => w.replace(/^[^aeiou]+/, '');
  return a !== b && end(a) === end(b);
}

export interface RhymeRound extends ChoiceRound {
  /** The word Nubbin says. */
  prompt: Word;
}

export class RhymeTime extends ChoiceGame<RhymeRound> {
  readonly config: ReturnType<typeof levelFor<'rhyme-time'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('rhyme-time', mode, level));
    const sameStart = (p: string) => RHYME_WORDS.filter((w) => w.word[0] === p[0] && w.word !== p && !rhymes(w.word, p));
    this.rounds = shuffle(rng, RHYME_GROUPS)
      .slice(0, c.rounds)
      .map((group) => {
        // In L3 the prompt is a word that has a same-start partner to trick the ear.
        const prompts = c.sameStart ? group.filter((w) => sameStart(w).length > 0) : group;
        const prompt = shuffle(rng, prompts.length ? prompts : group)[0];
        const answer = shuffle(
          rng,
          group.filter((w) => w !== prompt),
        )[0];
        const others: string[] = [];
        if (c.sameStart) others.push(shuffle(rng, sameStart(prompt))[0]?.word);
        for (const w of shuffle(rng, RHYME_WORDS)) {
          if (others.length >= c.pictures - 1) break;
          if (w.word === prompt || rhymes(w.word, prompt) || others.includes(w.word)) continue;
          others.push(w.word);
        }
        return { prompt: BY_WORD.get(prompt)!, answer, choices: shuffle(rng, [answer, ...others.filter(Boolean)]) };
      });
  }

  /** The picture of a choice. */
  word(w: string): Word {
    return BY_WORD.get(w)!;
  }
}
