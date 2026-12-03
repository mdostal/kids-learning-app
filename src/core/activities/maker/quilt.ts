/**
 * BD-09 Pattern quilt (story K16, plan 5.5): fill a quilt grid with colored
 * squares. Every color also has its own mark (dots, stripes, a cross, a
 * ring), so color is never the only cue.
 *
 * - L1: a 4 x 4 quilt, any colors. Full quilt, star.
 * - L2: a card shows a repeating row (red blue red blue); every row of the
 *   4 x 4 quilt copies it. A wrong color gets a spoken hint, then the right
 *   color's swatch glows.
 * - L3: a 6 x 6 quilt with a mirror line down the middle: a square painted
 *   on one side paints its mirror square too. Full quilt, star.
 *
 * Plain TypeScript, no Phaser.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';

/** Quilt colors, each a palette color with a spoken name and its own mark. */
export const QUILT_COLORS = ['red', 'blue', 'yellow', 'green'] as const;
export type QuiltColor = (typeof QUILT_COLORS)[number];
export const QUILT_MARKS: Readonly<Record<QuiltColor, 'dots' | 'stripes' | 'cross' | 'ring'>> = { red: 'dots', blue: 'stripes', yellow: 'cross', green: 'ring' };

export interface QuiltLevel {
  size: number;
  rule: 'free' | 'copy' | 'mirror';
}

export const QUILT_LEVELS: readonly QuiltLevel[] = [
  { size: 4, rule: 'free' },
  { size: 4, rule: 'copy' },
  { size: 6, rule: 'mirror' },
];

/** Row patterns for L2 (A and B are two different colors). */
export const ROW_PATTERNS = ['ABAB', 'AABB', 'ABBA'] as const;

export class Quilt extends Activity {
  readonly size: number;
  readonly cells: (QuiltColor | null)[];
  /** L2: the row every row copies. */
  readonly row: readonly QuiltColor[];
  /** The swatch the child picked. */
  color: QuiltColor = QUILT_COLORS[0];

  constructor(mode: Mode, rng: Rng, readonly level: QuiltLevel) {
    super(mode);
    this.size = level.size;
    this.cells = Array.from({ length: this.size * this.size }, () => null);
    if (level.rule === 'copy') {
      const [a, b] = shuffle(rng, QUILT_COLORS);
      const pattern = shuffle(rng, ROW_PATTERNS)[0];
      this.row = [...pattern].map((ch) => (ch === 'A' ? a : b));
    } else this.row = [];
  }

  get filled(): number {
    return this.cells.filter((c) => c !== null).length;
  }

  /** The color square i should be (L2), or undefined when any color goes. */
  want(i: number): QuiltColor | undefined {
    return this.row.length ? this.row[i % this.size] : undefined;
  }

  /** L3: the square on the other side of the mirror line. */
  mirror(i: number): number {
    const r = Math.floor(i / this.size);
    const c = i % this.size;
    return r * this.size + (this.size - 1 - c);
  }

  /** Squares the e2e tests and the guide aim at next: the first empty one (left half on L3). */
  get next(): number {
    const half = this.level.rule === 'mirror';
    return this.cells.findIndex((c, i) => c === null && (!half || i % this.size < this.size / 2));
  }

  pick(color: QuiltColor): void {
    if (QUILT_COLORS.includes(color)) this.color = color;
  }

  /** Tap a square with the picked color. */
  paint(i: number): Outcome {
    if (this.done || i < 0 || i >= this.cells.length) return IGNORED;
    const want = this.want(i);
    if (want && this.color !== want) return this.wrong();
    const fresh = this.cells[i] === null;
    this.cells[i] = this.color;
    if (this.level.rule === 'mirror') this.cells[this.mirror(i)] = this.color;
    // Painting over a square (L1, L3) just changes it.
    if (!fresh) return IGNORED;
    return this.right(true, this.filled === this.cells.length);
  }
}
