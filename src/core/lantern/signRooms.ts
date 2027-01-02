/**
 * What a signpost on the home map stands for: its rooms, their games and stars, its label and its name.
 * A sign may lead to a part of a place only (`zoneIds` in homeMap.ts), so its card, its words on the map and
 * its pin on the picture map speak for those rooms and not for the whole place (ow-02).
 */

import { findPlace, placeCaption } from '../places';
import { allActivities, findWorld, zonesOf, type ActivitySpot, type WorldDef, type ZoneDef } from '../worlds';
import { doorSpot, HOME_DOORS, livesAtDoor, spotFor, type HomeDoor, type HomeSpot, type Visitor } from './homeMap';

/** The child a sign is for: one who walks on the home map. */
const WALKER: Visitor = { painted: true, locked: false };

/**
 * The open-air sign a room has moved to (ow-18): every game of the room lives at a door for this child, so there is
 * nothing in it to open. Picture Pond is one: its six games are at Word Beach. Such a room is behind no sign, no
 * archway leads to it and no card shows it. For a child who finds games in the room, nothing.
 */
export function movedOut(worldId: string, zone: ZoneDef, who: Visitor): HomeSpot | undefined {
  const doors = zone.activities.map((a) => livesAtDoor(worldId, a.id, who));
  return doors[0] && doors.every((d) => d) ? doorSpot(doors[0]) : undefined;
}

/**
 * The rooms behind a sign, in walking order (none for the Dress-up House, which is not a learning place), without
 * those that have moved out to the map for this child (`movedOut`).
 */
export function signRooms(spot: HomeSpot, who: Visitor = WALKER): ZoneDef[] {
  const { placeId } = spot;
  const world = placeId ? findWorld(placeId) : undefined;
  return placeId && world ? zonesOf(world).filter((z) => spot.zoneIds?.includes(z.id) && !movedOut(placeId, z, who)) : [];
}

/**
 * The games a child finds in one room: all of the room's but those that live at a door on the map
 * (`livesAtDoor` in homeMap.ts, the one rule; ow-14).
 */
export function roomGames(worldId: string, zone: ZoneDef, who: Visitor): ActivitySpot[] {
  return zone.activities.filter((a) => !livesAtDoor(worldId, a.id, who));
}

/** The games a child finds in a place, room by room: its "all done" counts these. */
export function placeGames(world: WorldDef, who: Visitor): ActivitySpot[] {
  return zonesOf(world).flatMap((z) => roomGames(world.id, z, who));
}

/** Every game behind a sign, in its rooms. */
export function signActivities(spot: HomeSpot, who: Visitor): ActivitySpot[] {
  const { placeId } = spot;
  return placeId ? signRooms(spot, who).flatMap((z) => roomGames(placeId, z, who)) : [];
}

/** The games that stand beside an open-air sign, in the sign's order, each with the place it belongs to (none for any other sign). */
export function signDoors(spot: HomeSpot): { door: HomeDoor; world: WorldDef; game: ActivitySpot }[] {
  return (spot.doors ?? []).flatMap((key) => {
    const door = HOME_DOORS.find((d) => `${d.placeId}/${d.activityId}` === key);
    const world = door && findWorld(door.placeId);
    const game = world && allActivities(world).find((a) => a.id === door.activityId);
    return door && world && game ? [{ door, world, game }] : [];
  });
}

/** What this module asks of a child's saved progress (src/core/progress.ts). */
export interface StarBook {
  isDone(worldId: string, activityId: string): boolean;
  starsIn(worldId: string): number;
}

/**
 * How many stars a child has earned at a sign: in the games of its rooms, or in the games that stand beside an
 * open-air sign. A star from a game that is no longer in the place counts at the place's first sign, so none
 * that was earned goes missing; never more than there are games. A star is counted at one sign only.
 */
export function signStars(spot: HomeSpot, stars: StarBook, who: Visitor): number {
  if (spot.doors) return signDoors(spot).filter(({ door, game }) => livesAtDoor(door.placeId, game.id, who) && stars.isDone(door.placeId, game.id)).length;
  const { placeId } = spot;
  const world = placeId ? findWorld(placeId) : undefined;
  if (!placeId || !world) return 0;
  const won = (list: readonly ActivitySpot[]): number => list.filter((a) => stars.isDone(placeId, a.id)).length;
  const games = signActivities(spot, who);
  const old = spot === spotFor(placeId) ? stars.starsIn(placeId) - won(allActivities(world)) : 0;
  return Math.min(won(games) + old, games.length);
}

/** What is learned behind a sign, in a few big words (grown-ups). */
export function signSkill(spot: HomeSpot): string {
  return spot.skill ?? (spot.placeId ? findPlace(spot.placeId)?.skill : undefined) ?? '';
}

/** A sign's name on the picture map: its own, or its place's. */
export function signCaption(spot: HomeSpot): string {
  return spot.name ?? placeCaption(spot.placeId ?? spot.id);
}

/** The sign one game is at: the open-air sign its door stands by, or the sign of its room. Today's path and the sticker book show it. */
export function spotForActivity(worldId: string, activityId: string, who: Visitor): HomeSpot | undefined {
  const door = livesAtDoor(worldId, activityId, who);
  if (door) return doorSpot(door);
  const world = findWorld(worldId);
  const zone = world ? zonesOf(world).find((z) => z.activities.some((a) => a.id === activityId)) : undefined;
  return spotFor(worldId, zone?.id);
}
