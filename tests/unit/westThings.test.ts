import { describe, expect, it } from 'vitest';
import { AMBIENT_CREATURES } from '../../src/core/lantern/ambientCreatures';
import { toSegment } from '../../src/core/lantern/devMapOps';
import { HOME_DOORS, HOME_GAME_SIGN, HOME_MAP, HOME_START, toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { insideOutline, PAINTED_BLOCKERS } from '../../src/core/lantern/paintedGround';
import { inBlock, OPEN_BLOCK } from '../../src/core/lantern/tileBlocks';
import { tileAt, WORLD_BOUNDS } from '../../src/core/lantern/worldMap';
import { GARDEN, MILL_WHEEL, PICK_REACH, WORLD_THINGS, type WorldThing } from '../../src/core/lantern/worldThings';
import { GAME_HEIGHT, GAME_WIDTH, HUD, KID_HUD_TARGET, PATH_LANTERN } from '../../src/core/layout';
import { Tones } from '../../src/core/sound';
import { overlaps, tappables, type Box } from './homeMapBoxes';

/*
 * More to touch in the west (ow-12, .pHive/epics/open-world/docs/west-design.md, sections 3 and 13: H3, H4, H8).
 * worldThings.test.ts and mapCrowd.test.ts hold the new things to the rules every thing keeps: a finger's size, an open
 * tile, in view from the junction, clear of signs, trails and each other. What needs a browser: tests/e2e/west-things.spec.ts.
 *
 * The contract these tests are written to:
 *
 *   src/core/lantern/worldThings.ts
 *     WorldThing.leaves?: 'soil' | 'grass' | 'basket'   what a `pick` leaves behind: the garden's soil; the grass beside
 *                                                       an apple; the basket itself, with its fruit out of it
 *     the apples and baskets: things in WORLD_THINGS with tap 'pick', in as many things as their touch areas ask for.
 *                             A basket's part is its fruit
 *     ThingTap 'turn' (THING_TAPS, TAP_MS)              the spokes go round inside the rim; the rim and hub stay
 *     MILL_WHEEL: WorldThing                            id 'mill-wheel', one part; `cut` is the box of the oval inside the rim
 *   src/core/lantern/homeMap.ts   a junction in the orchard west of the table: from today's the apples there are off the screen
 *   src/core/sound.ts             Tones.turn, the sound of water
 *   src/core/lantern/ambientCreatures.ts   one row in the orchard
 *   src/scenes/lantern/HomeScene.ts
 *     data-thing-moved            as for a swing: "<thing>/<part>:<degrees>deg,<px>px,<n>lines", when the thing is at rest again
 *                                 or gone. New for `pick`, `turn` (degrees turned in all; lines: the splashes) and a tapped
 *                                 animal ("ambient-<id>/<art>:...")
 *     with `motionStill`          0 degrees and at most 3 px for all of them; a splash stays below the wheel's hub
 *     the mill answers between the top bar's buttons too: from the bridge its upper half shows there
 */

const s = HOME_MAP.scale;
const inWest = (p: Pt): boolean => tileAt(p).col === -2;
const picks = (leaves: WorldThing['leaves']): WorldThing[] => WORLD_THINGS.filter((t) => t.tap === 'pick' && t.leaves === leaves && t.area.x < 4128); // the lemons of the islands are in openIslands.test.ts
const box = (t: WorldThing): Box => ({ ...toScreen(t.area), width: t.area.width * s, height: t.area.height * s });
const far = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Measured on the painting (research.yaml), as world points. */
const APPLES: Pt[] = [
  { x: -2497, y: 1018 }, { x: -2566, y: 1078 }, { x: -2164, y: 2003 }, { x: -2652, y: 2006 },
  { x: -2574, y: 2104 }, { x: -2619, y: 2151 }, { x: -2448, y: 2154 }, { x: -2657, y: 1833 },
];
const BASKETS: (Pt & { r: number })[] = [{ x: -2439, y: 2214, r: 34 }, { x: -2264, y: 2191, r: 30 }, { x: -2424, y: 2285, r: 30 }];
const WHEEL: Pt = { x: -1725.5, y: 792.5 };

const mill = (): WorldThing => {
  expect(MILL_WHEEL, 'MILL_WHEEL').toBeDefined();
  return MILL_WHEEL;
};
const animal = () => {
  const here = AMBIENT_CREATURES.filter((c) => inWest(c.at));
  expect(here.map((c) => c.id), 'animals in the west').toHaveLength(1);
  return here[0]!;
};
const fruits = (): WorldThing[] => {
  const all = [...picks('grass'), ...picks('basket')];
  expect(all, 'things that leave grass or a basket').not.toEqual([]);
  return all;
};
/** The new things: at least one apple thing, the three baskets and the mill. */
const added = (): WorldThing[] => {
  const all = [...fruits(), mill()];
  expect(all.length).toBeGreaterThanOrEqual(4);
  return all;
};

/** Where a point is on the screen while the guide stands at this junction; the camera shows nothing past the open land. */
function seenFrom(node: TrailNode, p: Pt): Pt {
  const [at, world, on] = [toScreen(TRAIL_NODES[node]), { ...toScreen(WORLD_BOUNDS), width: WORLD_BOUNDS.width * s, height: WORLD_BOUNDS.height * s }, toScreen(p)];
  const cam = (mid: number, view: number, from: number, size: number): number => Math.min(Math.max(mid - view / 2, from), from + size - view);
  return { x: on.x - cam(at.x, GAME_WIDTH, world.x, world.width), y: on.y - cam(at.y, GAME_HEIGHT, world.y, world.height) };
}
const TOP_BAR = 118;
const underLantern = (p: Pt): boolean => Math.abs(p.x - PATH_LANTERN.x) < PATH_LANTERN.width / 2 && Math.abs(p.y - PATH_LANTERN.y) < PATH_LANTERN.height / 2;

describe('apples and baskets (AC1)', () => {
  it('the eight fallen apples and the fruit of three baskets, each where it is painted', () => {
    const apples = picks('grass').flatMap((t) => t.parts);
    expect(apples).toHaveLength(APPLES.length);
    for (const at of APPLES) expect(apples.filter((p) => far(p.at, at) <= 12), `the apple at ${at.x},${at.y}`).toHaveLength(1);
    const fruit = picks('basket').flatMap((t) => t.parts);
    expect(fruit).toHaveLength(BASKETS.length);
    for (const b of BASKETS) expect(fruit.filter((p) => far(p.at, b) <= b.r), `the basket at ${b.x},${b.y}`).toHaveLength(1);
  });

  it('only the garden leaves soil, and every thing that is picked says what it leaves', () => {
    expect(picks('soil')).toEqual([GARDEN]);
    expect(picks(undefined)).toEqual([]);
  });

  it('each is on the screen from its junction, under the top bar and clear of the path\'s lantern', () => {
    for (const t of fruits()) {
      for (const part of t.parts) {
        const at = seenFrom(t.node, part.at);
        const name = `${t.id}/${part.id} at ${Math.round(at.x)},${Math.round(at.y)}`;
        expect(at.x > 40 && at.x < GAME_WIDTH - 40 && at.y > TOP_BAR + 12 && at.y < GAME_HEIGHT - 20 && !underLantern(at), name).toBe(true);
      }
    }
  });

  it('a touch area is no bigger than its fruit can be reached from: grass round it is still ground to walk on', () => {
    for (const t of fruits()) {
      const n = 20;
      let dead = 0;
      for (let i = 0; i <= n; i++) {
        for (let j = 0; j <= n; j++) {
          const p = { x: t.area.x + (i / n - 0.5) * t.area.width, y: t.area.y + (j / n - 0.5) * t.area.height };
          if (t.parts.every((part) => far(part.at, p) - part.r > PICK_REACH)) dead++;
        }
      }
      expect(dead / (n + 1) ** 2, t.id).toBeLessThanOrEqual(0.15);
    }
  });
});

describe('the mill wheel (AC2)', () => {
  it('answers with a turn, at the oval inside the rim', () => {
    const wheel = mill();
    expect(WORLD_THINGS).toContain(wheel);
    expect([wheel.id, wheel.tap, wheel.parts.length]).toEqual(['mill-wheel', 'turn', 1]);
    expect(far(wheel.parts[0]!.at, WHEEL)).toBeLessThanOrEqual(12);
    const cut = wheel.parts[0]!.cut!;
    expect(cut, 'the box of the oval').toBeDefined();
    expect(far(cut, WHEEL)).toBeLessThanOrEqual(12);
  });

  it('takes no tap meant for the bridge or the ground: its area is all mill and river', () => {
    const { area } = mill();
    const wet = PAINTED_BLOCKERS.filter((b) => b.id === 'mill' || b.id === 'mill-river');
    expect(wet).toHaveLength(2);
    const dry: string[] = [];
    for (let i = 0; i <= 12; i++) {
      for (let j = 0; j <= 12; j++) {
        const p = { x: area.x + (i / 12 - 0.5) * area.width, y: area.y + (j / 12 - 0.5) * area.height };
        if (!wet.some((b) => insideOutline(p, b.outline))) dry.push(`${Math.round(p.x)},${Math.round(p.y)}`);
      }
    }
    expect(dry).toEqual([]);
  });

  it('its middle shows from its junction, and not behind a button of the top bar', () => {
    const at = seenFrom(mill().node, mill().parts[0]!.at);
    expect(at.x > 40 && at.x < GAME_WIDTH - 40 && at.y > 60 && at.y < GAME_HEIGHT - 20, `at ${Math.round(at.x)},${Math.round(at.y)}`).toBe(true);
    for (const id of ['book', 'map', 'breathe', 'grownUp', 'mute'] as const) {
      expect(Math.max(Math.abs(at.x - HUD[id].x), Math.abs(at.y - HUD[id].y)), id).toBeGreaterThan(KID_HUD_TARGET / 2);
    }
  });

  it('sounds like water: soft, longer than a tap\'s blip, and no other thing\'s sound', () => {
    const water = Tones.turn;
    expect(water, 'Tones.turn').toBeDefined();
    expect(water.reduce((ms, t) => ms + t.ms, 0)).toBeGreaterThanOrEqual(400);
    for (const [name, tones] of Object.entries(Tones)) if (name !== 'turn') expect(tones, name).not.toEqual(water);
  });
});

describe('the animal in the orchard (AC3)', () => {
  it('is one, on open grass of the orchard: off the trees, tables and water', () => {
    const c = animal();
    expect([1, 2]).toContain(tileAt(c.at).row);
    const half = c.size / s / 2;
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const p = { x: c.at.x + dx * half, y: c.at.y + dy * half };
      expect(PAINTED_BLOCKERS.filter((b) => insideOutline(p, b.outline)).map((b) => b.id), `${dx},${dy}`).toEqual([]);
    }
  });

  it('is clear of the trails, and its touch area of every other', () => {
    const c = animal();
    for (const [a, b] of TRAIL_EDGES) expect(toSegment(c.at, TRAIL_NODES[a], TRAIL_NODES[b]).d, `${a}-${b}`).toBeGreaterThanOrEqual(c.size / s / 2 + 14);
    const mine = tappables().find(([name]) => name === `ambient ${c.id}`)![1];
    const S = HOME_GAME_SIGN.touch;
    const doors = HOME_DOORS.flatMap((d): [string, Box][] => [
      [`sign of ${d.activityId}`, { ...toScreen(d.at), width: S, height: S }],
      [`thing of ${d.activityId}`, { ...toScreen(d.thing), width: d.thing.width * s, height: d.thing.height * s }],
    ]);
    for (const [name, b] of [...tappables(), ...doors]) if (name !== `ambient ${c.id}`) expect(overlaps(mine, b), name).toBe(false);
  });
});

describe('the new touch areas (AC1, AC2)', () => {
  it('lie on open tiles, by a junction that can be walked to, over no trail and no easel, table or desk', () => {
    for (const t of added()) {
      const { x, y, width: w, height: h } = t.area;
      for (const p of [{ x: x - w / 2, y: y - h / 2 }, { x: x + w / 2 - 1, y: y + h / 2 - 1 }]) {
        expect(inWest(p) && inBlock(OPEN_BLOCK, tileAt(p).col, tileAt(p).row), `${t.id} at ${p.x},${p.y}`).toBe(true);
      }
      expect(trailBetween(HOME_START, t.node).at(-1), t.id).toBe(t.node);
      for (const [a, b] of TRAIL_EDGES) {
        const [from, to] = [TRAIL_NODES[a], TRAIL_NODES[b]];
        const over = Array.from({ length: 41 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / 40, y: from.y + ((to.y - from.y) * i) / 40 })).some((p) => Math.abs(p.x - x) < w / 2 && Math.abs(p.y - y) < h / 2);
        expect(over, `${t.id} over ${a}-${b}`).toBe(false);
      }
      for (const d of HOME_DOORS) {
        const S = HOME_GAME_SIGN.touch;
        expect(overlaps(box(t), { ...toScreen(d.at), width: S, height: S }), `${t.id} over the sign of ${d.activityId}`).toBe(false);
        expect(overlaps(box(t), { ...toScreen(d.thing), width: d.thing.width * s, height: d.thing.height * s }), `${t.id} over the thing of ${d.activityId}`).toBe(false);
      }
    }
  });
});
