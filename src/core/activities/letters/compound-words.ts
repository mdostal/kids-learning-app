/**
 * SP-19 Word puzzles (Word Tree): the first half of a compound word sits on
 * the left as a puzzle piece (picture and word). The child drags the piece
 * that fits it; the joined word is read and its picture appears.
 *
 * L1: 2 pieces to choose from, with pictures. L2: 3 pieces, with pictures.
 * L3: 3 pieces, words only.
 *
 * The other pieces never make another compound word from our list with the
 * first half (fish + bowl and fish + net are both words, so never together).
 */

import compound from '../../../../content/words/compound.json';
import type { Mode } from '../../progress';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame, type ChoiceRound } from './choice';
import { levelFor, type Word } from './words';

export interface Compound extends Word {
  first: Word;
  second: Word;
}

export const COMPOUNDS: readonly Compound[] = compound.words;

/** Every second half, once each. */
export const SECOND_HALVES: readonly Word[] = [...new Map(COMPOUNDS.map((c) => [c.second.word, c.second])).values()];

export function secondHalf(word: string): Word | undefined {
  return SECOND_HALVES.find((w) => w.word === word);
}

export interface CompoundRound extends ChoiceRound {
  compound: Compound;
}

export class CompoundWords extends ChoiceGame<CompoundRound> {
  readonly config: ReturnType<typeof levelFor<'compound-words'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('compound-words', mode, level));
    this.rounds = shuffle(rng, COMPOUNDS)
      .slice(0, c.rounds)
      .map((cw) => {
        const makesWord = (second: string) => COMPOUNDS.some((x) => x.first.word === cw.first.word && x.second.word === second);
        const others = shuffle(
          rng,
          SECOND_HALVES.filter((w) => !makesWord(w.word)),
        )
          .slice(0, c.choices - 1)
          .map((w) => w.word);
        return { compound: cw, answer: cw.second.word, choices: shuffle(rng, [cw.second.word, ...others]) };
      });
  }

  get pictures(): boolean {
    return this.config.pictures;
  }
}
