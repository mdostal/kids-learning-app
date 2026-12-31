import { describe, expect, it } from 'vitest';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { WHO_GUIDE, whoRow } from '../../src/core/whoLayout';

describe('"Who is playing?" layout (t-129)', () => {
  for (const n of [2, 3, 4]) {
    it(`${n} children: every badge is whole, apart from the next, and under the guide's feet`, () => {
      const { at, touch, ring, animal } = whoRow(n);
      expect(at).toHaveLength(n);
      expect(touch).toBeGreaterThanOrEqual(200);
      expect(animal).toBeLessThan(touch);
      const half = Math.max(touch, ring) / 2 + 5;
      for (const b of at) {
        expect(b.x - half).toBeGreaterThan(0);
        expect(b.x + half).toBeLessThan(GAME_WIDTH);
        expect(b.y + half).toBeLessThan(GAME_HEIGHT);
        expect(b.y - half).toBeGreaterThan(WHO_GUIDE.y);
      }
      for (let i = 1; i < n; i++) expect(at[i].x - at[i - 1].x - touch).toBeGreaterThanOrEqual(48);
    });
  }
});
