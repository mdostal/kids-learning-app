import { describe, expect, it } from 'vitest';
import { GAME_HEIGHT, GAME_WIDTH, HUD, WALK_AREA } from '../../src/core/layout';
import { activityKey } from '../../src/core/progress';
import { allActivities, MAX_ZONES, stickerSlots, WORLDS, zonesOf } from '../../src/core/worlds';

const inWalkArea = (p: { x: number; y: number }) =>
  p.x >= WALK_AREA.x && p.x <= WALK_AREA.x + WALK_AREA.width && p.y >= WALK_AREA.y && p.y <= WALK_AREA.y + WALK_AREA.height;

/** Worlds still getting their spots (K15 fills them). */
const GROWING = ['woods', 'shore'];
/** Zones still getting their spots: Paper Porch opens with WR-12 and K9 adds WR-18 to WR-20 (docs/decisions.md). */
const GROWING_ZONES = ['writing/paper-porch'];

describe('worlds: activity spots', () => {
  it.each(WORLDS.map((w) => [w.id, w] as const))('%s keeps 3 to 6 spots on each screen, with unique, saveable ids', (_id, w) => {
    const [first, ...more] = zonesOf(w);
    // Whisper Woods and Shell Shore open with their finds (K14) and grow to the plan's 3 in K15 (docs/decisions.md).
    const growing = GROWING.includes(w.id);
    expect(first!.activities.length).toBeGreaterThanOrEqual(growing ? 1 : 3);
    expect(first!.activities.length).toBeLessThanOrEqual(6);
    // A new zone opens with its K1 finds (2 spots); K2 adds its decorating spot, reaching the plan's 3.
    for (const z of more) {
      expect(z.activities.length, `${w.id}/${z.id}`).toBeGreaterThanOrEqual(growing || GROWING_ZONES.includes(`${w.id}/${z.id}`) ? 1 : 2);
      expect(z.activities.length, `${w.id}/${z.id}`).toBeLessThanOrEqual(6);
    }
    const ids = allActivities(w).map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(() => activityKey(w.id, id)).not.toThrow();
  });

  it('every spot is on screen, below the top buttons, and its stand point is walkable ground', () => {
    for (const w of WORLDS)
      for (const a of allActivities(w)) {
        expect(a.x).toBeGreaterThan(60);
        expect(a.x).toBeLessThan(GAME_WIDTH - 60);
        expect(a.y).toBeGreaterThan(HUD.book.y + 150);
        expect(a.y).toBeLessThan(GAME_HEIGHT - 60);
        expect(inWalkArea(a.standAt), `${w.id}/${a.id} standAt`).toBe(true);
      }
  });

  it('the sticker book has exactly one slot per activity', () => {
    const slots = stickerSlots();
    expect(slots.length).toBe(WORLDS.reduce((n, w) => n + allActivities(w).length, 0));
    expect(new Set(slots.map((s) => `${s.worldId}/${s.activityId}`)).size).toBe(slots.length);
  });

  it('a world has at most four zones, with unique ids, and the holiday worlds each have a second one', () => {
    for (const w of WORLDS) {
      const ids = zonesOf(w).map((z) => z.id);
      expect(ids.length).toBeLessThanOrEqual(MAX_ZONES);
      expect(new Set(ids).size).toBe(ids.length);
    }
    const second = (id: string) => zonesOf(WORLDS.find((w) => w.id === id)!)[1]?.id;
    expect([second('christmas'), second('hanukkah'), second('kwanzaa')]).toEqual(['gingerbread-lane', 'window-street', 'harvest-yard']);
  });

  it('spots keep clear of the arrow signs at the bottom corners (zone paths)', () => {
    for (const w of WORLDS)
      for (const a of allActivities(w)) {
        const nearCorner = a.y > 620 && (a.x < 160 || a.x > GAME_WIDTH - 160);
        expect(nearCorner, `${w.id}/${a.id}`).toBe(false);
      }
  });

  it('every spot on a screen shows a different picture, and never the plain star, so games can be told apart', () => {
    for (const w of WORLDS)
      for (const z of zonesOf(w)) {
        const arts = z.activities.map((a) => a.sticker);
        expect(new Set(arts).size, `${w.id}/${z.id}: ${arts.join(' ')}`).toBe(arts.length);
        if (z.activities.every((a) => a.kind)) expect(arts, `${w.id}/${z.id}`).not.toContain('star');
      }
  });

  it('world ids are unique', () => {
    expect(new Set(WORLDS.map((w) => w.id)).size).toBe(WORLDS.length);
  });
});
