/**
 * Letters drawn from our own stroke data (content/letters/print.json and
 * content/letters/cursive.json), never from a font (plan section 4, "Stroke
 * data"). This module turns the data into
 * points; the scenes draw them (src/scenes/activities/letters/draw.ts), and the
 * tracing activities can check a child's line against the same points later.
 *
 * No Phaser here, so it is unit tested.
 */

import cursive from '../../../content/letters/cursive.json';
import print from '../../../content/letters/print.json';

export interface Point {
  x: number;
  y: number;
}

/** [x, y], ["arc", cx, cy, rx, ry, fromDeg, toDeg] or ["curve", x1, y1, x2, y2, x, y] (a cubic from the last point). */
type StrokeItem =
  | readonly [number, number]
  | readonly ['arc', number, number, number, number, number, number]
  | readonly ['curve', number, number, number, number, number, number];

/** How a cursive letter leaves: swinging up from the baseline, or along the middle line (b o v w). */
export type Exit = 'base' | 'top';

interface GlyphData {
  w: number;
  strokes: readonly (readonly StrokeItem[])[];
  exit?: Exit;
}

/** Print (ball and stick) or cursive, the child's setting (src/core/progress.ts Style). */
export type LetterStyle = 'print' | 'cursive';

export const LETTER_LINES = print.lines;
const GLYPHS: Record<LetterStyle, Record<string, GlyphData>> = {
  print: print.glyphs as unknown as Record<string, GlyphData>,
  cursive: cursive.glyphs as unknown as Record<string, GlyphData>,
};

export const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const LOWER = 'abcdefghijklmnopqrstuvwxyz'.split('');
export const DIGITS = '0123456789'.split('');

export function hasGlyph(ch: string, style: LetterStyle = 'print'): boolean {
  return ch in GLYPHS[style];
}

function glyph(ch: string, style: LetterStyle): GlyphData {
  const g = GLYPHS[style][ch];
  if (!g) throw new Error(`No stroke data for "${ch}" (add it to content/letters/${style}.json)`);
  return g;
}

/** A glyph's advance width, in grid units (the grid is 100 tall). */
export function glyphWidth(ch: string, style: LetterStyle = 'print'): number {
  return glyph(ch, style).w;
}

/** How a cursive letter's exit stroke leaves it (none for print letters and the capitals that do not join). */
export function exitOf(ch: string): Exit | undefined {
  return glyph(ch, 'cursive').exit;
}

/** How many degrees apart arc points are. */
const ARC_STEP = 6;
/** Points per curve item. */
const CURVE_STEPS = 12;

/** One cubic curve's points after its start p0 (t in (0, 1]). */
function cubic(p0: Point, c1: Point, c2: Point, p: Point, steps = CURVE_STEPS): Point[] {
  const out: Point[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p.x,
      y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p.y,
    });
  }
  return out;
}

/** Each item's points, in order (an item's list is empty only if it repeats nothing). */
function itemPoints(stroke: readonly StrokeItem[]): Point[][] {
  const out: Point[][] = [];
  let last: Point = { x: 0, y: 0 };
  for (const item of stroke) {
    const pts: Point[] = [];
    if (item[0] === 'arc') {
      const [, cx, cy, rx, ry, from, to] = item as readonly ['arc', number, number, number, number, number, number];
      const n = Math.max(2, Math.ceil(Math.abs(to - from) / ARC_STEP));
      for (let i = 0; i <= n; i++) {
        const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
        pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
      }
    } else if (item[0] === 'curve') {
      const [, x1, y1, x2, y2, x, y] = item as readonly ['curve', number, number, number, number, number, number];
      pts.push(...cubic(last, { x: x1, y: y1 }, { x: x2, y: y2 }, { x, y }));
    } else {
      const [x, y] = item as readonly [number, number];
      pts.push({ x, y });
    }
    if (pts.length > 0) last = pts[pts.length - 1];
    out.push(pts);
  }
  return out;
}

/** Each stroke of a letter as a list of points, in writing order, in grid units. */
export function letterStrokes(ch: string, style: LetterStyle = 'print'): Point[][] {
  return glyph(ch, style).strokes.map((stroke) => itemPoints(stroke).flat());
}

/** A cursive small letter's lead-in: its first stroke's first two items (the baseline start and one curve). */
const LEAD_ITEMS = 2;
/** Space between joined cursive letters, in grid units (the join stroke crosses it). */
export const JOIN_GAP = 2;

/** The direction a list of points is heading at its end, as a unit vector. */
function heading(pts: readonly Point[]): Point {
  const [a, b] = [pts[Math.max(0, pts.length - 3)], pts[pts.length - 1]];
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}

/**
 * A cursive word (WR-17), joined: the first letter keeps its lead-in; each
 * later letter's lead-in is replaced by a join stroke from the letter before's
 * exit to where that lead-in ends, leaving in the exit's direction and
 * arriving in the lead-in's, so the word is one line with no gaps. Dots and
 * crosses (i j t x) follow, in letter order. Grid units; x 0 is the word's
 * left edge. `width` is the word's advance width.
 */
export function joinedStrokes(word: string): { strokes: Point[][]; width: number } {
  const line: Point[] = [];
  const extra: Point[][] = [];
  let x = 0;
  for (const ch of word) {
    const g = glyph(ch, 'cursive');
    const move = (p: Point): Point => ({ x: p.x + x, y: p.y });
    const [main, ...rest] = g.strokes;
    const items = itemPoints(main).map((pts) => pts.map(move));
    if (line.length === 0) line.push(...items.flat());
    else {
      const from = line[line.length - 1];
      const lead = items.slice(0, LEAD_ITEMS).flat();
      const to = lead[lead.length - 1];
      const out = heading(line);
      const into = heading(lead);
      const reach = Math.hypot(to.x - from.x, to.y - from.y) / 3;
      line.push(...cubic(from, { x: from.x + out.x * reach, y: from.y + out.y * reach }, { x: to.x - into.x * reach, y: to.y - into.y * reach }, to));
      line.push(...items.slice(LEAD_ITEMS).flat());
    }
    for (const s of rest) extra.push(itemPoints(s).flat().map(move));
    x += g.w + JOIN_GAP;
  }
  return { strokes: [line, ...extra], width: Math.max(0, x - JOIN_GAP) };
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The box around a letter's ink, in grid units. */
export function inkBounds(ch: string, style: LetterStyle = 'print'): Box {
  const pts = letterStrokes(ch, style).flat();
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
