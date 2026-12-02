/**
 * SP-07 Letter wheel: a picture and empty blocks, no letters shown. The child
 * picks each letter, in order, from a wheel with the whole alphabet.
 *
 * L1 (Easy): after a wrong letter Nubbin says the next sound again. L2: no
 * repeat. L3 (Hard): four-letter words (fish, drum).
 * A wrong letter never fills a block.
 */

import type { Mode } from "../../progress";
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from "../rules";
import { ALPHABET, levelFor, WORD_LISTS, type Word } from "./words";

export interface WheelRound {
  word: Word;
  /** How many letters are filled in. */
  filled: number;
}

export class LetterWheel extends Activity {
  readonly rounds: WheelRound[];
  readonly sayAgain: boolean;
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = levelFor("letter-wheel", mode, level);
    this.sayAgain = c.sayAgain;
    this.rounds = shuffle(rng, WORD_LISTS[c.words as keyof typeof WORD_LISTS])
      .slice(0, c.rounds)
      .map((word) => ({ word, filled: 0 }));
  }

  get current(): WheelRound | undefined {
    return this.rounds[this.round];
  }

  /** The letter to find next. */
  get next(): string {
    const r = this.current;
    return r ? r.word.word[r.filled] : "";
  }

  pick(letter: string): Outcome {
    const r = this.current;
    if (this.done || !r || !ALPHABET.includes(letter)) return IGNORED;
    if (letter !== this.next) return this.wrong();
    r.filled++;
    const roundDone = r.filled === r.word.word.length;
    if (roundDone) this.round++;
    const out = this.right(
      roundDone,
      roundDone && this.round >= this.rounds.length,
    );
    this.hints.reset();
    return out;
  }
}
