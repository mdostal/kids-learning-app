import { describe, expect, it } from 'vitest';
import { pageSizeIn, rectToPage, rememberWide, toPage, turnFor, type Held, type Turn } from '../../src/core/stayWide';

const upright: Held = { width: 768, height: 1024, finger: true, angle: 0, screenWide: false };
const wide: Held = { width: 1024, height: 768, finger: true, angle: 90, screenWide: true };
const win = { width: 768, height: 1024 };

describe('which way the page turns', () => {
  it('leaves a wide window alone, and a narrow one worked with a mouse', () => {
    expect(turnFor(wide, null)).toBe(0);
    expect(turnFor({ ...upright, finger: false }, null)).toBe(0);
  });

  it('leaves a narrow split-screen window alone while the tablet itself is wide', () => {
    expect(turnFor({ ...upright, angle: 90, screenWide: true }, 90)).toBe(0);
  });

  it('keeps the picture where it was on the glass, from either wide position and to either upright one', () => {
    for (const before of [90, 270])
      for (const angle of [0, 180]) {
        const kept = rememberWide({ ...wide, angle: before }, null);
        expect((angle + turnFor({ ...upright, angle }, kept)) % 360).toBe(before);
      }
    // A tablet that is wide by nature: wide at 0 and 180, upright at 90 and 270.
    for (const before of [0, 180])
      for (const angle of [90, 270]) {
        const kept = rememberWide({ ...wide, angle: before }, null);
        expect((angle + turnFor({ ...upright, angle }, kept)) % 360).toBe(before);
      }
  });

  it('opened upright, takes the first wide position of the device', () => {
    expect(turnFor(upright, null)).toBe(90);
    expect((90 + turnFor({ ...upright, angle: 90 }, null)) % 360).toBe(0);
  });

  it('turns even where the browser cannot say how it is held', () => {
    expect(turnFor({ ...upright, angle: null, screenWide: null }, null)).toBe(90);
  });

  it('does not learn an angle from a half-screen window on an upright tablet', () => {
    expect(rememberWide({ width: 768, height: 500, finger: true, angle: 0, screenWide: false }, 270)).toBe(270);
  });
});

describe('places on a turned page', () => {
  it('puts the corners of the glass on the corners of the page', () => {
    // 90: the page's top edge lies along the right side of the glass.
    expect(toPage(90, win, 768, 0)).toEqual({ x: 0, y: 0 });
    expect(toPage(90, win, 0, 1024)).toEqual({ x: 1024, y: 768 });
    // 270: along the left side.
    expect(toPage(270, win, 0, 1024)).toEqual({ x: 0, y: 0 });
    expect(toPage(270, win, 768, 0)).toEqual({ x: 1024, y: 768 });
    expect(toPage(0, win, 12, 34)).toEqual({ x: 12, y: 34 });
  });

  it.each<Turn>([0, 90, 270])('turned %i: a rectangle keeps its middle, and its size goes with the page', (turn) => {
    const r = rectToPage(turn, win, { left: 100, top: 200, width: 30, height: 50 });
    expect({ x: r.x + r.width / 2, y: r.y + r.height / 2 }).toEqual(toPage(turn, win, 115, 225));
    expect([r.width, r.height]).toEqual(turn === 0 ? [30, 50] : [50, 30]);
    const all = rectToPage(turn, win, { left: 0, top: 0, ...win });
    expect(all).toMatchObject({ x: 0, y: 0, ...pageSizeIn(turn, win) });
  });

  it('a finger that stays down while the tablet turns stays on the same thing', () => {
    // The glass is 768 x 1024 by nature; the finger is at glass place (600, 200). Wide at 90 the browser counts it as (200, 768 - 600).
    const before = toPage(0, { width: 1024, height: 768 }, 200, 168);
    expect(toPage(turnFor(upright, 90), win, 600, 200)).toEqual(before);
  });
});
