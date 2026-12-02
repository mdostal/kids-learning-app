/**
 * CA-04 Dot to dot (docs/plan/activities.md 5.6): join numbered dots in
 * order; the picture colors itself in when done. L1 counts 1 to 10, L2 1 to
 * 20, L3 counts by 2s and then joins the letters a to z.
 *
 * Each picture is an outline (a polygon in a DOT_FRAME box); the dots are
 * spread evenly along it, so one outline works for any number of dots. A
 * round only uses pictures whose dots stay far enough apart for the level's
 * touch size (a unit test checks every level can find one).
 *
 * - The next dot: joined, a point; the last dot closes the picture.
 * - Another dot: a gentle hint (the next dot glows from the second try).
 * - A dot already joined: nothing happens.
 */

import type { Mode } from '../../progress';
import { starPoints } from '../paint';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { calmLevel } from './levels';
import type { PaintColor } from './pages';

/** Dots and outlines are laid out in this box; the view puts it on screen. */
export const DOT_FRAME = { w: 980, h: 460 } as const;

export interface DotPicture {
  id: string;
  /** The color the picture fills with when it is finished. */
  color: PaintColor;
  /** Outline corners, a flat x, y list, clockwise from where dot 1 goes. */
  outline: readonly number[];
}

/** A smooth closed curve as polygon corners. */
function curve(n: number, f: (t: number) => [number, number]): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(...f((i / n) * Math.PI * 2).map(Math.round));
  return out;
}

/** Outlines are drawn on a 980 x 500 sketch, then fitted to the frame's height. */
const fit = (pts: readonly number[]): number[] => pts.map((v, i) => (i % 2 === 1 ? Math.round((v * DOT_FRAME.h) / 500) : v));

export const DOT_PICTURES: readonly DotPicture[] = (<DotPicture[]>[
  { id: 'star', color: 'yellow', outline: starPoints(490, 265, 245, 120) },
  {
    id: 'heart',
    color: 'red',
    outline: curve(48, (t) => {
      const x = 16 * Math.sin(t) ** 3;
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      return [490 + x * 28, 235 - y * 14.5];
    }),
  },
  { id: 'house', color: 'orange', outline: [490, 10, 950, 210, 950, 490, 30, 490, 30, 210] },
  { id: 'fish', color: 'blue', outline: [60, 250, 230, 70, 520, 30, 720, 130, 950, 20, 900, 250, 950, 480, 720, 370, 520, 470, 230, 430] },
  { id: 'boat', color: 'purple', outline: [470, 10, 820, 300, 950, 300, 800, 490, 180, 490, 30, 300, 470, 300] },
  { id: 'bus', color: 'yellow', outline: [30, 30, 760, 30, 950, 200, 950, 470, 30, 470] },
  { id: 'present', color: 'pink', outline: [10, 10, 970, 10, 970, 490, 10, 490] },
  { id: 'balloon', color: 'red', outline: curve(64, (t) => [490 + 470 * Math.sin(t), 250 - 240 * Math.cos(t)]) },
  { id: 'kite', color: 'green', outline: [490, 10, 900, 220, 490, 490, 80, 220] },
]).map((p) => ({ ...p, outline: fit(p.outline) }));

export type DotLabels = 'ones' | 'twos' | 'letters';

/** What dot i (from 0) says and shows. */
export function dotLabel(labels: DotLabels, i: number): string {
  if (labels === 'letters') return String.fromCharCode(97 + i);
  return String(labels === 'twos' ? 2 * (i + 1) : i + 1);
}

/**
 * n points along a closed outline, starting at its first corner. When there
 * are at least as many dots as corners, every corner gets a dot (so the
 * shape reads clearly and no two dots bunch up round a corner) and the rest
 * go where the gaps are longest. Curves (more corners than dots) get dots
 * spread evenly along their length.
 */
export function spreadDots(outline: readonly number[], n: number): { x: number; y: number }[] {
  const pts: [number, number][] = [];
  for (let i = 0; i < outline.length; i += 2) pts.push([outline[i], outline[i + 1]]);
  const segs = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return { p, q, len: Math.hypot(q[0] - p[0], q[1] - p[1]) };
  });
  const at = (s: (typeof segs)[number], t: number) => ({ x: Math.round(s.p[0] + (s.q[0] - s.p[0]) * t), y: Math.round(s.p[1] + (s.q[1] - s.p[1]) * t) });
  if (n >= pts.length) {
    const parts = segs.map(() => 1);
    for (let k = pts.length; k < n; k++) {
      let best = 0;
      segs.forEach((s, i) => {
        if (s.len / parts[i] > segs[best].len / parts[best]) best = i;
      });
      parts[best]++;
    }
    return segs.flatMap((s, i) => Array.from({ length: parts[i] }, (_, j) => at(s, j / parts[i])));
  }
  const total = segs.reduce((a, s) => a + s.len, 0);
  const out: { x: number; y: number }[] = [];
  let seg = 0;
  let before = 0;
  for (let k = 0; k < n; k++) {
    const d = (k * total) / n;
    while (seg < segs.length - 1 && before + segs[seg].len < d) before += segs[seg++].len;
    const s = segs[seg];
    out.push(at(s, s.len === 0 ? 0 : (d - before) / s.len));
  }
  return out;
}

/** The closest two dots (center to center). */
export function minGap(dots: readonly { x: number; y: number }[]): number {
  let best = Infinity;
  for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) best = Math.min(best, Math.hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y));
  return best;
}

/** Dots of this size (plus the 24 px gap) all fit on this picture without touching. */
export function picturesFor(n: number, target: number): DotPicture[] {
  return DOT_PICTURES.filter((p) => minGap(spreadDots(p.outline, n)) >= target + 24);
}

export interface DotRound {
  picture: DotPicture;
  labels: DotLabels;
  dots: { x: number; y: number }[];
}

export class DotToDot extends Activity {
  readonly config: ReturnType<typeof calmLevel<'dot-to-dot'>>;
  readonly rounds: DotRound[];
  round = 0;
  /** How many dots are joined in this round (dot 0 is joined by tapping it first). */
  joined = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = calmLevel('dot-to-dot', mode, level));
    const used = new Set<string>();
    this.rounds = c.rounds.map((r) => {
      const fit = shuffle(rng, picturesFor(r.dots, c.target));
      if (fit.length === 0) throw new Error(`No dot picture fits ${r.dots} dots at ${c.target} px`);
      const picture = fit.find((p) => !used.has(p.id)) ?? fit[0];
      used.add(picture.id);
      return { picture, labels: r.labels as DotLabels, dots: spreadDots(picture.outline, r.dots) };
    });
  }

  get current(): DotRound | undefined {
    return this.rounds[this.round];
  }

  /** The dot to tap next (what "show me" lights up). */
  get next(): number {
    return this.joined;
  }

  get pictureDone(): boolean {
    const r = this.current;
    return !!r && this.joined >= r.dots.length;
  }

  tap(i: number): Outcome {
    const r = this.current;
    if (this.done || !r || this.pictureDone || i < 0 || i >= r.dots.length || i < this.joined) return IGNORED;
    if (i !== this.joined) return this.wrong();
    this.joined++;
    const finished = this.joined === r.dots.length;
    return this.right(finished, finished && this.round === this.rounds.length - 1);
  }

  /** After a picture colors itself in: the next picture. */
  nextRound(): boolean {
    if (this.round >= this.rounds.length - 1) return false;
    this.round++;
    this.joined = 0;
    return true;
  }
}
