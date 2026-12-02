import { DONE, IGNORED, RIGHT, Score, wrong, type Feedback } from '../activity';
import { MIN_TOUCH_TARGET } from '../layout';
import type { Mode } from '../progress';
import { FillPage, inPoly, pointsRegion, type PaintRegion } from '../activities/paint';

/**
 * A coloring page: pick a crayon, tap a part of the picture to fill it. Any
 * color is right (it's your picture). The page is done, and earns its star,
 * once every part has a color; the child can keep coloring after that.
 *
 * - Easy: a big dreidel and a chocolate coin (6 parts).
 * - Hard: a menorah with its 8 candles and the shamash (12 parts).
 *
 * Parts are polygons in page pixels (the page is drawn at PAGE_ORIGIN in the
 * scene). Every part is at least 64 px wide and tall, so it is easy to tap.
 */
export type Point = readonly [number, number];
export interface Region {
  id: string;
  points: readonly Point[];
}
export interface ColoringPage {
  id: 'dreidel' | 'menorah';
  width: number;
  height: number;
  regions: readonly Region[];
}

export type ColoringHint = 'tap-picture';

/** Crayon colors: palette names (docs/art/palette.json). */
export const CRAYONS = ['night', 'portal', 'sun', 'coral', 'lilac', 'leaf'] as const;
export type Crayon = (typeof CRAYONS)[number];

const rect = (id: string, x: number, y: number, w: number, h: number): Region => ({
  id,
  points: [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ],
});

const circle = (id: string, cx: number, cy: number, r: number, sides = 16): Region => ({
  id,
  points: Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return [Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a))] as const;
  }),
});

export const DREIDEL_PAGE: ColoringPage = {
  id: 'dreidel',
  width: 640,
  height: 520,
  regions: [
    rect('handle', 230, 20, 70, 100),
    rect('top', 140, 120, 250, 70),
    {
      id: 'left',
      points: [
        [140, 190],
        [265, 190],
        [265, 390],
        [140, 340],
      ],
    },
    {
      id: 'right',
      points: [
        [265, 190],
        [390, 190],
        [390, 340],
        [265, 390],
      ],
    },
    {
      id: 'tip',
      points: [
        [140, 340],
        [265, 390],
        [390, 340],
        [265, 500],
      ],
    },
    circle('coin', 530, 420, 70),
  ],
};

/** 9 slots of 76 px across: candles 0-3, the shamash (raised, in the middle), candles 4-7. */
const SLOT = 76;
const LEFT = 0;
const candleSlots = [0, 1, 2, 3, 5, 6, 7, 8];

export const MENORAH_PAGE: ColoringPage = {
  id: 'menorah',
  width: 9 * SLOT,
  height: 520,
  regions: [
    ...candleSlots.map((slot, i) => rect(`candle-${i}`, LEFT + slot * SLOT + 6, 150, 64, 110)),
    rect('shamash', LEFT + 4 * SLOT + 6, 40, 64, 110),
    rect('arms', 20, 260, 9 * SLOT - 40, 64),
    rect('stem', (9 * SLOT) / 2 - 40, 324, 80, 110),
    rect('base', (9 * SLOT) / 2 - 160, 434, 320, 72),
  ],
};

export function pageFor(mode: Mode): ColoringPage {
  return mode === 'easy' ? DREIDEL_PAGE : MENORAH_PAGE;
}

export function bounds(points: readonly Point[]): { x: number; y: number; width: number; height: number } {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Even-odd point-in-polygon test (the paint engine's, src/core/activities/paint.ts). */
export function inside(p: Point, poly: readonly Point[]): boolean {
  return inPoly(poly.flat(), p[0], p[1]);
}

/** A Hanukkah page in the shared paint format (its parts as polygon shapes). */
export function paintRegions(page: ColoringPage): PaintRegion<Crayon>[] {
  return page.regions.map((r) => pointsRegion(r.id, r.points) as PaintRegion<Crayon>);
}

export function regionAt(page: ColoringPage, p: Point): Region | undefined {
  return page.regions.find((r) => inside(p, r.points));
}

export function partsBigEnough(page: ColoringPage): boolean {
  return page.regions.every((r) => {
    const b = bounds(r.points);
    return b.width >= MIN_TOUCH_TARGET && b.height >= MIN_TOUCH_TARGET;
  });
}

export class Coloring {
  readonly score = new Score();
  readonly page: ColoringPage;
  crayon: Crayon = CRAYONS[0];
  /** The fills, kept by the shared paint engine. */
  readonly paint: FillPage<Crayon>;

  constructor(readonly mode: Mode) {
    this.page = pageFor(mode);
    this.paint = new FillPage(paintRegions(this.page));
  }

  get fills(): ReadonlyMap<string, Crayon> {
    return this.paint.fills;
  }

  pick(c: Crayon): void {
    if (CRAYONS.includes(c)) this.crayon = c;
  }

  /** Tap the page at a point in page pixels. */
  tap(p: Point): Feedback<ColoringHint> {
    const region = regionAt(this.page, p);
    if (!region) return this.score.done ? IGNORED : this.score.apply(wrong('tap-picture'));
    return this.fill(region.id);
  }

  fill(regionId: string): Feedback<ColoringHint> {
    const result = this.paint.fill(regionId, this.crayon);
    // Recoloring a part is always allowed and fun, but only a part's first color scores.
    if (result !== 'first' || this.score.done) return IGNORED;
    return this.score.apply(this.paint.complete ? DONE : RIGHT);
  }
}
