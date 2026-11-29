/**
 * The coloring page: a Christmas tree with a star and a present. Tap a crayon
 * color, then tap a part of the picture to fill it. Every part colored (any
 * colors the child likes) earns the star; coloring can go on after that.
 *
 * Easy: 5 big parts. Hard: 11 parts (three tiers, ornaments, ribbon...).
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
}

export const CRAYONS = ['red', 'blue', 'yellow', 'purple', 'orange', 'green', 'brown', 'white'] as const;
export type Crayon = (typeof CRAYONS)[number];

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
  readonly fills = new Map<string, Crayon>();
  brush: Crayon | null = null;

  constructor(mode: Mode) {
    super(mode);
    this.regions = PAGES[mode];
  }

  pickColor(c: Crayon): void {
    if (CRAYONS.includes(c)) this.brush = c;
  }

  /** The topmost part of the picture under a point. */
  regionAt(x: number, y: number): Region | undefined {
    for (let i = this.regions.length - 1; i >= 0; i--) if (shapeContains(this.regions[i].shape, x, y)) return this.regions[i];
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
