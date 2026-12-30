import { describe, expect, it } from 'vitest';
import { ACTIVITY_AREA, PATH_BOARD, pathStarAt } from '../../src/core/layout';
import { WINDOW } from '../../src/core/activities/letters/readingPath';

/** The reading path board (epic reading-path): every stone big enough, inside the panel, apart from the others. */
describe('reading path board layout', () => {
  const R = PATH_BOARD.stone.radius;

  it('has one spot per stone in view', () => {
    expect(PATH_BOARD.stones).toHaveLength(WINDOW.before + 1 + WINDOW.after);
  });

  it('stones are at least 96 px across (the Reading Cabin band) and inside the activity area with their stars', () => {
    expect(R * 2).toBeGreaterThanOrEqual(96);
    for (const at of PATH_BOARD.stones) {
      expect(at.x - R).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
      expect(at.x + R).toBeLessThanOrEqual(ACTIVITY_AREA.right);
      expect(at.y - R).toBeGreaterThanOrEqual(ACTIVITY_AREA.top);
      for (let k = 0; k < 3; k++) {
        const p = pathStarAt(at, k);
        expect(p.y + PATH_BOARD.stars.size / 2).toBeLessThanOrEqual(ACTIVITY_AREA.bottom);
        expect(p.x - PATH_BOARD.stars.size / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
      }
    }
  });

  it('stones never touch each other, and the ribbon sits above them inside the area', () => {
    const s = PATH_BOARD.stones;
    for (let i = 0; i < s.length; i++) {
      for (let j = i + 1; j < s.length; j++) expect(Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y), `${i}-${j}`).toBeGreaterThan(2 * R + 8);
    }
    const r = PATH_BOARD.ribbon;
    expect(r.left).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
    expect(r.right).toBeLessThanOrEqual(ACTIVITY_AREA.right);
    expect(r.y - r.height / 2).toBeGreaterThanOrEqual(ACTIVITY_AREA.top);
    expect(r.y + r.height / 2).toBeLessThan(Math.min(...s.map((p) => p.y - R)) - 16);
  });

  it('a stone\'s stars never reach the next stone', () => {
    const s = PATH_BOARD.stones;
    for (let i = 0; i < s.length; i++) {
      for (let k = 0; k < 3; k++) {
        const p = pathStarAt(s[i], k);
        for (let j = 0; j < s.length; j++) {
          if (j === i) continue;
          expect(Math.hypot(p.x - s[j].x, p.y - s[j].y), `star ${i}.${k} vs stone ${j}`).toBeGreaterThan(R + PATH_BOARD.stars.size / 2);
        }
      }
    }
  });
});
