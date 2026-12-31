/**
 * What a signpost on the home map stands for: its rooms, their games and stars, its label and its name.
 * A sign may lead to a part of a place only (`zoneIds` in homeMap.ts), so its card, its words on the map and
 * its pin on the picture map speak for those rooms and not for the whole place (ow-02).
 */

import { findPlace, placeCaption } from '../places';
import { allActivities, findWorld, zonesOf, type ActivitySpot, type WorldDef, type ZoneDef } from '../worlds';
import { HOME_DOORS, spotFor, type HomeDoor, type HomeSpot } from './homeMap';

/** The rooms behind a sign, in walking order (none for the Dress-up House, which is not a learning place). */
export function signRooms(spot: HomeSpot): ZoneDef[] {
  const world = spot.placeId ? findWorld(spot.placeId) : undefined;
  return world ? zonesOf(world).filter((z) => spot.zoneIds?.includes(z.id)) : [];
}

/** Every game behind a sign. */
export function signActivities(spot: HomeSpot): ActivitySpot[] {
  return signRooms(spot).flatMap((z) => z.activities);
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
 * How many stars a child has earned behind a sign. A star from a game that is no longer in the place counts at
 * the place's first sign, so none that was earned goes missing; never more than there are games.
 */
export function signStars(spot: HomeSpot, stars: StarBook): number {
  const { placeId } = spot;
  const world = placeId ? findWorld(placeId) : undefined;
  if (!placeId || !world) return 0;
  const won = (list: readonly ActivitySpot[]): number => list.filter((a) => stars.isDone(placeId, a.id)).length;
  const games = signActivities(spot);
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

/** The sign one game is behind: today's path and the sticker book show it. */
export function spotForActivity(worldId: string, activityId: string): HomeSpot | undefined {
  const world = findWorld(worldId);
  const zone = world ? zonesOf(world).find((z) => z.activities.some((a) => a.id === activityId)) : undefined;
  return spotFor(worldId, zone?.id);
}
