import { describe, expect, it } from 'vitest';
import {
  CALM_TWILIGHT_MS, DUSK_PEAK, TWILIGHT_MS, TwilightDrift, dialDegrees, duskObjects, twilightEase, twilightLook,
} from '../../src/core/lantern/twilight';

describe('twilight dusk (PANT-2651)', () => {
  it('eases from 0 to 1, slow at both ends', () => {
    expect(twilightEase(0)).toBe(0);
    expect(twilightEase(1)).toBe(1);
    expect(twilightEase(0.5)).toBeCloseTo(0.5);
    expect(twilightEase(0.1)).toBeLessThan(0.1);
    expect(twilightEase(-1)).toBe(0);
    expect(twilightEase(2)).toBe(1);
  });

  it('drifts to dusk over 4 s, only ever going up', () => {
    const d = new TwilightDrift();
    expect(d.at(0)).toBe(0);
    d.toward(1, 1000);
    let last = 0;
    for (let t = 1000; t <= 1000 + TWILIGHT_MS; t += 100) {
      const l = d.at(t);
      expect(l).toBeGreaterThanOrEqual(last);
      last = l;
    }
    expect(d.at(1000 + TWILIGHT_MS)).toBe(1);
    expect(d.moving(1000 + TWILIGHT_MS)).toBe(false);
    expect(d.target).toBe(1);
  });

  it('a tap mid-drift turns around from wherever it is, without a jump', () => {
    const d = new TwilightDrift();
    d.toward(1, 0);
    const mid = d.at(2000);
    expect(d.flip(2000)).toBe(0);
    expect(d.at(2000)).toBeCloseTo(mid);
    expect(d.at(2000 + mid * TWILIGHT_MS)).toBe(0);
  });

  it('calm mode drifts slower', () => {
    const d = new TwilightDrift();
    d.toward(1, 0, CALM_TWILIGHT_MS);
    expect(d.at(TWILIGHT_MS)).toBeLessThan(1);
    expect(d.at(CALM_TWILIGHT_MS)).toBe(1);
  });

  it('looks like day at 0 and lantern dusk at 1', () => {
    const day = twilightLook(0, 'full');
    expect(day.veil).toBe(0);
    expect(day.haze).toBe(0);
    expect(day.windows).toBe(0);
    expect(day.pools).toBeCloseTo(DUSK_PEAK.poolsDay);
    expect(day.snow).toBe(1);
    expect(duskObjects(day, 16)).toBe(0);
    const dusk = twilightLook(1, 'full');
    expect(dusk.veil).toBeCloseTo(0.38);
    expect(dusk.haze).toBeCloseTo(0.08);
    expect(dusk.windows).toBeCloseTo(0.85);
    expect(dusk.pools).toBeCloseTo(0.55);
    expect(dusk.fireflies).toBe(1);
    expect(dusk.stars).toBe(1);
    expect(dusk.snow).toBeCloseTo(0.7);
    expect(dusk.flicker).toBe(true);
  });

  it('Lite dusk is flat: no pools, fireflies, stars or flicker, and at most 22 objects', () => {
    const lite = twilightLook(1, 'flat');
    expect(lite.pools).toBe(0);
    expect(lite.fireflies).toBe(0);
    expect(lite.stars).toBe(0);
    expect(lite.flicker).toBe(false);
    expect(lite.snow).toBe(1);
    // 16 windows at most, plus the 3 story fireflies of the lantern walk.
    expect(duskObjects(lite, 16) + 3).toBeLessThanOrEqual(22);
    expect(duskObjects(twilightLook(1, 'full'), 16)).toBeLessThanOrEqual(55);
  });

  it('only goes up between the ends', () => {
    let last = twilightLook(0, 'full');
    for (let l = 0.05; l <= 1; l += 0.05) {
      const now = twilightLook(l, 'full');
      expect(now.veil).toBeGreaterThanOrEqual(last.veil);
      expect(now.windows).toBeGreaterThanOrEqual(last.windows);
      last = now;
    }
  });

  it('the bell chimes down to dusk and up to day', () => {
    expect(dialDegrees(1)).toEqual([4, 2, 0]);
    expect(dialDegrees(0)).toEqual([0, 2, 4]);
  });
});

describe('window lights (PANT-2651)', () => {
  it('every house has 1 to 4 lit windows on the house, 16 at most', async () => {
    const { HOME_HOUSES } = await import('../../src/core/lantern/homeMap');
    let n = 0;
    for (const h of HOME_HOUSES) {
      expect(h.windows.length, h.id).toBeGreaterThanOrEqual(1);
      expect(h.windows.length, h.id).toBeLessThanOrEqual(4);
      for (const w of h.windows) expect(Math.abs(w.x - h.x) * 2 <= h.width && Math.abs(w.y - h.y) * 2 <= h.height, `${h.id} window ${w.x},${w.y}`).toBe(true);
      n += h.windows.length;
    }
    expect(n).toBeLessThanOrEqual(16);
  });
});
