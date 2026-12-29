import { lockAllowsZone, type AreaLock } from './areaLock';
import { spotFor } from './lantern/homeMap';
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
 *   the room the child is in. The first room's door leads outside too;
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
  if (next && (!signs || spotFor(worldId, next.id) === sign)) return { to: 'room', zone: to };
  if (!next && side === 'next') return null;
  return { to: 'map', ...(sign ? { sign: sign.id } : {}) };
}

/**
 * The sign a room leads out to by a way outside of its own, or null when it needs none (ow-04, triage t-135).
 * A child who goes in at a sign can go straight out again from the room it opens. Most of those rooms have their
 * door for that; one that comes last in its row of rooms has only the way back to the room before it, and so gets
 * a way outside beside it. None for a locked child, who has no map to go out to.
 */
export function wayOutside(worldId: string, zone: number, lock: AreaLock | null): string | null {
  const world = findWorld(worldId);
  const here = world && zonesOf(world)[zone];
  const sign = here && spotFor(worldId, here.id);
  if (lock || !sign || sign.zoneId !== here.id) return null;
  return (['back', 'next'] as const).some((side) => archway(worldId, zone, side, lock)?.to === 'map') ? null : sign.id;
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
   * Unknown worlds or activities are ignored (returns false).
   */
  openActivity(worldId: string, activityId: string, direct = false): boolean {
    const world = findWorld(worldId);
    if (this.busy || !world) return false;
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

  /** Return to the painted home map at a home-played world (e.g. maker/shore) and open one of its games over HomeScene. */
  openHomeActivity(worldId: string, activityId: string): boolean {
    const world = findWorld(worldId);
    if (this.busy || !world) return false;
    return this.go({ scene: SceneKey.Hub, at: worldId, openActivity: { worldId, activityId } });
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
   * one ("coming soon") takes the child to its door in the hub. Returns false
   * when nothing happens (already there, unknown place, busy, or in the hub,
   * where the scene walks Nubbin to the door instead).
   */
  jumpTo(placeId: string): boolean {
    const here = this.current;
    if (this.busy || here.scene === SceneKey.Hub || !findPlace(placeId)) return false;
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
