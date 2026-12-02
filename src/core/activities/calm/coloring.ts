/**
 * CA-01 Tap to color (docs/plan/activities.md 5.6). Pick a crayon, tap a part
 * of the picture to fill it. There are no wrong answers: every first fill is
 * a point, a new color on a colored part is fine, and a finished page earns
 * the star and goes to My pictures. A page-turn button flips through the
 * level's pages of the picture book; each page keeps its own colors.
 *
 * Fills live in the shared paint engine (FillPage), the same model the
 * Christmas, Kwanzaa and Hanukkah coloring pages use.
 */

import type { Mode } from '../../progress';
import { FillPage, type FillResult } from '../paint';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { calmLevel } from './levels';
import { findPage, PAINT_COLORS, type CalmPage, type PageRegion, type PaintColor } from './pages';

export class CalmColoring extends Activity {
  readonly config: ReturnType<typeof calmLevel<'coloring'>>;
  /** The level's pages, in a seeded order (the book opens on the first). */
  readonly pages: CalmPage[];
  private readonly fillsByPage = new Map<string, FillPage<PaintColor>>();
  index = 0;
  color: PaintColor | null = null;
  /** Pages finished in this visit (each goes to My pictures once). */
  readonly finished = new Set<string>();

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    this.config = calmLevel('coloring', mode, level);
    this.pages = shuffle(rng, this.config.pages).map(findPage);
  }

  get page(): CalmPage {
    return this.pages[this.index];
  }

  /** The fills of the open page. */
  get paint(): FillPage<PaintColor> {
    let f = this.fillsByPage.get(this.page.id);
    if (!f) this.fillsByPage.set(this.page.id, (f = new FillPage<PaintColor>(this.page.regions)));
    return f;
  }

  /** The part "show me" points at (the first one still white). */
  get nextBlank(): PageRegion | undefined {
    return this.paint.nextBlank;
  }

  pick(color: PaintColor): boolean {
    if (!PAINT_COLORS.includes(color)) return false;
    this.color = color;
    return true;
  }

  /** Flip to the next (1) or previous (-1) page of the book, round and round. */
  turn(dir: 1 | -1): CalmPage {
    this.index = (this.index + dir + this.pages.length) % this.pages.length;
    return this.page;
  }

  /**
   * Tap at a point on the page. Outside every part, or with no crayon yet:
   * nothing happens. A part's first color is a point; the page's last white
   * part finishes it (the first finished page earns the star).
   */
  tapAt(x: number, y: number): Outcome & { result: FillResult; region?: PageRegion; pageDone: boolean } {
    const none = { ...IGNORED, result: 'none' as FillResult, pageDone: false };
    if (!this.color) return none;
    const { region, result } = this.paint.fillAt(x, y, this.color);
    if (!region || result === 'same') return { ...none, result, region };
    if (result === 'recolor') return { verdict: 'right', hint: 'none', done: false, roundDone: false, result, region, pageDone: false };
    const pageDone = this.paint.complete && !this.finished.has(this.page.id);
    if (pageDone) this.finished.add(this.page.id);
    const out = this.right(pageDone, pageDone && !this.done);
    return { ...out, result, region, pageDone };
  }

  /** What My pictures keeps for the open page. */
  snapshot(): { page: string; fills: Record<string, string> } {
    return { page: this.page.id, fills: this.paint.snapshot() };
  }
}
