import { describe, expect, it } from 'vitest';
import { GEO, REAL_PLACES, geoDots, geoProject } from '../../src/core/geography';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';

describe('real-world map (PANT-1827)', () => {
  it('names each country once and keeps a village link slot', () => {
    const ids = REAL_PLACES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(['japan', 'china', 'korea', 'greece', 'italy', 'finland', 'norway', 'india']);
    for (const p of REAL_PLACES) {
      expect(p.line).toBe(`guide.geo.${p.id}`);
      expect(p.village === null || typeof p.village === 'string').toBe(true);
    }
  });

  it('puts every country on the page, far enough apart to tap', () => {
    const dots = geoDots();
    expect(dots).toHaveLength(REAL_PLACES.length);
    const { page, r } = GEO;
    const left = page.x - page.width / 2 + r;
    const right = page.x + page.width / 2 - r;
    const top = page.y - page.height / 2 + r;
    const bottom = page.y + page.height / 2 - r;
    for (const d of dots) {
      expect(d.x).toBeGreaterThanOrEqual(left);
      expect(d.x).toBeLessThanOrEqual(right);
      expect(d.y).toBeGreaterThanOrEqual(top);
      expect(d.y).toBeLessThanOrEqual(bottom);
      expect(d.x).toBeGreaterThanOrEqual(r);
      expect(d.x).toBeLessThanOrEqual(GAME_WIDTH - r);
      expect(d.y).toBeGreaterThanOrEqual(r);
      expect(d.y).toBeLessThanOrEqual(GAME_HEIGHT - r);
    }
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        const gap = Math.hypot(dots[i]!.x - dots[j]!.x, dots[i]!.y - dots[j]!.y);
        expect(gap, `${dots[i]!.id} and ${dots[j]!.id}`).toBeGreaterThanOrEqual(GEO.minGap - 0.5);
      }
    }
  });

  it('keeps east of west after the dots spread', () => {
    const dots = Object.fromEntries(geoDots().map((d) => [d.id, d]));
    const raw = Object.fromEntries(REAL_PLACES.map((p) => [p.id, geoProject(p.lon, p.lat)]));
    expect(raw.japan!.x).toBeGreaterThan(raw.greece!.x);
    expect(dots.japan!.x).toBeGreaterThan(dots.italy!.x);
    expect(dots.china!.x).toBeGreaterThan(dots.greece!.x);
    expect(dots.finland!.y).toBeLessThan(dots.italy!.y);
  });
});
