import { lockAllowsZone, type AreaLock } from './areaLock';
import { doorSpot, findDoor, findSpot, spotFor } from './lantern/homeMap';
import { archPictureOf, paintedPlace, type ArchBox, type Hotspot, type WaySpot } from './lantern/places';
import { movedOut } from './lantern/signRooms';
import { findPlace } from './places';
import { findWorld, SceneKey, zonesOf } from './worlds';

/**
 * In the hub, `at` is the place whose door Nubbin stands in front of (none on a fresh launch), and
 * `from` the zone of that world the child walked out of (its building exit moment, PANT-2666).
 * In a world, `open` is an activity the world opens as soon as it shows (the hub's cloud button), and
 * `studio` a studio it opens the same way (src/core/lantern/studioList.ts: the map's card, the grown-ups' Jump list).
 */
export type Place =
  | { scene: typeof SceneKey.Hub; at?: string; from?: string; openActivity?: { worldId: string; activityId: string } }
  | { scene: typeof SceneKey.World; worldId: string; zone: number; open?: string; studio?: string };

/**
 * Where the way out on one side of a room leads: the room next to it, or outside, to the map (`sign`: the
 * sign on the home map the guide comes out at; none in the classic look, which has doors instead).
 */
export type Archway = { to: 'room'; zone: number } | { to: 'map'; sign?: string };

/**
 * Where the archway (or door) on `side` of room `zone` leads, or null when there is no way through. The one
 * place this is decided (ow-02):
 * - two rooms behind the same sign are joined: the archway leads to the next room;
 * - when the next room has a sign of its own the row is cut there: the archway leads outside, to the sign of
 *   the room the child is in. The first room's door leads outside too, and so does the archway to a room whose
 *   games all stand on the map (`movedOut`, ow-18);
 * - a child a grown-up has locked to a place has no map, so for them every archway leads to the next room,
 *   cut or not, as far as the lock lets them go, and none leads outside.
 *
 * `signs` is false in the classic look: its rooms are all joined.
 */
export function archway(worldId: string, zone: number, side: 'back' | 'next', lock: AreaLock | null, signs = true): Archway | null {
  const world = findWorld(worldId);
  const zones = world ? zonesOf(world) : [];
  const here = zones[zone];
  if (!here) return null;
  const to = side === 'next' ? zone + 1 : zone - 1;
  const next = zones[to];
  if (lock) return next && lockAllowsZone(lock, worldId, next.id) ? { to: 'room', zone: to } : null;
  const sign = signs ? spotFor(worldId, here.id) : undefined;
  const shut = next && movedOut(worldId, next, { painted: signs, locked: false });
  if (next && !shut && (!signs || spotFor(worldId, next.id) === sign)) return { to: 'room', zone: to };
  if (!next && side === 'next') return null;
  return { to: 'map', ...(sign ? { sign: sign.id } : {}) };
}

/** The picture of a room in the arch that leads to it, as drawn (design px). */
export interface ArchPicture extends ArchBox {
  /** The id of the painted place it shows. */
  of: string;
  texture: string;
  /** Under public/assets/lantern/. */
  file: string;
  /** Where on that sheet it is: left, top, width, height. */
  cell: readonly number[];
}

/** One way out of a painted room. */
export interface RoomWay {
  /** Outside, to a room, or 'shut': a painted opening with nowhere to go for a child who is locked in; it only answers the tap. */
  to: Archway | { to: 'shut' };
  /** Which of the room's ways it is. */
  way: WaySpot;
  /** What a tap reaches, and where the guide stands for it. */
  at: Hotspot;
  /** The one way that is shown as the way outside. */
  marked?: true;
  /** On every way to another room, and on no other. */
  picture?: ArchPicture;
  /** What is seen through a way outside that does not look like one. */
  view?: ArchBox & { texture: string; file: string };
}

/**
 * Every way out of a painted room (ow-06). One rule, in every room: the painted opening that looks most like a door
 * leads outside, to the map; a room next door is behind an arch with a picture of that room in it. `archway` says
 * which rooms are joined, this says which thing in the room leads there:
 * - the big door (`door` in places.ts) leads outside and is the one way marked so;
 * - a room next door has its picture in the other painted opening, or in the small arch on the floor (`arch`) when
 *   there is no opening for it. A second opening with no picture leads outside too;
 * - for a locked child, who has no outside, the left opening leads to the room before and the right one to the room
 *   after, each with its picture. One with no room to go to is shut, and says so when it is tapped.
 */
export function roomWays(worldId: string, zone: number, lock: AreaLock | null): RoomWay[] {
  const world = findWorld(worldId);
  const zones = world ? zonesOf(world) : [];
  const place = zones[zone] && paintedPlace(worldId, zones[zone].id);
  if (!place) return [];
  const rooms = (['back', 'next'] as const).flatMap((side) => {
    const a = archway(worldId, zone, side, lock);
    return a?.to === 'room' ? [{ side, to: a }] : [];
  });
  const toRoom = (way: WaySpot, at: Hotspot, show: ArchBox, to: Extract<Archway, { to: 'room' }>): RoomWay => {
    const of = paintedPlace(worldId, zones[to.zone].id);
    const shown = of && archPictureOf(of);
    return { to, way, at, ...(shown ? { picture: { ...show, of: of.id, ...shown } } : {}) };
  };
  const openings = (['wayBack', 'wayOn'] as const).flatMap((way) => (place[way] ? [{ way, side: way === 'wayBack' ? 'back' : 'next', at: place[way] }] : []));
  if (lock) {
    return openings.map(({ way, side, at }) => {
      const room = rooms.find((r) => r.side === side);
      return room ? toRoom(way, at, at.show ?? at, room.to) : { to: { to: 'shut' }, way, at };
    });
  }
  const sign = spotFor(worldId, zones[zone].id);
  const outside: Archway = { to: 'map', ...(sign ? { sign: sign.id } : {}) };
  const door = place.door ?? 'wayBack';
  const other = openings.find((o) => o.way !== door);
  // More rooms than the arch on the floor can take: one of them is in the other opening, the one on its own side first.
  const inOther = other && rooms.length > (place.arch ? 1 : 0) ? (rooms.find((r) => r.side === other.side) ?? rooms[0]) : undefined;
  const onFloor = rooms.find((r) => r !== inOther);
  return [
    ...openings.map(({ way, at }): RoomWay => {
      if (way !== door) return inOther ? toRoom(way, at, at.show ?? at, inOther.to) : { to: outside, way, at };
      return { to: outside, way, at, marked: true, ...(at.outside ? { view: at.outside } : {}) };
    }),
    ...(onFloor && place.arch ? [toRoom('arch', place.arch, { x: place.arch.x, y: place.arch.y, width: place.arch.width, height: place.arch.height, framed: true }, onFloor.to)] : []),
  ];
}

/**
 * The way of room `zone` that leads back to the room the child came `from`: it comes in beside that one, wherever in
 * the room it is. With none (the row is cut there), the opening on that side, or the arch that stands in front of it.
 */
export function wayBackTo(worldId: string, zone: number, from: number, lock: AreaLock | null): WaySpot {
  const ways = roomWays(worldId, zone, lock);
  const back = ways.find((w) => w.to.to === 'room' && w.to.zone === from)?.way;
  if (back) return back;
  if (from > zone) return 'wayOn';
  return ways.find((w) => w.way === 'arch')?.way ?? 'wayBack';
}

export type SceneStarter = (place: Place) => void;

/**
 * Decides where the child is (hub or a world) and asks the renderer to show it.
 * Pure logic: the Phaser side passes a `start` callback that calls scene.start().
 */
export class Navigator {
  private current: Place = { scene: SceneKey.Hub };
  private busy = false;

  /**
   * `atHome` names the worlds that are played on the home map itself (the
   * lantern look's small places): going "into" one means going home, to where
   * it stands. None in the classic look.
   */
  constructor(
    private readonly start: SceneStarter,
    private readonly atHome: (worldId: string) => boolean = () => false,
    /** True for a game that lives at a door on the home map for this child (`livesAtDoor` in homeMap.ts, ow-14). */
    private readonly atDoor: (worldId: string, activityId: string) => boolean = () => false,
  ) {}

  get place(): Place {
    return this.current;
  }

  /** Go through a door into a world. Unknown worlds are ignored (returns false). */
  enterWorld(worldId: string): boolean {
    if (this.busy || !findWorld(worldId)) return false;
    if (this.atHome(worldId)) return this.current.scene === SceneKey.Hub ? false : this.go({ scene: SceneKey.Hub, at: worldId });
    if (this.current.scene === SceneKey.World && this.current.worldId === worldId) return false;
    return this.go({ scene: SceneKey.World, worldId, zone: 0 });
  }

  /**
   * Walk along the path to another zone of the world the child is in (the arrow
   * signs). Only a neighbouring zone that exists; returns false otherwise.
   */
  goZone(zone: number): boolean {
    const here = this.current;
    if (this.busy || here.scene !== SceneKey.World) return false;
    const world = findWorld(here.worldId);
    if (!world || zone < 0 || zone >= zonesOf(world).length || Math.abs(zone - here.zone) !== 1) return false;
    return this.go({ scene: SceneKey.World, worldId: here.worldId, zone });
  }

  /**
   * Straight to one activity: into its world, at the zone that holds it, and
   * the world opens it (the hub's cloud button opens the breathing buddy).
   * A game that lives at a door on the home map opens there, over the map, and never in a room (ow-14): from
   * the map itself this returns false and the scene walks the guide to it, as for a place played on the map.
   * Unknown worlds or activities are ignored (returns false).
   */
  openActivity(worldId: string, activityId: string, direct = false): boolean {
    const world = findWorld(worldId);
    if (this.busy || !world) return false;
    if (this.atDoor(worldId, activityId)) return this.current.scene === SceneKey.Hub ? false : this.openHomeActivity(worldId, activityId);
    if (!direct && this.atHome(worldId)) return this.enterWorld(worldId);
    const zone = zonesOf(world).findIndex((z) => z.activities.some((a) => a.id === activityId));
    if (zone < 0) return false;
    return this.go({ scene: SceneKey.World, worldId, zone, open: activityId });
  }

  /**
   * Straight to one studio (the train table, the band jam...): into the room it is in, and the room
   * opens it over itself as its sign would. Unknown worlds or rooms are ignored (returns false).
   */
  openStudio(worldId: string, zoneId: string, studio: string): boolean {
    const world = findWorld(worldId);
    if (this.busy || !world) return false;
    const zone = zonesOf(world).findIndex((z) => z.id === zoneId);
    if (zone < 0) return false;
    return this.go({ scene: SceneKey.World, worldId, zone, studio });
  }

  /**
   * Return to the painted home map and open one game over it: at a home-played world (e.g. maker/shore), or at the
   * open-air sign where the game has its second door.
   */
  openHomeActivity(worldId: string, activityId: string): boolean {
    const world = findWorld(worldId);
    if (this.busy || !world) return false;
    const door = findDoor(worldId, activityId);
    const at = (door && doorSpot(door)?.id) ?? worldId;
    return this.go({ scene: SceneKey.Hub, at, openActivity: { worldId, activityId } });
  }

  /** Jump directly to a specific zone inside a world (e.g. Block Bridge or Picture Pond from the world map). */
  enterZone(worldId: string, zoneId: string): boolean {
    const world = findWorld(worldId);
    if (this.busy || !world) return false;
    const zone = zonesOf(world).findIndex((z) => z.id === zoneId);
    if (zone < 0) return false;
    return this.go({ scene: SceneKey.World, worldId, zone });
  }

  /** Back to the hub from anywhere; Nubbin comes out in front of the world's own door. */
  goHome(): boolean {
    const here = this.current;
    if (this.busy || here.scene === SceneKey.Hub) return false;
    const world = findWorld(here.worldId);
    const from = world ? zonesOf(world)[here.zone]?.id : undefined;
    return this.go({ scene: SceneKey.Hub, at: here.worldId, ...(from ? { from } : {}) });
  }

  /**
   * The map, away from the hub: a built place opens straight away; a closed
   * one ("coming soon") takes the child to its door in the hub, and an open-air
   * sign (it has no room) to that sign on the painted map. Returns false
   * when nothing happens (already there, unknown place, busy, or in the hub,
   * where the scene walks Nubbin to the door instead).
   */
  jumpTo(placeId: string): boolean {
    const here = this.current;
    if (this.busy || here.scene === SceneKey.Hub) return false;
    if (findSpot(placeId)?.doors) return this.go({ scene: SceneKey.Hub, at: placeId });
    if (!findPlace(placeId)) return false;
    if (findWorld(placeId)) return this.enterWorld(placeId);
    return this.go({ scene: SceneKey.Hub, at: placeId });
  }

  /**
   * Jump straight into a parental-locked destination (PANT-2430), bypassing `atHome`
   * so even small places like Craft or Shell Shore stay confined inside their world
   * or single activity with no home map to wander away to.
   */
  enterLocked(lock: AreaLock): boolean {
    if (lock.kind === 'learning') return true;
    const world = findWorld(lock.worldId);
    if (!world) return false;
    const zones = zonesOf(world);
    if (lock.kind === 'activity') {
      const zone = zones.findIndex((z) => z.activities.some((a) => a.id === lock.activityId));
      if (zone < 0) return false;
      return this.go({ scene: SceneKey.World, worldId: world.id, zone, open: lock.activityId });
    }
    const zone = lock.zoneId ? Math.max(0, zones.findIndex((z) => z.id === lock.zoneId)) : 0;
    return this.go({ scene: SceneKey.World, worldId: world.id, zone });
  }

  /** The renderer calls this once the new scene is on screen, so double taps can't stack transitions. */
  arrived(): void {
    this.busy = false;
  }

  private go(place: Place): boolean {
    this.busy = true;
    this.current = place;
    this.start(place);
    return true;
  }
}
