import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { REAL_PLACES } from '../../src/core/geography';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { createKoreaDiscovery, KOREA_LANDMARK_IDS, KOREA_LINES, KOREA_SPOTS, KOREA_VILLAGE } from '../../src/core/villages/korea';

describe('Korean village (PANT-1822)', () => {
  it('links Korea on the real-world map to the korea village', () => {
    const korea = REAL_PLACES.find((p) => p.id === 'korea');
    expect(korea?.village).toBe('korea');
  });

  it('has 5 landmarks, 3 traditions, and 1 food spot with unique ids and valid lines', () => {
    const ids = KOREA_SPOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(KOREA_LANDMARK_IDS).toHaveLength(5);
    expect(KOREA_SPOTS.filter((s) => s.kind === 'tradition')).toHaveLength(3);
    expect(KOREA_SPOTS.filter((s) => s.kind === 'food')).toHaveLength(1);
    for (const id of KOREA_LINES) {
      expect(LINES.has(id), `missing line ${id}`).toBe(true);
    }
  });

  it('keeps every spot inside the village page with touch-friendly size and spacing', () => {
    const { page, minGap } = KOREA_VILLAGE;
    const left = page.x - page.width / 2;
    const right = page.x + page.width / 2;
    const top = page.y - page.height / 2;
    const bottom = page.y + page.height / 2;

    for (const s of KOREA_SPOTS) {
      expect(s.r * 2, `${s.id} diameter`).toBeGreaterThanOrEqual(64);
      expect(s.x - s.r).toBeGreaterThanOrEqual(left);
      expect(s.x + s.r).toBeLessThanOrEqual(right);
      expect(s.y - s.r).toBeGreaterThanOrEqual(top);
      expect(s.y + s.r).toBeLessThanOrEqual(bottom);
      expect(s.x - s.r).toBeGreaterThanOrEqual(0);
      expect(s.x + s.r).toBeLessThanOrEqual(GAME_WIDTH);
      expect(s.y - s.r).toBeGreaterThanOrEqual(0);
      expect(s.y + s.r).toBeLessThanOrEqual(GAME_HEIGHT);
    }

    for (let i = 0; i < KOREA_SPOTS.length; i++) {
      for (let j = i + 1; j < KOREA_SPOTS.length; j++) {
        const a = KOREA_SPOTS[i]!;
        const b = KOREA_SPOTS[j]!;
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        expect(gap, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(minGap);
      }
    }
  });

  it('tracks landmark visits and signals completion once all 5 landmarks are visited', () => {
    const d = createKoreaDiscovery();
    expect(d.visit('ondol').visitedCount).toBe(0);
    for (let i = 0; i < KOREA_LANDMARK_IDS.length - 1; i++) {
      const res = d.visit(KOREA_LANDMARK_IDS[i]!);
      expect(res.newlyCompleted).toBe(false);
      expect(res.visitedCount).toBe(i + 1);
    }
    const last = d.visit(KOREA_LANDMARK_IDS[KOREA_LANDMARK_IDS.length - 1]!);
    expect(last.newlyCompleted).toBe(true);
    expect(last.visitedCount).toBe(5);
    expect(d.visit(KOREA_LANDMARK_IDS[0]!).newlyCompleted).toBe(false);
  });
});
