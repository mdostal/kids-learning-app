/**
 * CA-09 Memory match (docs/plan/activities.md 5.6): turn cards two at a time
 * to find pairs. L1 6 cards, L2 12, L3 16. Layouts come from the seed and
 * are always solvable (every face is on exactly two cards). No move counter
 * is ever shown.
 *
 * - First card of a turn: it flips over (nothing to judge yet).
 * - Second card, same picture: a pair, a point; the last pair earns the star.
 * - Second card, another picture: a miss. A miss is looking, not a wrong answer
 *   (../pairs.ts, backlog t-118): nothing is judged, the two show for a moment
 *   and flip back (the view calls hideMiss), and a press on a third card flips
 *   them back at once. Help comes late and by the size of the board: 11 misses
 *   on 6 cards, 21 on 12, 28 on 16.
 */

import type { Mode } from '../../progress';
import { PairBoard, type Press } from '../pairs';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import type { StickerArt } from '../../worlds';
import { calmLevel } from './levels';

/** Card faces: sticker pictures already in the sticker book, each a different shape (not just a color). */
export const CARD_FACES = ['star', 'flower', 'tree', 'present', 'snowman', 'sled', 'dreidel', 'kinara', 'corn', 'crab', 'frog', 'bird'] as const satisfies readonly StickerArt[];
export type CardFace = (typeof CARD_FACES)[number];

export class MemoryMatch extends Activity {
  readonly config: ReturnType<typeof calmLevel<'memory'>>;
  /** The face on each card, in grid order. */
  readonly cards: CardFace[];
  /** Which cards are up, matched and seen, and when help is due: the rules all pair games share. */
  readonly board: PairBoard;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = calmLevel('memory', mode, level));
    const faces = shuffle(rng, CARD_FACES).slice(0, c.cards / 2);
    this.cards = shuffle(rng, [...faces, ...faces]);
    this.board = new PairBoard(this.cards.length, (i) => this.partner(i));
  }

  get matched(): Set<number> {
    return this.board.matched;
  }

  /** Cards face up this turn (one, or the two of a miss). */
  get open(): number[] {
    return this.board.open;
  }

  get cols(): number {
    return this.config.cols;
  }

  get rows(): number {
    return Math.ceil(this.cards.length / this.config.cols);
  }

  /** Two cards that do not match are showing (they flip back next). */
  get missShowing(): boolean {
    return this.board.missShowing;
  }

  faceUp(i: number): boolean {
    return this.board.faceUp(i);
  }

  /** The other card with the same face as card i. */
  partner(i: number): number {
    return this.cards.findIndex((f, j) => j !== i && f === this.cards[i]);
  }

  /** A pair to turn next: the partner of the open card, or a whole pair still face down. */
  get hint(): number[] {
    if (this.open.length === 1) return [this.partner(this.open[0])];
    const i = this.cards.findIndex((_, j) => !this.matched.has(j));
    return i < 0 ? [] : [i, this.partner(i)];
  }

  /** A finger went down on card i: what it did on the board, and the answer when it found a pair. */
  press(i: number): Press & { out: Outcome } {
    const press = this.done ? this.board.press(-1) : this.board.press(i);
    return { ...press, out: press.kind === 'match' ? this.right(true, this.board.done) : IGNORED };
  }

  /** The same press, as the answer alone: only a pair is judged (a first card and a miss are not). */
  turn(i: number): Outcome {
    return this.press(i).out;
  }

  /** The look is over: flip the two cards that did not match back over (and whatever the look-help showed). */
  hideMiss(): void {
    this.board.endLook();
  }
}
