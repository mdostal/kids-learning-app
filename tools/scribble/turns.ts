/*
 * The scribble sweep: the sharp turns of a model (docs/dev.md "The scribble sweep").
 *
 * A model's stroke is a list of points. Where the line changes direction by 25 degrees or more at
 * one point, that is a sharp turn; the method is the planning probe's
 * (.pHive/epics/games-deep-dive/docs/audit/probes/turns.mjs), run here on the points the game itself
 * draws and checks against, and with the turn where a closed stroke meets its own start added (a
 * square has four corners, and the probe saw three).
 *
 * What a turn is called, by its angle:
 *
 *   bend      25 to 60     the line leans, it does not turn (print Y; most of cursive's)
 *   corner    60 to 157    a corner. In print every one is 90 to 153; cursive has 31 from 60 to 135
 *   between   157 to 170   cursive only (158 to 169): too close to a turn back to tell them apart
 *   back      170 to 180   the pen going back over its own line (print 3 and 9: 174 and 177)
 *
 * Story 11 of the games deep dive marks the corners the judge must look for from this table.
 */

import { dist, isClosed, pathLength, type Point } from '../../src/core/activities/writing/trace';
import type { Form, Model } from './models';

/** A turn of fewer degrees than this is the curve of the line, not a turn. */
export const SHARP = 25;

export type TurnKind = 'bend' | 'corner' | 'between' | 'back';
export const TURN_KINDS: readonly TurnKind[] = ['bend', 'corner', 'between', 'back'];

/** Where one kind ends and the next begins, in degrees turned. */
const FROM = { corner: 60, between: 157.5, back: 170.5 } as const;

export function kindOf(angle: number): TurnKind {
  return angle < FROM.corner ? 'bend' : angle < FROM.between ? 'corner' : angle < FROM.back ? 'between' : 'back';
}

export const KIND_WORDS: Record<TurnKind, string> = {
  bend: 'a bend, 25 to 60 degrees',
  corner: 'a corner, 60 to 157 degrees (in print 90 to 153)',
  between: 'between a corner and a turn back, 158 to 169 degrees (cursive only)',
  back: 'the pen going back over its line, 170 to 180 degrees (in print 174 to 180)',
};

/** A stroke without points that repeat the one before (an arc that begins where a line ended). */
export function tidy(stroke: readonly Point[]): Point[] {
  return stroke.filter((p, i) => i === 0 || dist(p, stroke[i - 1]) > 0.05);
}

/** How far the line turns at `c`, coming from `a` and going on to `b`, in degrees (0 straight on, 180 straight back). */
export function turnAt(a: Point, c: Point, b: Point): number {
  let d = (Math.abs(Math.atan2(b.y - c.y, b.x - c.x) - Math.atan2(c.y - a.y, c.x - a.x)) * 180) / Math.PI;
  if (d > 180) d = 360 - d;
  return d;
}

export interface Turn {
  /** The point of the tidy stroke it is at; 0 is where a closed stroke meets its own start. */
  index: number;
  /** Degrees turned. */
  angle: number;
  /** How far along the stroke, 0 to 1. */
  at: number;
}

/** The sharp turns of one stroke, in the order the pen meets them (a closed stroke's start first). */
export function turnsOf(stroke: readonly Point[]): Turn[] {
  const q = tidy(stroke);
  const total = pathLength(q);
  const out: Turn[] = [];
  if (q.length < 3 || total === 0) return out;
  if (isClosed(q)) {
    // The stroke ends where it began: the last line and the first make a turn there too.
    const first = dist(q[0], q[q.length - 1]) > 0.05 ? q[q.length - 1] : q[q.length - 2];
    const angle = turnAt(first, q[0], q[1]);
    if (angle >= SHARP) out.push({ index: 0, angle, at: 0 });
  }
  let walked = 0;
  for (let i = 1; i < q.length - 1; i++) {
    walked += dist(q[i - 1], q[i]);
    const angle = turnAt(q[i - 1], q[i], q[i + 1]);
    if (angle >= SHARP) out.push({ index: i, angle, at: walked / total });
  }
  return out;
}

/** The corners of a stroke: the turns a child must make, and a rounded drawing leaves out. */
export function cornersOf(stroke: readonly Point[]): Turn[] {
  return turnsOf(stroke).filter((t) => kindOf(t.angle) === 'corner');
}

export interface TurnRow {
  /** The model's name ("shape triangle", "print M", "cursive b", "joined the", "path zigzag"). */
  model: string;
  form: Form;
  strokes: number;
  turns: (Turn & { stroke: number; kind: TurnKind })[];
  /** The strokes that end where they began, counted from 1. */
  closed: number[];
}

/**
 * One row for every model, by name: the turns are the same at every size. A row of print letters (a
 * word, a number of two numerals) has no row of its own: its turns are its letters'.
 */
export function turnTable(models: readonly Model[]): TurnRow[] {
  const rows = new Map<string, TurnRow>();
  for (const m of models) {
    if (rows.has(m.name) || m.form === 'word' || (m.form === 'number' && m.label.length > 1)) continue;
    rows.set(m.name, {
      model: m.name,
      form: m.form,
      strokes: m.strokes.length,
      turns: m.strokes.flatMap((st, i) => turnsOf(st).map((t) => ({ stroke: i + 1, ...t, kind: kindOf(t.angle) }))),
      closed: m.strokes.flatMap((st, i) => (isClosed(tidy(st)) ? [i + 1] : [])),
    });
  }
  return [...rows.values()];
}

/** The families a count is given for: print is the letters and the numerals. */
export type TurnFamily = 'shapes' | 'print' | 'cursive' | 'joined' | 'paths';
const FAMILY: Record<Exclude<Form, 'word'>, TurnFamily> = { shape: 'shapes', print: 'print', number: 'print', cursive: 'cursive', joined: 'joined', path: 'paths' };

export function familyOf(row: TurnRow): TurnFamily {
  return FAMILY[row.form as Exclude<Form, 'word'>];
}

/** How many turns of each kind every family of models holds. */
export function turnCounts(rows: readonly TurnRow[]): Record<TurnFamily, Record<TurnKind, number>> {
  const zero = (): Record<TurnKind, number> => ({ bend: 0, corner: 0, between: 0, back: 0 });
  const out: Record<TurnFamily, Record<TurnKind, number>> = { shapes: zero(), print: zero(), cursive: zero(), joined: zero(), paths: zero() };
  for (const r of rows) for (const t of r.turns) out[familyOf(r)][t.kind]++;
  return out;
}

/** A turn as the table writes it: the degrees, and a mark for what is not a corner. */
export function turnText(t: { angle: number; kind: TurnKind }): string {
  return `${Math.round(t.angle)}${{ bend: ' bend', corner: '', between: ' between', back: ' back' }[t.kind]}`;
}

/** The table as a page: one line a model. */
export function turnPage(rows: readonly TurnRow[]): string {
  const out = [
    '# The sharp turns of every model',
    '',
    'Made by `npm run scribble:sweep` (docs/dev.md "The scribble sweep"), from the points the game draws and checks against.',
    'A turn is the change of direction at one point of a stroke, in degrees: 0 is straight on, 180 is straight back. Turns under 25 degrees are the curve of the line and are left out.',
    '',
    ...TURN_KINDS.map((k) => `- ${k === 'corner' ? 'a number alone' : `"${k}"`}: ${KIND_WORDS[k]}`),
    '',
    'A closed stroke ends where it began; the turn it makes there is listed first. Strokes are parted by ";".',
    '',
    '| model | strokes | turns in each stroke | closed strokes |',
    '|---|---|---|---|',
  ];
  for (const r of rows) {
    const per = Array.from({ length: r.strokes }, (_, i) => r.turns.filter((t) => t.stroke === i + 1).map(turnText).join(', ') || '-');
    out.push(`| ${r.model} | ${r.strokes} | ${per.join(' ; ')} | ${r.closed.join(', ') || '-'} |`);
  }
  return out.join('\n') + '\n';
}
