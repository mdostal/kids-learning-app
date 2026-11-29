import { describe, expect, it } from 'vitest';
import { GAME_HEIGHT, GAME_WIDTH, HUD, WALK_AREA } from '../../src/core/layout';
import { activityKey } from '../../src/core/progress';
import { stickerSlots, WORLDS } from '../../src/core/worlds';

const inWalkArea = (p: { x: number; y: number }) =>
  p.x >= WALK_AREA.x && p.x <= WALK_AREA.x + WALK_AREA.width && p.y >= WALK_AREA.y && p.y <= WALK_AREA.y + WALK_AREA.height;

describe('worlds: activity spots', () => {
  it.each(WORLDS.map((w) => [w.id, w] as const))('%s has 3 to 6 activities with unique, saveable ids', (_id, w) => {
    expect(w.activities.length).toBeGreaterThanOrEqual(3);
    expect(w.activities.length).toBeLessThanOrEqual(6);
    const ids = w.activities.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(() => activityKey(w.id, id)).not.toThrow();
  });

  it('every spot is on screen, below the top buttons, and its stand point is walkable ground', () => {
    for (const w of WORLDS)
      for (const a of w.activities) {
        expect(a.x).toBeGreaterThan(60);
        expect(a.x).toBeLessThan(GAME_WIDTH - 60);
        expect(a.y).toBeGreaterThan(HUD.book.y + 150);
        expect(a.y).toBeLessThan(GAME_HEIGHT - 60);
        expect(inWalkArea(a.standAt), `${w.id}/${a.id} standAt`).toBe(true);
      }
  });

  it('the sticker book has exactly one slot per activity', () => {
    const slots = stickerSlots();
    expect(slots.length).toBe(WORLDS.reduce((n, w) => n + w.activities.length, 0));
    expect(new Set(slots.map((s) => `${s.worldId}/${s.activityId}`)).size).toBe(slots.length);
  });

  it('world ids are unique', () => {
    expect(new Set(WORLDS.map((w) => w.id)).size).toBe(WORLDS.length);
  });
});
