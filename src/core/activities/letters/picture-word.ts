/**
 * SP-08 Picture and word: three pictures and three word cards; the child
 * drags (or taps, then taps the picture) each word to its picture.
 *
 * L1: words differ in the first letter, and a card says its word when tapped.
 * L2: the same, not spoken. L3: words differ only in the middle letter (pan, pen, pin).
 */

import type { Mode } from "../../progress";
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from "../rules";
import { CVC_WORDS, levelFor, type Word } from "./words";

export interface MatchRound {
  /** Word cards, in the order shown. */
  cards: Word[];
  /** Pictures, in the order shown. */
  pictures: Word[];
  placed: Set<string>;
}

const byWord = new Map(CVC_WORDS.map((w) => [w.word, w]));

/** Three words that start with three different letters, none used before. */
function firstLetterSet(rng: Rng, used: Set<string>): Word[] {
  const set: Word[] = [];
  for (const w of shuffle(rng, CVC_WORDS)) {
    if (used.has(w.word) || set.some((s) => s.word[0] === w.word[0])) continue;
    set.push(w);
    if (set.length === 3) break;
  }
  set.forEach((w) => used.add(w.word));
  return set;
}

export class PictureWord extends Activity {
  readonly rounds: MatchRound[];
  readonly spoken: boolean;
  round = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = levelFor("picture-word", mode, level);
    this.spoken = c.spoken;
    const used = new Set<string>();
    const groups = (c as { groups?: string[][] }).groups;
    const sets: Word[][] = groups
      ? shuffle(rng, groups)
          .slice(0, c.rounds)
          .map((g) => g.map((w) => byWord.get(w)!))
      : Array.from({ length: c.rounds }, () => firstLetterSet(rng, used));
    this.rounds = sets.map((set) => ({
      cards: shuffle(rng, set),
      pictures: shuffle(rng, set),
      placed: new Set(),
    }));
  }

  get current(): MatchRound | undefined {
    return this.rounds[this.round];
  }

  /** Put a word card on a picture. */
  place(card: string, picture: string): Outcome {
    const r = this.current;
    if (this.done || !r || r.placed.has(card) || r.placed.has(picture))
      return IGNORED;
    if (
      !r.cards.some((w) => w.word === card) ||
      !r.pictures.some((w) => w.word === picture)
    )
      return IGNORED;
    if (card !== picture) return this.wrong();
    r.placed.add(card);
    const roundDone = r.placed.size === r.cards.length;
    if (roundDone) this.round++;
    return this.right(roundDone, roundDone && this.round >= this.rounds.length);
  }
}
