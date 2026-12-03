import { describe, expect, it } from 'vitest';
import levels from '../../content/writing/levels.json';
import { seededRng } from '../../src/core/activities/rules';
import { CURSIVE_MOVES, glyphStrokes, LETTER_AT, PARTNER_AT, warmUpPath } from '../../src/core/activities/writing/geometry';
import { resample, type Point } from '../../src/core/activities/writing/trace';
import {
  CURSIVE_SETS,
  CursiveJoins,
  CursiveLetters,
  FIRST_CURSIVE,
  FreeLetters,
  LetterPartners,
  setsOf,
  styleOf,
  tracedLetters,
  type TraceActivity,
} from '../../src/core/activities/writing/tracing';
import { CursiveWarmUp } from '../../src/core/activities/writing/warmup';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { letterStrokes } from '../../src/core/letters/strokes';
import { kindSkills } from '../../src/core/skills';

const reversed = (s: Point[]): Point[] => [...s].reverse();
const inPanel = (p: Point, pad = 0) => p.x >= 60 + pad && p.x <= GAME_WIDTH - 60 - pad && p.y >= 230 + pad && p.y <= GAME_HEIGHT - 30 - pad;

function playItem(a: TraceActivity) {
  if (a.item.kind === 'free') return a.write(a.item.strokes);
  let out = a.trace(a.due!);
  while (!out.roundDone) out = a.trace(a.due!);
  return out;
}

function playAll(a: TraceActivity) {
  let out = playItem(a);
  while (!out.done) {
    expect(a.nextItem()).toBe(true);
    out = playItem(a);
  }
  return out;
}

describe('WR-13 Cursive warm-up', () => {
  it('L1 single moves, L2 two joined, L3 a row, narrowing each level; all on screen', () => {
    for (const [level, pool] of [
      [1, ['undercurve', 'overcurve', 'loop']],
      [2, ['swings', 'arches', 'loop-loop']],
      [3, ['swing-row', 'arch-row', 'loop-row']],
    ] as const) {
      const a = new CursiveWarmUp('easy', seededRng(4), level);
      expect(a.names).toEqual(new CursiveWarmUp('easy', seededRng(4), level).names);
      expect([...a.names].sort()).toEqual([...pool].sort());
    }
    expect(new CursiveWarmUp('easy', seededRng(1), 3).config.corridor).toBeLessThan(new CursiveWarmUp('easy', seededRng(1), 1).config.corridor);
    for (const n of CURSIVE_MOVES) for (const p of warmUpPath(n)) expect(inPanel(p, 48), n).toBe(true);
  });

  it('starts every move on the baseline and swings up from there', () => {
    for (const n of CURSIVE_MOVES) {
      const path = warmUpPath(n);
      const ys = path.map((p) => p.y);
      expect(path[0].y, n).toBeCloseTo(Math.max(...ys), 0);
      expect(path[path.length - 1].x, n).toBeGreaterThan(path[0].x);
    }
  });

  it('flies the kite to its cloud: a point per move and the star once', () => {
    const a = new CursiveWarmUp('easy', seededRng(2));
    for (let r = 0; r < a.rounds; r++) {
      a.down(a.path[0]);
      let out = a.move(a.path[0]);
      for (const p of resample(a.path, 300)) if (out.verdict !== 'right') out = a.move(p);
      expect(out).toMatchObject({ verdict: 'right', roundDone: true, done: r === a.rounds - 1 });
      if (r < a.rounds - 1) a.nextPath();
    }
    expect(a.points).toBe(3);
    expect(a.star).toBe(true);
  });

  it('lifting the finger pauses the kite; back down on it, it carries on with no hint', () => {
    const a = new CursiveWarmUp('easy', seededRng(5), 2);
    const pts = resample(a.path, 300);
    a.down(pts[0]);
    for (const p of pts.slice(0, 120)) a.move(p);
    a.up();
    const paused = a.bug;
    expect(a.move(pts[200]).verdict).toBe('ignored');
    expect(a.bug).toEqual(paused);
    expect(a.down(paused).verdict).toBe('ignored');
    let out = a.move(paused);
    for (const p of pts.slice(120)) if (out.verdict !== 'right') out = a.move(p);
    expect(out.verdict).toBe('right');
    expect(a.hints.tries).toBe(0);
  });

  it('putting the finger down away from the kite is the start hint, then the glow', () => {
    const a = new CursiveWarmUp('easy', seededRng(3));
    expect(a.down(a.home)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.down(a.home)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(a.points).toBe(0);
  });
});

describe('WR-14 to WR-16 Cursive letters', () => {
  it('splits the small letters into swing-up and over-and-around sets, and has every capital', () => {
    expect(CURSIVE_SETS['cursive-lower-1']).toBe('ituwelbhfkrsjp');
    expect(CURSIVE_SETS['cursive-lower-2']).toBe('acdgoqmnvxyz');
    expect((CURSIVE_SETS['cursive-lower-1'] + CURSIVE_SETS['cursive-lower-2']).split('').sort().join('')).toBe('abcdefghijklmnopqrstuvwxyz');
    expect(CURSIVE_SETS['cursive-upper']).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    expect(styleOf('cursive-upper')).toBe('cursive');
    expect(styleOf('print-lower-c')).toBe('print');
    expect(setsOf('cursive')).toEqual(['cursive-lower-1', 'cursive-lower-2', 'cursive-upper']);
  });

  it('draws the letters from the cursive stroke data, every one on the lines and on screen', () => {
    for (const set of Object.keys(CURSIVE_SETS) as (keyof typeof CURSIVE_SETS)[])
      for (const level of [1, 2, 3]) {
        const a = new CursiveLetters(set, 'easy', seededRng(level), level);
        expect(a.style).toBe('cursive');
        expect(a.items.map((i) => i.label)).toEqual(new CursiveLetters(set, 'easy', seededRng(level), level).items.map((i) => i.label));
        for (const it of a.items) {
          expect(CURSIVE_SETS[set]).toContain(it.label);
          expect(it.lines, it.label).toBeDefined();
          expect(it.strokes).toHaveLength(letterStrokes(it.label, 'cursive').length);
          expect(it.strokes).toEqual(glyphStrokes(it.label, LETTER_AT, a.config.scale, 'cursive'));
          for (const p of it.strokes.flat()) expect(inPanel(p, 24), it.label).toBe(true);
        }
      }
  });

  it('L1 big model 3 letters and the star leads, L2 4, L3 dotted then once with no model', () => {
    for (const set of Object.keys(CURSIVE_SETS) as (keyof typeof CURSIVE_SETS)[]) {
      const l1 = new CursiveLetters(set, 'easy', seededRng(1), 1);
      expect(l1.items.every((i) => i.kind === 'trace' && i.model === 'solid')).toBe(true);
      expect(l1.config.lead).toBe(true);
      const l2 = new CursiveLetters(set, 'easy', seededRng(1), 2);
      expect(l2.items.length).toBeGreaterThan(l1.items.length - (set === 'cursive-upper' ? 1 : 0));
      expect(l2.tolerance.corridor).toBeLessThan(l1.tolerance.corridor);
      const l3 = new CursiveLetters(set, 'hard', seededRng(1));
      expect(l3.items.map((i) => i.kind).slice(0, 2)).toEqual(['trace', 'free']);
      expect(l3.items[0].label).toBe(l3.items[1].label);
    }
  });

  it('a small letter is one joined stroke from the baseline: backwards is the direction hint, then the glow', () => {
    const a = new CursiveLetters('cursive-lower-2', 'easy', seededRng(3), 1);
    expect(a.trace(reversed(a.due!))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.why).toBe('direction');
    expect(a.trace(reversed(a.due!))).toMatchObject({ verdict: 'wrong', hint: 'show' });
    playItem(a);
    expect(a.banner).toEqual([a.items[0].label]);
    a.nextItem();
    expect(playAll(a).done).toBe(true);
    expect(a.star).toBe(true);
    expect(a.points).toBe(a.items.reduce((n, it) => n + it.strokes.length, 0));
  });

  it('free writing takes the letter itself and turns down a print one', () => {
    const a = new CursiveLetters('cursive-lower-2', 'hard', seededRng(2));
    playItem(a);
    a.nextItem();
    expect(a.item.kind).toBe('free');
    const print = glyphStrokes(a.item.label, LETTER_AT, a.config.scale);
    if (print.length !== a.item.strokes.length) expect(a.write(print).verdict).toBe('wrong');
    expect(a.write(a.item.strokes)).toMatchObject({ verdict: 'right', roundDone: true });
  });

  it('feeds the cursive skills', () => {
    expect(kindSkills('cursive-warm-up')).toContain('cursive-strokes');
    expect(kindSkills('cursive-lower-1')).toContain('cursive-lower');
    expect(kindSkills('cursive-lower-2')).toContain('cursive-lower');
    expect(kindSkills('cursive-upper')).toContain('cursive-upper');
    expect(kindSkills('cursive-joins')).toContain('cursive-joins');
  });
});

describe('WR-17 Cursive joins', () => {
  it('L1 two letters joined on the baseline, L2 joins from the middle line, L3 three-letter words', () => {
    const words = (level: number) => new Set(Array.from({ length: 30 }, (_, s) => new CursiveJoins('easy', seededRng(s + 1), level).items.map((i) => i.label)).flat());
    expect([...words(1)].sort()).toEqual(['in', 'it']);
    expect([...words(2)].sort()).toEqual(['ow', 'on', 'we'].sort());
    for (const w of words(3)) expect(levels['cursive-joins'][2].words).toContain(w);
  });

  it('traces each word as one joined line (then its dots and crosses), on the lines and on screen', () => {
    for (const level of [1, 2, 3])
      for (const it of new CursiveJoins('easy', seededRng(7), level).items) {
        const extras = [...it.label].filter((c) => 'ijtx'.includes(c)).length;
        expect(it.strokes, it.label).toHaveLength(1 + extras);
        expect(it.lines).toBeDefined();
        for (const p of it.strokes.flat()) expect(inPanel(p, 24), it.label).toBe(true);
      }
  });

  it('grows the caterpillar a segment per letter of each word, and earns the star once', () => {
    const a = new CursiveJoins('easy', seededRng(2), 2);
    expect(a.segments).toBe(0);
    playItem(a);
    expect(a.written).toEqual([a.items[0].label]);
    expect(a.segments).toBe(a.items[0].label.length);
    a.nextItem();
    expect(playAll(a).done).toBe(true);
    expect(a.star).toBe(true);
    expect(a.segments).toBe(a.items.reduce((n, it) => n + it.label.length, 0));
  });

  it('L3 traces the word, then writes it once with no model; the segments come after the free turn', () => {
    const a = new CursiveJoins('hard', seededRng(4));
    expect(a.items.map((i) => i.kind)).toEqual(['trace', 'free', 'trace', 'free']);
    expect(a.items[0].model).toBe('dotted');
    playItem(a);
    expect(a.segments).toBe(0);
    a.nextItem();
    expect(a.write(a.item.strokes)).toMatchObject({ verdict: 'right', roundDone: true });
    expect(a.segments).toBe(a.items[0].label.length);
  });

  it('the join traced backwards is the direction hint, then the glow', () => {
    const a = new CursiveJoins('easy', seededRng(1), 1);
    expect(a.trace(reversed(a.due!))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(a.trace(reversed(a.due!))).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(a.points).toBe(0);
  });
});

describe('WR-11 and WR-12 follow the child\'s print or cursive setting', () => {
  it('letter partners in cursive: a cursive capital and its cursive small letter', () => {
    const a = new LetterPartners('easy', seededRng(7), 1, 'cursive');
    expect(a.style).toBe('cursive');
    const [cap, small] = a.items;
    expect(cap.strokes).toEqual(glyphStrokes(cap.label, PARTNER_AT.capital, 3.2, 'cursive'));
    expect(small.strokes).toEqual(glyphStrokes(small.label, PARTNER_AT.small, 3.2, 'cursive'));
    expect(small.strokes).not.toEqual(glyphStrokes(small.label, PARTNER_AT.small, 3.2));
    expect(new LetterPartners('easy', seededRng(7), 1).style).toBe('print');
    expect(playAll(a).done).toBe(true);
    expect(a.pairs).toBe(2);
  });

  it('write it yourself in cursive asks for cursive letters the child traced, or the first swing-up letters', () => {
    expect(FIRST_CURSIVE).toBe('ituwe');
    expect(tracedLetters(() => false, 'cursive')).toBe('');
    expect(tracedLetters((s) => s === 'cursive-lower-1', 'cursive')).toBe(CURSIVE_SETS['cursive-lower-1']);
    // A print set reached at the top does not count for cursive.
    expect(tracedLetters((s) => s === 'print-lower-c', 'cursive')).toBe('');
    const a = new FreeLetters('easy', seededRng(3), 1, '', 'cursive');
    for (const it of a.items) {
      expect(FIRST_CURSIVE).toContain(it.label);
      expect(it.strokes).toEqual(glyphStrokes(it.label, LETTER_AT, a.config.scale, 'cursive'));
    }
    expect(a.write(a.item.strokes)).toMatchObject({ verdict: 'right', roundDone: true });
  });
});
