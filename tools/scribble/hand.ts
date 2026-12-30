/*
 * The scribble sweep: the lines a made-up child draws (docs/dev.md "The scribble sweep").
 *
 * Geometry only: nothing here knows a game or a judge. Which line is asked of which model, and why,
 * is tools/scribble/lists.ts.
 *
 *   childLine      a model's stroke as a careful child draws it: a point every so many px, a slow
 *                  wave to the side, a small shake
 *   scaledByGlyph  the same letters a little smaller or bigger, each in its place
 *   shortened, lengthened   a stroke that stops before its end, or runs past it
 *   circleOn, ovalOver      a round shape where a cornered one is asked for
 *   rounded        a cornered stroke with its corners rounded off
 *   scribbleAlong  to and fro along the stroke
 *   zigzagOver     one line to and fro over the whole letter, not looking at it
 *   mess, mark     a scribble in the middle of the page; a 12 px mark in a corner
 *
 * The wrong drawings are the ones the audit of the games deep dive measured the judge with
 * (.pHive/epics/games-deep-dive/docs/audit/probes/writing-drawing-probe.test.ts.txt). Two were made
 * truer here: the careful line is resampled and waves slowly, where the probe pushed each point of
 * the model its own way; and a rounded corner is an arc that touches both sides, as the design
 * discussion defines it (Rule 6, check 1), where the probe's curve kept closer to the corner.
 */

import type { Rng } from '../../src/core/activities/rules';
import { dist, isClosed, pathLength, pointAt, project, resample, type Point } from '../../src/core/activities/writing/trace';
import { cornersOf, tidy } from './turns';

/** One drawing: the lines of one try, in the order they are drawn. */
export type Drawing = Point[][];

/** A line shorter than this is a tap (src/core/activities/writing/tracing.ts TAP): the dot of an i is tapped, not drawn. */
export const MARK = 12;

/** How a careful hand strays from the line it means to draw. */
export interface Hand {
  /** A point of the drawn line every so many px along the stroke. */
  step: number;
  /** How far the line strays to the side at the top of its wave, in px. */
  wobble: number;
  /** The wave's length along the stroke, shortest and longest, in px. */
  wavelength: readonly [number, number];
  /** Each point is shaken by up to this many px, any way. */
  jitter: number;
}

const copy = (p: Point): Point => ({ x: p.x, y: p.y });

/**
 * One stroke as a child draws it. The stroke is taken a point every `step` px, so a corner is cut a
 * little, as a finger cuts it. Each point is moved to the side of the line by a slow wave (`wobble`
 * px at its top, one wave every 80 to 160 px, begun anywhere), then shaken by up to `jitter` px.
 * A dot (shorter than MARK) is left as it is.
 */
export function childLine(stroke: readonly Point[], hand: Hand, rng: Rng): Point[] {
  const total = pathLength(stroke);
  if (total < MARK) return stroke.map(copy);
  const pts = resample(stroke, Math.max(2, Math.round(total / hand.step) + 1));
  const wave = hand.wavelength[0] + rng() * (hand.wavelength[1] - hand.wavelength[0]);
  const begun = rng() * 2 * Math.PI;
  const last = pts.length - 1;
  return pts.map((p, i) => {
    // To the side: square to the way the line is going here.
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(last, i + 1)];
    const d = dist(a, b) || 1;
    const side = hand.wobble * Math.sin((2 * Math.PI * ((i * total) / last)) / wave + begun);
    const turn = rng() * 2 * Math.PI;
    const shake = rng() * hand.jitter;
    return { x: p.x + (-(b.y - a.y) / d) * side + Math.cos(turn) * shake, y: p.y + ((b.x - a.x) / d) * side + Math.sin(turn) * shake };
  });
}

/** The box round some strokes. */
export function boxOf(strokes: readonly (readonly Point[])[]): { l: number; r: number; t: number; b: number; w: number; h: number; cx: number; cy: number; size: number } {
  const all = strokes.flat();
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { l, r, t, b, w: r - l, h: b - t, cx: (l + r) / 2, cy: (t + b) / 2, size: Math.max(r - l, b - t) };
}

/**
 * The strokes `k` times their size, each letter about its own middle (`groups`: the strokes of each
 * letter). A child who writes small writes each letter small where it stands; she does not pull a
 * whole word towards its middle.
 */
export function scaledByGlyph(strokes: readonly (readonly Point[])[], groups: readonly (readonly number[])[], k: number): Drawing {
  const out: Drawing = strokes.map((st) => st.map(copy));
  for (const group of groups) {
    const b = boxOf(group.map((i) => strokes[i]));
    for (const i of group) out[i] = strokes[i].map((p) => ({ x: b.cx + (p.x - b.cx) * k, y: b.cy + (p.y - b.cy) * k }));
  }
  return out;
}

/** The stroke up to `px` before its end. */
export function shortened(stroke: readonly Point[], px: number): Point[] {
  const stop = Math.max(0, pathLength(stroke) - px);
  const out: Point[] = [copy(stroke[0])];
  let walked = 0;
  for (let i = 1; i < stroke.length; i++) {
    const seg = dist(stroke[i - 1], stroke[i]);
    if (walked + seg >= stop) {
      out.push(pointAt(stroke, stop));
      return out;
    }
    walked += seg;
    out.push(copy(stroke[i]));
  }
  return out;
}

/** The stroke, and `px` more straight on past its end. */
export function lengthened(stroke: readonly Point[], px: number): Point[] {
  const total = pathLength(stroke);
  const end = stroke[stroke.length - 1];
  const from = pointAt(stroke, Math.max(0, total - MARK));
  const d = dist(from, end) || 1;
  return [...stroke.map(copy), { x: end.x + ((end.x - from.x) / d) * px, y: end.y + ((end.y - from.y) / d) * px }];
}

/** Which way a stroke goes round a point: 1 the way the clock's hands go on screen, -1 the other way. */
export function wayRound(stroke: readonly Point[], c: Point): 1 | -1 {
  let sum = 0;
  for (let i = 1; i < stroke.length; i++) {
    let d = Math.atan2(stroke[i].y - c.y, stroke[i].x - c.x) - Math.atan2(stroke[i - 1].y - c.y, stroke[i - 1].x - c.x);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    sum += d;
  }
  return sum > 0 ? 1 : -1;
}

/**
 * A closed oval, begun at the point of it nearest `from` and going `way` round. `fromDot`: the child
 * puts her finger on the green dot first, as she is told, and then goes round.
 */
export function ring(c: Point, rx: number, ry: number, from: Point, way: 1 | -1, fromDot: boolean): Point[] {
  const n = 72;
  const round = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    return { x: c.x + rx * Math.cos(a), y: c.y + ry * Math.sin(a) };
  });
  let k = 0;
  round.forEach((p, i) => {
    if (dist(p, from) < dist(round[k], from)) k = i;
  });
  const line = Array.from({ length: n + 1 }, (_, j) => copy(round[(((k + way * j) % n) + n) % n]));
  return fromDot && dist(line[0], from) > 10 ? [copy(from), ...line] : line;
}

/** The biggest circle that fits inside a closed cornered stroke: it touches every side of a triangle or a square. */
export function innerCircle(stroke: readonly Point[]): { c: Point; r: number } {
  const q = tidy(stroke);
  const v = dist(q[0], q[q.length - 1]) < 0.05 ? q.slice(0, -1) : q;
  if (v.length === 3) {
    // A triangle's inner circle: each corner counts by the length of the side across from it.
    const [a, b, c] = [dist(v[1], v[2]), dist(v[0], v[2]), dist(v[0], v[1])];
    const around = a + b + c;
    const area = Math.abs((v[1].x - v[0].x) * (v[2].y - v[0].y) - (v[2].x - v[0].x) * (v[1].y - v[0].y)) / 2;
    return { c: { x: (a * v[0].x + b * v[1].x + c * v[2].x) / around, y: (a * v[0].y + b * v[1].y + c * v[2].y) / around }, r: (2 * area) / around };
  }
  const box = boxOf([v]);
  const c = { x: box.cx, y: box.cy };
  return { c, r: Math.min(...v.map((p, i) => project([p, v[(i + 1) % v.length]], c).dist)) };
}

/** A true circle `k` times the shape's inner circle, about the same middle, going the way the shape is drawn. */
export function circleOn(stroke: readonly Point[], k: number, fromDot: boolean): Point[] {
  const { c, r } = innerCircle(stroke);
  return ring(c, r * k, r * k, stroke[0], wayRound(stroke, c), fromDot);
}

/** An oval that fills the model's box, `k` times its size (a narrow model still gets a round shape a quarter of its size wide). */
export function ovalOver(strokes: readonly (readonly Point[])[], k: number, fromDot: boolean): Point[] {
  const b = boxOf(strokes);
  const c = { x: b.cx, y: b.cy };
  return ring(c, Math.max(b.w / 2, b.size / 4) * k, Math.max(b.h / 2, b.size / 4) * k, strokes[0][0], wayRound(strokes[0], c), fromDot);
}

/** The arc that joins a to b, leaving a the way `ta` points and reaching b the way `tb` points. */
function arc(a: Point, ta: Point, b: Point, tb: Point): Point[] {
  const turned = Math.acos(Math.max(-1, Math.min(1, ta.x * tb.x + ta.y * tb.y)));
  if (turned < 1e-6) return [a, b];
  // A circle's arc as one curve: the handles a circle of this radius and this much turn would have.
  const handle = ((4 / 3) * Math.tan(turned / 4) * dist(a, b)) / (2 * Math.sin(turned / 2));
  const [p1, p2] = [{ x: a.x + ta.x * handle, y: a.y + ta.y * handle }, { x: b.x - tb.x * handle, y: b.y - tb.y * handle }];
  const steps = 16;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return { x: u * u * u * a.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * b.y };
  });
}

/**
 * A stroke with its corners rounded by `share` of the side: the line leaves each side that share of
 * the side before the corner and joins the next side by an arc that touches both (design discussion,
 * Rule 6, check 1). A side is the model's line between two corners, or between a corner and the end
 * of the stroke; where the two sides of a corner differ, the shorter is taken. 0 is the stroke
 * itself; at 0.5 no straight side is left. A closed stroke that begins on a corner begins in the
 * middle of that corner's arc. `fromDot`: the child puts her finger on the green dot first.
 */
export function rounded(stroke: readonly Point[], share: number, fromDot = false): Point[] {
  const st = tidy(stroke);
  const corners = cornersOf(st);
  if (corners.length === 0 || share <= 0) return st.map(copy);
  const closed = isClosed(st);
  const total = pathLength(st);
  const along: number[] = [0];
  for (let i = 1; i < st.length; i++) along.push(along[i - 1] + dist(st[i - 1], st[i]));
  const at = corners.map((c) => along[c.index]);
  const n = at.length;
  const cut = at.map((s, k) => {
    const before = k > 0 ? s - at[k - 1] : closed ? s + total - at[n - 1] : s;
    const after = k < n - 1 ? at[k + 1] - s : closed ? at[0] + total - s : total - s;
    return share * Math.min(before, after);
  });
  const wrap = (s: number): number => (closed ? ((s % total) + total) % total : Math.max(0, Math.min(total, s)));
  /** The point `s` px along the stroke (round and round, for a closed one), and the way the line goes just before it (-1) or just after (1). */
  const on = (s: number, towards: 1 | -1): { p: Point; way: Point } => {
    const p = pointAt(st, wrap(s));
    const [a, b] = towards === 1 ? [p, pointAt(st, wrap(s + 0.01))] : [pointAt(st, wrap(s - 0.01)), p];
    const d = dist(a, b) || 1;
    return { p, way: { x: (b.x - a.x) / d, y: (b.y - a.y) / d } };
  };
  const arcs = at.map((s, k) => {
    const [from, to] = [on(s - cut[k], -1), on(s + cut[k], 1)];
    return arc(from.p, from.way, to.p, to.way);
  });
  /** The stroke's own points strictly between two places along it. */
  const between = (from: number, to: number): Point[] => st.filter((_, i) => along[i] > from + 1e-6 && along[i] < to - 1e-6).map(copy);
  const startsOnCorner = closed && at[0] === 0;
  const line: Point[] = [];
  if (startsOnCorner) line.push(...arcs[0].slice(arcs[0].length >> 1));
  else line.push(copy(st[0]), ...between(0, at[0] - cut[0]), ...arcs[0]);
  for (let k = 1; k < n; k++) line.push(...between(at[k - 1] + cut[k - 1], at[k] - cut[k]), ...arcs[k]);
  if (startsOnCorner) line.push(...between(at[n - 1] + cut[n - 1], total - cut[0]), ...arcs[0].slice(0, (arcs[0].length >> 1) + 1));
  else line.push(...between(at[n - 1] + cut[n - 1], total), copy(st[st.length - 1]));
  // Where two arcs meet (rounded by half) the meeting point is not drawn twice.
  const drawn = tidy(line);
  return fromDot && dist(drawn[0], st[0]) > 10 ? [copy(st[0]), ...drawn] : drawn;
}

/** How far the rounded line passes from each corner of the stroke, in px, in the order of the corners. */
export function cornerMiss(stroke: readonly Point[], share: number): number[] {
  const st = tidy(stroke);
  const line = rounded(st, share);
  return cornersOf(st).map((c) => Math.round(project(line, st[c.index]).dist * 1e6) / 1e6);
}

/** Along the stroke, 80 px on and 40 px back, swinging to each side by `side` px. Starts on the dot, ends at the end. */
export function scribbleAlong(stroke: readonly Point[], side: number): Point[] {
  const total = pathLength(stroke);
  const line: Point[] = [copy(stroke[0])];
  const at = (d: number, off: number): Point => {
    const p = pointAt(stroke, Math.max(0, Math.min(total, d)));
    const a = pointAt(stroke, Math.max(0, d - 2));
    const b = pointAt(stroke, Math.min(total, d + 2));
    const len = dist(a, b) || 1;
    return { x: p.x + (-(b.y - a.y) / len) * off, y: p.y + ((b.x - a.x) / len) * off };
  };
  let s = 0;
  let k = 0;
  while (s < total) {
    s = Math.min(total, s + 80);
    line.push(at(s, k++ % 2 === 0 ? side : -side));
    if (s >= total) break;
    s -= 40;
    line.push(at(s, k % 2 === 0 ? side : -side));
  }
  line.push(copy(stroke[stroke.length - 1]));
  return line;
}

/** One line from the green dot, then to and fro across the model's whole box, top to bottom: drawn without looking at the letter. */
export function zigzagOver(strokes: readonly (readonly Point[])[]): Point[] {
  const b = boxOf(strokes);
  const half = Math.max(b.w / 2, b.size / 4);
  const line: Point[] = [copy(strokes[0][0])];
  let left = true;
  for (let y = b.t; y <= b.b + 1; y += 30) {
    line.push({ x: left ? b.cx - half : b.cx + half, y }, { x: left ? b.cx + half : b.cx - half, y: y + 15 });
    left = !left;
  }
  return line;
}

/** A scribble where she writes: thirty lines to and fro, 260 px wide, 8 px apart. */
export function mess(at: Point): Point[] {
  return Array.from({ length: 30 }, (_, i) => ({ x: at.x - 130 + (i % 2) * 260, y: at.y - 116 + i * 8 }));
}

/** A mark of 12 px in an empty corner of the page, far from every model. */
export function mark(): Point[] {
  return [{ x: 120, y: 300 }, { x: 120 + MARK, y: 300 }];
}
