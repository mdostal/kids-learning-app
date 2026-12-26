/*
 * The scribble sweep (tools/scribble, docs/dev.md "The scribble sweep"): the two lists of lines the
 * drawing judge is held to, the models they are run against, and the exact list of what fails today.
 * Nothing here says what the judge should answer: that is the known list's work, and stories 11 and
 * 12 of the games deep dive shorten it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { shapeStrokes } from '../../src/core/activities/writing/geometry';
import { dist, pathLength, project, type Point } from '../../src/core/activities/writing/trace';
import { CursiveJoins, FreeLetters, LetterPartners, PrintLetters, TraceNumbers, TraceShapes, type LetterSet, type TraceActivity } from '../../src/core/activities/writing/tracing';
import { CursiveWarmUp, WarmUpLines } from '../../src/core/activities/writing/warmup';
import { CARD_WORDS, GreetingCard, MyName, WriteWords } from '../../src/core/activities/writing/words';
import { BADGE_NAME } from '../../src/core/progress';
import { ACTIVITY_KINDS } from '../../src/core/worlds';
import { GAMES } from '../../tools/guess/games';
import { isDriver } from '../../tools/guess/types';
import { childLine, circleOn, cornerMiss, innerCircle, mark, MARK, mess, rounded, scribbleAlong, zigzagOver } from '../../tools/scribble/hand';
import { FAIL_LIST, HAND, PASS_LIST, REPORTED } from '../../tools/scribble/lists';
import { allModels, LEVELS, modelsOf, STROKE_GAMES, takes, type Model, type StrokeGame } from '../../tools/scribble/models';
import { compare, keyOf, knownProblems, runSweep, type Line } from '../../tools/scribble/run';
import { kindOf, turnCounts, turnsOf, turnTable } from '../../tools/scribble/turns';

/** The tests that run the lists are given time: the machine they run on is shared and often busy. */
const SLOW = 240_000;

const KNOWN = (JSON.parse(readFileSync(resolve(process.cwd(), 'tools/scribble/known-failures.json'), 'utf8')) as { failures: Line[] }).failures;
const MODELS = allModels();
const find = (game: StrokeGame, level: number, name: string, how: Model['how']): Model => {
  const m = MODELS.find((x) => x.game === game && x.level === level && x.name === name && x.how === how);
  if (!m) throw new Error(`no model ${game} L${level} ${name} ${how}`);
  return m;
};
const asked = (m: Model): string[] => FAIL_LIST.filter((e) => e.asked(m)).map((e) => e.id);
/** How far a point is from a line. */
const off = (line: readonly Point[], p: Point): number => project(line, p).dist;

describe('the models: every tracing and writing game, at each level\'s size', () => {
  it('covers exactly the games the guess sweep leaves to it', () => {
    const strokes = ACTIVITY_KINDS.filter((k) => !isDriver(GAMES[k]) && (GAMES[k] as { why: string }).why === 'strokes');
    expect([...STROKE_GAMES].sort()).toEqual([...strokes].sort());
    expect(STROKE_GAMES).toHaveLength(20);
  });

  it('every level of every game has models, each named once', () => {
    for (const game of STROKE_GAMES)
      for (const level of LEVELS) {
        const models = modelsOf(game, level);
        expect(models.length, `${game} L${level}`).toBeGreaterThan(0);
        const keys = models.map((m) => `${m.name} ${m.how}`);
        expect(new Set(keys).size, `${game} L${level}: a model twice`).toBe(keys.length);
        for (const m of models) expect(m.strokes.length, `${game} L${level} ${m.name}`).toBeGreaterThan(0);
      }
  });

  it('a model is the size the level draws it: the triangle is 300 px across at L2 and 280 at L3, in a band of 42 and 34 px', () => {
    const l2 = find('trace-shapes', 2, 'shape triangle', 'trace');
    const l3 = find('trace-shapes', 3, 'shape triangle', 'trace');
    const width = (m: Model) => Math.max(...m.strokes.flat().map((p) => p.x)) - Math.min(...m.strokes.flat().map((p) => p.x));
    expect([width(l2), l2.corridor, l2.cover]).toEqual([300, 42, 0.85]);
    expect([width(l3), l3.corridor, l3.cover]).toEqual([280, 34, 0.85]);
    // The same shape again with no model beside it, on the right of the page.
    expect(find('trace-shapes', 3, 'shape triangle', 'free').strokes).toEqual(shapeStrokes('triangle', { x: 850, y: 520 }, 280));
  });

  it('every item a game deals is one of the models, point for point', () => {
    const names = Object.values(BADGE_NAME);
    const all = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const sets: LetterSet[] = ['print-upper-lines', 'print-upper-slants', 'print-upper-curves', 'print-lower-c', 'print-lower-down', 'print-lower-humps', 'print-lower-rest', 'cursive-lower-1', 'cursive-lower-2', 'cursive-upper'];
    const deals: [StrokeGame, (seed: number, level: number) => TraceActivity[]][] = [
      ['trace-shapes', (s, l) => [new TraceShapes('easy', seededRng(s), l)]],
      ...sets.map((set): [StrokeGame, (seed: number, level: number) => TraceActivity[]] => [set, (s, l) => [new PrintLetters(set, 'easy', seededRng(s), l)]]),
      ['trace-numbers', (s, l) => [new TraceNumbers('easy', seededRng(s), l)]],
      ['letter-partners', (s, l) => [new LetterPartners('easy', seededRng(s), l, 'print'), new LetterPartners('easy', seededRng(s), l, 'cursive')]],
      ['free-letters', (s, l) => (['print', 'cursive'] as const).flatMap((style) => [new FreeLetters('easy', seededRng(s), l, '', style), new FreeLetters('easy', seededRng(s), l, all, style)])],
      ['cursive-joins', (s, l) => [new CursiveJoins('easy', seededRng(s), l)]],
      ['write-words', (s, l) => [new WriteWords('easy', seededRng(s), l, 'print'), new WriteWords('easy', seededRng(s), l, 'cursive')]],
      ['my-name', (s, l) => (['print', 'cursive'] as const).map((style) => new MyName('easy', seededRng(s), l, names[s % names.length], style))],
      [
        'greeting-card',
        (s, l) =>
          (['print', 'cursive'] as const).map((style) => {
            const card = new GreetingCard('easy', l, names[s % names.length], style);
            card.pickFront('winter');
            card.pickWord(CARD_WORDS[s % CARD_WORDS.length]);
            return card;
          }),
      ],
    ];
    let seen = 0;
    for (const [game, deal] of deals)
      for (const level of LEVELS) {
        const models = modelsOf(game, level);
        for (let seed = 1; seed <= 40; seed++)
          for (const a of deal(seed, level))
            for (const item of a.items) {
              const style = (a as { style?: string }).style ?? 'print';
              const m = models.find((x) => x.label === item.label && x.how === item.kind && (x.style ?? 'print') === style);
              expect(m, `${game} L${level}: the game dealt ${style} "${item.label}" (${item.kind}), which is not a model`).toBeDefined();
              expect(m!.strokes, `${game} L${level} ${item.label}`).toEqual(item.strokes);
              expect([m!.corridor, m!.start, m!.cover]).toEqual([a.tolerance.corridor, a.tolerance.start, a.tolerance.cover]);
              seen++;
            }
      }
    expect(seen).toBeGreaterThan(5000);
    // The two warm-ups: every path a level can deal is a model, and the model is that path.
    for (const [game, make] of [
      ['warm-up-lines', (s: number, l: number) => new WarmUpLines('easy', seededRng(s), l)],
      ['cursive-warm-up', (s: number, l: number) => new CursiveWarmUp('easy', seededRng(s), l)],
    ] as const)
      for (const level of LEVELS)
        for (let seed = 1; seed <= 40; seed++) {
          const a = make(seed, level);
          a.names.forEach((name, i) => expect(find(game, level, `path ${name}`, 'pull').strokes).toEqual([a.paths[i]]));
        }
  });

  it('the judge is the game\'s own: a model drawn exactly is taken, a line across the page is not, and in Play any line is', () => {
    for (const m of [find('trace-shapes', 2, 'shape triangle', 'trace'), find('print-upper-lines', 2, 'print E', 'trace'), find('trace-numbers', 3, 'number 7', 'free'), find('cursive-joins', 3, 'joined the', 'trace'), find('warm-up-lines', 3, 'path zigzag', 'pull')]) {
      expect(takes(m, 'easy', m.strokes).ok, `${m.game} ${m.name}: itself`).toBe(true);
      const across = [[{ x: 100, y: 700 }, { x: 1000, y: 700 }]];
      expect(takes(m, 'easy', across).ok, `${m.game} ${m.name}: a line across the page`).toBe(false);
      if (m.how !== 'pull') expect(takes(m, 'play', across).ok, `${m.game} ${m.name}: Play`).toBe(true);
    }
  });
});

describe('the pass list: a model drawn as a careful child draws it', () => {
  it('is the line of acceptance criterion 2', () => {
    expect(HAND).toEqual({ step: 24, wobble: 15, wavelength: [80, 160], jitter: 3, tries: 20 });
    expect(PASS_LIST.map((e) => [e.id, e.size, e.wobble, e.ends])).toEqual([
      ['wobble-15', 1, 15, 'whole'],
      ['size-0.9', 0.9, 15, 'whole'],
      ['size-1.1', 1.1, 15, 'whole'],
      ['short', 1, 15, 'short'],
      ['long', 1, 15, 'long'],
    ]);
    // Run and reported, not required.
    expect(REPORTED.map((e) => [e.id, e.size, e.wobble, e.ends])).toEqual([
      ['wobble-20', 1, 20, 'whole'],
      ['wobble-25', 1, 25, 'whole'],
    ]);
  });

  it('every entry of both lists says in a sentence why it is there', () => {
    for (const e of [...PASS_LIST, ...REPORTED, ...FAIL_LIST]) {
      expect(e.what.length, `${e.id}: what it is`).toBeGreaterThan(10);
      expect(e.reason.length, `${e.id}: a reason`).toBeGreaterThan(40);
    }
    const ids = [...PASS_LIST, ...REPORTED, ...FAIL_LIST].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('the line has a point every 24 px, strays at most 15 px to the side in a slow wave, and shakes by at most 3 px', () => {
    const model: Point[] = [{ x: 100, y: 400 }, { x: 1060, y: 400 }];
    for (let seed = 1; seed <= 20; seed++) {
      const line = childLine(model, HAND, seededRng(seed));
      expect(line).toHaveLength(41);
      // Along the line the points keep their places (the shake aside); to the side they wave.
      line.forEach((p, i) => expect(Math.abs(p.x - (100 + i * 24))).toBeLessThanOrEqual(3 + 1e-9));
      const side = line.map((p) => p.y - 400);
      expect(Math.max(...side.map(Math.abs))).toBeLessThanOrEqual(18 + 1e-9);
      expect(Math.max(...side.map(Math.abs)), 'the wave reaches its 15 px, give or take the shake').toBeGreaterThan(12);
      // A wave 80 to 160 px long crosses the line 12 to 24 times in 960 px; the shake can add a crossing or two.
      const crossings = side.filter((s, i) => i > 0 && Math.sign(s) !== Math.sign(side[i - 1])).length;
      expect(crossings).toBeGreaterThanOrEqual(11);
      expect(crossings).toBeLessThanOrEqual(30);
    }
  });

  it('the same seed draws the same line, another seed another; a dot is left as it is', () => {
    const model = shapeStrokes('triangle', { x: 440, y: 520 }, 300)[0];
    expect(childLine(model, HAND, seededRng(7))).toEqual(childLine(model, HAND, seededRng(7)));
    expect(childLine(model, HAND, seededRng(7))).not.toEqual(childLine(model, HAND, seededRng(8)));
    const dot: Point[] = [{ x: 10, y: 10 }, { x: 10, y: 14 }];
    expect(childLine(dot, HAND, seededRng(1))).toEqual(dot);
  });

  it('a little short and a little long are within what the level allows today: half of its cover, half of its band', () => {
    const m = find('trace-shapes', 2, 'shape triangle', 'trace');
    const [short, long] = [PASS_LIST.find((e) => e.id === 'short')!, PASS_LIST.find((e) => e.id === 'long')!];
    const still = { ...HAND, wobble: 0, jitter: 0 };
    const end = m.strokes[0][m.strokes[0].length - 1];
    const last = (line: readonly Point[]): Point => line[line.length - 1];
    // The band is 42 px: the line stops 21 px before the end (the cover of 0.85 would let 138 px go), or runs 21 px past it.
    const stops = last(short.draw(m, seededRng(1), still)[0]);
    expect(dist(stops, end)).toBeCloseTo(21, 3);
    expect(off(m.strokes[0], stops)).toBeLessThan(1e-6);
    const runsOn = last(long.draw(m, seededRng(1), still)[0]);
    expect(dist(runsOn, end)).toBeCloseTo(21, 3);
    expect(off(m.strokes[0], runsOn)).toBeGreaterThan(5);
    // A short stroke loses less: half of what the cover lets go.
    const e = find('print-upper-lines', 3, 'print E', 'trace');
    const lengths = e.strokes.map((s) => pathLength(s));
    const arm = lengths.indexOf(Math.min(...lengths));
    expect(dist(last(short.draw(e, seededRng(1), still)[arm]), last(e.strokes[arm]))).toBeCloseTo((lengths[arm] * 0.15) / 2, 3);
    // With no model there is no band: what is allowed is the no-model judge's radius, 0.14 of the letter's size.
    const o = find('print-lower-c', 3, 'print o', 'free');
    const span = (of: (p: Point) => number) => Math.max(...o.strokes.flat().map(of)) - Math.min(...o.strokes.flat().map(of));
    expect(o.allow).toBeCloseTo(0.14 * Math.max(span((p) => p.x), span((p) => p.y)), 6);
    expect(m.allow).toBe(42);
    const lastO = o.strokes[0][o.strokes[0].length - 1];
    expect(dist(last(long.draw(o, seededRng(1), still)[0]), lastO)).toBeCloseTo(o.allow / 2, 3);
  });

  it('a path the ladybug is pulled along is not asked the two sizes; everything else is asked all five', () => {
    for (const m of MODELS) expect(PASS_LIST.filter((e) => e.asked(m)).map((e) => e.id), m.name).toEqual(m.how === 'pull' ? ['wobble-15', 'short', 'long'] : ['wobble-15', 'size-0.9', 'size-1.1', 'short', 'long']);
    for (const m of MODELS) for (const e of REPORTED) expect(e.asked(m)).toBe(true);
  });

  it('0.9 and 1.1 times the size keep each letter in its place: a long word does not slide off its model', () => {
    const word = find('greeting-card', 1, 'print word Hedgehog', 'trace');
    const small = PASS_LIST.find((e) => e.id === 'size-0.9')!.draw(word, seededRng(1), { ...HAND, wobble: 0, jitter: 0 });
    // The first stroke is the H's first line, 400 px from the middle of the word: it moves by a tenth of half a letter, not of half the word.
    expect(dist(small[0][0], word.strokes[0][0])).toBeGreaterThan(1);
    for (const p of small[0]) expect(off(word.strokes[0], p)).toBeLessThan(15);
    const last = word.strokes.length - 1;
    for (const p of small[last]) expect(off(word.strokes[last], p)).toBeLessThan(15);
  });
});

describe('the fail list: lines the judge must not take', () => {
  const circles = ['0.8', '1', '1.2', '1.4', '1.7'].flatMap((k) => [`circle-${k}`, `wobbly-circle-${k}`]);

  it('the triangle and the square are asked every circle, clean and wobbly, traced and with no model', () => {
    for (const [level, how] of [[2, 'trace'], [3, 'trace'], [3, 'free']] as const)
      for (const shape of ['shape triangle', 'shape square']) expect(asked(find('trace-shapes', level, shape, how)), `${shape} L${level} ${how}`).toEqual(expect.arrayContaining(circles));
    expect(asked(find('trace-shapes', 1, 'shape circle', 'trace')).some((id) => id.includes('circle-'))).toBe(false);
    // A wobbly circle is tried 20 times, like the pass list; a clean one once.
    expect(FAIL_LIST.find((e) => e.id === 'wobbly-circle-1.2')!.tries).toBe(20);
    expect(FAIL_LIST.find((e) => e.id === 'circle-1.2')!.tries).toBe(1);
  });

  it('every cornered print model is asked its corners rounded by a quarter and by half; cursive and the warm-up paths are not', () => {
    const corners = ['rounded-quarter', 'rounded-half'];
    for (const m of [
      find('trace-shapes', 2, 'shape triangle', 'trace'),
      find('trace-shapes', 3, 'shape square', 'free'),
      find('print-upper-lines', 1, 'print L', 'trace'),
      find('print-upper-slants', 2, 'print V', 'trace'),
      find('print-upper-slants', 2, 'print M', 'trace'),
      find('print-upper-slants', 3, 'print Z', 'free'),
      find('trace-numbers', 2, 'number 7', 'trace'),
      find('trace-numbers', 1, 'number 1', 'trace'),
      find('trace-numbers', 1, 'number 4', 'trace'),
    ])
      expect(asked(m), `${m.game} ${m.name}`).toEqual(expect.arrayContaining(corners));
    // E and A have their corners where two strokes meet, the circle has none, cursive gets no corner check (design discussion, Rule 6).
    for (const m of [find('print-upper-lines', 1, 'print E', 'trace'), find('trace-shapes', 1, 'shape circle', 'trace'), find('cursive-lower-2', 1, 'cursive v', 'trace'), find('warm-up-lines', 3, 'path zigzag', 'pull')])
      expect(asked(m).filter((id) => corners.includes(id)), `${m.game} ${m.name}`).toEqual([]);
  });

  it('every traced and every written model is asked the to-and-fro scribble and the 12 px mark in Play', () => {
    for (const m of MODELS.filter((x) => x.how !== 'pull')) expect(asked(m), `${m.game} L${m.level} ${m.name}`).toEqual(expect.arrayContaining(['scribble', 'play-mark']));
    expect(FAIL_LIST.find((e) => e.id === 'play-mark')!.mode).toBe('play');
    for (const e of FAIL_LIST.filter((x) => x.id !== 'play-mark')) expect(e.mode, e.id).toBe('scored');
  });

  it('V and v are asked the oval, C the closed O, S, z, e and m the blind zigzag, in print and in cursive', () => {
    const byLetter = (ids: string[]) => [...new Set(MODELS.filter((m) => ids.every((id) => asked(m).includes(id))).map((m) => m.label))].sort();
    expect(byLetter(['oval', 'oval-small'])).toEqual(['V', 'v']);
    expect(byLetter(['closed-o'])).toEqual(['C']);
    expect(byLetter(['zigzag'])).toEqual(['S', 'e', 'm', 'z']);
    for (const m of [find('print-upper-slants', 2, 'print V', 'trace'), find('print-lower-rest', 3, 'print v', 'free'), find('cursive-lower-2', 1, 'cursive v', 'trace')]) expect(asked(m)).toContain('oval');
    for (const m of [find('print-upper-curves', 1, 'print S', 'trace'), find('print-lower-rest', 1, 'print z', 'trace'), find('cursive-lower-1', 1, 'cursive e', 'trace'), find('cursive-lower-2', 2, 'cursive m', 'trace')]) expect(asked(m)).toContain('zigzag');
  });

  it('a model with nothing to trace is asked three scribbles; a traced one is not', () => {
    for (const m of MODELS.filter((x) => x.how === 'free')) expect(asked(m), `${m.game} L${m.level} ${m.name}`).toContain('three-scribbles');
    for (const m of MODELS.filter((x) => x.how !== 'free')) expect(asked(m)).not.toContain('three-scribbles');
    expect(FAIL_LIST.find((e) => e.id === 'three-scribbles')!.draw(find('free-letters', 1, 'print E', 'free'), seededRng(1))).toHaveLength(3);
  });

  it('the warm-up paths are on the pass list only: a ladybug pulled home is never a wrong line', () => {
    for (const m of MODELS.filter((x) => x.how === 'pull')) expect(asked(m), m.name).toEqual([]);
    expect(MODELS.filter((x) => x.how === 'pull')).toHaveLength(20);
  });

  it('the circle is a true circle on the shape\'s inner circle, begun on the green dot when traced', () => {
    const tri = shapeStrokes('triangle', { x: 440, y: 520 }, 300)[0];
    const inner = innerCircle(tri);
    // The triangle (0,-150) (-150,120) (150,120): the circle that touches all three sides.
    expect(inner.r).toBeCloseTo(88.26, 2);
    for (const side of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[3]]]) expect(off(side, inner.c)).toBeCloseTo(inner.r, 6);
    const traced = circleOn(tri, 1.2, true);
    expect(traced[0]).toEqual(tri[0]);
    for (const p of traced.slice(1)) expect(dist(p, inner.c)).toBeCloseTo(inner.r * 1.2, 6);
    expect(dist(traced[1], traced[traced.length - 1])).toBeLessThan(1e-6);
    // With no model there is no dot to begin on.
    for (const p of circleOn(tri, 1.2, false)) expect(dist(p, inner.c)).toBeCloseTo(inner.r * 1.2, 6);
    // It goes the way the arrows go: from the top to the left, as the model does.
    expect(traced[5].x).toBeLessThan(traced[1].x);
    const sq = shapeStrokes('square', { x: 440, y: 520 }, 300)[0];
    expect(innerCircle(sq)).toEqual({ c: { x: 440, y: 520 }, r: 150 });
  });

  it('rounded by a quarter is the design discussion\'s: the line leaves each side a quarter of the side before the corner and joins the next by an arc that touches both', () => {
    const tri = shapeStrokes('triangle', { x: 440, y: 520 }, 300)[0];
    // On the first triangle it then misses each corner by 43 to 45 px; by an eighth, about 22 px (Rule 6, check 1).
    for (const miss of cornerMiss(tri, 0.25)) {
      expect(miss).toBeGreaterThan(42.5);
      expect(miss).toBeLessThan(45.5);
    }
    for (const miss of cornerMiss(tri, 0.125)) expect(Math.round(miss)).toBeGreaterThanOrEqual(21);
    for (const miss of cornerMiss(tri, 0.125)) expect(Math.round(miss)).toBeLessThanOrEqual(23);
    expect(cornerMiss(tri, 0)).toEqual([0, 0, 0]);
    // The rounded line never leaves the shape, and away from the corners it is the side itself.
    const line = rounded(tri, 0.25);
    for (const p of line) expect(off(tri, p)).toBeLessThan(45.5);
    expect(line.filter((p) => off(tri, p) < 1e-6).length).toBeGreaterThanOrEqual(6);
    // A square rounded by half has no straight side left: it is the circle inside it.
    const sq = shapeStrokes('square', { x: 440, y: 520 }, 300)[0];
    for (const p of rounded(sq, 0.5)) expect(Math.abs(dist(p, { x: 440, y: 520 }) - 150)).toBeLessThan(0.5);
    // Traced, the finger is first put on the green dot.
    expect(rounded(tri, 0.25, true)[0]).toEqual(tri[0]);
    // A stroke with no corner is left as it is.
    const circle = shapeStrokes('circle', { x: 440, y: 520 }, 300)[0];
    expect(rounded(circle, 0.5)).toEqual(circle);
  });

  it('the scribble runs along the stroke and back, to both sides of it; the zigzag is one line over the whole box; the mark is 12 px', () => {
    const stroke: Point[] = [{ x: 100, y: 400 }, { x: 500, y: 400 }];
    const scribble = scribbleAlong(stroke, 21);
    expect(scribble[0]).toEqual(stroke[0]);
    expect(scribble[scribble.length - 1]).toEqual(stroke[1]);
    expect(pathLength(scribble)).toBeGreaterThan(2 * pathLength(stroke));
    expect(scribble.some((p, i) => i > 0 && p.x < scribble[i - 1].x), 'it goes back').toBe(true);
    expect(Math.max(...scribble.map((p) => p.y))).toBeCloseTo(421, 6);
    expect(Math.min(...scribble.map((p) => p.y))).toBeCloseTo(379, 6);
    const z = shapeStrokes('square', { x: 440, y: 520 }, 300);
    const zig = zigzagOver(z);
    expect(zig[0]).toEqual(z[0][0]);
    expect(Math.min(...zig.map((p) => p.x))).toBe(290);
    expect(Math.max(...zig.map((p) => p.x))).toBe(590);
    expect(Math.max(...zig.map((p) => p.y))).toBeGreaterThanOrEqual(670);
    expect(MARK).toBe(12);
    expect(pathLength(mark())).toBe(12);
    expect(mess({ x: 590, y: 545 })).toHaveLength(30);
  });
});

describe('the run: seeded, repeatable, and no game\'s lines depend on what is run beside it', () => {
  it('the same seed gives the same report twice, and a game alone gives the lines it gives among others', () => {
    const plain = (r: ReturnType<typeof runSweep>) => JSON.stringify({ ...r, ms: 0 });
    const once = runSweep({ only: ['trace-shapes'] });
    expect(plain(runSweep({ only: ['trace-shapes'] }))).toBe(plain(once));
    const beside = runSweep({ only: ['trace-shapes', 'trace-numbers'] });
    expect(beside.failures.filter((f) => f.game === 'trace-shapes').map(keyOf)).toEqual(once.failures.map(keyOf));
    expect(runSweep({ only: ['trace-shapes'], seed: 2 }).seed).toBe(2);
  }, SLOW);

  it('counts every line of both lists, and reports the 20 and 25 px wobbles without failing on them', () => {
    const r = runSweep({ only: ['trace-shapes'] });
    expect(r.games).toEqual(['trace-shapes']);
    expect(r.models).toBe(12);
    // 12 models, the five lines of the pass list each.
    expect(r.pass.map((p) => [p.entry, p.lines])).toEqual(PASS_LIST.map((e) => [e.id, 12]));
    expect(r.reported.map((p) => [p.entry, p.lines])).toEqual([['wobble-20', 12], ['wobble-25', 12]]);
    for (const p of r.reported) expect(p.tries).toBe(12 * 20);
    expect(r.failures.some((f) => f.entry.startsWith('wobble-2'))).toBe(false);
    // The square and the triangle, traced at L2 and L3 and with no model at L3: six models, ten circles each.
    expect(r.fail.filter((f) => f.entry.includes('circle-')).map((f) => f.lines)).toEqual(Array.from({ length: 10 }, () => 6));
    expect(r.fail.find((f) => f.entry === 'scribble')!.lines).toBe(12);
    expect(r.fail.find((f) => f.entry === 'play-mark')!.lines).toBe(12);
    expect(r.fail.find((f) => f.entry === 'three-scribbles')!.lines).toBe(4);
    // Every failure is a line of a list, with what was seen.
    for (const f of r.failures) {
      expect([...PASS_LIST, ...FAIL_LIST].map((e) => e.id)).toContain(f.entry);
      expect(f.found?.length).toBeGreaterThan(0);
    }
  }, SLOW);

  it('gives the roundest corner the first triangle (trace-shapes L2) is taken with today, as a share of the side', () => {
    const r = runSweep({ only: ['trace-shapes'] }).roundest!;
    expect([r.game, r.level, r.model]).toEqual(['trace-shapes', 'L2', 'shape triangle']);
    expect(r.side).toBe(300);
    // Shares of the side from 0 (sharp) to 0.5 (no straight side left), a hundredth at a time.
    expect(r.tried).toHaveLength(51);
    expect(r.tried[0]).toEqual({ share: 0, taken: true, miss: 0 });
    expect(r.share).toBe(Math.max(...r.tried.filter((t) => t.taken).map((t) => t.share)));
    expect(r.miss).toBeCloseTo(Math.max(...cornerMiss(shapeStrokes('triangle', { x: 440, y: 520 }, 300)[0], r.share)), 6);
    expect(runSweep({ only: ['trace-numbers'] }).roundest).toBeNull();
  }, SLOW);
});

describe('the known list is exact', () => {
  const l = (game: string, level: string, model: string, entry: string, how: Line['how'] = 'trace'): Line => ({ game, level, model, how, entry });

  it('a failure not on the list is new, and a listed line that passes is gone', () => {
    const known = [l('trace-shapes', 'L2', 'shape triangle', 'circle-1.2'), l('trace-shapes', 'L2', 'shape triangle', 'scribble')];
    expect(compare(known, known, null)).toEqual({ fresh: [], gone: [] });
    expect(compare([...known, l('trace-shapes', 'L2', 'shape square', 'size-0.9')], known, null).fresh.map(keyOf)).toEqual(['trace-shapes L2 shape square trace size-0.9']);
    expect(compare([known[1]], known, null).gone.map(keyOf)).toEqual(['trace-shapes L2 shape triangle trace circle-1.2']);
  });

  it('what was seen is not compared, only the game, the level, the model, how it is asked and the entry', () => {
    const line = l('trace-shapes', 'L3', 'shape square', 'wobbly-circle-1.2');
    expect(compare([{ ...line, found: 'taken 14 of 20' }], [{ ...line, found: 'taken 20 of 20' }], null)).toEqual({ fresh: [], gone: [] });
    expect(compare([{ ...line, how: 'free' }], [line], null).fresh).toHaveLength(1);
  });

  it('a run of a few games says nothing about the other games\' lines', () => {
    const known = [l('trace-shapes', 'L2', 'shape triangle', 'scribble'), l('trace-numbers', 'L1', 'number 1', 'scribble')];
    expect(compare([], known, ['trace-shapes']).gone.map((f) => f.game)).toEqual(['trace-shapes']);
    expect(compare([], known, null).gone).toHaveLength(2);
  });

  it('every line of tools/scribble/known-failures.json names a model and an entry asked of it; none twice', () => {
    expect(knownProblems(KNOWN)).toEqual([]);
    expect(knownProblems([l('trace-shapes', 'L2', 'shape heart', 'scribble')]).join()).toMatch(/no model/);
    expect(knownProblems([l('trace-shapes', 'L1', 'shape circle', 'circle-1.2')]).join()).toMatch(/not asked/);
    expect(knownProblems([l('trace-shapes', 'L2', 'shape square', 'wobble-20')]).join()).toMatch(/no entry/);
    const twice = l('trace-shapes', 'L2', 'shape square', 'scribble');
    expect(knownProblems([twice, twice]).join()).toMatch(/twice/);
    expect(KNOWN.length).toBeGreaterThan(0);
  });

  it('for a few quick games the list is what the sweep finds today (npm run scribble:sweep holds all of them)', () => {
    const quick: StrokeGame[] = ['trace-shapes', 'trace-numbers', 'cursive-joins', 'warm-up-lines'];
    const { fresh, gone } = compare(runSweep({ only: quick }).failures, KNOWN, quick);
    expect(fresh.map(keyOf), 'new failures: fix the judge, or say why and add the line').toEqual([]);
    expect(gone.map(keyOf), 'these pass now: take the lines off tools/scribble/known-failures.json').toEqual([]);
  }, SLOW);
});

describe('the sharp turns of the models', () => {
  const rows = turnTable(MODELS);
  const row = (model: string) => rows.find((r) => r.model === model)!;
  const angles = (model: string) => row(model).turns.map((t) => Math.round(t.angle));

  it('are measured on the model\'s own points: a square turns four times by 90, a triangle three times by about 120, a circle never', () => {
    expect(angles('shape square')).toEqual([90, 90, 90, 90]);
    expect(angles('shape triangle')).toEqual([122, 119, 119]);
    expect(angles('shape circle')).toEqual([]);
    expect(row('shape square').closed).toEqual([1]);
    const l = shapeStrokes('square', { x: 0, y: 0 }, 100)[0].slice(0, 3);
    expect(turnsOf(l).map((t) => [t.index, Math.round(t.angle), t.at])).toEqual([[1, 90, 0.5]]);
  });

  it('are named by what they are: a corner, the pen going back, the cursive turns between the two, a bend', () => {
    expect([30, 59].map(kindOf)).toEqual(['bend', 'bend']);
    expect([60, 90, 122, 153].map(kindOf)).toEqual(['corner', 'corner', 'corner', 'corner']);
    expect([158, 169].map(kindOf)).toEqual(['between', 'between']);
    expect([172, 174, 180].map(kindOf)).toEqual(['back', 'back', 'back']);
  });

  it('in print every sharp turn is a corner of 90 to 153 degrees or the pen going back at 174 to 180, and one bend (Y)', () => {
    const print = rows.filter((r) => r.form === 'print' || r.form === 'number');
    expect(print).toHaveLength(62);
    const turns = print.flatMap((r) => r.turns.map((t) => ({ model: r.model, ...t })));
    for (const t of turns.filter((x) => x.kind === 'corner')) {
      expect(Math.round(t.angle), t.model).toBeGreaterThanOrEqual(90);
      expect(Math.round(t.angle), t.model).toBeLessThanOrEqual(153);
    }
    for (const t of turns.filter((x) => x.kind === 'back')) expect(Math.round(t.angle), t.model).toBeGreaterThanOrEqual(174);
    expect(turns.filter((x) => x.kind === 'between')).toEqual([]);
    expect(turns.filter((x) => x.kind === 'bend').map((t) => `${t.model}:${Math.round(t.angle)}`)).toEqual(['print Y:30']);
    // The count of audit/probes/turns.txt: 25 corners (3 + 13 + 9) and 2 turns back (3 and 9).
    expect(turnCounts(rows).print).toEqual({ bend: 1, corner: 25, between: 0, back: 2 });
    expect(turns.filter((x) => x.kind === 'back').map((t) => t.model).sort()).toEqual(['number 3', 'number 9']);
  });

  it('in cursive the turns of 158 to 169 degrees are named and counted', () => {
    const cursive = rows.filter((r) => r.form === 'cursive');
    expect(cursive).toHaveLength(52);
    const between = cursive.flatMap((r) => r.turns.filter((t) => t.kind === 'between').map((t) => `${r.model.slice(-1)}:${Math.round(t.angle)}`));
    expect(between.sort()).toEqual(['B:159', 'E:169', 'R:158', 'S:159', 'W:169', 'b:168', 'p:168']);
    // audit/probes/turns.txt counted 93 bends, 31 corners, these 7 and 23 turns back. On the model's own points
    // there are 92 and 30: A, C and G begin with two points a hundredth of a grid unit apart, which the probe read
    // as a turn of 42, 77 and 77 degrees, and the bowl of D is a closed stroke that turns by 99 where it meets its start.
    expect(turnCounts(rows).cursive).toEqual({ bend: 92, corner: 30, between: 7, back: 23 });
    expect(row('cursive C').turns).toEqual([]);
    expect(angles('cursive D')).toEqual([99, 99]);
  });

  it('every model that is not a row of print letters has a row', () => {
    const named = new Set(MODELS.filter((m) => m.form !== 'word' && !(m.form === 'number' && m.label.length > 1)).map((m) => m.name));
    expect(new Set(rows.map((r) => r.model))).toEqual(named);
  });
});

describe('where it is run from and written up', () => {
  const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

  it('npm run scribble:sweep runs it, and docs/dev.md says how', () => {
    expect((JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts['scribble:sweep']).toBe('node tools/scribble/sweep.mjs');
    const dev = read('docs/dev.md');
    expect(dev).toMatch(/^## The scribble sweep/m);
    for (const word of ['npm run scribble:sweep', '--only', '--out', '--write-known', 'tools/scribble/known-failures.json', 'tools/scribble/lists.ts']) expect(dev, word).toContain(word);
  });
});
