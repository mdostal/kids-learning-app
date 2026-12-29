/*
 * The scribble sweep: the two lists (docs/dev.md "The scribble sweep").
 *
 * This is the one file that says which lines the drawing judge is held to, and why each is there.
 * The sweep (tools/scribble/run.ts) draws every entry on every model it is asked of and hands the
 * drawing to the game's own judge:
 *
 *   PASS_LIST   lines a careful child draws. The judge must take every one, 20 tries in 20.
 *   REPORTED    the same line with a bigger wobble. Run and counted, never a failure.
 *   FAIL_LIST   lines that are not the shape or the letter. The judge must take none.
 *
 * The lists are a picture of a small child's hand, made from the audit of the games deep dive and
 * from Rule 6 of its design discussion; nobody has yet measured a real child's line on a tablet.
 * When that is done (story 21's tablet look), an entry is added or changed here, with its reason,
 * and the known list (tools/scribble/known-failures.json) is written again. To add a line: give it
 * an id, say what it is and why it is there, say which models it is asked of, and draw it with the
 * tools of tools/scribble/hand.ts. Nothing in this file sets what the judge answers.
 */

import type { Rng } from '../../src/core/activities/rules';
import { pathLength } from '../../src/core/activities/writing/trace';
import { childLine, circleOn, lengthened, MARK, mark, mess, ovalOver, rounded, scaledByGlyph, scribbleAlong, shortened, zigzagOver, type Drawing, type Hand } from './hand';
import type { Model } from './models';
import { cornersOf } from './turns';

/**
 * The careful hand (acceptance criterion 2 of story 02): the stroke taken a point every 24 px, moved
 * to the side by a slow wave of up to 15 px, one wave every 80 to 160 px, each point shaken by up to
 * 3 px; 20 seeded tries of every line.
 */
export const HAND = { step: 24, wobble: 15, wavelength: [80, 160], jitter: 3, tries: 20 } as const;

/**
 * How much of a stroke a careful child leaves undrawn, or draws too much, as shares of what the level
 * allows today. What it allows (a model's `allow`) is its band where she traces, and where she writes
 * with no model the no-model judge's radius times the size of the letter: 16 px on a small letter of
 * 112 px, 39 px on a capital of 280.
 */
export const ENDS = {
  /** She stops short by half of what the level's cover lets go of the stroke, and never by more than half of what it allows. */
  short: 0.5,
  /** She runs on past the end by half of what it allows. */
  long: 0.5,
} as const;

export interface PassEntry {
  id: string;
  /** What is drawn, in a few words. */
  what: string;
  /** Why it is on the list. */
  reason: string;
  /** Times the model's size. */
  size: number;
  /** The wave's reach to the side, in px. */
  wobble: number;
  /** The whole stroke, or one that stops short, or one that runs on. */
  ends: 'whole' | 'short' | 'long';
  /** Is this line asked of the model? */
  asked(m: Model): boolean;
  /** One try. `hand` is the careful hand with this entry's wobble unless a test asks for another. */
  draw(m: Model, rng: Rng, hand?: Hand): Drawing;
}

function careful(size: number, wobble: number, ends: PassEntry['ends']): PassEntry['draw'] {
  return (m, rng, hand = { ...HAND, wobble }) => {
    const sized = size === 1 ? m.strokes : scaledByGlyph(m.strokes, m.groups, size);
    return sized.map((st) => {
      const total = pathLength(st);
      // The dot of an i is tapped, not drawn: it is neither short nor long.
      const line = total < MARK || ends === 'whole' ? st : ends === 'short' ? shortened(st, Math.min(m.allow * ENDS.short, (1 - m.cover) * total * ENDS.short)) : lengthened(st, m.allow * ENDS.long);
      return childLine(line, hand, rng);
    });
  };
}

const every = (): boolean => true;
/**
 * A path the ladybug is pulled along has no size: the finger is on the ladybug and pulls until it is
 * home. A line a tenth smaller than the path simply ends 40 px before the home, which says nothing
 * about the judge, so the two sizes are not asked of a path.
 */
const hasSize = (m: Model): boolean => m.how !== 'pull';

export const PASS_LIST: readonly PassEntry[] = [
  {
    id: 'wobble-15',
    what: 'the model, with a slow wobble of up to 15 px and a shake of 3 px',
    reason:
      'A child who follows the grey line carefully still wanders to each side of it. The audit pushed every point of the model 10 to 15 px its own way and the judge took all of it; that line is still sharp and straight between its few points, so this one is resampled and waves slowly, as a finger does. Story 11 tunes the corner rule until every model still passes this 20 times in 20.',
    size: 1,
    wobble: 15,
    ends: 'whole',
    asked: every,
    draw: careful(1, 15, 'whole'),
  },
  {
    id: 'size-0.9',
    what: 'the same, each letter 0.9 times the size',
    reason:
      'She draws a little inside the model: a triangle a tenth smaller misses each corner by a finger\'s width and must still count. Each letter keeps its place and shrinks about its own middle, because a child who writes small does not pull a whole word towards its middle; in a joined word the joined line shrinks about its middle and each dot and cross stays where the model has it. Not asked of a warm-up path, which has no size.',
    size: 0.9,
    wobble: 15,
    ends: 'whole',
    asked: hasSize,
    draw: careful(0.9, 15, 'whole'),
  },
  {
    id: 'size-1.1',
    what: 'the same, each letter 1.1 times the size',
    reason: 'She draws a little outside the model, going round its corners wide. A rule that asks the line to come near each corner must not refuse a line that goes just past it.',
    size: 1.1,
    wobble: 15,
    ends: 'whole',
    asked: hasSize,
    draw: careful(1.1, 15, 'whole'),
  },
  {
    id: 'short',
    what: 'the same, each stroke stopped a little short',
    reason:
      'A child lifts her finger just before the end. The stroke stops short by half of what the level lets go today (its cover: a fifth of the stroke at level 1, 15% above), and by no more than half the band, so on a long side she stops a finger\'s width early and on the short arm of an E a few px early. A closed shape is left that much open. Written with no model there is no band: there it is half the no-model judge\'s radius, 8 px on a small letter and 20 on a capital.',
    size: 1,
    wobble: 15,
    ends: 'short',
    asked: every,
    draw: careful(1, 15, 'short'),
  },
  {
    id: 'long',
    what: 'the same, each stroke run a little past its end',
    reason: 'A child does not stop on the point: the line runs on, straight, by half the band (17 to 28 px), or with no model by half the no-model judge\'s radius (8 px on a small letter, 20 on a capital). A rule about where a stroke ends, or about a closed shape closing, must not refuse it.',
    size: 1,
    wobble: 15,
    ends: 'long',
    asked: every,
    draw: careful(1, 15, 'long'),
  },
];

export const REPORTED: readonly PassEntry[] = [
  {
    id: 'wobble-20',
    what: 'the model, with a slow wobble of up to 20 px',
    reason: 'A less steady hand. The audit met the first refusals of a right letter at 20 to 25 px. Counted, so a change to the judge shows what it costs a wobbly child; not required, because at this size a wobble is a third to a half of the band.',
    size: 1,
    wobble: 20,
    ends: 'whole',
    asked: every,
    draw: careful(1, 20, 'whole'),
  },
  {
    id: 'wobble-25',
    what: 'the model, with a slow wobble of up to 25 px',
    reason: 'The least steady hand the audit tried: 25 px is half the widest band and three quarters of the narrowest. Counted for the same reason as the 20 px wobble, and not required.',
    size: 1,
    wobble: 25,
    ends: 'whole',
    asked: every,
    draw: careful(1, 25, 'whole'),
  },
];

export interface FailEntry {
  id: string;
  what: string;
  reason: string;
  /** `scored`: judged as in Easy and Hard (the same judge; the mode only picks the level). `play`: judged in Play. */
  mode: 'scored' | 'play';
  /** How many seeded tries: 1 for a drawing with nothing random in it, 20 for a wobbly one. The line fails if any is taken. */
  tries: number;
  /** Is this line asked of the model? */
  asked(m: Model): boolean;
  /** The tries of one sitting, in order: one drawing, or the same scribble three times. */
  draw(m: Model, rng: Rng): Drawing[];
}

const drawn = (m: Model): boolean => m.how !== 'pull';
const traced = (m: Model): boolean => m.how === 'trace';
const cornered = (m: Model): boolean => drawn(m) && m.form === 'shape' && (m.label === 'triangle' || m.label === 'square');
const letter = (m: Model, which: string): boolean => drawn(m) && (m.form === 'print' || m.form === 'cursive') && which.includes(m.label);

const hasCorner = new WeakMap<Model, boolean>();
/** A shape, a print letter, a numeral or a print word with a corner inside one of its strokes. */
function printCorner(m: Model): boolean {
  if (!drawn(m) || m.form === 'cursive' || m.form === 'joined') return false;
  if (!hasCorner.has(m)) hasCorner.set(m, m.strokes.some((st) => cornersOf(st).length > 0));
  return hasCorner.get(m)!;
}

/** Sizes of the circle, as times the shape's inner circle (the biggest circle that fits inside it). */
export const CIRCLES = [0.8, 1, 1.2, 1.4, 1.7] as const;

const circleReason = (k: number): string =>
  ({
    0.8: 'A circle well inside the shape: it touches no side and comes near no corner.',
    1: 'The circle that just touches every side from inside. The audit found the judge takes it for the square at level 2.',
    1.2: 'A circle that bulges past the sides and cuts every corner off. The audit found the judge takes it for the triangle at levels 2 and 3, and for the square: this is the founder\'s example, a circle drawn where the sailboat\'s triangle is asked for.',
    1.4: 'A bigger circle, still inside the band all the way round the triangle, missing each corner by 50 to 58 px. Taken for the triangle at levels 2 and 3.',
    1.7: 'A circle through the outer half of the band: it passes 24 to 32 px from each corner of the triangle and has no straight side. Refused today, and it must stay refused when the corner rule comes.',
  })[k]!;

export const FAIL_LIST: readonly FailEntry[] = [
  ...CIRCLES.map(
    (k): FailEntry => ({
      id: `circle-${k}`,
      what: `a true circle ${k} times the inner circle, where the triangle or the square is asked for`,
      reason: `${circleReason(k)} Traced, the finger starts on the green dot and goes round the way the arrows go; with no model the circle alone is drawn, and there a circle and a square are the same thing to the judge.`,
      mode: 'scored',
      tries: 1,
      asked: cornered,
      draw: (m) => [[circleOn(m.strokes[0], k, traced(m))]],
    }),
  ),
  ...CIRCLES.map(
    (k): FailEntry => ({
      id: `wobbly-circle-${k}`,
      what: `the same circle, ${k} times the inner circle, drawn with the careful hand's wobble`,
      reason: 'No child draws a true circle. A rule that only refuses a perfect one would let a real one through, so the circle is drawn 20 times with the wobble and the shake of the pass list, and none may be taken.',
      mode: 'scored',
      tries: HAND.tries,
      asked: cornered,
      draw: (m, rng) => [[childLine(circleOn(m.strokes[0], k, traced(m)), HAND, rng)]],
    }),
  ),
  {
    id: 'rounded-quarter',
    what: 'the model with every corner rounded by a quarter of the side',
    reason:
      'The line leaves each side a quarter of the side before the corner and joins the next by an arc that touches both (design discussion, Rule 6, check 1). On the first triangle it misses each corner by 43 to 45 px: she has not been to the corner. Asked of every shape, print letter, numeral and print word with a corner inside a stroke (L, V, M, N, W, Z, 1, 2, 4, 5, 7 and others). Cursive is not asked: Rule 6 gives it no corner check, because its corners and its turns back are too close to tell apart.',
    mode: 'scored',
    tries: 1,
    asked: printCorner,
    draw: (m) => [m.strokes.map((st) => rounded(st, 0.25, traced(m)))],
  },
  {
    id: 'rounded-half',
    what: 'the model with every corner rounded by half of the side',
    reason: 'Rounded right off: no straight side is left, a square becomes the circle inside it and a V becomes a U. Asked of the same models as the quarter.',
    mode: 'scored',
    tries: 1,
    asked: printCorner,
    draw: (m) => [m.strokes.map((st) => rounded(st, 0.5, traced(m)))],
  },
  {
    id: 'scribble',
    what: 'a to-and-fro scribble along each stroke',
    reason:
      'From the green dot, 80 px along the line and 40 px back, again and again, swinging to each side by half the band. It stays in the band and gets to the end, so the judge takes it for every traced model today; a child can earn every letter by rubbing along the grey line. Asked of every traced and every written model (Rule 6, check 5: progress along the model never goes back far).',
    mode: 'scored',
    tries: 1,
    asked: drawn,
    draw: (m) => [m.strokes.map((st) => (pathLength(st) < MARK ? st : scribbleAlong(st, m.corridor * 0.5)))],
  },
  {
    id: 'oval',
    what: 'an oval over the letter, where V or v is asked for',
    reason: 'One round line that fills the letter\'s box, begun on the green dot and going the way the arrows go. The audit found it taken for small v at every level: the V has one corner, and nothing asks for it.',
    mode: 'scored',
    tries: 1,
    asked: (m) => letter(m, 'Vv'),
    draw: (m) => [[ovalOver(m.strokes, 1, traced(m))]],
  },
  {
    id: 'oval-small',
    what: 'an oval 0.8 times the letter\'s size, where V or v is asked for',
    reason: 'The same oval drawn a little inside the letter. This is the one the audit found taken for capital V at levels 1 and 2: the full-size oval leaves the band there, the smaller one does not.',
    mode: 'scored',
    tries: 1,
    asked: (m) => letter(m, 'Vv'),
    draw: (m) => [[ovalOver(m.strokes, 0.8, traced(m))]],
  },
  {
    id: 'closed-o',
    what: 'a closed O, where C is asked for',
    reason: 'The oval over the letter again: on a C it is an O. The audit found it taken for capital C at every level, because nothing checks that an open letter stays open (Rule 6, check 4).',
    mode: 'scored',
    tries: 1,
    asked: (m) => letter(m, 'C'),
    draw: (m) => [[ovalOver(m.strokes, 1, traced(m))]],
  },
  {
    id: 'zigzag',
    what: 'a blind zigzag over the whole letter, where S, z, e or m is asked for',
    reason:
      'One line from the green dot, then to and fro across the letter\'s whole box from top to bottom, drawn without looking at the letter; given again for each stroke of a letter with more than one. A letter that winds through its box is crossed by it everywhere: the audit found it taken for print S and z and for cursive S, e and m. Asked of those four letters in print and in cursive.',
    mode: 'scored',
    tries: 1,
    asked: (m) => letter(m, 'Szem'),
    draw: (m) => [[zigzagOver(m.strokes)]],
  },
  {
    id: 'three-scribbles',
    what: 'three scribbles, where something is written with no model',
    reason:
      'The same scribble three times where the letter should be, as three tries. In the games that count the third try whatever it is (write it yourself, write words, my name, the greeting card) three scribbles earn the letter; "all by yourself" needs some likeness (Rule 6). Asked of every model written with no model; where the game does not count a third try it holds today.',
    mode: 'scored',
    tries: 1,
    asked: (m) => m.how === 'free',
    draw: (m) => [[mess(m.at)], [mess(m.at)], [mess(m.at)]],
  },
  {
    id: 'play-mark',
    what: 'a 12 px mark in a corner of the page, in Play',
    reason: 'In Play a stroke is never scored wrong, and today any line of 12 px or more counts as the stroke that is due, wherever it is: two marks in a corner finish the shapes game. Rule 6 keeps Play gentle (no wrong sound, no counted try) and still asks the line to follow the stroke. Asked of every traced and every written model.',
    mode: 'play',
    tries: 1,
    asked: drawn,
    draw: () => [[mark()]],
  },
];

/** Why the warm-up paths are on the pass list only; printed with the report. */
export const PATHS_NOTE =
  'The two warm-ups (the ladybug and the kite) are on the pass list only. There she pulls a picture along a path and nothing she draws is wrong: a scribble along the path or a cut corner still brings the ladybug home, by design, and Rule 6 makes that way of playing the help for a child who is stuck. So no line of the fail list is asked of a path.';
