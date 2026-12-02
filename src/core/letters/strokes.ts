/**
 * Letters drawn from our own stroke data (content/letters/print.json), never
 * from a font (plan section 4, "Stroke data"). This module turns the data into
 * points; the scenes draw them (src/scenes/activities/letters/draw.ts), and the
 * tracing activities can check a child's line against the same points later.
 *
 * No Phaser here, so it is unit tested.
 */

import print from '../../../content/letters/print.json';

export interface Point {
  x: number;
  y: number;
}

/** [x, y] or ["arc", cx, cy, rx, ry, fromDeg, toDeg]. */
type StrokeItem = readonly [number, number] | readonly ['arc', number, number, number, number, number, number];

interface GlyphData {
  w: number;
  strokes: readonly (readonly StrokeItem[])[];
}

export const LETTER_LINES = print.lines;
const GLYPHS = print.glyphs as unknown as Record<string, GlyphData>;

export const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const LOWER = 'abcdefghijklmnopqrstuvwxyz'.split('');
export const DIGITS = '0123456789'.split('');

export function hasGlyph(ch: string): boolean {
  return ch in GLYPHS;
}

function glyph(ch: string): GlyphData {
  const g = GLYPHS[ch];
  if (!g) throw new Error(`No stroke data for "${ch}" (add it to content/letters/print.json)`);
  return g;
}

/** A glyph's advance width, in grid units (the grid is 100 tall). */
export function glyphWidth(ch: string): number {
  return glyph(ch).w;
}

/** How many degrees apart arc points are. */
const ARC_STEP = 6;

/** Each stroke of a letter as a list of points, in writing order, in grid units. */
export function letterStrokes(ch: string): Point[][] {
  return glyph(ch).strokes.map((stroke) => {
    const pts: Point[] = [];
    for (const item of stroke) {
      if (item[0] === 'arc') {
        const [, cx, cy, rx, ry, from, to] = item as readonly ['arc', number, number, number, number, number, number];
        const n = Math.max(2, Math.ceil(Math.abs(to - from) / ARC_STEP));
        for (let i = 0; i <= n; i++) {
          const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
          pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
        }
      } else {
        const [x, y] = item as readonly [number, number];
        pts.push({ x, y });
      }
    }
    return pts;
  });
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The box around a letter's ink, in grid units. */
export function inkBounds(ch: string): Box {
  const pts = letterStrokes(ch).flat();
  return {
    left: Math.min(...pts.map((p) => p.x)),
    top: Math.min(...pts.map((p) => p.y)),
    right: Math.max(...pts.map((p) => p.x)),
    bottom: Math.max(...pts.map((p) => p.y)),
  };
}

/**
 * Where each letter of a word goes when written on a line: x of each letter's
 * left edge, in grid units from the word's left edge, plus the total width.
 */
export function wordLayout(word: string, gap = 8): { xs: number[]; width: number } {
  const xs: number[] = [];
  let x = 0;
  for (const ch of word) {
    xs.push(x);
    x += glyphWidth(ch) + gap;
  }
  return { xs, width: Math.max(0, x - gap) };
}
