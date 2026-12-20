/**
 * What a child can tap on the home map, as boxes on screen (design px over the scaled map), for the tests
 * that keep new things clear of the old ones: the same boxes the treasure and world-thing tests measure.
 */
import { AMBIENT_CREATURES } from '../../src/core/lantern/ambientCreatures';
import { COCOA_KETTLE, SLED_TOYS } from '../../src/core/lantern/cocoa';
import { DEFAULT_VILLAGE_TREES } from '../../src/core/lantern/devMapEditor';
import { friendsAtHome } from '../../src/core/lantern/friends';
import { HOME_GAME_SIGN, HOME_HOUSES, HOME_MAP, HOME_PLAYS, HOME_SPOTS, SPOT_CRITTERS, toScreen, type Pt } from '../../src/core/lantern/homeMap';
import { MAP_TOYS, toyTouch } from '../../src/core/lantern/toyland';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { TREASURE_TOUCH, WORLD_TREASURES } from '../../src/core/lantern/worldTreasures';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const s = HOME_MAP.scale;
export const overlaps = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.y - b.y) * 2 < a.height + b.height;
export const critterBox = (at: Pt): Box => ({ ...toScreen(at), width: HOME_GAME_SIGN.critterTouch, height: HOME_GAME_SIGN.critterTouch });
export const toyBox = (t: (typeof MAP_TOYS)[number]): Box => ({ ...toScreen(t.hit), ...toyTouch(t) });

/** Every tappable thing on the map but the new critters and toys, named. */
export function tappables(): [string, Box][] {
  return [
    ...HOME_SPOTS.map((sp): [string, Box] => [`sign ${sp.id}`, { x: toScreen(sp.sign).x, y: toScreen(sp.sign).y - 83, width: 200, height: 200 }]),
    ...HOME_HOUSES.map((h): [string, Box] => [`house ${h.id}`, { ...toScreen(h), width: h.width * s, height: h.height * s }]),
    ...HOME_PLAYS.flatMap((play) => play.games.map((g): [string, Box] => [`game ${g.activityId}`, { ...toScreen(g.at), width: HOME_GAME_SIGN.touch, height: HOME_GAME_SIGN.touch }])),
    ...HOME_PLAYS.flatMap((play) => play.critters.map((c, i): [string, Box] => [`critter ${play.placeId} ${i}`, critterBox(c)])),
    ...WORLD_THINGS.map((w): [string, Box] => [`thing ${w.id}`, { ...toScreen(w.area), width: w.area.width * s, height: w.area.height * s }]),
    ...WORLD_TREASURES.map((t): [string, Box] => [`treasure ${t.id}`, { ...toScreen(t.at), width: TREASURE_TOUCH, height: TREASURE_TOUCH }]),
    ...AMBIENT_CREATURES.map((c): [string, Box] => [`ambient ${c.id}`, { ...toScreen(c.at), width: Math.max(76, c.size + 14), height: Math.max(76, c.size + 14) }]),
    ...[COCOA_KETTLE, ...SLED_TOYS].map((t): [string, Box] => [`sled toy ${t.id}`, { ...toScreen(t.at), width: t.size * s, height: t.size * s }]),
    // A friend stands on its foot point: about a guide's size above it.
    ...friendsAtHome().map((f): [string, Box] => [`friend ${f.id}`, { x: toScreen(f.at).x, y: toScreen(f.at).y - 70, width: 110, height: 150 }]),
  ];
}

export const spotCritterBoxes = (): [string, Box][] => SPOT_CRITTERS.map((c): [string, Box] => [`critter ${c.id}`, critterBox(c.at)]);
export const toyBoxes = (): [string, Box][] => MAP_TOYS.map((t): [string, Box] => [`toy ${t.id}`, toyBox(t)]);

/** The village trees drawn over the map (their picture, a little narrower than its box), with the foot's y on screen. */
export function treeBoxes(): (Box & { id: string; foot: number })[] {
  return DEFAULT_VILLAGE_TREES.map((t) => {
    const foot = toScreen(t);
    const w = t.h * (t.kind === 'spruce' ? 200 / 320 : 197 / 250) * 0.8;
    return { id: t.id, foot: foot.y, x: foot.x, y: foot.y - t.h * 0.46, width: w, height: t.h };
  });
}
