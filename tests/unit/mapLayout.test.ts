import { describe, expect, it } from 'vitest';
import { GEO } from '../../src/core/geography';
import { MAP, mapSpot, PLACES } from '../../src/core/places';

describe('Real World Map layout', () => {
  it('places every world cleanly inside MAP.world with generous tap spacing and clear of globe/close buttons', () => {
    const { x: left, y: top, width, height } = MAP.world;
    const right = left + width;
    const bottom = top + height;
    const closeAt = { x: 1066, y: 134 };

    const spots = PLACES.map((p) => ({ id: p.id, ...mapSpot(p.id) }));

    for (const s of spots) {
      expect(s.x - MAP.radius, `${s.id} left`).toBeGreaterThanOrEqual(left + 8);
      expect(s.x + MAP.radius, `${s.id} right`).toBeLessThanOrEqual(right - 8);
      expect(s.y - MAP.radius, `${s.id} top`).toBeGreaterThanOrEqual(top + 8);
      // Room for the compact star badge pill underneath (radius + 32)
      expect(s.y + MAP.radius + 32, `${s.id} bottom`).toBeLessThanOrEqual(bottom - 4);

      // Clear of the World Globe button and Close button
      expect(Math.hypot(s.x - GEO.open.x, s.y - GEO.open.y), `${s.id} vs globe`).toBeGreaterThan(MAP.radius + GEO.open.r + 20);
      expect(Math.hypot(s.x - closeAt.x, s.y - closeAt.y), `${s.id} vs close`).toBeGreaterThan(MAP.radius + 44 + 20);
    }

    // No two place pins crowd each other
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i]!;
        const b = spots[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(MAP.radius * 2 + 40);
      }
    }
  });
});
