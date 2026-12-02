/**
 * The paint engine (PANT-1550): one fill model and one page format for every
 * coloring page in the app, plus the free-draw canvas model.
 *
 * Before Cloud Meadow there were two coloring models: the Christmas and
 * Kwanzaa pages (shapes: polygons, circles, rectangles, drawn back to front)
 * and the Hanukkah pages (polygons as point pairs). Both now keep their fills
 * in a FillPage over the same Region format; Hanukkah's point lists become
 * polygon shapes through pointsRegion. Cloud Meadow's picture book uses the
 * same pages and fills, so a page drawn for one world can be colored in any.
 *
 * Plain logic, no Phaser.
 */

export type Shape =
  | { kind: 'poly'; points: readonly number[] }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number };

/** A part of a picture to color. */
export interface PaintRegion<C extends string = string> {
  id: string;
  shape: Shape;
  /** Where to point or tap for this part, when its shape centre is covered by a part on top. */
  point?: { x: number; y: number };
  /** Already colored when the page opens (not a part to color, taps go through it). */
  preset?: C;
}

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

/** Point-in-polygon by ray casting (flat x, y list). */
export function inPoly(points: readonly number[], x: number, y: number): boolean {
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

/** The box around a shape. */
export function shapeBounds(s: Shape): { x: number; y: number; w: number; h: number } {
  switch (s.kind) {
    case 'circle':
      return { x: s.cx - s.r, y: s.cy - s.r, w: 2 * s.r, h: 2 * s.r };
    case 'rect':
      return { x: s.x, y: s.y, w: s.w, h: s.h };
    case 'poly': {
      const xs = s.points.filter((_, i) => i % 2 === 0);
      const ys = s.points.filter((_, i) => i % 2 === 1);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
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
      const b = shapeBounds(s);
      return { x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h * 0.62) };
    }
  }
}

/** The point inside a part that "show me" points at (and tests tap). */
export function regionPoint(r: PaintRegion): { x: number; y: number } {
  return r.point ?? shapeCenter(r.shape);
}

/** A region from a list of [x, y] corners (the Hanukkah page format). */
export function pointsRegion(id: string, points: readonly (readonly [number, number])[]): PaintRegion {
  return { id, shape: { kind: 'poly', points: points.flat() } };
}

/** What a fill did: a part's first color, a new color on a colored part, the same color again, or no part there. */
export type FillResult = 'first' | 'recolor' | 'same' | 'none';

/**
 * The fills on one page. Parts are back to front: a later part is drawn on
 * top and wins a tap. Preset parts start colored and let taps through.
 */
export class FillPage<C extends string = string> {
  readonly fills = new Map<string, C>();

  constructor(readonly regions: readonly PaintRegion<C>[]) {
    for (const r of regions) if (r.preset) this.fills.set(r.id, r.preset);
  }

  /** The topmost part to color under a point. */
  regionAt(x: number, y: number): PaintRegion<C> | undefined {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (!r.preset && shapeContains(r.shape, x, y)) return r;
    }
    return undefined;
  }

  /** First part still white (what "show me" points at). */
  get nextBlank(): PaintRegion<C> | undefined {
    return this.regions.find((r) => !this.fills.has(r.id));
  }

  /** Every part has a color. */
  get complete(): boolean {
    return this.fills.size === this.regions.length;
  }

  fill(id: string, color: C): FillResult {
    if (!this.regions.some((r) => r.id === id)) return 'none';
    const before = this.fills.get(id);
    if (before === color) return 'same';
    this.fills.set(id, color);
    return before ? 'recolor' : 'first';
  }

  fillAt(x: number, y: number, color: C): { region?: PaintRegion<C>; result: FillResult } {
    const region = this.regionAt(x, y);
    return region ? { region, result: this.fill(region.id, color) } : { result: 'none' };
  }

  /** The fills as a plain record (to save in My pictures). */
  snapshot(): Record<string, C> {
    return Object.fromEntries(this.fills);
  }

  /** Put saved fills back (unknown parts are skipped). */
  restore(fills: Readonly<Record<string, C>>): void {
    for (const [id, c] of Object.entries(fills)) if (this.regions.some((r) => r.id === id)) this.fills.set(id, c);
  }
}
