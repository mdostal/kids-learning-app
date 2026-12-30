import { describe, expect, it } from 'vitest';
import { FINDS_SHELF, GAME_HEIGHT, GAME_WIDTH, isTouchTargetOk, MIN_TOUCH_TARGET, touchTargetSize } from '../../src/core/layout';
import * as LET from '../../src/scenes/activities/letters/layout';
import * as NUM from '../../src/scenes/activities/numbers/layout';

describe('layout', () => {
  it('is tablet landscape', () => {
    expect(GAME_WIDTH).toBe(1180);
    expect(GAME_HEIGHT).toBe(820);
    expect(GAME_WIDTH).toBeGreaterThan(GAME_HEIGHT);
  });

  it('minimum touch target is 64 px', () => {
    expect(MIN_TOUCH_TARGET).toBe(64);
  });

  it('grows small targets to 64 px and leaves big ones alone', () => {
    expect(touchTargetSize({ width: 20, height: 30 })).toEqual({ width: 64, height: 64 });
    expect(touchTargetSize({ width: 140, height: 200 })).toEqual({ width: 140, height: 200 });
    expect(touchTargetSize({ width: 100, height: 10 })).toEqual({ width: 100, height: 64 });
  });

  it('checks target size', () => {
    expect(isTouchTargetOk({ width: 64, height: 64 })).toBe(true);
    expect(isTouchTargetOk({ width: 63, height: 100 })).toBe(false);
  });
});

describe('the finds basket shelves (layout sweep, t-016)', () => {
  it('spreads each row of finds over its plank, centred on it', () => {
    const { plank } = FINDS_SHELF;
    const middle = plank.left + plank.width / 2;
    for (const n of [1, 2, 5, 6, 7, 10]) {
      const xs = Array.from({ length: n }, (_, k) => FINDS_SHELF.itemX(k, n));
      expect((xs[0] + xs[n - 1]) / 2).toBeCloseTo(middle, 6);
      for (const x of xs) {
        expect(x).toBeGreaterThanOrEqual(plank.left);
        expect(x).toBeLessThanOrEqual(plank.left + plank.width);
      }
    }
  });
});

describe('game screens centred on the game panel (layout sweep, t-016)', () => {
  const middle = GAME_WIDTH / 2;

  it('skip counting: the banks mirror each other, and the stones fill the river, centred on it', () => {
    expect(NUM.BANKS.near.x + NUM.BANKS.far.x + NUM.BANKS.far.width).toBe(2 * middle);
    expect(NUM.BANKS.near.width).toBe(NUM.BANKS.far.width);
    expect(NUM.RIVER.x + NUM.RIVER.width / 2).toBe(middle);
    for (const row of [0, 6]) {
      const xs = [0, 1, 2, 3, 4, 5].map((i) => NUM.stoneAt(row + i).x);
      // Was: centred at x 630, the last column on the far bank.
      expect((xs[0]! + xs[5]!) / 2).toBe(middle);
      expect(xs[0]! - NUM.STONE.width / 2).toBeGreaterThanOrEqual(NUM.RIVER.x);
      expect(xs[5]! + NUM.STONE.width / 2).toBeLessThanOrEqual(NUM.RIVER.x + NUM.RIVER.width);
      // Still 24 px or more apart for small fingers.
      expect(xs[1]! - xs[0]! - NUM.STONE.width).toBeGreaterThanOrEqual(24);
    }
  });

  it("letter dice: the dice's table is centred on the game panel", () => {
    // Was: x 600, 10 px right.
    expect(LET.DICE_TABLE.x).toBe(middle);
  });
});
