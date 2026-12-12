import { describe, expect, it } from 'vitest';
import { Palette } from '../../src/core/palette';
import { luma, mix, sphereBands } from '../../src/core/sphere';

/** Playtest check C8: ornaments look round and lit, in the painted Lantern style, not flat stickers. */

describe('mix', () => {
  it('blends each channel and clamps t', () => {
    expect(mix(0x000000, 0xffffff, 0)).toBe(0x000000);
    expect(mix(0x000000, 0xffffff, 1)).toBe(0xffffff);
    expect(mix(0x000000, 0xffffff, 2)).toBe(0xffffff);
    expect(mix(0xff0000, 0x0000ff, 0.5)).toBe(0x800080);
  });
});

describe('sphere shading', () => {
  const colors = [Palette.berry, Palette.blue, Palette.sun, Palette.lilac, Palette.coral];

  it('starts with the whole ball in a shade darker than its colour', () => {
    for (const c of colors) {
      const [base] = sphereBands(c);
      expect(base).toMatchObject({ dx: 0, dy: 0, r: 1 });
      expect(luma(base!.color)).toBeLessThan(luma(c));
    }
  });

  it('gets lighter toward the upper left, where the key light is, and ends lighter than its colour', () => {
    for (const c of colors) {
      const bands = sphereBands(c);
      for (const [i, b] of bands.slice(1).entries()) {
        const prev = bands[i]!;
        expect(luma(b.color)).toBeGreaterThanOrEqual(luma(prev.color));
        expect(b.r).toBeLessThan(prev.r);
        expect(b.dx).toBeLessThan(0);
        expect(b.dy).toBeLessThan(0);
      }
      expect(luma(bands.at(-1)!.color)).toBeGreaterThan(luma(c));
    }
  });

  it('keeps every disc inside the ball, so nothing spills past its edge', () => {
    for (const b of sphereBands(Palette.berry, 16)) expect(Math.hypot(b.dx, b.dy) + b.r).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('never shades toward the ink outline colour', () => {
    for (const c of colors) for (const b of sphereBands(c)) expect(b.color).not.toBe(Palette.ink);
  });
});
