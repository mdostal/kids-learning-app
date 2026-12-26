/**
 * SP-13 Sight word memory (Word Tree): word cards lie face down; turn two at
 * a time. Two cards with the same word stay up, and the word is read aloud.
 *
 * L1: 4 pairs, and each card says its word when it turns. L2: 6 pairs, silent
 * until a pair is found. L3: 6 pairs where a word can pair with its picture
 * (a color patch for "red", three dots for "three") or with the same word.
 *
 * Unlike memory match (CA-09), two cards that do not match are not a wrong
 * answer: they flip back with no hint sound and no hint ladder. After two
 * misses in a row the partner of the next first card glows, silently.
 * The star comes for finding every pair.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng, WRONGS_BEFORE_SHOW } from '../rules';
import { SIGHT_PICTURES, sightWords, soundsAlike, type SightList } from './sight';
import { levelFor } from './words';

export interface SightCard {
  word: string;
  /** 'picture' cards show the word's picture instead of the word. */
  face: 'word' | 'picture';
}

/** How many L3 pairs are word-and-picture (the rest are word-and-word). */
export const PICTURE_PAIRS = 3;

export class SightMemory extends Activity {
  readonly config: ReturnType<typeof levelFor<'sight-memory'>>;
  readonly cards: SightCard[];
  readonly matched = new Set<number>();
  /** Cards face up this turn (one or two). */
  open: number[] = [];
  /** Misses in a row (reset by a match). */
  misses = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('sight-memory', mode, level));
    const words = sightWords(c.list as SightList | 'both');
    const pictured = c.pictures ? shuffle(rng, words.filter((w) => SIGHT_PICTURES[w])).slice(0, PICTURE_PAIRS) : [];
    const picked = [...pictured];
    for (const w of shuffle(rng, words)) {
      if (picked.length >= c.pairs) break;
      // No two words that sound alike: a pair's word is read aloud.
      if (!picked.includes(w) && !picked.some((p) => soundsAlike(p, w))) picked.push(w);
    }
    this.cards = shuffle(
      rng,
      picked.flatMap((word) => [
        { word, face: 'word' as const },
        { word, face: pictured.includes(word) ? ('picture' as const) : ('word' as const) },
      ]),
    );
  }

  get pairs(): number {
    return this.cards.length / 2;
  }

  /** Two cards that do not match are showing (they flip back next). */
  get missShowing(): boolean {
    return this.open.length === 2;
  }

  faceUp(i: number): boolean {
    return this.matched.has(i) || this.open.includes(i);
  }

  /** The other card with the same word as card i. */
  partner(i: number): number {
    return this.cards.findIndex((c, j) => j !== i && c.word === this.cards[i].word);
  }

  /** After three misses in a row (WRONGS_BEFORE_SHOW, as everywhere): the card to glow (the open card's partner), silently. */
  get glow(): number | undefined {
    if (this.misses < WRONGS_BEFORE_SHOW || this.open.length !== 1) return undefined;
    return this.partner(this.open[0]);
  }

  turn(i: number): Outcome {
    if (this.done || this.missShowing || i < 0 || i >= this.cards.length || this.faceUp(i)) return IGNORED;
    if (this.open.length === 0) {
      this.open = [i];
      return IGNORED;
    }
    const first = this.open[0];
    if (this.cards[first].word !== this.cards[i].word) {
      // Not a wrong answer: no hint ladder, the cards just flip back.
      this.open = [first, i];
      this.misses++;
      return IGNORED;
    }
    this.open = [];
    this.misses = 0;
    this.matched.add(first).add(i);
    return this.right(true, this.matched.size === this.cards.length);
  }

  /** Flip the two cards that did not match back over. */
  hideMiss(): void {
    if (this.missShowing) this.open = [];
  }
}
