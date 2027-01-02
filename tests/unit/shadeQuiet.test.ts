import { describe, expect, it } from 'vitest';
import { SHADE_QUIET, ShadeQuiet } from '../../src/core/shadeQuiet';

/** Taps beside the card at these moments after it opened, in ms: which of them mean "not now". */
const closes = (...taps: number[]): boolean[] => {
  const quiet = new ShadeQuiet(5_000);
  return taps.map((t) => quiet.over(5_000 + t));
};

describe('a tap beside the game card (ow-20)', () => {
  it('the second tap of a double tap does not close the card it opened', () => {
    expect(closes(120)).toEqual([false]);
    expect(closes(390)).toEqual([false]);
    expect(closes(SHADE_QUIET.open - 1)).toEqual([false]);
  });

  it('a single tap a moment later does', () => {
    expect(closes(SHADE_QUIET.open)).toEqual([true]);
    expect(closes(10_000)).toEqual([true]);
  });

  it('a row of quick taps does not, and the next one after a pause does', () => {
    expect(closes(200, 400, 600, 800, 1_000)).toEqual([false, false, false, false, false]);
    expect(closes(200, 400, 600, 800, 1_250)).toEqual([false, false, false, false, true]);
  });

  it('a child who never stops tapping is not kept there', () => {
    const taps = Array.from({ length: 20 }, (_, i) => (i + 1) * 200);
    expect(closes(...taps).indexOf(true)).toBe(taps.findIndex((t) => t >= SHADE_QUIET.most));
  });
});
