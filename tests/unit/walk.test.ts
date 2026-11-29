import { describe, expect, it } from 'vitest';
import { clampToArea, distance, stepToward } from '../../src/core/walk';

describe('walking', () => {
  it('moves toward the target at the given speed', () => {
    const { pos, arrived } = stepToward({ x: 0, y: 0 }, { x: 100, y: 0 }, 100, 500);
    expect(pos).toEqual({ x: 50, y: 0 });
    expect(arrived).toBe(false);
  });

  it('never overshoots', () => {
    const { pos, arrived } = stepToward({ x: 0, y: 0 }, { x: 3, y: 4 }, 1000, 1000);
    expect(pos).toEqual({ x: 3, y: 4 });
    expect(arrived).toBe(true);
  });

  it('keeps targets inside the walkable area', () => {
    const area = { x: 10, y: 20, width: 100, height: 50 };
    expect(clampToArea({ x: 0, y: 0 }, area)).toEqual({ x: 10, y: 20 });
    expect(clampToArea({ x: 500, y: 500 }, area)).toEqual({ x: 110, y: 70 });
    expect(clampToArea({ x: 50, y: 30 }, area)).toEqual({ x: 50, y: 30 });
  });

  it('measures distance', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});
