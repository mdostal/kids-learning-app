import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOME_GAME_SIGN, HOME_HOUSES, HOME_MAP, HOME_PLAYS, HOME_SPOTS, toScreen, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { insideOutline } from '../../src/core/lantern/paintedGround';
import { findTile, inBlock, OPEN_BLOCK, tileAt } from '../../src/core/lantern/worldMap';
import {
  ACORN_RUN, ACORN_XYLOPHONE, CHIME_BRIDGE, DIAL_BELL, GARDEN, GARDEN_TILE, MAX_ACORNS, PICK_REACH, pickAt, plankAt, REGROW_MS, SLED, SLED_RIDE, TAP_MS, THING_TAPS,
  WORLD_THINGS, type WorldThing,
} from '../../src/core/lantern/worldThings';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { bakedAt, bakedScale } from '../../src/core/lantern/bakedProps';

/** Playtest check C8: every interactive thing in the world is listed, reachable and tappable. */

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A thing's touch area on screen (centre and size). */
const areaBox = (t: WorldThing): Box => ({ ...toScreen(t.area), width: t.area.width * HOME_MAP.scale, height: t.area.height * HOME_MAP.scale });
const overlaps = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.y - b.y) * 2 < a.height + b.height;
const inside = (p: Pt, t: WorldThing): boolean => Math.abs(p.x - t.area.x) <= t.area.width / 2 && Math.abs(p.y - t.area.y) <= t.area.height / 2;

describe('world things (check C8)', () => {
  it('have unique ids, unique part ids, a known tap and a real trail junction', () => {
    const ids = WORLD_THINGS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of WORLD_THINGS) {
      expect(THING_TAPS, t.id).toContain(t.tap);
      expect(Object.hasOwn(TRAIL_NODES, t.node), `${t.id} node`).toBe(true);
      expect(t.parts.length, t.id).toBeGreaterThan(0);
      const parts = t.parts.map((p) => p.id);
      expect(new Set(parts).size, t.id).toBe(parts.length);
    }
  });

  it('stand on painted tiles a child can walk to at launch', () => {
    for (const t of WORLD_THINGS) {
      for (const p of [t.area, TRAIL_NODES[t.node], ...t.parts.map((q) => q.at)]) {
        const cell = tileAt(p);
        expect(inBlock(OPEN_BLOCK, cell.col, cell.row), `${t.id} at ${p.x},${p.y}`).toBe(true);
        const tile = findTile(cell.col, cell.row);
        expect(tile, `${t.id} tile`).toBeDefined();
        expect(existsSync(`public/assets/lantern/${tile!.file}`), tile!.file).toBe(true);
      }
    }
  });

  it('are in view while the guide stands on their junction, without covering it', () => {
    for (const t of WORLD_THINGS) {
      const node = toScreen(TRAIL_NODES[t.node]);
      // Of a whole house only what lights up must be seen: a knock on any part of it answers there (ow-18).
      const lit = t.outline ? t.parts : [];
      // Of a tree with several fruits one is seen whole and the middle of each other: a half seen one is tapped too (ow-24).
      const fruits = t.tap === 'pick' && lit.length > 1;
      const inView = (part: (typeof lit)[number], r: number): string => {
        const at = toScreen(part.at);
        return Math.abs(at.x - node.x) + r >= GAME_WIDTH / 2 - 20 ? 'off the side' : Math.abs(at.y - node.y) + r >= GAME_HEIGHT / 2 - 20 ? 'too high or low' : 'in view';
      };
      for (const part of lit) expect(inView(part, fruits ? 0 : part.r), `${t.id}/${part.id}`).toBe('in view');
      if (fruits) expect(lit.some((part) => inView(part, part.r) === 'in view'), `${t.id}: one seen whole`).toBe(true);
      if (t.outline) {
        expect(insideOutline(TRAIL_NODES[t.node], t.outline), `${t.id} covers its junction`).toBe(false);
        continue;
      }
      const box = areaBox(t);
      // The camera follows the guide, so the junction is about the middle of the screen.
      expect(Math.abs(box.x - node.x) + box.width / 2, `${t.id} across`).toBeLessThan(GAME_WIDTH / 2 - 20);
      expect(Math.abs(box.y - node.y) + box.height / 2, `${t.id} down`).toBeLessThan(GAME_HEIGHT / 2 - 20);
      expect(inside(TRAIL_NODES[t.node], t), `${t.id} covers its junction`).toBe(false);
    }
  });

  it('every part is inside its touch area, big enough for a finger, and a tap on it picks that part', () => {
    for (const t of WORLD_THINGS) {
      const box = areaBox(t);
      expect(box.width, t.id).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(box.height, t.id).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      // Where a thing has an outline of its own, only a tap inside that counts: the box round it is no help to a finger.
      if (t.outline) {
        const [xs, ys] = [t.outline.map((p) => p.x), t.outline.map((p) => p.y)];
        const [width, height] = [xs, ys].map((v) => (Math.max(...v) - Math.min(...v)) * HOME_MAP.scale);
        expect(Math.min(width!, height!), `${t.id}, its own outline`).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      }
      for (const part of t.parts) {
        expect(inside(part.at, t), `${t.id}/${part.id} inside`).toBe(true);
        expect(part.r, `${t.id}/${part.id} r`).toBeGreaterThan(0);
        expect(pickAt(t, part.at, new Set())?.id, `${t.id}/${part.id}`).toBe(part.id);
      }
    }
  });

  it('do not lie over a signpost, a house, a game sign or a critter', () => {
    const others: [string, Box][] = [
      // A signpost stands up from its foot: its touch area is about 200 px around the post above it.
      ...HOME_SPOTS.map((s): [string, Box] => [`sign ${s.id}`, { x: toScreen(s.sign).x, y: toScreen(s.sign).y - 83, width: 200, height: 200 }]),
      ...HOME_HOUSES.map((h): [string, Box] => [`house ${h.id}`, { ...toScreen(h), width: h.width * HOME_MAP.scale, height: h.height * HOME_MAP.scale }]),
      ...HOME_PLAYS.flatMap((play) => [
        ...play.games.map((g): [string, Box] => [`game ${g.activityId}`, { ...toScreen(g.at), width: HOME_GAME_SIGN.touch, height: HOME_GAME_SIGN.touch }]),
        ...play.critters.map((c, i): [string, Box] => [`critter ${play.placeId} ${i}`, { ...toScreen(c), width: HOME_GAME_SIGN.critterTouch, height: HOME_GAME_SIGN.critterTouch }]),
      ]),
    ];
    for (const t of WORLD_THINGS) {
      // A door or a chimney is part of its own house: it sits on that house and the tap still visits it.
      for (const [name, box] of others) if (name !== `house ${t.house}`) expect(overlaps(areaBox(t), box), `${t.id} over ${name}`).toBe(false);
    }
    // Each where it stands now: the Dev Map bakes moved the musical toys. (The footbridge's box here is its area
    // sized at its baked place, not turned; tests/unit/footbridge.test.ts checks its turned area against the others.)
    const drawnBox = (t: WorldThing): Box => {
      const k = bakedScale(t.id) * HOME_MAP.scale;
      return { ...toScreen(bakedAt(t.id, t.area)), width: t.area.width * k, height: t.area.height * k };
    };
    // Two traced things may stand one before the other (a spool before the barn): then no part of one is on the other.
    const clear = (a: WorldThing, b: WorldThing): boolean => !a.parts.some((p) => insideOutline(p.at, b.outline!)) && !b.parts.some((p) => insideOutline(p.at, a.outline!));
    for (const [i, a] of WORLD_THINGS.entries()) {
      for (const b of WORLD_THINGS.slice(i + 1)) if (a.outline && b.outline) expect(clear(a, b), `${a.id} on ${b.id}`).toBe(true);
      else expect(overlaps(drawnBox(a), drawnBox(b)), `${a.id} over ${b.id}`).toBe(false);
    }
  });
});

describe('the farm garden', () => {
  it('is on the farm tile by the meadow trail, and every vegetable is on that tile', () => {
    expect(WORLD_THINGS).toContain(GARDEN);
    expect(GARDEN.tap).toBe('pick');
    for (const part of GARDEN.parts) expect(tileAt(part.at)).toEqual(GARDEN_TILE);
  });

  it('a tap picks the nearest vegetable still in the ground; a picked one is skipped until it grows back', () => {
    const [first, ...rest] = GARDEN.parts;
    expect(pickAt(GARDEN, first!.at, new Set())?.id).toBe(first!.id);
    const next = pickAt(GARDEN, first!.at, new Set([first!.id]));
    expect(next).toBeDefined();
    expect(next!.id).not.toBe(first!.id);
    expect(pickAt(GARDEN, first!.at, new Set(GARDEN.parts.map((p) => p.id)))).toBeUndefined();
    expect(rest.length).toBeGreaterThan(0);
  });

  it('a tap on bare ground far from every vegetable picks nothing', () => {
    const far = { x: GARDEN.area.x + GARDEN.area.width, y: GARDEN.area.y + GARDEN.area.height };
    expect(GARDEN.parts.every((p) => Math.hypot(p.at.x - far.x, p.at.y - far.y) - p.r > PICK_REACH)).toBe(true);
    expect(pickAt(GARDEN, far, new Set())).toBeUndefined();
  });

  it('grows back after a few seconds: long enough to see the hole, short enough to pick again', () => {
    expect(REGROW_MS).toBeGreaterThanOrEqual(3000);
    expect(REGROW_MS).toBeLessThanOrEqual(15000);
  });
});

describe('things that move when tapped', () => {
  const moving = WORLD_THINGS.filter((t) => t.tap !== 'pick');

  it('cover every kind of reaction: snowy firs shake, lanterns swing, a chimney puffs, doors peek', () => {
    for (const tap of THING_TAPS) expect(WORLD_THINGS.some((t) => t.tap === tap), tap).toBe(true);
    expect(WORLD_THINGS.filter((t) => t.tap === 'peek').length).toBeGreaterThanOrEqual(3);
  });

  it('play for a moment, long enough to watch and short enough to tap again', () => {
    for (const tap of THING_TAPS) {
      if (tap === 'pick' || tap === 'note') continue;
      expect(TAP_MS[tap], tap).toBeGreaterThanOrEqual(800);
      expect(TAP_MS[tap], tap).toBeLessThanOrEqual(3000);
    }
  });

  it('a busy part is skipped until its reaction is over', () => {
    for (const t of moving) {
      for (const part of t.parts) expect(pickAt(t, part.at, new Set([part.id]))?.id, `${t.id}/${part.id}`).not.toBe(part.id);
    }
  });

  it('cut their moving picture from painted launch tiles, around the part', () => {
    for (const t of moving) {
      for (const part of t.parts) {
        // A chimney puffs, the well splashes, the guide spins and a house that is knocked on lights a window, as does the lighthouse's lamp; the musical toys, the bell and the sled are pictures of their own, not cut from the painting.
        if (t.tap === 'puff' || t.tap === 'spin' || t.tap === 'note' || t.tap === 'dusk' || t.tap === 'ride' || t.tap === 'splash' || t.tap === 'knock' || t.tap === 'beam') continue;
        const cut = part.cut;
        expect(cut, `${t.id}/${part.id} cut`).toBeDefined();
        expect(Math.abs(part.at.x - cut!.x) * 2, `${t.id}/${part.id} across`).toBeLessThanOrEqual(cut!.width);
        expect(Math.abs(part.at.y - cut!.y) * 2, `${t.id}/${part.id} down`).toBeLessThanOrEqual(cut!.height);
        for (const corner of [
          { x: cut!.x - cut!.width / 2, y: cut!.y - cut!.height / 2 },
          { x: cut!.x + cut!.width / 2 - 1, y: cut!.y + cut!.height / 2 - 1 },
        ]) {
          const cell = tileAt(corner);
          expect(inBlock(OPEN_BLOCK, cell.col, cell.row) && findTile(cell.col, cell.row), `${t.id}/${part.id} corner`).toBeTruthy();
        }
      }
    }
  });

  it('doors and the chimney belong to a house on the map, and stand on it', () => {
    for (const t of WORLD_THINGS.filter((w) => w.house)) {
      const house = HOME_HOUSES.find((h) => h.id === t.house);
      expect(house, `${t.id} house`).toBeDefined();
      expect(HOME_SPOTS.some((s) => s.id === t.house), `${t.id} spot`).toBe(true);
      for (const part of t.parts) expect(Math.abs(part.at.x - house!.x) * 2 <= house!.width && Math.abs(part.at.y - house!.y) * 2 <= house!.height, `${t.id}/${part.id} on house`).toBe(true);
    }
    for (const t of WORLD_THINGS.filter((w) => w.tap === 'peek' && !w.painted)) expect(t.house, t.id).toBeDefined();
  });

  it('the sled starts at its crest on the village tile and rides downhill on painted launch tiles (PANT-2047)', () => {
    expect(WORLD_THINGS).toContain(SLED);
    expect(SLED.tap).toBe('ride');
    expect(SLED_RIDE.length).toBeGreaterThanOrEqual(3);
    expect(SLED_RIDE[0]).toEqual(SLED.parts[0]!.at);
    for (const p of SLED_RIDE) {
      const cell = tileAt(p);
      expect(inBlock(OPEN_BLOCK, cell.col, cell.row) && findTile(cell.col, cell.row), `sled ride at ${p.x},${p.y}`).toBeTruthy();
    }
    // Downhill: each waypoint moves further down-right along the snowy slope.
    for (let i = 1; i < SLED_RIDE.length; i++) {
      expect(SLED_RIDE[i]!.x).toBeGreaterThan(SLED_RIDE[i - 1]!.x);
      expect(SLED_RIDE[i]!.y).toBeGreaterThan(SLED_RIDE[i - 1]!.y);
    }
  });
});

describe('musical toys and the twilight bell (PANT-2651)', () => {
  it('the footbridge planks rise west to east, and off the bridge there is no plank', () => {
    const planks = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-'));
    expect(planks.map((p) => p.note)).toEqual([0, 1, 2, 3, 4, 5]);
    for (let i = 1; i < planks.length; i++) expect(planks[i]!.at.x).toBeGreaterThan(planks[i - 1]!.at.x);
    expect(CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('icicle-')).map((p) => p.note)).toEqual([5, 6, 7, 6]);
    // The walk over it, on its real trail with the baked pose: tests/unit/footbridge.test.ts.
    expect(plankAt({ x: CHIME_BRIDGE.area.x, y: CHIME_BRIDGE.area.y - 200 })).toBeUndefined();
  });

  it('the xylophone has 8 logs C5 to E6 left to right, and the acorn run falls home to the lowest', () => {
    const logs = ACORN_XYLOPHONE.parts.filter((p) => p.note !== undefined);
    expect(logs.map((p) => p.note)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(ACORN_XYLOPHONE.parts.some((p) => p.id === 'basket' && p.note === undefined)).toBe(true);
    expect(ACORN_RUN[0]).toBe(7);
    expect(ACORN_RUN[ACORN_RUN.length - 1]).toBe(0);
    expect(MAX_ACORNS).toEqual({ rich: 3, lite: 1 });
  });

  it('every musical part has a scale degree on the 8-note scale and a surface sound', () => {
    for (const t of WORLD_THINGS.filter((w) => w.tap === 'note')) {
      for (const part of t.parts) {
        if (part.note === undefined) continue;
        expect(part.note, `${t.id}/${part.id}`).toBeGreaterThanOrEqual(0);
        expect(part.note, `${t.id}/${part.id}`).toBeLessThanOrEqual(7);
        expect(part.foley?.length, `${t.id}/${part.id} foley`).toBeGreaterThan(0);
      }
    }
  });

  it('the bell stands on the plaza ring by its junction', () => {
    expect(DIAL_BELL.tap).toBe('dusk');
    expect(DIAL_BELL.node).toBe('plazaNE');
    expect(Math.hypot(DIAL_BELL.area.x - TRAIL_NODES.plazaNE.x, DIAL_BELL.area.y - TRAIL_NODES.plazaNE.y)).toBeLessThan(120);
  });
});
