/**
 * Decorate the tree. One spot on the tree glows at a time; the child taps the
 * ornament of the right color in the tray and it hops onto the tree.
 *
 * Easy: 3 spots, 3 colors, and the glowing ring shows the color to find.
 * Hard: 5 spots, 5 colors, the ring is plain and the guide only says the color.
 */

import { contentOf, type Mode } from '../progress';
import { Activity, IGNORED, shuffle, XMAS_COLORS, type Outcome, type Rng, type XmasColor } from './rules';

export const DECORATE = {
  easy: { spots: 3, tray: 3 },
  hard: { spots: 5, tray: 5 },
} as const;

export class DecorateGame extends Activity {
  /** Colors in the tray (each can be tapped again and again). */
  readonly tray: XmasColor[];
  /** The color each spot on the tree wants, in order. */
  readonly spots: XmasColor[];
  /** Index of the glowing spot. */
  current = 0;

  constructor(mode: Mode, rng: Rng) {
    super(mode);
    const n = contentOf(DECORATE, mode);
    this.tray = shuffle(rng, XMAS_COLORS).slice(0, n.tray);
    this.spots = shuffle(rng, this.tray).slice(0, n.spots);
  }

  /** The ring shows the color in Easy; in Hard the child has to listen. */
  get ringShowsColor(): boolean {
    return this.mode !== 'hard';
  }

  /** The color the glowing spot wants (undefined once done). */
  get target(): XmasColor | undefined {
    return this.done ? undefined : this.spots[this.current];
  }

  choose(color: XmasColor): Outcome {
    if (this.done || !this.tray.includes(color)) return IGNORED;
    if (color !== this.target) return this.wrong();
    this.current++;
    return this.right(true, this.current >= this.spots.length);
  }
}
