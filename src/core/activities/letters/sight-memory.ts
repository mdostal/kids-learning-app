/**
 * SP-13 Sight word memory (Word Tree): word cards lie face down; turn two at
 * a time. Two cards with the same word stay up, and the word is read aloud.
 *
 * L1: 4 pairs, and each card says its word when it turns. L2: 6 pairs, silent
 * until a pair is found. L3: 6 pairs where a word can pair with its picture
 * (a color patch for "red", three dots for "three") or with the same word.
 *
 * Two cards that do not match are not a wrong answer: they flip back with no
 * hint sound and no hint ladder, and a press on a third card flips them back
 * at once. Help comes late and by the size of the board, as in every pair game
 * (../pairs.ts, backlog t-118): 14 misses on 8 cards, 21 on 12.
 * The star comes for finding every pair.
 */

import type { Mode } from '../../progress';
import { PairBoard, type Press } from '../pairs';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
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
  /** Which cards are up, matched and seen, and when help is due: the rules all pair games share. */
  readonly board: PairBoard;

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
    this.board = new PairBoard(this.cards.length, (i) => this.partner(i));
  }

  get matched(): Set<number> {
    return this.board.matched;
  }

  /** Cards face up this turn (one, or the two of a miss). */
  get open(): number[] {
    return this.board.open;
  }

  get pairs(): number {
    return this.cards.length / 2;
  }

  /** Two cards that do not match are showing (they flip back next). */
  get missShowing(): boolean {
    return this.board.missShowing;
  }

  faceUp(i: number): boolean {
    return this.board.faceUp(i);
  }

  /** The other card with the same word as card i. */
  partner(i: number): number {
    return this.cards.findIndex((c, j) => j !== i && c.word === this.cards[i].word);
  }

  /** A finger went down on card i: what it did on the board, and the answer when it found a pair. */
  press(i: number): Press & { out: Outcome } {
    const press = this.done ? this.board.press(-1) : this.board.press(i);
    return { ...press, out: press.kind === 'match' ? this.right(true, this.board.done) : IGNORED };
  }

  /**
   * The look is over: flip the two cards that did not match back over (and whatever the look-help
   * showed). No view calls this (PairLooks ends the look on the board itself); the guess sweep's
   * made-up children do, who play on the rules with no view (tools/guess/games/letters.ts), and the tests.
   */
  hideMiss(): void {
    this.board.endLook();
  }
}
