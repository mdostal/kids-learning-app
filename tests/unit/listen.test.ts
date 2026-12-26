import { describe, expect, it } from 'vitest';
import { listeningOn, LONGEST_HOLD_MS, OPENING_HOLD_MS, QUIET_MS, sayingTime, WRONG_HOLD_MS } from '../../src/core/listen';
import { HintLadder, WRONGS_BEFORE_SHOW } from '../../src/core/activities/rules';

describe('listening first: taps wait while the guide explains, and the answer shows on the third wrong try', () => {
  it('the wait is on unless a test pins it off', () => {
    expect(listeningOn(undefined)).toBe(true);
    expect(listeningOn(null)).toBe(true);
    expect(listeningOn('on')).toBe(true);
    expect(listeningOn('off')).toBe(false);
  });

  it('the cap on a wait grows with what is said, and never passes the longest wait', () => {
    expect(sayingTime([])).toBe(800);
    expect(sayingTime([1])).toBe(800 + 1200 + 450); // one sound
    expect(sayingTime([1, 1, 1, 1])).toBe(800 + 4 * 1650); // "p", "a", "n", "pan"
    expect(sayingTime([8])).toBeGreaterThan(sayingTime([3]));
    expect(sayingTime(Array.from({ length: 40 }, () => 12))).toBe(LONGEST_HOLD_MS);
    expect(sayingTime([0])).toBe(sayingTime([1])); // a line with no words still takes a moment
  });

  it('the waits are short enough that a child is never left tapping at nothing for long', () => {
    expect(QUIET_MS).toBeLessThanOrEqual(500);
    expect(WRONG_HOLD_MS).toBeLessThanOrEqual(3000);
    expect(OPENING_HOLD_MS).toBeLessThanOrEqual(LONGEST_HOLD_MS);
    expect(LONGEST_HOLD_MS).toBeLessThanOrEqual(30_000);
  });

  it('the answer is shown on the third wrong try, not before, and a right answer starts the count again', () => {
    expect(WRONGS_BEFORE_SHOW).toBe(3);
    const hints = new HintLadder();
    expect(hints.wrong()).not.toBe('show');
    expect(hints.wrong()).not.toBe('show');
    expect(hints.wrong()).toBe('show');
    hints.reset();
    expect(hints.wrong()).not.toBe('show');
  });
});
