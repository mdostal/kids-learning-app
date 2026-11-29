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

import type { Mode } from '../progress';
import { Activity, IGNORED, type Outcome } from './rules';

export type Shape =
  | { kind: 'poly'; points: readonly number[] }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number };

export interface Region {
  id: string;
  shape: Shape;
  /** Where to point or tap for this part, when its shape centre is covered by a part on top. */
  point?: { x: number; y: number };
  /** Already colored when the page opens (not a part to color, taps go through it). */
  preset?: Crayon;
}

export type Crayon = 'red' | 'blue' | 'yellow' | 'purple' | 'orange' | 'green' | 'brown' | 'white' | 'black';

/** The Christmas crayon box. */
export const CRAYONS: readonly Crayon[] = ['red', 'blue', 'yellow', 'purple', 'orange', 'green', 'brown', 'white'];
/** The Kwanzaa crayon box has black (for the middle candle) instead of white. */
export const KWANZAA_CRAYONS: readonly Crayon[] = ['red', 'black', 'green', 'yellow', 'orange', 'brown', 'purple', 'blue'];

/** A five-point star around (cx, cy), as polygon points. */
export function starPoints(cx: number, cy: number, outer: number, inner: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a)));
  }
  return pts;
}

const TRUNK: Region = { id: 'trunk', shape: { kind: 'rect', x: 630, y: 630, w: 60, h: 80 } };
const STAR: Region = { id: 'star', shape: { kind: 'poly', points: starPoints(660, 240, 50, 22) } };
// The ribbon (Hard) covers the middle of the present, so its tap point sits left of it.
const PRESENT: Region = { id: 'present', shape: { kind: 'rect', x: 860, y: 600, w: 140, h: 110 }, point: { x: 888, y: 670 } };
const BOW: Region = { id: 'bow', shape: { kind: 'circle', cx: 930, cy: 590, r: 26 } };

/** Parts of the picture, back to front (later parts are drawn on top and win a tap). */
export const PAGES: Record<Mode, readonly Region[]> = {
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

export const KWANZAA_PAGES: Record<Mode, readonly Region[]> = {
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
  pages: Record<Mode, readonly Region[]>;
  crayons: readonly Crayon[];
}

export const COLORING_PAGES: Record<'christmas' | 'kwanzaa', ColoringPage> = {
  christmas: { pages: PAGES, crayons: CRAYONS },
  kwanzaa: { pages: KWANZAA_PAGES, crayons: KWANZAA_CRAYONS },
};

/** Point-in-polygon by ray casting. */
function inPoly(points: readonly number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [points[i], points[i + 1], points[j], points[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function shapeContains(s: Shape, x: number, y: number): boolean {
  switch (s.kind) {
    case 'circle':
      return (x - s.cx) ** 2 + (y - s.cy) ** 2 <= s.r ** 2;
    case 'rect':
      return x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h;
    case 'poly':
      return inPoly(s.points, x, y);
  }
}

/** A point well inside a shape (where "show me" points, and where tests tap). */
export function shapeCenter(s: Shape): { x: number; y: number } {
  switch (s.kind) {
    case 'circle':
      return { x: s.cx, y: s.cy };
    case 'rect':
      return { x: s.x + s.w / 2, y: s.y + s.h / 2 };
    case 'poly': {
      // Bounding-box centre, nudged down for the triangle tiers so it stays inside.
      const xs = s.points.filter((_, i) => i % 2 === 0);
      const ys = s.points.filter((_, i) => i % 2 === 1);
      const x = (Math.min(...xs) + Math.max(...xs)) / 2;
      const y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.62;
      return { x: Math.round(x), y: Math.round(y) };
    }
  }
}

/** The point inside a part that "show me" points at (and tests tap). */
export function regionPoint(r: Region): { x: number; y: number } {
  return r.point ?? shapeCenter(r.shape);
}

export class ColoringGame extends Activity {
  readonly regions: readonly Region[];
  readonly crayons: readonly Crayon[];
  readonly fills = new Map<string, Crayon>();
  brush: Crayon | null = null;

  constructor(mode: Mode, page: ColoringPage = COLORING_PAGES.christmas) {
    super(mode);
    this.regions = page.pages[mode];
    this.crayons = page.crayons;
    for (const r of this.regions) if (r.preset) this.fills.set(r.id, r.preset);
  }

  pickColor(c: Crayon): void {
    if (this.crayons.includes(c)) this.brush = c;
  }

  /** The topmost part to color under a point (pre-colored parts let the tap through). */
  regionAt(x: number, y: number): Region | undefined {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (!r.preset && shapeContains(r.shape, x, y)) return r;
    }
    return undefined;
  }

  /** First part still white (what "show me" points at). */
  get nextBlank(): Region | undefined {
    return this.regions.find((r) => !this.fills.has(r.id));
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
    const first = !this.fills.has(region.id);
    this.fills.set(region.id, this.brush);
    if (!first) return { verdict: 'right', hint: 'none', done: false, roundDone: false };
    const allDone = !this.done && this.fills.size === this.regions.length;
    return this.right(true, allDone);
  }
}
