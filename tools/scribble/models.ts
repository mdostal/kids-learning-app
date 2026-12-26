/*
 * The scribble sweep: every model of every tracing and writing game, at each level's size, and the
 * game's own judge for it (docs/dev.md "The scribble sweep").
 *
 * A model is one thing a level can put in front of a child: the grey triangle to trace at level 2
 * of the shapes game, the capital E of the first letters game, the same E written with nothing to
 * trace, the ladybug's zigzag path. Its points, its size, its place and its band come from the
 * game's own level table and classes (src/core/activities/writing), so a change to a level, a
 * letter's strokes or a word list shows here with no change to the sweep; the unit test deals every
 * game many times and holds each item dealt against this list, point for point.
 *
 * The judge is the game's too: a drawing is handed to a fresh sitting of the real rules, with this
 * item the one that is due, as the game's view hands it over (`trace` a line, `write` the lines of a
 * try with no model, or drag the ladybug). Nothing is judged here.
 */

import type { LetterStyle } from '../../src/core/letters/strokes';
import { letterStrokes, LOWER, UPPER } from '../../src/core/letters/strokes';
import { seededRng } from '../../src/core/activities/rules';
import { glyphStrokes, LETTER_AT, NUMBER_AT, PARTNER_AT, SHAPE_AGAIN_AT, SHAPE_AT, shapeStrokes, type PathName, type ShapeName } from '../../src/core/activities/writing/geometry';
import { freeOf } from '../../src/core/activities/writing/levels';
import type { Point } from '../../src/core/activities/writing/trace';
import {
  CURSIVE_SETS,
  CursiveJoins,
  CursiveLetters,
  FreeLetters,
  letterItem,
  LetterPartners,
  LOWER_SETS,
  PrintLetters,
  styleOf,
  TRACE_WORDS,
  TraceNumbers,
  TraceShapes,
  UPPER_SETS,
  type ItemKind,
  type LetterSet,
  type ModelLook,
  type PrintSet,
  type TraceActivity,
  type TraceItem,
} from '../../src/core/activities/writing/tracing';
import { CursiveWarmUp, WarmUpLines } from '../../src/core/activities/writing/warmup';
import { CARD_WORDS, GreetingCard, MyName, wordItem, WRITE_LISTS, WriteWords, type WriteHow } from '../../src/core/activities/writing/words';
import { BADGE_NAME, type Mode } from '../../src/core/progress';
import { boxOf, type Drawing } from './hand';

/** The 20 games a child draws in: the guess sweep leaves them to this one (tools/guess/games/index.ts, "strokes"). */
export const STROKE_GAMES = [
  'warm-up-lines',
  'trace-shapes',
  'print-upper-lines',
  'print-upper-slants',
  'print-upper-curves',
  'trace-numbers',
  'print-lower-c',
  'print-lower-down',
  'print-lower-humps',
  'print-lower-rest',
  'letter-partners',
  'free-letters',
  'cursive-warm-up',
  'cursive-lower-1',
  'cursive-lower-2',
  'cursive-upper',
  'cursive-joins',
  'write-words',
  'my-name',
  'greeting-card',
] as const;
export type StrokeGame = (typeof STROKE_GAMES)[number];

/** Every game here has three levels (content/writing/levels.json). */
export const LEVELS = [1, 2, 3] as const;

/**
 * What kind of thing a model is: a shape, one print letter, a numeral (or a number of two), a word
 * in print (letters side by side), one cursive letter, a cursive word joined into one line, or a
 * warm-up path.
 */
export type Form = 'shape' | 'print' | 'number' | 'word' | 'cursive' | 'joined' | 'path';

/** How the game asks for it: traced over the grey model, written with no model, or the ladybug pulled along it. */
export type How = ItemKind | 'pull';

export interface Model {
  game: StrokeGame;
  level: number;
  /** What it is called in the report: "shape triangle", "print E", "number 13", "print word cat", "cursive e", "joined the", "path zigzag". */
  name: string;
  /** The game's own label: a letter, a number, a word, a shape or a path. */
  label: string;
  form: Form;
  /** Letters only: the game's style, or for the five games that follow the child's setting, each of the two. */
  style?: LetterStyle;
  how: How;
  /** The model's strokes in the order they are drawn, in page px, at this level's size and place. */
  strokes: Point[][];
  /** The strokes of each letter (a shape and one letter are one group; in a joined word the line is one and each dot or cross its own). */
  groups: number[][];
  /** The level's band (half its width), the catch round the start dot, and the share of a stroke to cover. */
  corridor: number;
  start: number;
  cover: number;
  /**
   * How far a line may stray and still count today, in px: the band for a traced model and for a
   * path; for a model written with no model, the no-model judge's radius (a share of the letter's
   * size, 0.14 or 0.16) times the size of this letter.
   */
  allow: number;
  /** Where the model is centred on the page. */
  at: Point;
  /** A fresh sitting of the game with this item due (traced and written models). */
  sit?: (mode: Mode) => TraceActivity;
  /** A fresh sitting of a warm-up with this path first (pulled models). */
  fly?: (mode: Mode) => WarmUpLines;
}

const SETS: Record<LetterSet, string> = { ...UPPER_SETS, ...LOWER_SETS, ...CURSIVE_SETS };
const STYLES: readonly LetterStyle[] = ['print', 'cursive'];
/** The names the name games write when a child has none of her own: her badge animal's (src/core/progress.ts). */
const NAMES: readonly string[] = Object.values(BADGE_NAME);
const rng = () => seededRng(1);

/** Make `item` the one a sitting asks for. */
function put<A extends TraceActivity>(a: A, item: TraceItem): A {
  a.items.splice(0, a.items.length, item);
  a.round = 0;
  a.stroke = 0;
  return a;
}

function formOf(game: StrokeGame, label: string, style?: LetterStyle): Form {
  if (game === 'trace-shapes') return 'shape';
  if (game === 'trace-numbers') return 'number';
  if (label.length === 1) return style === 'cursive' ? 'cursive' : 'print';
  return style === 'cursive' ? 'joined' : 'word';
}

const NAME: Record<Form, string> = { shape: 'shape', print: 'print', number: 'number', word: 'print word', cursive: 'cursive', joined: 'joined', path: 'path' };

/**
 * The strokes of each letter. Print letters side by side are drawn one after another, the first
 * letter's strokes first. A joined word is one line for all its letters, then its dots and crosses
 * (src/core/letters/strokes.ts joinedStrokes): the line is one group and each dot or cross its own.
 */
function groupsOf(form: Form, label: string, strokes: number): number[][] {
  if (form === 'joined') return Array.from({ length: strokes }, (_, i) => [i]);
  if (form !== 'word' && !(form === 'number' && label.length > 1)) return [Array.from({ length: strokes }, (_, i) => i)];
  const out: number[][] = [];
  let next = 0;
  for (const ch of label) {
    const n = letterStrokes(ch, 'print').length;
    out.push(Array.from({ length: n }, (_, i) => next + i));
    next += n;
  }
  return out;
}

function model(game: StrokeGame, level: number, it: TraceItem, a: TraceActivity, style: LetterStyle | undefined, sit: (mode: Mode) => TraceActivity): Model {
  const form = formOf(game, it.label, style);
  const tol = a.tolerance;
  const allow = it.kind === 'free' ? a.free.radius * boxOf(it.strokes).size : tol.corridor;
  return { game, level, name: `${NAME[form]} ${it.label}`, label: it.label, form, style, how: it.kind, strokes: it.strokes, groups: groupsOf(form, it.label, it.strokes.length), corridor: tol.corridor, start: tol.start, cover: tol.cover, allow, at: it.at, sit };
}

// The games --------------------------------------------------------------------------------------------------

function shapes(level: number): Model[] {
  const a = new TraceShapes('easy', rng(), level);
  const c = a.config;
  const out: Model[] = [];
  for (const s of c.shapes as ShapeName[]) {
    const items: TraceItem[] = [{ label: s, kind: 'trace', strokes: shapeStrokes(s, SHAPE_AT, c.size), model: 'solid', at: SHAPE_AT }];
    if (c.again) items.push({ label: s, kind: 'free', strokes: shapeStrokes(s, SHAPE_AGAIN_AT, c.size), model: 'solid', at: SHAPE_AGAIN_AT });
    for (const it of items) out.push(model('trace-shapes', level, it, a, undefined, (mode) => put(new TraceShapes(mode, rng(), level), it)));
  }
  return out;
}

/**
 * The letters a level of a letters game can deal: its own set, and for a print set the letters of
 * every word of the level's length (words are made of the letters taught so far, so a level of the
 * slants game also traces H, E and T).
 */
function lettersOf(set: LetterSet, rounds: number): string[] {
  const own = [...SETS[set]];
  const words = set in TRACE_WORDS ? TRACE_WORDS[set as PrintSet].filter((w) => w.length === rounds) : [];
  return [...own, ...[...new Set(words.join(''))].filter((ch) => !own.includes(ch)).sort()];
}

function letters(set: LetterSet, level: number): Model[] {
  const make = (mode: Mode) => (set in CURSIVE_SETS ? new CursiveLetters(set as keyof typeof CURSIVE_SETS, mode, rng(), level) : new PrintLetters(set, mode, rng(), level));
  const a = make('easy');
  const c = a.config;
  const style = styleOf(set);
  const lined = set in LOWER_SETS || style === 'cursive';
  const kinds: ItemKind[] = freeOf(c) ? ['trace', 'free'] : ['trace'];
  return lettersOf(set, c.rounds).flatMap((ch) =>
    kinds.map((kind) => {
      const it = letterItem(ch, kind, LETTER_AT, c.scale, c.model as ModelLook, lined, style);
      return model(set, level, it, a, style, (mode) => put(make(mode), it));
    }),
  );
}

function numbers(level: number): Model[] {
  const a = new TraceNumbers('easy', rng(), level);
  const c = a.config;
  const item = (label: string, kind: ItemKind): TraceItem => ({ label, kind, strokes: glyphStrokes(label, NUMBER_AT, c.scale), model: c.model as ModelLook, at: NUMBER_AT });
  const items = [...c.digits].map((d) => item(d, freeOf(c) ? 'free' : 'trace'));
  // The top level ends on a number from 10 to 20, traced.
  if ('teens' in c && c.teens) for (let n = 10; n <= 20; n++) items.push(item(String(n), 'trace'));
  return items.map((it) => model('trace-numbers', level, it, a, undefined, (mode) => put(new TraceNumbers(mode, rng(), level), it)));
}

function partners(level: number): Model[] {
  return STYLES.flatMap((style) => {
    const make = (mode: Mode) => new LetterPartners(mode, rng(), level, style);
    const a = make('easy');
    const c = a.config;
    return UPPER.flatMap((ch) =>
      [letterItem(ch, c.capital as ItemKind, PARTNER_AT.capital, c.scale, c.model as ModelLook, true, style), letterItem(ch.toLowerCase(), c.small as ItemKind, PARTNER_AT.small, c.scale, c.model as ModelLook, true, style)].map((it) =>
        model('letter-partners', level, it, a, style, (mode) => put(make(mode), it)),
      ),
    );
  });
}

/** The levels that ask for letters she has traced can ask for any letter, once she has traced them all. */
function freeLetters(level: number): Model[] {
  return STYLES.flatMap((style) => {
    const make = (mode: Mode) => new FreeLetters(mode, rng(), level, '', style);
    const a = make('easy');
    const c = a.config;
    return [...UPPER, ...LOWER].map((ch) => {
      const it = letterItem(ch, 'free', LETTER_AT, c.scale, c.model as ModelLook, true, style);
      return model('free-letters', level, it, a, style, (mode) => put(make(mode), it));
    });
  });
}

function joins(level: number): Model[] {
  const make = (mode: Mode) => new CursiveJoins(mode, rng(), level);
  const a = make('easy');
  const c = a.config;
  const kinds: ItemKind[] = freeOf(c) ? ['trace', 'free'] : ['trace'];
  return (c.words as readonly string[]).flatMap((w) =>
    kinds.map((kind) => {
      const it = letterItem(w, kind, LETTER_AT, c.scale, c.model as ModelLook, true, 'cursive');
      return model('cursive-joins', level, it, a, 'cursive', (mode) => put(make(mode), it));
    }),
  );
}

function words(level: number): Model[] {
  return STYLES.flatMap((style) => {
    const make = (mode: Mode) => new WriteWords(mode, rng(), level, style);
    const a = make('easy');
    const c = a.config;
    const how = c.write as WriteHow;
    const kinds: ItemKind[] = how === 'trace' ? ['trace'] : how === 'both' ? ['trace', 'free'] : ['free'];
    return WRITE_LISTS[c.list as 'cvc' | 'four'].flatMap((w) =>
      kinds.map((kind) => {
        const it = wordItem(w.word, kind, c.scale, c.model as ModelLook, style);
        return model('write-words', level, it, a, style, (mode) => put(make(mode), it));
      }),
    );
  });
}

/**
 * Her name is her own and is in no file. Every capital can begin a name and every small letter can
 * follow, so each is a model: the game is opened on a made-up name that holds the letter.
 */
function names(level: number): Model[] {
  return STYLES.flatMap((style) => {
    const open = (mode: Mode, name: string, at: number): MyName => {
      const a = new MyName(mode, rng(), level, name, style);
      // The first level begins by finding the first letter among three cards.
      if (a.finding) a.pick(name[0]);
      a.round = at;
      return a;
    };
    const all = open('easy', 'Aa', 0).items.length > 1;
    const asked: [string, number][] = [...UPPER.map((ch): [string, number] => [ch, 0]), ...(all ? LOWER.map((ch): [string, number] => [`A${ch}`, 1]) : [])];
    return asked.map(([name, at]) => {
      const a = open('easy', name, at);
      return model('my-name', level, a.item, a, style, (mode) => open(mode, name, at));
    });
  });
}

/** The card's words, and the badge animals' names for "your name". */
function cards(level: number): Model[] {
  return STYLES.flatMap((style) => {
    const open = (mode: Mode, word: (typeof CARD_WORDS)[number], name: string): GreetingCard => {
      const a = new GreetingCard(mode, level, name, style);
      a.pickFront('winter');
      a.pickWord(word);
      return a;
    };
    const asked: [(typeof CARD_WORDS)[number], string][] = [...CARD_WORDS.filter((w) => w !== 'name').map((w): [(typeof CARD_WORDS)[number], string] => [w, NAMES[0]]), ...NAMES.map((n): [(typeof CARD_WORDS)[number], string] => ['name', n])];
    return asked.map(([word, name]) => {
      const a = open('easy', word, name);
      return model('greeting-card', level, a.item, a, style, (mode) => open(mode, word, name));
    });
  });
}

/** A warm-up deals three of its level's paths in any order: the sitting is the first deal that begins with this one. */
function paths(game: 'warm-up-lines' | 'cursive-warm-up', level: number): Model[] {
  const make = (mode: Mode, seed: number) => (game === 'cursive-warm-up' ? new CursiveWarmUp(mode, seededRng(seed), level) : new WarmUpLines(mode, seededRng(seed), level));
  const first = make('easy', 1);
  return (first.config.paths as PathName[]).map((name): Model => {
    let seed = 1;
    while (make('easy', seed).names[0] !== name) if (++seed > 2000) throw new Error(`${game} L${level}: no deal begins with the path "${name}"`);
    const a = make('easy', seed);
    const t = a.tolerance;
    return { game, level, name: `path ${name}`, label: name, form: 'path', how: 'pull', strokes: [a.path], groups: [[0]], corridor: t.corridor, start: t.start, cover: t.cover, allow: t.corridor, at: a.path[0], fly: (mode) => make(mode, seed) };
  });
}

const BY_GAME: Record<StrokeGame, (level: number) => Model[]> = {
  'warm-up-lines': (l) => paths('warm-up-lines', l),
  'trace-shapes': shapes,
  'print-upper-lines': (l) => letters('print-upper-lines', l),
  'print-upper-slants': (l) => letters('print-upper-slants', l),
  'print-upper-curves': (l) => letters('print-upper-curves', l),
  'trace-numbers': numbers,
  'print-lower-c': (l) => letters('print-lower-c', l),
  'print-lower-down': (l) => letters('print-lower-down', l),
  'print-lower-humps': (l) => letters('print-lower-humps', l),
  'print-lower-rest': (l) => letters('print-lower-rest', l),
  'letter-partners': partners,
  'free-letters': freeLetters,
  'cursive-warm-up': (l) => paths('cursive-warm-up', l),
  'cursive-lower-1': (l) => letters('cursive-lower-1', l),
  'cursive-lower-2': (l) => letters('cursive-lower-2', l),
  'cursive-upper': (l) => letters('cursive-upper', l),
  'cursive-joins': joins,
  'write-words': words,
  'my-name': names,
  'greeting-card': cards,
};

/** The models of one level of one game, in the order the report lists them. */
export function modelsOf(game: StrokeGame, level: number): Model[] {
  return BY_GAME[game](level);
}

/** Every model of the games named (all 20 by default), game by game, level by level. */
export function allModels(only?: readonly string[] | null): Model[] {
  return STROKE_GAMES.filter((g) => !only || only.includes(g)).flatMap((g) => LEVELS.flatMap((l) => modelsOf(g, l)));
}

// The judge ---------------------------------------------------------------------------------------------------

export interface Taken {
  /** The game took the drawing: every stroke of a traced model, the written letter, or the ladybug home. */
  ok: boolean;
  /** When it did not: the game's own reason (start, direction, order, off, short; shape, count), or how far the ladybug got. */
  why?: string;
}

/**
 * Hand the game some tries at one model, one after another in the same sitting, as a child who
 * tries again. True as soon as one is taken.
 *
 * A traced model takes a drawing line by line: a drawing with as many lines as the model has strokes
 * gives line i for stroke i; a drawing of one line is given again for every stroke (a child who
 * repeats it). A written model is handed the whole drawing. A path is dragged along the first line.
 */
export function takesOneOf(m: Model, mode: Mode, tries: readonly Drawing[]): Taken {
  if (m.how === 'pull') {
    const a = m.fly!(mode);
    for (const drawing of tries) {
      const line = drawing[0];
      a.down(line[0]);
      for (const p of line.slice(1)) if (a.move(p).verdict === 'right') return { ok: true };
      a.up();
    }
    return { ok: false, why: `${Math.round(a.follower.share * 100)}% of the way` };
  }
  const a = m.sit!(mode);
  let why = '';
  for (const drawing of tries) {
    if (m.how === 'free') {
      if (a.write(drawing).verdict === 'right') return { ok: true };
      why = String(a.why ?? 'ignored');
      continue;
    }
    let all = true;
    for (let i = a.stroke; i < m.strokes.length && all; i++) {
      const res = a.trace(drawing.length === m.strokes.length ? drawing[i] : drawing[0]);
      if (res.verdict !== 'right') {
        all = false;
        why = `${res.verdict === 'ignored' ? 'ignored' : String(a.why)}${m.strokes.length > 1 ? `, stroke ${i + 1}` : ''}`;
      }
    }
    if (all) return { ok: true };
  }
  return { ok: false, why };
}

/** One try at one model. */
export function takes(m: Model, mode: Mode, drawing: Drawing): Taken {
  return takesOneOf(m, mode, [drawing]);
}
