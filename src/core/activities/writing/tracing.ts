/**
 * Tracing rules shared by WR-02 to WR-06 (docs/plan/activities.md 5.2 and
 * "Tracing"). An activity is a list of items; each item is traced stroke by
 * stroke against the model, or written freely with no model.
 *
 * Tracing a stroke (checkTrace in trace.ts):
 * - ok: the stroke is done (a point); the item's last stroke finishes the round.
 * - start, direction, order, off or short: the hint ladder. `why` says which
 *   hint to speak: "start at the dot", "go the way the arrow goes", "this
 *   stroke comes first", or "stay on the path".
 *
 * Free writing (freeMatch): the child writes the whole item, then the view
 * hands all the strokes here. A not-yet attempt is a wrong answer for the
 * hint ladder, but the view plays no "wrong" sound: it fades the model in
 * under the child's letter and animates it once, and the child tries again.
 *
 * Every activity earns its star once, on its last item.
 */

import { DIGITS } from '../../letters/strokes';
import type { Mode } from '../../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';
import { glyphStrokes, LETTER_AT, NUMBER_AT, SHAPE_AGAIN_AT, SHAPE_AT, shapeStrokes, type ShapeName } from './geometry';
import { freeOf, toleranceOf, writingLevel } from './levels';
import { checkTrace, freeMatch, isDot, pathLength, type FreeTolerance, type FreeVerdict, type Point, type Stroke, type Tolerance, type TraceVerdict } from './trace';

export type ItemKind = 'trace' | 'free';
export type ModelLook = 'solid' | 'dotted';

export interface TraceItem {
  /** A letter, a number ("7", "13") or a shape name. */
  label: string;
  kind: ItemKind;
  /** The model's strokes in screen pixels (free items keep them for the "show me" fade-in). */
  strokes: Point[][];
  /** Traced items: how the model is drawn. */
  model: ModelLook;
  /** Where the item is centred. */
  at: Point;
}

/** A line shorter than this is a tap, not a try. */
const TAP = 12;

export abstract class TraceActivity extends Activity {
  readonly tolerance: Tolerance;
  readonly free: FreeTolerance;
  /** Free writing checks stroke count and direction (letters, numerals), or the outline only (shapes). */
  protected strokesMatter = true;
  readonly items: TraceItem[];
  round = 0;
  /** The stroke due next in a traced item. */
  stroke = 0;
  /** Items finished so far. */
  finished = 0;
  /** Why the last try was not right (picks the spoken hint). */
  why: TraceVerdict | FreeVerdict | null = null;

  protected constructor(mode: Mode, c: { corridor: number; start: number; cover?: number }, items: TraceItem[]) {
    super(mode);
    this.tolerance = toleranceOf(c);
    this.free = freeOf(c) ?? { radius: 0.14, fit: 0.8 };
    this.items = items;
  }

  get item(): TraceItem {
    return this.items[Math.min(this.round, this.items.length - 1)];
  }

  /** The stroke the child traces next. */
  get due(): Point[] | undefined {
    return this.item.kind === 'trace' ? this.item.strokes[this.stroke] : undefined;
  }

  get itemDone(): boolean {
    return this.item.kind === 'trace' && this.stroke >= this.item.strokes.length;
  }

  private get last(): boolean {
    return this.round === this.items.length - 1;
  }

  /** A finished line on a traced item. */
  trace(line: Stroke): Outcome {
    if (this.done || this.item.kind !== 'trace' || this.itemDone || line.length === 0) return IGNORED;
    const v = checkTrace(this.item.strokes, this.stroke, line, this.tolerance);
    if (v !== 'ok' && pathLength(line) < TAP) return IGNORED;
    if (v !== 'ok') {
      this.why = v;
      return this.wrong();
    }
    this.why = null;
    this.stroke++;
    if (!this.itemDone) return this.right(false, false);
    this.finished++;
    return this.right(true, this.last);
  }

  /** All the strokes of a free attempt. */
  write(strokes: readonly Stroke[]): Outcome {
    if (this.done || this.item.kind !== 'free') return IGNORED;
    // Taps are not tries, except as the dot of an i or a j.
    const model = this.item.strokes;
    const dotted = model.some((_, i) => isDot(model, i));
    if (!strokes.some((s) => pathLength(s) >= TAP)) return IGNORED;
    const lines = dotted ? strokes.filter((s) => s.length > 0) : strokes.filter((s) => pathLength(s) >= TAP);
    const v = freeMatch(this.item.strokes, lines, this.free, this.strokesMatter);
    if (v !== 'ok') {
      this.why = v;
      return this.wrong();
    }
    this.why = null;
    this.finished++;
    return this.right(true, this.last);
  }

  /** After a round: the next item. */
  nextItem(): boolean {
    if (this.round >= this.items.length - 1) return false;
    this.round++;
    this.stroke = 0;
    this.why = null;
    return true;
  }
}

// WR-02 Trace shapes -----------------------------------------------------------

/** What each traced shape turns into. */
export const SHAPE_BECOMES: Record<ShapeName, string> = { circle: 'sun', cross: 'twinkle', square: 'present', triangle: 'sailboat' };

/**
 * WR-02: circles, squares, triangles, crosses; a traced shape turns into
 * something (a circle into a sun). L1 circle and cross, L2 square and
 * triangle, L3 trace a shape, then draw it again with no model beside it.
 */
export class TraceShapes extends TraceActivity {
  readonly config: ReturnType<typeof writingLevel<'trace-shapes'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    const c = writingLevel('trace-shapes', mode, level);
    const picks = shuffle(rng, c.shapes as ShapeName[]).slice(0, c.rounds);
    const items: TraceItem[] = [];
    for (const s of picks) {
      items.push({ label: s, kind: 'trace', strokes: shapeStrokes(s, SHAPE_AT, c.size), model: 'solid', at: SHAPE_AT });
      if (c.again) items.push({ label: s, kind: 'free', strokes: shapeStrokes(s, SHAPE_AGAIN_AT, c.size), model: 'solid', at: SHAPE_AGAIN_AT });
    }
    super(mode, c, items);
    this.config = c;
    this.strokesMatter = false;
  }
}

// WR-03 to WR-05 Print capitals ------------------------------------------------

export const UPPER_SETS = {
  'print-upper-lines': 'LTIEFH',
  'print-upper-slants': 'AKMNVWXYZ',
  'print-upper-curves': 'BCDGJOPQRSU',
} as const;
export type UpperSet = keyof typeof UPPER_SETS;

/**
 * WR-03 / WR-04 / WR-05: trace a capital stroke by stroke; each finished
 * letter stamps onto a banner. L1 big model and wide corridor, the star
 * leads; L2 normal corridor; L3 dotted model, then once on the lines with no
 * model.
 */
export class PrintUpper extends TraceActivity {
  readonly config: ReturnType<typeof writingLevel<UpperSet>>;

  constructor(
    readonly set: UpperSet,
    mode: Mode,
    rng: Rng,
    level?: number,
  ) {
    const c = writingLevel(set, mode, level);
    const letters = shuffle(rng, [...UPPER_SETS[set]]).slice(0, c.rounds);
    const items: TraceItem[] = [];
    for (const ch of letters) {
      const strokes = glyphStrokes(ch, LETTER_AT, c.scale);
      items.push({ label: ch, kind: 'trace', strokes, model: c.model as ModelLook, at: LETTER_AT });
      if (freeOf(c)) items.push({ label: ch, kind: 'free', strokes, model: c.model as ModelLook, at: LETTER_AT });
    }
    super(mode, c, items);
    this.config = c;
  }

  /** The letters on the banner so far: one per letter whose last item is finished. */
  get banner(): string[] {
    return this.items
      .slice(0, this.finished)
      .filter((it, i) => this.items[i + 1]?.label !== it.label)
      .map((it) => it.label);
  }
}

// WR-06 Trace numbers ----------------------------------------------------------

/**
 * WR-06: trace the numeral, then that many fish swim into the bowl while
 * Nubbin counts. L1 0-5 with the model, L2 0-9, L3 free writing on the lines,
 * then a number from 10 to 20.
 */
export class TraceNumbers extends TraceActivity {
  readonly config: ReturnType<typeof writingLevel<'trace-numbers'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    const c = writingLevel('trace-numbers', mode, level);
    const digits = shuffle(rng, [...c.digits]).slice(0, c.rounds);
    const free = freeOf(c) !== undefined;
    const items: TraceItem[] = digits.map((d) => ({ label: d, kind: free ? 'free' : 'trace', strokes: glyphStrokes(d, NUMBER_AT, c.scale), model: c.model as ModelLook, at: NUMBER_AT }));
    const teens = 'teens' in c ? (c.teens ?? 0) : 0;
    const pool = shuffle(rng, Array.from({ length: 11 }, (_, i) => 10 + i));
    for (let i = 0; i < teens; i++) {
      const n = String(pool[i] ?? randInt(rng, 10, 20));
      items.push({ label: n, kind: 'trace', strokes: glyphStrokes(n, NUMBER_AT, c.scale), model: c.model as ModelLook, at: NUMBER_AT });
    }
    super(mode, c, items);
    this.config = c;
  }

  /** How many fish swim into the bowl for this item (single numerals only). */
  get fish(): number {
    const n = Number(this.item.label);
    return DIGITS.includes(this.item.label) ? n : 0;
  }
}
