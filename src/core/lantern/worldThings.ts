/**
 * Things in the Lantern home world that answer a tap (playtest check C8).
 *
 * Founder, 2026-12-05: "the entire common environment has to be interactive,
 * fun". Every interactive thing painted on the map is listed here with its tap
 * reaction, and `tests/unit/worldThings.test.ts` checks the list: each thing
 * stands on a tile a child can walk to, is in view from its trail junction,
 * and has touch areas big enough for a small finger. A browser test taps each one.
 *
 * Pure data and maths (no Phaser). Points are in the painting's own pixels,
 * like `homeMap.ts`.
 */

import { type Pt, type TrailNode } from './homeMap';

/** What a tap does. `pick`: the part pops out of the ground and grows back a little later. */
export type ThingTap = 'pick';

/** One tappable part of a thing (a vegetable in the garden). */
export interface ThingPart {
  id: string;
  /** Middle of the part in the painting. */
  at: Pt;
  /** Radius of the part in the painting: how much of the painting pops out with it, and of the soil left behind. */
  r: number;
}

export interface WorldThing {
  id: string;
  tap: ThingTap;
  /** The trail junction the guide stands on to see the thing. */
  node: TrailNode;
  /** The touch area in the painting (centre and size). A tap anywhere in it reaches the nearest part. */
  area: Pt & { width: number; height: number };
  parts: readonly ThingPart[];
}

/** The world tile the farm garden is painted on: one east and one south of the village. */
export const GARDEN_TILE = { col: 1, row: 1 } as const;

/** A point on the farm tile (its own pixels) as a world point. */
const farm = (x: number, y: number): Pt => ({ x: 1376 * GARDEN_TILE.col + x, y: 768 * GARDEN_TILE.row + y });

/**
 * The farm garden by the meadow trail: two raised beds. The front bed has round
 * vegetables and carrots in rows, the back bed heads of lettuce. Each part sits
 * on a vegetable in the painting.
 */
export const GARDEN: WorldThing = {
  id: 'garden',
  tap: 'pick',
  node: 'farm',
  area: { ...farm(855, 245), width: 300, height: 220 },
  parts: [
    { id: 'tomato', at: farm(782, 288), r: 15 },
    { id: 'beet', at: farm(818, 257), r: 16 },
    { id: 'turnip', at: farm(806, 301), r: 15 },
    { id: 'onion', at: farm(828, 287), r: 12 },
    { id: 'carrot', at: farm(845, 273), r: 13 },
    { id: 'cabbage', at: farm(850, 299), r: 14 },
    { id: 'squash', at: farm(834, 316), r: 14 },
    { id: 'pepper', at: farm(871, 282), r: 14 },
    { id: 'sprout', at: farm(899, 293), r: 14 },
    { id: 'kohlrabi', at: farm(879, 314), r: 14 },
    { id: 'pumpkin', at: farm(865, 330), r: 14 },
    { id: 'lettuce-1', at: farm(905, 205), r: 17 },
    { id: 'lettuce-2', at: farm(931, 188), r: 17 },
    { id: 'lettuce-3', at: farm(937, 245), r: 18 },
    { id: 'lettuce-4', at: farm(961, 218), r: 17 },
    { id: 'lettuce-5', at: farm(986, 210), r: 16 },
  ],
};

/** Every interactive thing on the home map. */
export const WORLD_THINGS: readonly WorldThing[] = [GARDEN];

/** How long a picked part takes to grow back (ms). */
export const REGROW_MS = 6000;

/** How far from a tap (painting px) a part can still be reached: a finger is wider than a radish. */
export const PICK_REACH = 40;

/**
 * The part a tap at `p` picks: the nearest one not already picked, if it is
 * within reach of the tap (a part growing back is skipped, so tapping on picks
 * its neighbours). Undefined for a tap on bare ground.
 */
export function pickAt(thing: WorldThing, p: Pt, picked: ReadonlySet<string>): ThingPart | undefined {
  let best: ThingPart | undefined;
  let bestFar = Infinity;
  for (const part of thing.parts) {
    if (picked.has(part.id)) continue;
    const far = Math.hypot(part.at.x - p.x, part.at.y - p.y) - part.r;
    if (far < bestFar) {
      best = part;
      bestFar = far;
    }
  }
  return bestFar <= PICK_REACH ? best : undefined;
}
