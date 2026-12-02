import print from '../../content/letters/print.json';
import { describe, expect, it } from 'vitest';
import { glyphWidth, inkBounds, LETTER_LINES, letterStrokes, LOWER, UPPER, wordLayout } from '../../src/core/letters/strokes';

const ASCENDERS = new Set('bdfhklt'.split(''));
const DESCENDERS = new Set('gjpqy'.split(''));
const DOTTED = new Set('ij'.split(''));

describe('letter stroke data (content/letters/print.json)', () => {
  it('has every capital and small letter', () => {
    for (const ch of [...UPPER, ...LOWER]) expect(letterStrokes(ch).length, ch).toBeGreaterThan(0);
  });

  it('keeps every point inside the letter box', () => {
    for (const ch of [...UPPER, ...LOWER]) {
      const b = inkBounds(ch);
      expect(b.left, ch).toBeGreaterThanOrEqual(-1);
      expect(b.right, ch).toBeLessThanOrEqual(glyphWidth(ch) + 1);
      expect(b.bottom, ch).toBeLessThanOrEqual(LETTER_LINES.desc + 1);
    }
  });

  it('sits capitals between the top line and the baseline', () => {
    for (const ch of UPPER) {
      const b = inkBounds(ch);
      expect(b.top, ch).toBeCloseTo(LETTER_LINES.top, -0.5);
      // Q's tail dips a little below the baseline.
      if (ch !== 'Q') expect(b.bottom, ch).toBeCloseTo(LETTER_LINES.base, -0.5);
    }
  });

  it('sits small letters on the handwriting lines', () => {
    for (const ch of LOWER) {
      const b = inkBounds(ch);
      if (ASCENDERS.has(ch)) expect(b.top, ch).toBeLessThan(25);
      else if (DOTTED.has(ch)) expect(b.top, ch).toBeLessThan(LETTER_LINES.mid);
      else expect(b.top, ch).toBeGreaterThanOrEqual(LETTER_LINES.mid - 2);
      if (DESCENDERS.has(ch)) expect(b.bottom, ch).toBeGreaterThan(90);
      else expect(b.bottom, ch).toBeCloseTo(LETTER_LINES.base, -0.5);
    }
  });

  it('starts every arc where the stroke already is, so a stroke never jumps', () => {
    type Item = number[] | [string, number, number, number, number, number, number];
    const glyphs = print.glyphs as unknown as Record<string, { strokes: Item[][] }>;
    const end = (it: Item): [number, number] => {
      if (it[0] !== 'arc') return [it[0] as number, it[1] as number];
      const [, cx, cy, rx, ry, , to] = it as [string, number, number, number, number, number, number];
      const a = (to * Math.PI) / 180;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    };
    for (const [ch, g] of Object.entries(glyphs))
      for (const stroke of g.strokes)
        for (let i = 1; i < stroke.length; i++) {
          const it = stroke[i];
          if (it[0] !== 'arc') continue;
          const [, cx, cy, rx, ry, from] = it as [string, number, number, number, number, number];
          const a = (from * Math.PI) / 180;
          const [px, py] = end(stroke[i - 1]);
          expect(Math.hypot(cx + rx * Math.cos(a) - px, cy + ry * Math.sin(a) - py), `${ch}: arc ${i} starts away from the stroke`).toBeLessThan(1);
        }
    // The two curves of S meet in the middle.
    expect(letterStrokes('S')[0].some((p) => Math.abs(p.y - 45) < 0.01 && Math.abs(p.x - 26) < 0.01)).toBe(true);
  });

  it('lays out a word left to right', () => {
    const { xs, width } = wordLayout('cat');
    expect(xs[0]).toBe(0);
    expect(xs[1]).toBeGreaterThan(xs[0]);
    expect(width).toBe(glyphWidth('c') + glyphWidth('a') + glyphWidth('t') + 16);
  });

  it('knows no letter it was not given', () => {
    expect(() => letterStrokes('?')).toThrow(/print.json/);
  });
});
