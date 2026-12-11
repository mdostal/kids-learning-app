import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { REAL_PLACES } from '../../src/core/geography';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { createGreeceDiscovery, GREECE_LANDMARK_IDS, GREECE_LINES, GREECE_SPOTS, GREECE_VILLAGE } from '../../src/core/villages/greece';

describe('Greek village (PANT-1823)', () => {
  it('links Greece on the real-world map to the greece village', () => {
    const greece = REAL_PLACES.find((p) => p.id === 'greece');
    expect(greece?.village).toBe('greece');
  });

  it('has 5 landmarks, 3 traditions, and 1 food spot with unique ids and valid lines', () => {
    const ids = GREECE_SPOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(GREECE_LANDMARK_IDS).toHaveLength(5);
    expect(GREECE_SPOTS.filter((s) => s.kind === 'tradition')).toHaveLength(3);
    expect(GREECE_SPOTS.filter((s) => s.kind === 'food')).toHaveLength(1);
    for (const id of GREECE_LINES) {
      expect(LINES.has(id), `missing line ${id}`).toBe(true);
    }
  });

  it('keeps every spot inside the village page with touch-friendly size and spacing', () => {
    const { page, minGap } = GREECE_VILLAGE;
    const left = page.x - page.width / 2;
    const right = page.x + page.width / 2;
    const top = page.y - page.height / 2;
    const bottom = page.y + page.height / 2;

    for (const s of GREECE_SPOTS) {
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

    for (let i = 0; i < GREECE_SPOTS.length; i++) {
      for (let j = i + 1; j < GREECE_SPOTS.length; j++) {
        const a = GREECE_SPOTS[i]!;
        const b = GREECE_SPOTS[j]!;
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        expect(gap, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(minGap);
      }
    }
  });

  it('tracks landmark visits and signals completion once all 5 landmarks are visited', () => {
    const d = createGreeceDiscovery();
    expect(d.visit('pascha').visitedCount).toBe(0);
    for (let i = 0; i < GREECE_LANDMARK_IDS.length - 1; i++) {
      const res = d.visit(GREECE_LANDMARK_IDS[i]!);
      expect(res.newlyCompleted).toBe(false);
      expect(res.visitedCount).toBe(i + 1);
    }
    const last = d.visit(GREECE_LANDMARK_IDS[GREECE_LANDMARK_IDS.length - 1]!);
    expect(last.newlyCompleted).toBe(true);
    expect(last.visitedCount).toBe(5);
    // Re-visiting does not trigger newlyCompleted again
    expect(d.visit(GREECE_LANDMARK_IDS[0]!).newlyCompleted).toBe(false);
  });
});
