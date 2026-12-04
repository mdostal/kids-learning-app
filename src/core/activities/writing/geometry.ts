/**
 * Where the Doodle Path's paths, shapes and letters sit on the screen, in
 * design pixels (1180 x 820, inside the activity panel x 60-1120, y 230-790).
 * Rules check a child's line against these points, views draw them, and the
 * end-to-end tests drag along them, so all three agree. No Phaser here.
 */

import { glyphWidth, joinedStrokes, letterStrokes, LETTER_LINES, type LetterStyle } from '../../letters/strokes';
import { dist, pathLength, type Point } from './trace';

/** The warm-up paths run between these, leaving room for the ladybug and its home. */
export const PATH_BOX = { left: 180, top: 320, right: 1000, bottom: 740 } as const;

export const PATH_NAMES = ['straight', 'slope-down', 'slope-up', 'hill', 'wave', 'slant', 'valley', 'zigzag', 'loops', 'spring', 'loop-wave'] as const;
/**
 * WR-13's cursive moves: the undercurve (a swing up, like the start of a
 * small letter), the overcurve (up and over, like the start of n), the loop
 * (like l), then two of a move joined, then a row of them.
 */
export const CURSIVE_MOVES = ['undercurve', 'overcurve', 'loop', 'swings', 'arches', 'loop-loop', 'swing-row', 'arch-row', 'loop-row'] as const;
export type CursiveMove = (typeof CURSIVE_MOVES)[number];
export type PathName = (typeof PATH_NAMES)[number] | CursiveMove;

/** A line of loops (a prolate cycloid), stretched to fill the unit box's width and the middle of its height. */
function loopy(loops: number, b: number, from = 0): Point[] {
  const n = loops * 40;
  const raw = Array.from({ length: n + 1 }, (_, i) => {
    const a = from + (i / n) * loops * 2 * Math.PI;
    return { x: a - b * Math.sin(a), y: -b * Math.cos(a) };
  });
  const xs = raw.map((p) => p.x);
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
  return raw.map((p) => ({ x: (p.x - lo) / (hi - lo), y: 0.5 + (0.3 * p.y) / b }));
}

/** Cups joined at their tops, starting on the baseline: the swing that joins cursive letters. */
function swings(n: number): Point[] {
  return Array.from({ length: n * 30 + 1 }, (_, i) => {
    const t = i / (n * 30);
    return { x: t, y: 0.2 + 0.65 * Math.abs(Math.cos(n * Math.PI * t)) };
  });
}

/** Arches joined at the baseline, like the humps of m and n. */
function arches(n: number): Point[] {
  return Array.from({ length: n * 30 + 1 }, (_, i) => {
    const t = i / (n * 30);
    return { x: t, y: 0.85 - 0.65 * Math.abs(Math.sin(n * Math.PI * t)) };
  });
}

/** A path in a unit box: x and y from 0 to 1 (y down). */
function unitPath(name: PathName): Point[] {
  const fn = (n: number, f: (t: number) => Point): Point[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const zig = (teeth: number): Point[] => Array.from({ length: teeth * 2 + 1 }, (_, i) => ({ x: i / (teeth * 2), y: i % 2 === 0 ? 0.75 : 0.25 }));
  switch (name) {
    case 'straight':
      return [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }];
    case 'slope-down':
      return [{ x: 0, y: 0.2 }, { x: 1, y: 0.8 }];
    case 'slope-up':
      return [{ x: 0, y: 0.8 }, { x: 1, y: 0.2 }];
    case 'hill':
      return fn(40, (t) => ({ x: t, y: 0.8 - 0.6 * Math.sin(Math.PI * t) }));
    case 'wave':
      return fn(60, (t) => ({ x: t, y: 0.5 - 0.3 * Math.sin(3 * Math.PI * t) }));
    case 'slant':
      return [{ x: 0, y: 0.1 }, { x: 0.45, y: 0.9 }, { x: 1, y: 0.9 }];
    case 'valley':
      return fn(40, (t) => ({ x: t, y: 0.2 + 0.6 * Math.sin(Math.PI * t) }));
    case 'zigzag':
      return zig(3);
    case 'spring':
      return zig(5);
    case 'loops':
      return loopy(3, 2.2);
    case 'loop-wave':
      return loopy(2, 1.8);
    case 'undercurve':
      // From the baseline, a cup that swings up to the right.
      return fn(40, (t) => ({ x: t, y: 0.85 - 0.7 * t * t }));
    case 'overcurve':
      // Up and over the top, then down to the baseline.
      return fn(40, (t) => ({ x: t, y: 0.85 - 0.7 * Math.sin(Math.PI * t) }));
    // Cursive loops start on the baseline (half a turn on), swing up, loop at the top and come back down.
    case 'loop':
      return loopy(1, 2.2, Math.PI);
    case 'swings':
      return swings(2);
    case 'arches':
      return arches(2);
    case 'loop-loop':
      return loopy(2, 2.2, Math.PI);
    case 'swing-row':
      return swings(4);
    case 'arch-row':
      return arches(4);
    case 'loop-row':
      return loopy(4, 2.2, Math.PI);
  }
}

/** A warm-up path in screen pixels, from the ladybug (first point) to its home (last point). */
export function warmUpPath(name: PathName): Point[] {
  const { left, top, right, bottom } = PATH_BOX;
  return unitPath(name).map((p) => ({ x: Math.round(left + p.x * (right - left)), y: Math.round(top + p.y * (bottom - top)) }));
}

export const SHAPES = ['circle', 'cross', 'square', 'triangle'] as const;
export type ShapeName = (typeof SHAPES)[number];

/** A shape's strokes, in writing order, centred on c, `size` across. Circles start at the top and go counterclockwise. */
export function shapeStrokes(name: ShapeName, c: Point, size: number): Point[][] {
  const h = size / 2;
  switch (name) {
    case 'circle':
      return [Array.from({ length: 61 }, (_, i) => {
        const a = -Math.PI / 2 - (i / 60) * 2 * Math.PI;
        return { x: c.x + h * Math.cos(a), y: c.y + h * Math.sin(a) };
      })];
    case 'cross':
      return [
        [{ x: c.x, y: c.y - h }, { x: c.x, y: c.y + h }],
        [{ x: c.x - h, y: c.y }, { x: c.x + h, y: c.y }],
      ];
    case 'square':
      return [[{ x: c.x - h, y: c.y - h }, { x: c.x - h, y: c.y + h }, { x: c.x + h, y: c.y + h }, { x: c.x + h, y: c.y - h }, { x: c.x - h, y: c.y - h }]];
    case 'triangle':
      return [[{ x: c.x, y: c.y - h }, { x: c.x - h, y: c.y + h * 0.8 }, { x: c.x + h, y: c.y + h * 0.8 }, { x: c.x, y: c.y - h }]];
  }
}

/** Where a traced shape sits; at L3 the shape is drawn again, with no model, on the right. */
export const SHAPE_AT: Point = { x: 440, y: 520 };
export const SHAPE_AGAIN_AT: Point = { x: 850, y: 520 };

/** The letter (or number) the child traces sits here, its ink centred. */
export const LETTER_AT: Point = { x: 590, y: 545 };
/** Numbers sit left of the fish bowl. */
export const NUMBER_AT: Point = { x: 470, y: 545 };
export const BOWL_AT: Point = { x: 930, y: 580 };
/** Finished letters stamp onto the banner across the top of the panel. */
export const BANNER_Y = 268;
export const bannerSlot = (i: number, n: number): Point => ({ x: Math.round(590 + (i - (n - 1) / 2) * 90), y: BANNER_Y });

/** Space between the digits of a two-digit number, in grid units. */
const DIGIT_GAP = 10;

/** The grid width of a glyph or a run of glyphs ("13", or a joined cursive word). */
export function textWidth(text: string, style: LetterStyle = 'print'): number {
  if (style === 'cursive' && text.length > 1) return joinedStrokes(text).width;
  return [...text].reduce((w, ch) => w + glyphWidth(ch, style), 0) + DIGIT_GAP * (text.length - 1);
}

/** Where the letter grid's top-left lands so the ink is centred on c, at `k` pixels per grid unit. */
export function glyphOrigin(text: string, c: Point, k: number, style: LetterStyle = 'print'): Point {
  const inkMid = (LETTER_LINES.top + LETTER_LINES.base) / 2;
  return { x: c.x - (textWidth(text, style) * k) / 2, y: c.y - inkMid * k };
}

/**
 * A glyph's strokes (or a run of glyphs, left to right), in screen pixels.
 * In cursive a run of letters is one joined word (joinedStrokes).
 */
export function glyphStrokes(text: string, c: Point, k: number, style: LetterStyle = 'print'): Point[][] {
  const o = glyphOrigin(text, c, k, style);
  const at = (p: Point, x = 0): Point => ({ x: o.x + (x + p.x) * k, y: o.y + p.y * k });
  if (style === 'cursive' && text.length > 1) return joinedStrokes(text).strokes.map((s) => s.map((p) => at(p)));
  const out: Point[][] = [];
  let x = 0;
  for (const ch of text) {
    for (const s of letterStrokes(ch, style)) out.push(s.map((p) => at(p, x)));
    x += glyphWidth(ch, style) + DIGIT_GAP;
  }
  return out;
}

/** The handwriting lines (top, middle, base) under a letter, in screen y. */
export function writingLines(c: Point, k: number): { top: number; mid: number; base: number } {
  const o = glyphOrigin('I', c, k);
  return { top: o.y + LETTER_LINES.top * k, mid: o.y + LETTER_LINES.mid * k, base: o.y + LETTER_LINES.base * k };
}

/** Handwriting lines under an item: top, dashed middle and base, from `left` to `right`. */
export interface WritingLines {
  top: number;
  mid: number;
  base: number;
  left: number;
  right: number;
}

/** How far the handwriting lines reach past the letter on each side. */
const LINES_REACH = 90;

/** The handwriting lines under a glyph centred on c at `k` pixels per grid unit. */
export function linesUnder(text: string, c: Point, k: number, style: LetterStyle = 'print'): WritingLines {
  const half = (textWidth(text, style) * k) / 2;
  return { ...writingLines(c, k), left: Math.round(c.x - half - LINES_REACH), right: Math.round(c.x + half + LINES_REACH) };
}

/** WR-11: the capital on the left, its small partner on the lines to its right. */
export const PARTNER_AT = { capital: { x: 400, y: 530 } as Point, small: { x: 790, y: 530 } as Point } as const;
/** WR-12 L1: the tiny model letter in the top right corner of the panel. */
export const CORNER_AT: Point = { x: 1010, y: 330 };
export const CORNER_SCALE = 0.9;

/**
 * Stroke-order numbers: how far a number sits from its stroke's start, the
 * room it needs from the middle of any stroke (half the model's width plus
 * half the number), and from another number. `top`: a number's middle stays
 * at or below this line, so one above a letter does not touch the banner's flags.
 */
export const STROKE_NUMBER = { away: 46, clear: 32, apart: 34, top: BANNER_Y + 66 } as const;
/** Where a number may go round its stroke's start, best first: to one side, the other side, behind, the corners behind, then the corners ahead (the third stroke of a capital K). */
const NUMBER_TURNS = [90, -90, 180, 135, -135, -45, 45] as const;

function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** How far a point is from the nearest stroke's middle line. */
export function strokeGap(p: Point, strokes: readonly (readonly Point[])[]): number {
  let best = Infinity;
  for (const st of strokes) for (let i = 1; i < st.length; i++) best = Math.min(best, toSegment(p, st[i - 1], st[i]));
  return best;
}

/**
 * Where each stroke's order number goes: beside the stroke's start, on the
 * first side where it lies on no stroke and on no other number (the "2" of a
 * capital E starts at the same corner as the "1" and would sit on the stem).
 * When nowhere is clear, the roomiest side.
 */
export function strokeNumberSpots(strokes: readonly (readonly Point[])[]): Point[] {
  const spots: Point[] = [];
  for (const st of strokes) {
    const a = st[0];
    const b = st[Math.min(st.length - 1, 3)];
    const heading = Math.atan2(b.y - a.y, b.x - a.x);
    let pick: Point = a;
    let room = -Infinity;
    for (const turn of NUMBER_TURNS) {
      const ang = heading + (turn * Math.PI) / 180;
      const at = { x: a.x + Math.cos(ang) * STROKE_NUMBER.away, y: Math.max(STROKE_NUMBER.top, a.y + Math.sin(ang) * STROKE_NUMBER.away) };
      const fromNumbers = Math.min(Infinity, ...spots.map((o) => Math.hypot(o.x - at.x, o.y - at.y)));
      const spare = Math.min(strokeGap(at, strokes) - STROKE_NUMBER.clear, fromNumbers - STROKE_NUMBER.apart);
      if (spare >= 0) {
        pick = at;
        break;
      }
      if (spare > room) {
        room = spare;
        pick = at;
      }
    }
    spots.push(pick);
  }
  return spots;
}

/** The point `d` pixels along a stroke (clamped to its end), and the point just before it. */
export function along(pts: readonly Point[], d: number): [Point, Point] {
  let left = d;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len && len > 0) {
      const t = left / len;
      return [a, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }];
    }
    left -= len;
  }
  return [pts[Math.max(0, pts.length - 2)], pts[pts.length - 1]];
}

/**
 * The arrows along the stroke to trace: the first `first` px in, then one
 * every `step` px, but no more than `most` on one stroke, or one for every
 * `per` px of it when that is more (a small joined-up letter is a long line
 * folded into a small box: six arrows hid the letter; a whole joined-up word
 * is one very long line and needs more than four). Never one within `clear`
 * px of another or, after the first, of the start dot: where the line crosses
 * itself or goes back over itself, an arrow slides along the line to a free
 * spot, or is left out.
 */
export const ARROWS = { first: 70, step: 110, most: 4, per: 300, tail: 20, clear: 44, slide: [0, 24, -24, 48, -48] } as const;

/** The most arrows a stroke of this length gets. */
export const arrowsFor = (length: number): number => Math.max(ARROWS.most, Math.round(length / ARROWS.per));

/** Each arrow's tip and the point it comes from (which gives its heading). */
export function arrowSpots(stroke: readonly Point[]): { from: Point; tip: Point }[] {
  const total = pathLength(stroke);
  const most = arrowsFor(total);
  const step = Math.max(ARROWS.step, (total - ARROWS.first - ARROWS.tail) / most);
  const count = Math.min(most, Math.ceil((total - ARROWS.first - ARROWS.tail) / step - 1e-9));
  const spots: { from: Point; tip: Point }[] = [];
  for (let k = 0; k < count; k++) {
    const d = ARROWS.first + k * step;
    for (const slide of ARROWS.slide) {
      const at = d + slide;
      if (at < ARROWS.first || at >= total - ARROWS.tail) continue;
      const [from, tip] = along(stroke, at);
      if (spots.some((o) => dist(o.tip, tip) < ARROWS.clear)) continue;
      // The first arrow stays where it is, 70 px in: it says which way to set off.
      if (k > 0 && dist(stroke[0], tip) < ARROWS.clear) continue;
      spots.push({ from, tip });
      break;
    }
  }
  return spots;
}
