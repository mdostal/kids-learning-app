/**
 * Tracing rules shared by WR-02 to WR-12 (docs/plan/activities.md 5.2 and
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
 *
 * Small letters (WR-07 to WR-12) carry their handwriting lines (`lines`), so
 * the view draws the top, middle and base lines under the model from level 1
 * and a child sees which letters stay between the middle and the base and
 * which go up or down. Cursive (WR-13 to WR-17) is always on the lines.
 *
 * Letters come in two styles (content/letters/print.json and cursive.json).
 * WR-11 and WR-12 follow the child's print or cursive setting; WR-14 to
 * WR-17 are cursive.
 */

import { DIGITS, LOWER, UPPER, type LetterStyle } from '../../letters/strokes';
import type { Mode } from '../../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng, WRITING_TRIES_BEFORE_SHOW } from '../rules';
import { glyphStrokes, LETTER_AT, linesUnder, NUMBER_AT, PARTNER_AT, SHAPE_AGAIN_AT, SHAPE_AT, shapeStrokes, type ShapeName, type WritingLines } from './geometry';
import { freeOf, toleranceOf, writingLevel } from './levels';
import { checkTrace, dist, freeMatch, isDot, pathLength, type FreeTolerance, type FreeVerdict, type Point, type Stroke, type Tolerance, type TraceVerdict } from './trace';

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
  /** Handwriting lines drawn under the item (small letters, and every free letter of WR-11 and WR-12). */
  lines?: WritingLines;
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
  /** The last item counted after the model was shown (WR-12's third not-yet): the view animates the model first. */
  modelled = false;

  protected constructor(mode: Mode, c: { corridor: number; start: number; cover?: number }, items: TraceItem[]) {
    super(mode, WRITING_TRIES_BEFORE_SHOW);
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

  protected get last(): boolean {
    return this.round === this.items.length - 1;
  }

  /** A finished line on a traced item. */
  trace(line: Stroke): Outcome {
    if (this.done || this.item.kind !== 'trace' || this.itemDone || line.length === 0) return IGNORED;
    const model = this.item.strokes;
    // The dot of an i or a j is a tap: landing near it is enough, whether or not the finger slid.
    const tapped = isDot(model, this.stroke) && pathLength(line) < TAP && model[this.stroke].some((p) => dist(p, line[0]) <= this.tolerance.start);
    // Play: the model stays up and a stroke is never scored wrong.
    const v = this.mode === 'play' ? (pathLength(line) < TAP && !tapped ? 'short' : 'ok') : tapped ? 'ok' : checkTrace(model, this.stroke, line, this.tolerance);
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
    const v = this.mode === 'play' ? 'ok' : freeMatch(this.item.strokes, lines, this.free, this.strokesMatter);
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
    this.modelled = false;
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

// WR-03 to WR-05 Print capitals, WR-07 to WR-10 small letters ----------------

export const UPPER_SETS = {
  'print-upper-lines': 'LTIEFH',
  'print-upper-slants': 'AKMNVWXYZ',
  'print-upper-curves': 'BCDGJOPQRSU',
} as const;
export type UpperSet = keyof typeof UPPER_SETS;

/** Small letters, grouped by how they start (plan 5.2): a "c" curve, a down line, a hump, and the rest. */
export const LOWER_SETS = {
  'print-lower-c': 'cadgoq',
  'print-lower-down': 'litjuykf',
  'print-lower-humps': 'hnmrbp',
  'print-lower-rest': 'esvwxz',
} as const;
export type LowerSet = keyof typeof LOWER_SETS;
/**
 * Cursive letters (plan 5.2): small letters in two sets, the ones that start
 * with a swing up (WR-14) and the ones that start over the top or around
 * (WR-15), then the capitals (WR-16), five at a time.
 */
export const CURSIVE_SETS = {
  'cursive-lower-1': 'ituwelbhfkrsjp',
  'cursive-lower-2': 'acdgoqmnvxyz',
  'cursive-upper': UPPER.join(''),
} as const;
export type CursiveSet = keyof typeof CURSIVE_SETS;
export type PrintSet = UpperSet | LowerSet;
export type LetterSet = PrintSet | CursiveSet;
const PRINT_SETS: Record<PrintSet, string> = { ...UPPER_SETS, ...LOWER_SETS };
const LETTER_SETS: Record<LetterSet, string> = { ...PRINT_SETS, ...CURSIVE_SETS };

/**
 * Real words to trace, so the banner spells something a child can say
 * (founder playtest: "ITF" is not a word). Rules, checked by the unit tests:
 * a word uses only letters taught up to its set (sets are learnt in the order
 * listed here, capitals and small letters apart), at least one letter of its
 * own set, and no letter twice, so each flag of the banner is one letter.
 * A level traces a word as long as its rounds. Letters that no word of that
 * length holds (Z and Q in some sets) would never be traced, so now and then,
 * as often as their share of the set but at most one play in four, the level
 * is a letters round that starts with them. A set with no word of that length
 * is always a letters round. Each letter of the set gets an equal say in
 * which word comes up, so a letter only one word holds (z in zip) is not rare.
 */
export const TRACE_WORDS: Record<PrintSet, readonly string[]> = {
  'print-upper-lines': ['HI', 'IT', 'IF', 'HE', 'ELF', 'LET', 'TIE', 'FIT', 'THE', 'LIFT', 'TILE', 'FELT', 'LEFT', 'LIFE', 'FILE'],
  'print-upper-slants': [
    ...['WE', 'ME', 'MY', 'AN', 'AM'],
    ...['HEN', 'NET', 'VAN', 'HAT', 'MAT', 'ANT', 'YAK', 'WAX', 'MAN', 'KIT', 'MIX', 'WIN', 'YAM'],
    ...['KITE', 'WAVE', 'HAWK', 'MILK', 'NEXT', 'MINT', 'LIME', 'WALK', 'FAWN', 'MAZE', 'YAWN'],
  ],
  'print-upper-curves': [
    ...['GO', 'UP', 'SO', 'DO', 'US', 'BE'],
    ...['DOG', 'CAT', 'BUS', 'CUP', 'PIG', 'SUN', 'BED', 'BOX', 'BUG', 'JAM', 'LOG', 'MAP', 'MOP', 'PAN', 'PEN', 'PIN', 'POT', 'FOX', 'WEB', 'ZIP', 'RUG', 'JOB'],
    ...['DUCK', 'FISH', 'SHIP', 'CAKE', 'DRUM', 'FROG', 'BIRD', 'STAR', 'BOAT', 'JUMP', 'QUIZ', 'CORN'],
  ],
  'print-lower-c': ['do', 'go', 'dog', 'cod', 'cog', 'ago'],
  'print-lower-down': [
    ...['it', 'if', 'to', 'at'],
    ...['cat', 'dot', 'kid', 'lad', 'tug', 'yak', 'jog', 'dig', 'fit', 'toy', 'fig', 'jug', 'lid', 'fly'],
    ...['duck', 'gift', 'goat', 'tail', 'fold', 'gold', 'lady', 'foal', 'coat', 'toad', 'lift', 'kilt'],
  ],
  'print-lower-humps': [
    ...['in', 'on', 'an', 'am', 'up', 'my', 'hi'],
    ...['hat', 'man', 'map', 'mop', 'pan', 'pin', 'pot', 'pig', 'bug', 'bat', 'hop', 'ram', 'nap', 'bun', 'hut', 'mud', 'nut', 'run'],
    ...['lamb', 'drum', 'barn', 'palm', 'plum', 'frog', 'bird', 'crab', 'pond', 'park', 'boat', 'hand', 'milk'],
  ],
  'print-lower-rest': [
    ...['we', 'so', 'us', 'me', 'be', 'he'],
    ...['bed', 'box', 'bus', 'fox', 'hen', 'net', 'pen', 'sun', 'van', 'web', 'wax', 'zip', 'six', 'vet', 'yes', 'saw'],
    ...['cake', 'fish', 'ship', 'star', 'nest', 'vest', 'wave', 'zero', 'exit', 'quiz'],
  ],
};

/** The letters of `set` that no word of `length` letters holds: a word round can never practise them. */
export function lettersNoWordHolds(set: PrintSet, length: number): string[] {
  const fits = TRACE_WORDS[set].filter((w) => w.length === length);
  return [...PRINT_SETS[set]].filter((ch) => !fits.some((w) => w.includes(ch)));
}

/** How often, at most, a level with words is a letters round instead: one play in four. */
export const LETTERS_ROUND_MOST = 0.25;

/**
 * How much say each word of `length` letters gets. Every letter of the set
 * shares one vote among the words that hold it, so a word's weight is the sum
 * of its letters' shares: the only word with a z carries z's whole vote.
 */
export function wordWeights(set: PrintSet, length: number): { word: string; weight: number }[] {
  const own = PRINT_SETS[set];
  const fits = TRACE_WORDS[set].filter((w) => w.length === length);
  const holders = (ch: string) => fits.filter((w) => w.includes(ch)).length;
  return fits.map((word) => ({ word, weight: [...word].reduce((sum, ch) => sum + (own.includes(ch) ? 1 / holders(ch) : 0), 0) }));
}

/** The letters a child has met by the time they reach `set`: its own and every earlier set of the same case. */
export function lettersUpTo(set: PrintSet): string {
  const order = (set in LOWER_SETS ? Object.keys(LOWER_SETS) : Object.keys(UPPER_SETS)) as PrintSet[];
  return order
    .slice(0, order.indexOf(set) + 1)
    .map((s) => PRINT_SETS[s])
    .join('');
}

/** The style a set is written in. */
export const styleOf = (set: LetterSet): LetterStyle => (set in CURSIVE_SETS ? 'cursive' : 'print');

/** A letter (or a cursive word) item centred on `at`: traced or free, on handwriting lines when `lined`. */
export function letterItem(ch: string, kind: ItemKind, at: Point, k: number, model: ModelLook, lined: boolean, style: LetterStyle = 'print'): TraceItem {
  const item: TraceItem = { label: ch, kind, strokes: glyphStrokes(ch, at, k, style), model, at };
  if (lined) item.lines = linesUnder(ch, at, k, style);
  return item;
}

/**
 * Letters, one set: trace a letter stroke by stroke; each finished letter
 * stamps onto a banner. Print sets trace the letters of a real word, so the
 * banner ends up spelling it; cursive sets trace letters of the set. L1 big
 * model and wide corridor, the star leads; L2 normal corridor; L3 dotted
 * model, then once on the lines with no model. Small letters and every
 * cursive letter sit on handwriting lines from L1.
 */
export class PrintLetters<S extends LetterSet = LetterSet> extends TraceActivity {
  readonly config: ReturnType<typeof writingLevel<S>>;
  readonly style: LetterStyle;

  constructor(
    readonly set: S,
    mode: Mode,
    rng: Rng,
    level?: number,
  ) {
    const c = writingLevel(set, mode, level);
    const style = styleOf(set);
    const lined = set in LOWER_SETS || style === 'cursive';
    const own = LETTER_SETS[set];
    const fits = set in PRINT_SETS ? TRACE_WORDS[set as PrintSet].filter((w) => w.length === c.rounds) : [];
    let word: string | null = null;
    let letters: string[];
    if (fits.length === 0) {
      letters = shuffle(rng, [...own]).slice(0, c.rounds);
    } else {
      const missing = lettersNoWordHolds(set as PrintSet, c.rounds);
      if (rng() < Math.min(missing.length / own.length, LETTERS_ROUND_MOST)) {
        const others = [...own].filter((ch) => !missing.includes(ch));
        letters = [...shuffle(rng, missing), ...shuffle(rng, others)].slice(0, c.rounds);
      } else {
        const weights = wordWeights(set as PrintSet, c.rounds);
        let roll = rng() * weights.reduce((sum, w) => sum + w.weight, 0);
        word = (weights.find((w) => (roll -= w.weight) < 0) ?? weights[weights.length - 1]!).word;
        letters = [...word];
      }
    }
    const items: TraceItem[] = [];
    for (const ch of letters) {
      items.push(letterItem(ch, 'trace', LETTER_AT, c.scale, c.model as ModelLook, lined, style));
      if (freeOf(c)) items.push(letterItem(ch, 'free', LETTER_AT, c.scale, c.model as ModelLook, lined, style));
    }
    super(mode, c, items);
    this.config = c;
    this.style = style;
    this.word = word;
  }

  /** The word this round spells on the banner; null in a letters round. */
  readonly word: string | null;

  /** The letters on the banner so far: one per letter whose last item is finished. */
  get banner(): string[] {
    return this.items
      .slice(0, this.finished)
      .filter((it, i) => this.items[i + 1]?.label !== it.label)
      .map((it) => it.label);
  }
}

/** WR-03 / WR-04 / WR-05: capitals made of straight lines, slants and curves. */
export class PrintUpper extends PrintLetters<UpperSet> {}

/** WR-07 / WR-08 / WR-09 / WR-10: small letters, on handwriting lines from L1. */
export class PrintLower extends PrintLetters<LowerSet> {}

/**
 * WR-14 / WR-15 / WR-16: cursive small letters (swing-up starts, then
 * over-the-top and around starts) and capitals, five at a time. Each small
 * letter starts on the baseline with its lead-in and ends with its exit, the
 * strokes that join it to the next letter in WR-17.
 */
export class CursiveLetters extends PrintLetters<CursiveSet> {}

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

// WR-11 Letter partners --------------------------------------------------------

/**
 * WR-11: Nubbin names a letter; the child traces the capital, then writes its
 * small partner on the lines next to it. L1 both traced; L2 the capital
 * traced, the small letter free; L3 both free. Each pair stamps onto a heart.
 *
 * Follows the child's print or cursive setting (`style`, docs/decisions.md).
 */
export class LetterPartners extends TraceActivity {
  readonly config: ReturnType<typeof writingLevel<'letter-partners'>>;

  constructor(
    mode: Mode,
    rng: Rng,
    level?: number,
    readonly style: LetterStyle = 'print',
  ) {
    const c = writingLevel('letter-partners', mode, level);
    const letters = shuffle(rng, UPPER).slice(0, c.rounds);
    const model = c.model as ModelLook;
    const items: TraceItem[] = [];
    for (const ch of letters) {
      items.push(letterItem(ch, c.capital as ItemKind, PARTNER_AT.capital, c.scale, model, true, style));
      items.push(letterItem(ch.toLowerCase(), c.small as ItemKind, PARTNER_AT.small, c.scale, model, true, style));
    }
    super(mode, c, items);
    this.config = c;
  }

  /** The capital of the pair being written. */
  get capital(): string {
    return this.item.label.toUpperCase();
  }

  /** Pairs finished so far (both letters written). */
  get pairs(): number {
    return Math.floor(this.finished / 2);
  }
}

// WR-12 Write it yourself ------------------------------------------------------

/** Letters WR-12 asks for before the child has traced any set at its top level: the first capitals taught (WR-03). */
export const FIRST_LETTERS = UPPER_SETS['print-upper-lines'];
/** The same in cursive: the first swing-up letters (WR-14). */
export const FIRST_CURSIVE = 'ituwe';

/** The sets of a style, in teaching order. */
export function setsOf(style: LetterStyle): LetterSet[] {
  return Object.keys(style === 'cursive' ? CURSIVE_SETS : PRINT_SETS) as LetterSet[];
}

/** The letters of every set of the style the child has traced at its top level (`topReached`), in teaching order. */
export function tracedLetters(topReached: (set: LetterSet) => boolean, style: LetterStyle = 'print'): string {
  return setsOf(style)
    .filter(topReached)
    .map((s) => LETTER_SETS[s])
    .join('');
}

/**
 * WR-12: Nubbin names a letter and the child writes it on the lines with no
 * model; close enough shines, not yet shows the model under it once. There is
 * never a wrong sound, and after `tries` not-yet attempts the model animates
 * and the letter counts anyway (`modelled`).
 * L1 letters already traced at a top level, with a tiny model in the corner;
 * L2 the same letters, no model; L3 any letter, small or capital.
 *
 * Follows the child's print or cursive setting (`style`), like WR-11.
 */
export class FreeLetters extends TraceActivity {
  readonly config: ReturnType<typeof writingLevel<'free-letters'>>;

  /** `traced`: the letters the child has traced at a top level (tracedLetters); empty falls back to FIRST_LETTERS (FIRST_CURSIVE). */
  constructor(
    mode: Mode,
    rng: Rng,
    level?: number,
    traced = '',
    readonly style: LetterStyle = 'print',
  ) {
    const c = writingLevel('free-letters', mode, level);
    const first = style === 'cursive' ? FIRST_CURSIVE : FIRST_LETTERS;
    const pool = c.pool === 'any' ? [...UPPER, ...LOWER] : [...new Set(traced || first)];
    const picks = shuffle(rng, pool);
    const letters = Array.from({ length: c.rounds }, (_, i) => picks[i % picks.length]);
    const items = letters.map((ch) => letterItem(ch, 'free', LETTER_AT, c.scale, c.model as ModelLook, true, style));
    super(mode, c, items);
    this.config = c;
  }

  /** The tiny model in the corner (L1). */
  get corner(): boolean {
    return Boolean(this.config.corner);
  }

  override write(strokes: readonly Stroke[]): Outcome {
    const out = super.write(strokes);
    if (out.verdict !== 'wrong' || this.hints.tries < this.config.tries) return out;
    // The last not-yet: the view animates the model, and the letter counts.
    this.why = null;
    this.modelled = true;
    this.finished++;
    return this.right(true, this.last);
  }
}

// WR-17 Cursive joins ------------------------------------------------------------

/**
 * WR-17: trace a whole word in joined cursive, one line from the first
 * letter's lead-in to the last letter's exit, then its dots and crosses. Each
 * word grows the caterpillar by a segment per letter.
 * L1 two letters that join on the baseline (in, it); L2 joins from the middle
 * line (on, ow, we); L3 three-letter words (the, and), free once after tracing.
 */
export class CursiveJoins extends TraceActivity {
  readonly config: ReturnType<typeof writingLevel<'cursive-joins'>>;
  readonly style: LetterStyle = 'cursive';

  constructor(mode: Mode, rng: Rng, level?: number) {
    const c = writingLevel('cursive-joins', mode, level);
    const words = shuffle(rng, [...c.words]).slice(0, c.rounds);
    const items: TraceItem[] = [];
    for (const w of words) {
      items.push(letterItem(w, 'trace', LETTER_AT, c.scale, c.model as ModelLook, true, 'cursive'));
      if (freeOf(c)) items.push(letterItem(w, 'free', LETTER_AT, c.scale, c.model as ModelLook, true, 'cursive'));
    }
    super(mode, c, items);
    this.config = c;
  }

  /** The words written so far: one per word whose last item is finished. */
  get written(): string[] {
    return this.items
      .slice(0, this.finished)
      .filter((it, i) => this.items[i + 1]?.label !== it.label)
      .map((it) => it.label);
  }

  /** The caterpillar's segments: one per letter of every word written. */
  get segments(): number {
    return this.written.reduce((n, w) => n + w.length, 0);
  }
}
