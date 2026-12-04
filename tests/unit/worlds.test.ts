import { describe, expect, it } from 'vitest';
import { GAME_HEIGHT, GAME_WIDTH, GUIDE, HOME_DOOR, HUD, WALK_AREA, ZONE_SIGN } from '../../src/core/layout';
import { covers, standingBox } from '../../src/core/walk';
import { activityKey } from '../../src/core/progress';
import { allActivities, MAX_ZONES, SPOT_SIGN, stickerSlots, WORLDS, zonesOf } from '../../src/core/worlds';

const inWalkArea = (p: { x: number; y: number }) =>
  p.x >= WALK_AREA.x && p.x <= WALK_AREA.x + WALK_AREA.width && p.y >= WALK_AREA.y && p.y <= WALK_AREA.y + WALK_AREA.height;

/** Zones still getting their spots: Paper Porch opens with WR-12 and K9 adds WR-18 to WR-20 (docs/decisions.md). */
const GROWING_ZONES = ['writing/paper-porch'];

describe('worlds: activity spots', () => {
  it.each(WORLDS.map((w) => [w.id, w] as const))('%s keeps 3 to 6 spots on each screen, with unique, saveable ids', (_id, w) => {
    const [first, ...more] = zonesOf(w);
    expect(first!.activities.length).toBeGreaterThanOrEqual(3);
    expect(first!.activities.length).toBeLessThanOrEqual(6);
    // A new zone opens with its K1 finds (2 spots); K2 adds its decorating spot, reaching the plan's 3.
    for (const z of more) {
      expect(z.activities.length, `${w.id}/${z.id}`).toBeGreaterThanOrEqual(GROWING_ZONES.includes(`${w.id}/${z.id}`) ? 1 : 2);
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

  it('where the guide waits by a game, the middle of every sign, arrow and the door home stays free to tap', () => {
    // After a game the guide stays where it stood. A tap on the guide says hello,
    // so a sign with its middle under the guide could not be opened again.
    const finger = 12;
    const middle = (at: { x: number; y: number }, height: number) => ({ x: at.x, y: at.y - height / 2 });
    for (const w of WORLDS) {
      const zones = zonesOf(w);
      zones.forEach((z, i) => {
        const things = [
          // A sign bobs up 15 px until its star is earned, and its disc is drawn 4 px above the image's middle.
          ...z.activities.flatMap((a) => [
            { name: a.id, at: { x: a.x, y: a.y } },
            { name: `${a.id} (bobbed up)`, at: { x: a.x, y: a.y - 19 } },
          ]),
          ...(i === 0 ? [{ name: 'the door home', at: middle(HOME_DOOR, HOME_DOOR.height) }] : [{ name: 'the way back', at: middle(ZONE_SIGN.back, ZONE_SIGN.height) }]),
          ...(i < zones.length - 1 ? [{ name: 'the way on', at: middle(ZONE_SIGN.next, ZONE_SIGN.height) }] : []),
        ];
        for (const a of z.activities) {
          const box = standingBox(a.standAt, GUIDE);
          for (const t of things) expect(covers(box, t.at, finger), `${w.id}/${z.id}: the guide at ${a.id} hides ${t.name}`).toBe(false);
        }
      });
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
        for (const a of z.activities) if (a.kind) expect(a.sticker, `${w.id}/${z.id}/${a.id}`).not.toBe('star');
      }
  });

  it('picture signs are round discs: they keep clear of each other and of the home door on a first screen', () => {
    // The home door (WorldScene.buildPlace) is 140 wide and 150 tall, standing on (140, 620).
    const door = { left: 70, right: 210, top: 470, bottom: 620 };
    const r = SPOT_SIGN.r;
    for (const w of WORLDS)
      zonesOf(w).forEach((z, zi) => {
        z.activities.forEach((a, i) => {
          for (const b of z.activities.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${w.id}/${z.id}: ${a.id} and ${b.id}`).toBeGreaterThanOrEqual(150);
          if (zi !== 0) return;
          // Distance from the disc's middle to the nearest point of the door.
          const dx = Math.max(door.left - a.x, 0, a.x - door.right);
          const dy = Math.max(door.top - a.y, 0, a.y - door.bottom);
          expect(Math.hypot(dx, dy), `${w.id}/${a.id} sits on the home door`).toBeGreaterThanOrEqual(r);
        });
      });
  });

  it('world ids are unique', () => {
    expect(new Set(WORLDS.map((w) => w.id)).size).toBe(WORLDS.length);
  });
});
