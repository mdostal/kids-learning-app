/**
 * The coloring page. Tap a crayon color, then tap a part of the picture to
 * fill it. Every part colored (any colors the child likes) earns the star;
 * coloring can go on after that. Each holiday world has its own page and
 * crayon box (COLORING_PAGES):
 *
 * Christmas: a tree with a star and a present. Easy: 5 big parts. Hard: 11
 * parts (three tiers, ornaments, ribbon...).
 * Kwanzaa: the kinara on the mkeka mat with the unity cup, corn and fruit.
 * Easy: 5 big parts; the candles come already red, black and green.
 * Hard: 14 parts, the seven candles too.
 *
 * The only "wrong" is tapping the picture before picking a color.
 */

import { contentOf, type Ladder, type Mode } from '../progress';
import { FillPage, starPoints, type PaintRegion } from './paint';
import { Activity, IGNORED, type Outcome } from './rules';

export type { Shape } from './paint';
export { regionPoint, shapeCenter, shapeContains, starPoints } from './paint';

/** A part of a coloring page (the paint engine's page format, src/core/activities/paint.ts). */
export type Region = PaintRegion<Crayon>;

export type Crayon = 'red' | 'blue' | 'yellow' | 'purple' | 'orange' | 'green' | 'brown' | 'white' | 'black';

/** The Christmas crayon box. */
export const CRAYONS: readonly Crayon[] = ['red', 'blue', 'yellow', 'purple', 'orange', 'green', 'brown', 'white'];
/** The Kwanzaa crayon box has black (for the middle candle) instead of white. */
export const KWANZAA_CRAYONS: readonly Crayon[] = ['red', 'black', 'green', 'yellow', 'orange', 'brown', 'purple', 'blue'];

const TRUNK: Region = { id: 'trunk', shape: { kind: 'rect', x: 630, y: 630, w: 60, h: 80 } };
const STAR: Region = { id: 'star', shape: { kind: 'poly', points: starPoints(660, 240, 50, 22) } };
// The ribbon (Hard) covers the middle of the present, so its tap point sits left of it.
const PRESENT: Region = { id: 'present', shape: { kind: 'rect', x: 860, y: 600, w: 140, h: 110 }, point: { x: 888, y: 670 } };
const BOW: Region = { id: 'bow', shape: { kind: 'circle', cx: 930, cy: 590, r: 26 } };

/** Parts of the picture, back to front (later parts are drawn on top and win a tap). */
export const PAGES: Record<Ladder, readonly Region[]> = {
  easy: [
    TRUNK,
    { id: 'tree', shape: { kind: 'poly', points: [660, 250, 780, 450, 740, 450, 850, 650, 470, 650, 580, 450, 540, 450] } },
    STAR,
    PRESENT,
    BOW,
  ],
  hard: [
    TRUNK,
    { id: 'tree-bottom', shape: { kind: 'poly', points: [660, 470, 850, 650, 470, 650] } },
    { id: 'tree-middle', shape: { kind: 'poly', points: [660, 360, 800, 540, 520, 540] } },
    { id: 'tree-top', shape: { kind: 'poly', points: [660, 250, 760, 420, 560, 420] } },
    { id: 'ornament-1', shape: { kind: 'circle', cx: 650, cy: 385, r: 22 } },
    { id: 'ornament-2', shape: { kind: 'circle', cx: 610, cy: 490, r: 22 } },
    { id: 'ornament-3', shape: { kind: 'circle', cx: 720, cy: 600, r: 22 } },
    STAR,
    PRESENT,
    { id: 'ribbon', shape: { kind: 'rect', x: 918, y: 600, w: 24, h: 110 } },
    BOW,
  ],
};

// Kwanzaa: the kinara stands on the mkeka mat, seven candles left to right
// (three red, the black one in the middle, three green), each with a flame.
const CANDLE_X = [556, 614, 672, 730, 788, 846, 904];
const CANDLE_COLORS: readonly Crayon[] = ['red', 'red', 'red', 'black', 'green', 'green', 'green'];
const MAT: Region = { id: 'mat', shape: { kind: 'rect', x: 470, y: 650, w: 520, h: 80 } };
const CUP: Region = {
  id: 'unity-cup',
  shape: { kind: 'poly', points: [480, 540, 580, 540, 566, 592, 540, 604, 540, 630, 566, 650, 494, 650, 520, 630, 520, 604, 494, 592] },
  point: { x: 530, y: 562 },
};
const CORN: Region = { id: 'corn', shape: { kind: 'poly', points: [940, 520, 965, 560, 968, 620, 940, 645, 912, 620, 915, 560] } };
const FRUIT: Region = { id: 'fruit', shape: { kind: 'circle', cx: 860, cy: 610, r: 34 } };
const candle = (i: number, preset?: Crayon): Region => ({
  id: `candle-${i + 1}`,
  shape: { kind: 'rect', x: CANDLE_X[i] - 20, y: 330, w: 40, h: 130 },
  preset,
});
const FLAMES: Region[] = CANDLE_X.map((x, i) => ({
  id: `flame-${i + 1}`,
  shape: { kind: 'poly', points: [x, 282, x + 14, 308, x, 324, x - 14, 308] },
  preset: 'yellow',
}));

export const KWANZAA_PAGES: Record<Ladder, readonly Region[]> = {
  easy: [
    MAT,
    {
      id: 'kinara',
      shape: { kind: 'poly', points: [520, 460, 940, 460, 940, 504, 770, 504, 770, 650, 690, 650, 690, 504, 520, 504] },
      point: { x: 730, y: 482 },
    },
    ...CANDLE_COLORS.map((c, i) => candle(i, c)),
    ...FLAMES,
    CUP,
    FRUIT,
    CORN,
  ],
  hard: [
    MAT,
    { id: 'kinara-stand', shape: { kind: 'rect', x: 690, y: 504, w: 80, h: 146 } },
    { id: 'kinara-holder', shape: { kind: 'rect', x: 520, y: 460, w: 420, h: 44 } },
    ...CANDLE_X.map((_, i) => candle(i)),
    ...FLAMES,
    CUP,
    { id: 'fruit-2', shape: { kind: 'circle', cx: 640, cy: 616, r: 30 } },
    FRUIT,
    CORN,
  ],
};

/** A world's coloring page and its crayon box. */
export interface ColoringPage {
  pages: Record<Ladder, readonly Region[]>;
  crayons: readonly Crayon[];
}

export const COLORING_PAGES: Record<'christmas' | 'kwanzaa', ColoringPage> = {
  christmas: { pages: PAGES, crayons: CRAYONS },
  kwanzaa: { pages: KWANZAA_PAGES, crayons: KWANZAA_CRAYONS },
};

export class ColoringGame extends Activity {
  readonly regions: readonly Region[];
  readonly crayons: readonly Crayon[];
  readonly page: FillPage<Crayon>;
  brush: Crayon | null = null;

  constructor(mode: Mode, page: ColoringPage = COLORING_PAGES.christmas) {
    super(mode);
    this.regions = contentOf(page.pages, mode);
    this.crayons = page.crayons;
    this.page = new FillPage(this.regions);
  }

  get fills(): ReadonlyMap<string, Crayon> {
    return this.page.fills;
  }

  pickColor(c: Crayon): void {
    if (this.crayons.includes(c)) this.brush = c;
  }

  /** The topmost part to color under a point (pre-colored parts let the tap through). */
  regionAt(x: number, y: number): Region | undefined {
    return this.page.regionAt(x, y);
  }

  /** First part still white (what "show me" points at). */
  get nextBlank(): Region | undefined {
    return this.page.nextBlank;
  }

  /**
   * Tap on the page. Off the picture: nothing. No color picked yet: a hint.
   * Otherwise the part takes the color; a part colored for the first time earns a point,
   * recoloring is free play. All parts colored: the star.
   */
  tapAt(x: number, y: number): Outcome {
    const region = this.regionAt(x, y);
    if (!region) return IGNORED;
    if (!this.brush) return this.wrong();
    const result = this.page.fill(region.id, this.brush);
    if (result !== 'first') return { verdict: 'right', hint: 'none', done: false, roundDone: false };
    return this.right(true, !this.done && this.page.complete);
  }
}
