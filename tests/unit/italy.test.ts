import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { REAL_PLACES } from '../../src/core/geography';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import {
  createItalyDiscovery,
  ITALY_LANDMARK_IDS,
  ITALY_LINES,
  ITALY_SICILY_SPOT_IDS,
  ITALY_SPOTS,
  ITALY_VILLAGE,
} from '../../src/core/villages/italy';

describe('Italian and Sicilian village (PANT-1824)', () => {
  it('links Italy on the real-world map to the italy village', () => {
    const italy = REAL_PLACES.find((p) => p.id === 'italy');
    expect(italy?.village).toBe('italy');
  });

  it('has 5 landmarks (3 mainland, 2 Sicily), 3 traditions, and 1 food spot with unique ids and valid lines', () => {
    const ids = ITALY_SPOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ITALY_LANDMARK_IDS).toHaveLength(5);
    expect(ITALY_SPOTS.filter((s) => s.kind === 'tradition')).toHaveLength(3);
    expect(ITALY_SPOTS.filter((s) => s.kind === 'food')).toHaveLength(1);
    expect(ITALY_SICILY_SPOT_IDS.length).toBeGreaterThanOrEqual(3);
    expect(ITALY_SPOTS.filter((s) => s.region === 'sicily' && s.kind === 'landmark')).toHaveLength(2);
    for (const id of ITALY_LINES) {
      expect(LINES.has(id), `missing line ${id}`).toBe(true);
    }
  });

  it('keeps every spot inside the village page with touch-friendly size and spacing', () => {
    const { page, minGap } = ITALY_VILLAGE;
    const left = page.x - page.width / 2;
    const right = page.x + page.width / 2;
    const top = page.y - page.height / 2;
    const bottom = page.y + page.height / 2;

    for (const s of ITALY_SPOTS) {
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

    for (let i = 0; i < ITALY_SPOTS.length; i++) {
      for (let j = i + 1; j < ITALY_SPOTS.length; j++) {
        const a = ITALY_SPOTS[i]!;
        const b = ITALY_SPOTS[j]!;
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        expect(gap, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(minGap);
      }
    }
  });

  it('tracks landmark visits and signals completion once all 5 landmarks are visited', () => {
    const d = createItalyDiscovery();
    expect(d.visit('passeggiata').visitedCount).toBe(0);
    for (let i = 0; i < ITALY_LANDMARK_IDS.length - 1; i++) {
      const res = d.visit(ITALY_LANDMARK_IDS[i]!);
      expect(res.newlyCompleted).toBe(false);
      expect(res.visitedCount).toBe(i + 1);
    }
    const last = d.visit(ITALY_LANDMARK_IDS[ITALY_LANDMARK_IDS.length - 1]!);
    expect(last.newlyCompleted).toBe(true);
    expect(last.visitedCount).toBe(5);
    // Re-visiting does not trigger newlyCompleted again
    expect(d.visit(ITALY_LANDMARK_IDS[0]!).newlyCompleted).toBe(false);
  });
});
