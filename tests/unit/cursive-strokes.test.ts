import cursive from '../../content/letters/cursive.json';
import { describe, expect, it } from 'vitest';
import { exitOf, glyphWidth, inkBounds, JOIN_GAP, joinedStrokes, LETTER_LINES, letterStrokes, LOWER, UPPER, type Point } from '../../src/core/letters/strokes';

const ASCENDERS = new Set('bdfhklt'.split(''));
const DESCENDERS = new Set('fgjpqyz'.split('').filter((c) => c !== 'z'));
/** Letters with a dot or a cross after the joined stroke. */
const EXTRA = new Set('ijtx'.split(''));
const TOP_EXITS = new Set('bovw'.split(''));

const d = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const steps = (pts: readonly Point[]): number[] => pts.slice(1).map((p, i) => d(p, pts[i]));

describe('cursive stroke data (content/letters/cursive.json)', () => {
  it('has every capital and small letter, drawn on the same lines as print', () => {
    expect(cursive.lines).toEqual(LETTER_LINES);
    for (const ch of [...UPPER, ...LOWER]) expect(letterStrokes(ch, 'cursive').length, ch).toBeGreaterThan(0);
  });

  it('keeps every point inside the letter box', () => {
    for (const ch of [...UPPER, ...LOWER]) {
      const b = inkBounds(ch, 'cursive');
      expect(b.left, ch).toBeGreaterThanOrEqual(-1);
      expect(b.right, ch).toBeLessThanOrEqual(glyphWidth(ch, 'cursive') + 1);
      expect(b.top, ch).toBeGreaterThanOrEqual(LETTER_LINES.top - 2);
      expect(b.bottom, ch).toBeLessThanOrEqual(LETTER_LINES.desc + 1);
    }
  });

  it('starts every small letter on the baseline with its lead-in, at the left edge', () => {
    for (const ch of LOWER) {
      const [first] = letterStrokes(ch, 'cursive');
      expect(first[0], ch).toEqual({ x: 0, y: LETTER_LINES.base });
      // The lead-in climbs: the pen leaves the baseline going up.
      expect(first[4].y, ch).toBeLessThan(LETTER_LINES.base);
    }
  });

  it('ends every small letter with its exit stroke at the right edge', () => {
    for (const ch of LOWER) {
      const [first] = letterStrokes(ch, 'cursive');
      const end = first[first.length - 1];
      const before = first[first.length - 4];
      expect(end.x, ch).toBeCloseTo(glyphWidth(ch, 'cursive'), 5);
      expect(end.x, `${ch} exits to the right`).toBeGreaterThan(before.x);
      if (TOP_EXITS.has(ch)) {
        expect(exitOf(ch), ch).toBe('top');
        expect(end.y, ch).toBeCloseTo(LETTER_LINES.mid, 5);
      } else {
        expect(exitOf(ch), ch).toBe('base');
        // A swing up from the baseline.
        expect(end.y, ch).toBe(62);
        expect(end.y, `${ch} exit rises`).toBeLessThan(before.y);
      }
    }
  });

  it('writes each small letter in one stroke, then its dot or cross', () => {
    for (const ch of LOWER) expect(letterStrokes(ch, 'cursive').length, ch).toBe(EXTRA.has(ch) ? 2 : 1);
  });

  it('sits small letters on the handwriting lines', () => {
    for (const ch of LOWER) {
      const b = inkBounds(ch, 'cursive');
      if (ASCENDERS.has(ch)) expect(b.top, ch).toBeLessThan(25);
      else if (!EXTRA.has(ch)) expect(b.top, ch).toBeGreaterThanOrEqual(LETTER_LINES.mid - 3);
      if (DESCENDERS.has(ch)) expect(b.bottom, ch).toBeGreaterThan(90);
      else expect(b.bottom, ch).toBeCloseTo(LETTER_LINES.base, -0.5);
    }
  });

  it('gives each capital the stroke count WR-16 teaches, standing from the top line to the baseline', () => {
    const counts: Record<string, number> = {
      A: 1, B: 2, C: 1, D: 1, E: 1, F: 3, G: 1, H: 3, I: 1, J: 1, K: 2, L: 1, M: 1,
      N: 1, O: 1, P: 2, Q: 1, R: 2, S: 1, T: 2, U: 1, V: 1, W: 1, X: 2, Y: 1, Z: 1,
    };
    for (const ch of UPPER) {
      expect(letterStrokes(ch, 'cursive').length, ch).toBe(counts[ch]);
      const b = inkBounds(ch, 'cursive');
      expect(b.top, ch).toBeLessThan(LETTER_LINES.top + 6);
      expect(b.bottom, ch).toBeGreaterThan(LETTER_LINES.base - 4);
    }
  });

  it('ends the capitals that join with the exit swing', () => {
    for (const ch of UPPER) {
      if (!exitOf(ch)) continue;
      const strokes = letterStrokes(ch, 'cursive');
      const last = strokes.find((s) => d(s[s.length - 1], { x: glyphWidth(ch, 'cursive'), y: 62 }) < 9);
      expect(last, `${ch} has an exit at its right edge`).toBeDefined();
    }
  });

  it('starts every arc where the stroke already is, so a stroke never jumps', () => {
    type Item = (string | number)[];
    const glyphs = cursive.glyphs as unknown as Record<string, { strokes: Item[][] }>;
    for (const [ch, g] of Object.entries(glyphs)) {
      const strokes = letterStrokes(ch, 'cursive');
      g.strokes.forEach((stroke, si) => {
        if (!stroke.some((it) => it[0] === 'arc')) return;
        // Arcs are sampled 6 degrees apart; a jump would be a step far longer than that.
        expect(Math.max(...steps(strokes[si])), ch).toBeLessThan(60);
        let i = 0;
        for (const it of stroke) {
          if (it[0] === 'arc' && i > 0) {
            const [, cx, cy, rx, ry, from] = it as [string, number, number, number, number, number];
            const a = (from * Math.PI) / 180;
            const prev = letterStrokes(ch, 'cursive')[si];
            const near = prev.some((p) => d(p, { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }) < 1);
            expect(near, `${ch}: arc starts on the stroke`).toBe(true);
          }
          i++;
        }
      });
    }
  });

  it('knows no letter it was not given', () => {
    expect(() => letterStrokes('7', 'cursive')).toThrow(/cursive.json/);
  });
});

describe('joined cursive words (WR-17)', () => {
  /** The steps inside each letter's own joined stroke, rounded, so a join step can be told apart. */
  const ownSteps = (word: string): Set<number> => new Set([...word].flatMap((ch) => steps(letterStrokes(ch, 'cursive')[0]).map((s) => Math.round(s * 100))));

  it('joins every pair of small letters with no gap', () => {
    for (const a of LOWER)
      for (const b of LOWER) {
        const word = a + b;
        const [line] = joinedStrokes(word).strokes;
        const own = ownSteps(word);
        // Every step is a short piece of the join curve, or a step the letters already have (a straight stem).
        for (const s of steps(line)) if (s > 8) expect(own.has(Math.round(s * 100)), `${word}: a ${s.toFixed(1)} jump`).toBe(true);
      }
  });

  it('starts the join at the first letter\'s exit and ends it where the next lead-in ends', () => {
    for (const word of ['an', 'it', 'on', 'ow', 'we', 'in', 'the', 'bed', 'vex']) {
      const [line] = joinedStrokes(word).strokes;
      let x = 0;
      let at = 0;
      for (const [i, ch] of [...word].entries()) {
        const [own] = letterStrokes(ch, 'cursive');
        const moved = own.map((p) => ({ x: p.x + x, y: p.y }));
        if (i === 0) {
          expect(line.slice(0, moved.length), word).toEqual(moved);
          at = moved.length;
        } else {
          // The join replaced the lead-in; the rest of the letter follows as it is.
          // The lead-in is the start point and one 12-point curve.
          const rest = moved.slice(13);
          const found = line.findIndex((p, j) => j >= at && d(p, rest[0]) < 1e-9);
          expect(found, `${word}: ${ch} follows its join`).toBeGreaterThan(at);
          expect(d(line[found - 1], moved[12]), `${word}: the join ends at ${ch}'s lead-in end`).toBeLessThan(1e-9);
          expect(line.slice(found, found + rest.length), word).toEqual(rest);
          at = found + rest.length;
        }
        x += glyphWidth(ch, 'cursive') + JOIN_GAP;
      }
      expect(at, word).toBe(line.length);
    }
  });

  it('writes a word as one line, then its dots and crosses', () => {
    expect(joinedStrokes('an').strokes.length).toBe(1);
    expect(joinedStrokes('it').strokes.length).toBe(3);
    expect(joinedStrokes('the').strokes.length).toBe(2);
    const { width } = joinedStrokes('on');
    expect(width).toBe(glyphWidth('o', 'cursive') + JOIN_GAP + glyphWidth('n', 'cursive'));
  });

  it('starts a word on the baseline and ends it with the last letter\'s exit', () => {
    const { strokes, width } = joinedStrokes('the');
    expect(strokes[0][0]).toEqual({ x: 0, y: LETTER_LINES.base });
    expect(strokes[0][strokes[0].length - 1]).toEqual({ x: width, y: 62 });
  });
});
