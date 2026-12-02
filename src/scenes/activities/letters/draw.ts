import type Phaser from 'phaser';
import { inkBounds, LETTER_LINES, letterStrokes, wordLayout } from '../../../core/letters/strokes';
import { Palette } from '../../../core/palette';

/**
 * Letters drawn from our own stroke data (src/core/letters/strokes.ts), never
 * from a font. `k` is pixels per grid unit: the grid is 100 tall, and a capital
 * goes from the top line (10) to the baseline (80), so k = 1 draws 70 px capitals.
 */

/** Pen width in grid units: thick and friendly, like a marker. */
const PEN = 10;

function strokeAt(g: Phaser.GameObjects.Graphics, ch: string, x0: number, y0: number, k: number, color: number): void {
  const w = Math.max(4, PEN * k);
  g.lineStyle(w, color, 1);
  g.fillStyle(color, 1);
  for (const stroke of letterStrokes(ch)) {
    const pts = stroke.map((p) => ({ x: x0 + p.x * k, y: y0 + p.y * k }));
    g.strokePoints(pts);
    // Round ends and joins (Phaser lines are square).
    for (const p of pts) g.fillCircle(p.x, p.y, w / 2);
  }
}

/** One letter, centred on its ink at (cx, cy). */
export function drawLetter(g: Phaser.GameObjects.Graphics, ch: string, cx: number, cy: number, k: number, color: number = Palette.ink): void {
  const b = inkBounds(ch);
  strokeAt(g, ch, cx - ((b.left + b.right) / 2) * k, cy - ((b.top + b.bottom) / 2) * k, k, color);
}

/**
 * A word written on a line, centred on (cx, cy) (cy is halfway between the top
 * line and the baseline). Returns the centre of each letter, for glows and gaps.
 * Letters in `skip` are left out (the missing letter's gap).
 */
export function drawWord(g: Phaser.GameObjects.Graphics, word: string, cx: number, cy: number, k: number, color: number = Palette.ink, skip: readonly number[] = []): { x: number; y: number }[] {
  const { xs, width } = wordLayout(word);
  const left = cx - (width * k) / 2;
  const top = cy - ((LETTER_LINES.top + LETTER_LINES.base) / 2) * k;
  return word.split('').map((ch, i) => {
    if (!skip.includes(i)) strokeAt(g, ch, left + xs[i] * k, top, k, color);
    const b = inkBounds(ch);
    return { x: left + ((xs[i] + (b.left + b.right) / 2) * k), y: cy };
  });
}

/** How wide a word is when drawn with drawWord, in pixels. */
export function wordWidth(word: string, k: number): number {
  return wordLayout(word).width * k;
}
