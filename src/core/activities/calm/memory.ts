/**
 * CA-09 Memory match (docs/plan/activities.md 5.6): turn cards two at a time
 * to find pairs. L1 6 cards, L2 12, L3 16. Layouts come from the seed and
 * are always solvable (every face is on exactly two cards). No move counter
 * is ever shown.
 *
 * - First card of a turn: it flips over (nothing to judge yet).
 * - Second card, same picture: a pair, a point; the last pair earns the star.
 * - Second card, another picture: a gentle hint, and the two flip back (the
 *   view calls hideMiss after a moment). From the second miss in a row the
 *   partner of the next first card glows ("show me").
 */

import type { Mode } from '../../progress';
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
  readonly matched = new Set<number>();
  /** Cards face up this turn (one or two). */
  open: number[] = [];

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = calmLevel('memory', mode, level));
    const faces = shuffle(rng, CARD_FACES).slice(0, c.cards / 2);
    this.cards = shuffle(rng, [...faces, ...faces]);
  }

  get cols(): number {
    return this.config.cols;
  }

  get rows(): number {
    return Math.ceil(this.cards.length / this.config.cols);
  }

  /** Two cards that do not match are showing (they flip back next). */
  get missShowing(): boolean {
    return this.open.length === 2;
  }

  faceUp(i: number): boolean {
    return this.matched.has(i) || this.open.includes(i);
  }

  /** The other card with the same face as card i. */
  partner(i: number): number {
    return this.cards.findIndex((f, j) => j !== i && f === this.cards[i]);
  }

  /** "Show me": the partner of the open card, or a whole pair still face down. */
  get hint(): number[] {
    if (this.open.length === 1) return [this.partner(this.open[0])];
    const i = this.cards.findIndex((_, j) => !this.matched.has(j));
    return i < 0 ? [] : [i, this.partner(i)];
  }

  turn(i: number): Outcome {
    if (this.done || this.missShowing || i < 0 || i >= this.cards.length || this.faceUp(i)) return IGNORED;
    if (this.open.length === 0) {
      this.open = [i];
      return IGNORED;
    }
    const first = this.open[0];
    if (this.cards[first] !== this.cards[i]) {
      this.open = [first, i];
      return this.wrong();
    }
    this.open = [];
    this.matched.add(first).add(i);
    return this.right(true, this.matched.size === this.cards.length);
  }

  /** Flip the two cards that did not match back over. */
  hideMiss(): void {
    if (this.missShowing) this.open = [];
  }
}
