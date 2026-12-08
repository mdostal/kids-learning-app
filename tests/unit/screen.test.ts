import { describe, expect, it } from 'vitest';
import { MAX_DPR, pickDpr } from '../../src/core/screen';

describe('canvas pixels per design pixel (PANT-2076)', () => {
  it('follows the device, capped at MAX_DPR', () => {
    expect(pickDpr('', 2)).toBe(2);
    expect(pickDpr('', 1.5)).toBe(1.5);
    expect(pickDpr('', 3)).toBe(MAX_DPR);
    expect(MAX_DPR).toBe(2);
  });

  it('never draws below design size', () => {
    expect(pickDpr('', 1)).toBe(1);
    expect(pickDpr('', 0.75)).toBe(1);
    expect(pickDpr('', undefined)).toBe(1);
    expect(pickDpr('', Number.NaN)).toBe(1);
  });

  it('rounds down to a quarter, so the canvas is whole pixels', () => {
    expect(pickDpr('', 2.625)).toBe(2);
    expect(pickDpr('', 1.33)).toBe(1.25);
    expect(pickDpr('', 1.1)).toBe(1);
    expect((1180 * pickDpr('', 1.33)) % 1).toBe(0);
    expect((820 * pickDpr('', 1.33)) % 1).toBe(0);
  });

  it('?dpr= in the address wins over the device', () => {
    expect(pickDpr('?dpr=1', 2)).toBe(1);
    expect(pickDpr('?scene=hub&dpr=1.5', 1)).toBe(1.5);
    expect(pickDpr('?dpr=4', 1)).toBe(MAX_DPR);
    expect(pickDpr('?dpr=nope', 2)).toBe(2);
    expect(pickDpr('?dpr=0', 2)).toBe(2);
  });
});
