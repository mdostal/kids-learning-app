import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { REAL_PLACES } from '../../src/core/geography';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { createNorwayDiscovery, NORWAY_LANDMARK_IDS, NORWAY_LINES, NORWAY_SPOTS, NORWAY_VILLAGE } from '../../src/core/villages/norway';

describe('Norwegian village (PANT-1826)', () => {
  it('links Norway on the real-world map to the norway village', () => {
    const norway = REAL_PLACES.find((p) => p.id === 'norway');
    expect(norway?.village).toBe('norway');
  });

  it('has 5 landmarks, 3 traditions, and 1 food spot with unique ids and valid lines', () => {
    const ids = NORWAY_SPOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(NORWAY_LANDMARK_IDS).toHaveLength(5);
    expect(NORWAY_SPOTS.filter((s) => s.kind === 'tradition')).toHaveLength(3);
    expect(NORWAY_SPOTS.filter((s) => s.kind === 'food')).toHaveLength(1);
    for (const id of NORWAY_LINES) {
      expect(LINES.has(id), `missing line ${id}`).toBe(true);
    }
  });

  it('keeps every spot inside the village page with touch-friendly size and spacing', () => {
    const { page, minGap } = NORWAY_VILLAGE;
    const left = page.x - page.width / 2;
    const right = page.x + page.width / 2;
    const top = page.y - page.height / 2;
    const bottom = page.y + page.height / 2;

    for (const s of NORWAY_SPOTS) {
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

    for (let i = 0; i < NORWAY_SPOTS.length; i++) {
      for (let j = i + 1; j < NORWAY_SPOTS.length; j++) {
        const a = NORWAY_SPOTS[i]!;
        const b = NORWAY_SPOTS[j]!;
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        expect(gap, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(minGap);
      }
    }
  });

  it('tracks landmark visits and signals completion once all 5 landmarks are visited', () => {
    const d = createNorwayDiscovery();
    expect(d.visit('may17').visitedCount).toBe(0);
    for (let i = 0; i < NORWAY_LANDMARK_IDS.length - 1; i++) {
      const res = d.visit(NORWAY_LANDMARK_IDS[i]!);
      expect(res.newlyCompleted).toBe(false);
      expect(res.visitedCount).toBe(i + 1);
    }
    const last = d.visit(NORWAY_LANDMARK_IDS[NORWAY_LANDMARK_IDS.length - 1]!);
    expect(last.newlyCompleted).toBe(true);
    expect(last.visitedCount).toBe(5);
    expect(d.visit(NORWAY_LANDMARK_IDS[0]!).newlyCompleted).toBe(false);
  });
});
