import { describe, expect, it } from 'vitest';
import { BANDS, bandLevel, isBigKid } from '../../src/core/skills';

describe('the five age bands (A through E)', () => {
  it('A, B, C, D and E are all bands, in order', () => {
    expect([...BANDS]).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('bandLevel puts A at the bottom, B in the middle, C / D / E at the top', () => {
    // A many-level activity (e.g. 10 levels).
    expect(bandLevel('a', 10)).toBe(0);
    expect(bandLevel('b', 10)).toBe(Math.floor((10 - 1) / 2));
    expect(bandLevel('c', 10)).toBe(9);
    expect(bandLevel('d', 10)).toBe(9);
    expect(bandLevel('e', 10)).toBe(9);

    // A two-level (Easy / Hard only) activity.
    expect(bandLevel('a', 2)).toBe(0);
    expect(bandLevel('b', 2)).toBe(0);
    expect(bandLevel('c', 2)).toBe(1);
    expect(bandLevel('d', 2)).toBe(1);
    expect(bandLevel('e', 2)).toBe(1);

    // A one-level activity is always level 0, whatever the band.
    for (const b of BANDS) expect(bandLevel(b, 1)).toBe(0);
    expect(bandLevel('a', 0)).toBe(0);
  });

  it('only D and E are big-kid bands', () => {
    expect(isBigKid('a')).toBe(false);
    expect(isBigKid('b')).toBe(false);
    expect(isBigKid('c')).toBe(false);
    expect(isBigKid('d')).toBe(true);
    expect(isBigKid('e')).toBe(true);
  });
});
