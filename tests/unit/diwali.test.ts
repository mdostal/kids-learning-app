import { describe, expect, it } from 'vitest';
import {
  DIWALI_LANDMARK_IDS,
  DIWALI_ROUNDS,
  DIWALI_SPOTS,
  countPick,
  createDiwaliDiscovery,
  matchPick,
  shareTap,
} from '../../src/core/villages/diwali';

describe('Diwali area (PANT-1819)', () => {
  it('keeps landmarks, food and three games apart', () => {
    expect(DIWALI_LANDMARK_IDS).toEqual(['diyas', 'rangoli', 'mandir', 'home']);
    expect(DIWALI_SPOTS.filter((s) => s.kind === 'game').map((s) => s.id)).toEqual(['count', 'match', 'share']);
    for (let i = 0; i < DIWALI_SPOTS.length; i++) {
      for (let j = i + 1; j < DIWALI_SPOTS.length; j++) {
        const a = DIWALI_SPOTS[i]!;
        const b = DIWALI_SPOTS[j]!;
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        expect(gap, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(a.r + b.r);
      }
    }
  });

  it('finishes only after every landmark is visited', () => {
    const d = createDiwaliDiscovery();
    expect(d.visit('count').newlyCompleted).toBe(false);
    expect(d.visit('diyas').newlyCompleted).toBe(false);
    expect(d.visit('rangoli').newlyCompleted).toBe(false);
    expect(d.visit('mandir').newlyCompleted).toBe(false);
    expect(d.visit('home').newlyCompleted).toBe(true);
    expect(d.visit('home').newlyCompleted).toBe(false);
  });

  it('scores the three games without treating prayer as a win', () => {
    expect(DIWALI_ROUNDS.count.lamps).toBe(3);
    expect(countPick(3)).toBe(true);
    expect(countPick(2)).toBe(false);
    expect(matchPick(0)).toBe(true);
    expect(matchPick(1)).toBe(false);
    expect(shareTap(0)).toEqual({ have: 1, done: false });
    expect(shareTap(2)).toEqual({ have: 3, done: true });
    expect(DIWALI_SPOTS.find((s) => s.id === 'mandir')!.kind).toBe('landmark');
  });
});
