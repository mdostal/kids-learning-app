/**
 * SP-18 Spelling bee (Word Tree): Nubbin says a word and a sentence that uses
 * it; the child taps its letters in order on a letter board, and the word is
 * read back. A wrong letter is a hint, never a loss: first the word again,
 * then the right key glows.
 *
 * L1 3-letter words, the board only holds the word's letters plus 2 more, in
 * one row; L2 3-letter words on the full board (three rows, a to z); L3 4 and
 * 5 letter words and sight words on the full board.
 */

import bee from '../../../../content/words/bee.json';
import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { BIG_WORDS } from './big-blocks';
import { ALPHABET, CVC_WORDS, levelFor } from './words';

export const BEE_SIGHT: readonly string[] = bee.sight;
/** Every word the bee can ask for, by list. */
export const BEE_WORDS = {
  cvc: CVC_WORDS.map((w) => w.word),
  long: [...BIG_WORDS.map((w) => w.word), ...BEE_SIGHT],
} as const;
export type BeeList = keyof typeof BEE_WORDS;

/** The full board's rows. */
export const BOARD_ROWS: readonly (readonly string[])[] = [ALPHABET.slice(0, 9), ALPHABET.slice(9, 18), ALPHABET.slice(18)];

/** The sentence Nubbin says with a word. */
export const beeSentenceLineId = (word: string): string => `letters.bee.say.${word}`;

export interface BeeRound {
  word: string;
  /** The board's keys, row by row. */
  board: string[][];
  /** Letters spelled so far. */
  typed: number;
}

export class SpellingBee extends Activity {
  readonly config: ReturnType<typeof levelFor<'spelling-bee'>>;
  readonly rounds: BeeRound[];
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = levelFor('spelling-bee', mode, level);
    this.config = c;
    const words = shuffle(rng, BEE_WORDS[c.list as BeeList]).slice(0, c.rounds);
    this.rounds = words.map((word) => ({ word, board: c.board === 'subset' ? [subsetRow(rng, word, c.others)] : BOARD_ROWS.map((r) => [...r]), typed: 0 }));
  }

  get current(): BeeRound | undefined {
    return this.rounds[this.round];
  }

  /** The letter due next. */
  get due(): string | undefined {
    const r = this.current;
    return r ? r.word[r.typed] : undefined;
  }

  /** The letters spelled so far in this round. */
  get typedSoFar(): string {
    const r = this.current;
    return r ? r.word.slice(0, r.typed) : '';
  }

  /** A key tapped: the next letter is right (a point), any other is a hint. */
  tap(letter: string): Outcome {
    const r = this.current;
    if (this.done || !r || !r.board.some((row) => row.includes(letter))) return IGNORED;
    if (letter !== this.due) return this.wrong();
    r.typed++;
    this.hints.reset();
    const roundDone = r.typed === r.word.length;
    const out = this.right(roundDone, roundDone && this.round === this.rounds.length - 1);
    if (roundDone) this.round++;
    return out;
  }
}

/** The word's letters (each once) plus `others` letters it doesn't have, in a-z order. */
export function subsetRow(rng: Rng, word: string, others: number): string[] {
  const own = [...new Set(word)];
  const more = shuffle(
    rng,
    ALPHABET.filter((l) => !own.includes(l)),
  ).slice(0, others);
  return [...own, ...more].sort();
}
