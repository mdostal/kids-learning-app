/**
 * SP-09 Missing letter: a word with a gap (c _ t) and three letter bubbles;
 * the child pops the one that fills the gap.
 *
 * L1: the first letter is missing. L2: the last. L3: the middle vowel.
 * A wrong bubble never makes another word from our lists (so "wrong" is never
 * secretly a real word on screen).
 */

import type { Mode } from "../../progress";
import { shuffle, type Rng } from "../rules";
import { ChoiceGame, type ChoiceRound } from "./choice";
import {
  ALL_WORDS,
  ALPHABET,
  CVC_WORDS,
  levelFor,
  VOWELS,
  type Word,
} from "./words";

export interface MissingRound extends ChoiceRound {
  word: Word;
  /** Which letter is missing. */
  gap: number;
}

/** Letters that could go in the gap without making a word from our lists. */
export function gapDistractors(word: string, gap: number): string[] {
  const answer = word[gap];
  const pool = VOWELS.includes(answer)
    ? VOWELS
    : ALPHABET.filter((l) => !VOWELS.includes(l));
  return pool.filter(
    (l) =>
      l !== answer &&
      !ALL_WORDS.has(word.slice(0, gap) + l + word.slice(gap + 1)),
  );
}

export class MissingLetter extends ChoiceGame<MissingRound> {
  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = levelFor("missing-letter", mode, level);
    const words = shuffle(rng, CVC_WORDS).slice(0, c.rounds);
    this.rounds = words.map((word) => {
      const gap =
        c.gap === "first" ? 0 : c.gap === "last" ? word.word.length - 1 : 1;
      const answer = word.word[gap];
      const others = shuffle(rng, gapDistractors(word.word, gap)).slice(
        0,
        c.bubbles - 1,
      );
      return { word, gap, answer, choices: shuffle(rng, [answer, ...others]) };
    });
  }
}
