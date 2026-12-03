/**
 * CA-02 Free draw (docs/plan/activities.md 5.6): crayon, marker and glitter
 * brushes in three sizes, a stamp tray, an eraser, undo, and a clear button
 * that asks "are you sure?" with pictures. Nothing is wrong here: the "all
 * done" button saves the drawing to My pictures and earns the star, once
 * there is at least one mark on the paper.
 *
 * Works with finger, mouse and pen through pointer events. A pen's pressure
 * changes the line width; a finger or mouse always draws at the chosen size.
 * Plain logic, no Phaser.
 */

import type { PaintMark } from '../../pictures';
import type { Mode } from '../../progress';
import { Activity, IGNORED, type Outcome } from '../rules';
import { calmLevel } from './levels';
import { PAINT_COLORS, type PaintColor } from './pages';

export const BRUSHES = ['crayon', 'marker', 'glitter', 'eraser'] as const;
export type Brush = (typeof BRUSHES)[number];
export const STAMPS = ['star', 'heart', 'flower', 'sun', 'cloud', 'fish'] as const;
export type Stamp = (typeof STAMPS)[number];

/** The eraser paints the paper's own color. */
export const PAPER = 'white';

export type PointerKind = 'mouse' | 'touch' | 'pen';

/** Points closer than this to the last one are skipped (keeps strokes small). */
const MIN_STEP = 3;

/**
 * Width of a line at one point. Only a pen's pressure changes it (from half
 * to one and a half times the size); touch and mouse report fake pressures,
 * so they always get the plain size.
 */
export function strokeWidth(size: number, pointer: PointerKind, pressure: number): number {
  if (pointer !== 'pen' || !Number.isFinite(pressure) || pressure <= 0) return size;
  const p = Math.min(1, Math.max(0, pressure));
  return Math.round(size * (0.5 + p));
}

export class FreeDraw extends Activity {
  readonly config: ReturnType<typeof calmLevel<'free-draw'>>;
  readonly marks: PaintMark[] = [];
  brush: Brush = 'crayon';
  color: PaintColor = 'blue';
  size: number;
  stamp: Stamp | null = null;
  /** The clear button was tapped and the "are you sure?" pictures are showing. */
  asking = false;
  private drawing: PaintMark | null = null;

  constructor(mode: Mode, level?: number) {
    super(mode);
    this.config = calmLevel('free-draw', mode, level);
    this.size = this.config.sizes[1];
  }

  get sizes(): readonly number[] {
    return this.config.sizes;
  }

  get full(): boolean {
    return this.marks.length >= this.config.maxMarks;
  }

  pickBrush(b: Brush): void {
    this.brush = b;
    this.stamp = null;
  }

  pickColor(c: PaintColor): void {
    if (!PAINT_COLORS.includes(c)) return;
    this.color = c;
    if (this.brush === 'eraser') this.brush = 'crayon';
    this.stamp = null;
  }

  pickSize(size: number): void {
    if (this.sizes.includes(size)) this.size = size;
  }

  pickStamp(s: Stamp): void {
    this.stamp = s;
  }

  /** Finger, mouse or pen down on the paper. Returns the new mark, or null when nothing starts. */
  down(x: number, y: number, pointer: PointerKind, pressure = 0.5): PaintMark | null {
    if (this.asking || this.full) return null;
    if (this.stamp) {
      const m: PaintMark = { kind: 'stamp', tool: this.stamp, color: this.color, widths: [this.size * 3], points: [x, y] };
      this.marks.push(m);
      return m;
    }
    const color = this.brush === 'eraser' ? PAPER : this.color;
    this.drawing = { kind: 'stroke', tool: this.brush, color, widths: [strokeWidth(this.size, pointer, pressure)], points: [x, y] };
    this.marks.push(this.drawing);
    return this.drawing;
  }

  /** The pointer moved while down. Returns true when a point was added. */
  move(x: number, y: number, pointer: PointerKind, pressure = 0.5): boolean {
    const m = this.drawing;
    if (!m) return false;
    const n = m.points.length;
    if (Math.hypot(x - m.points[n - 2], y - m.points[n - 1]) < MIN_STEP) return false;
    if (n / 2 >= this.config.maxPoints) return false;
    m.points.push(x, y);
    m.widths.push(strokeWidth(this.size, pointer, pressure));
    return true;
  }

  up(): void {
    this.drawing = null;
  }

  undo(): PaintMark | undefined {
    if (this.asking) return undefined;
    this.drawing = null;
    return this.marks.pop();
  }

  /** The clear button: ask first (nothing is cleared yet). */
  askClear(): boolean {
    if (this.marks.length === 0) return false;
    this.asking = true;
    return true;
  }

  /** "Yes, clear it": a fresh sheet. */
  confirmClear(): void {
    if (!this.asking) return;
    this.marks.length = 0;
    this.drawing = null;
    this.asking = false;
  }

  /** "No, keep it". */
  cancelClear(): void {
    this.asking = false;
  }

  /** Any mark that is not just eraser. */
  get hasDrawing(): boolean {
    return this.marks.some((m) => m.kind === 'stamp' || m.tool !== 'eraser');
  }

  /** The "all done" button: saves and earns the star, once there is a drawing. */
  finish(): Outcome {
    if (this.asking || !this.hasDrawing) return IGNORED;
    this.up();
    return this.right(true, !this.done);
  }

  snapshot(): { marks: PaintMark[] } {
    return { marks: this.marks.map((m) => ({ ...m, points: [...m.points], widths: [...m.widths] })) };
  }
}
