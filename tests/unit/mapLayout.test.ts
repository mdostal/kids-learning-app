import { describe, expect, it } from 'vitest';
import { GEO } from '../../src/core/geography';
import { MAP, mapSpot, PLACES } from '../../src/core/places';

describe('Picture Map layout (PANT-2487)', () => {
  it('places every world cleanly inside MAP.page with non-overlapping spacing and clear of globe/close buttons', () => {
    const left = MAP.page.x - MAP.page.width / 2;
    const right = MAP.page.x + MAP.page.width / 2;
    const top = MAP.page.y - MAP.page.height / 2;
    const bottom = MAP.page.y + MAP.page.height / 2;
    const closeAt = { x: 1066, y: 134 };

    const spots = PLACES.map((p) => ({ id: p.id, ...mapSpot(p.id) }));

    for (const s of spots) {
      expect(s.x - MAP.radius, `${s.id} left`).toBeGreaterThanOrEqual(left + 32);
      expect(s.x + MAP.radius, `${s.id} right`).toBeLessThanOrEqual(right - 32);
      expect(s.y - MAP.radius, `${s.id} top`).toBeGreaterThanOrEqual(top + 32);
      // Room for the compact star badge pill underneath (radius + 36)
      expect(s.y + MAP.radius + 36, `${s.id} bottom`).toBeLessThanOrEqual(bottom - 12);

      // Clear of the World Globe button and Close button
      expect(Math.hypot(s.x - GEO.open.x, s.y - GEO.open.y), `${s.id} vs globe`).toBeGreaterThan(MAP.radius + GEO.open.r + 24);
      expect(Math.hypot(s.x - closeAt.x, s.y - closeAt.y), `${s.id} vs close`).toBeGreaterThan(MAP.radius + 44 + 24);
    }

    // No two place circles crowd each other
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i]!;
        const b = spots[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(MAP.radius * 2 + 56);
      }
    }
  });
});
