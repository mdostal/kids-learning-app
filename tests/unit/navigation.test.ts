import { describe, expect, it, vi } from 'vitest';
import { playedAtHome } from '../../src/core/lantern/homeMap';
import { Navigator, type Place } from '../../src/core/navigation';
import { SceneKey, WORLDS, zonesOf } from '../../src/core/worlds';

describe('Navigator', () => {
  const worldId = WORLDS[0].id;

  it('starts in the hub', () => {
    const nav = new Navigator(() => {});
    expect(nav.place).toEqual({ scene: SceneKey.Hub });
  });

  it('enters a world through its door and comes home', () => {
    const started: Place[] = [];
    const nav = new Navigator((p) => started.push(p));
    expect(nav.enterWorld(worldId)).toBe(true);
    expect(nav.place).toEqual({ scene: SceneKey.World, worldId, zone: 0 });
    nav.arrived();
    expect(nav.goHome()).toBe(true);
    expect(started).toEqual([{ scene: SceneKey.World, worldId, zone: 0 }, { scene: SceneKey.Hub, at: worldId, from: zonesOf(WORLDS[0])[0]!.id }]);
  });

  it('ignores unknown worlds', () => {
    const start = vi.fn();
    const nav = new Navigator(start);
    expect(nav.enterWorld('nope')).toBe(false);
    expect(start).not.toHaveBeenCalled();
  });

  it('does not stack transitions from double taps', () => {
    const start = vi.fn();
    const nav = new Navigator(start);
    nav.enterWorld(worldId);
    expect(nav.goHome()).toBe(false);
    expect(start).toHaveBeenCalledTimes(1);
    nav.arrived();
    expect(nav.goHome()).toBe(true);
  });

  it('coming home says which zone the child walked out of (its exit moment, PANT-2666)', () => {
    const started: Place[] = [];
    const nav = new Navigator((p) => started.push(p));
    nav.enterWorld('christmas');
    nav.arrived();
    nav.goZone(1);
    nav.arrived();
    nav.goZone(2);
    nav.arrived();
    expect(nav.goHome()).toBe(true);
    expect(started.at(-1)).toEqual({ scene: SceneKey.Hub, at: 'christmas', from: 'snow-yard' });
  });

  it('going home from the hub does nothing', () => {
    const start = vi.fn();
    expect(new Navigator(start).goHome()).toBe(false);
    expect(start).not.toHaveBeenCalled();
  });

  it('has at least one world, each with a unique id', () => {
    expect(WORLDS.length).toBeGreaterThan(0);
    expect(new Set(WORLDS.map((w) => w.id)).size).toBe(WORLDS.length);
  });
});

describe('Navigator: the map', () => {
  it('in the hub, the map is the scene\'s job (it walks Nubbin to the door)', () => {
    const start = vi.fn();
    expect(new Navigator(start).jumpTo('christmas')).toBe(false);
    expect(start).not.toHaveBeenCalled();
  });

  it('from a world, a built place opens straight away', () => {
    const started: Place[] = [];
    const nav = new Navigator((p) => started.push(p));
    nav.enterWorld('christmas');
    nav.arrived();
    expect(nav.jumpTo('letters')).toBe(true);
    expect(started.at(-1)).toEqual({ scene: SceneKey.World, worldId: 'letters', zone: 0 });
  });

  it('from a world, the Maker Barn (the last place to open, K16) opens straight away', () => {
    const started: Place[] = [];
    const nav = new Navigator((p) => started.push(p));
    nav.enterWorld('christmas');
    nav.arrived();
    expect(nav.jumpTo('maker')).toBe(true);
    expect(started.at(-1)).toEqual({ scene: SceneKey.World, worldId: 'maker', zone: 0 });
  });

  it('ignores unknown places, the world the child is in, and double taps', () => {
    const start = vi.fn();
    const nav = new Navigator(start);
    nav.enterWorld('christmas');
    expect(nav.jumpTo('letters')).toBe(false); // still busy
    nav.arrived();
    expect(nav.jumpTo('nope')).toBe(false);
    expect(nav.jumpTo('christmas')).toBe(false);
    expect(start).toHaveBeenCalledTimes(1);
  });
});

describe('Navigator: zones', () => {
  const zoned = WORLDS.find((w) => zonesOf(w).length > 1)!;
  const flat = WORLDS.find((w) => zonesOf(w).length === 1)!;

  it('walks the path to the next zone and back, one zone at a time', () => {
    const started: Place[] = [];
    const nav = new Navigator((p) => started.push(p));
    nav.enterWorld(zoned.id);
    nav.arrived();
    expect(nav.goZone(2)).toBe(false); // not a neighbour
    expect(nav.goZone(1)).toBe(true);
    expect(nav.place).toEqual({ scene: SceneKey.World, worldId: zoned.id, zone: 1 });
    nav.arrived();
    expect(nav.goZone(0)).toBe(true);
    nav.arrived();
    expect(nav.goHome()).toBe(true);
    expect(started.map((p) => (p.scene === SceneKey.World ? p.zone : 'hub'))).toEqual([0, 1, 0, 'hub']);
  });

  it('ignores zones that do not exist, zones from the hub, and double taps', () => {
    const start = vi.fn();
    const nav = new Navigator(start);
    expect(nav.goZone(1)).toBe(false); // in the hub
    nav.enterWorld(flat.id);
    nav.arrived();
    expect(nav.goZone(1)).toBe(false);
    expect(nav.goZone(-1)).toBe(false);
    nav.goHome();
    nav.arrived();
    nav.enterWorld(zoned.id);
    expect(nav.goZone(1)).toBe(false); // still walking in
    expect(start).toHaveBeenCalledTimes(3);
  });

  it('enters a world at its first zone again', () => {
    const nav = new Navigator(() => {});
    nav.enterWorld(zoned.id);
    nav.arrived();
    nav.goZone(1);
    nav.arrived();
    nav.goHome();
    nav.arrived();
    nav.enterWorld(zoned.id);
    expect(nav.place).toEqual({ scene: SceneKey.World, worldId: zoned.id, zone: 0 });
  });

  it('opens one activity straight from the hub, at the zone that holds it (the cloud button)', () => {
    const started: Place[] = [];
    const nav = new Navigator((p) => started.push(p));
    const calm = WORLDS.find((w) => w.id === 'calm')!;
    const zone = zonesOf(calm).findIndex((z) => z.activities.some((a) => a.id === 'breathing'));
    expect(zone).toBeGreaterThan(0);
    expect(nav.openActivity('calm', 'breathing')).toBe(true);
    expect(started).toEqual([{ scene: SceneKey.World, worldId: 'calm', zone, open: 'breathing' }]);
    // A double tap does not stack a second trip.
    expect(nav.openActivity('calm', 'breathing')).toBe(false);
    nav.arrived();
    expect(nav.goHome()).toBe(true);
    expect(started.at(-1)).toEqual({ scene: SceneKey.Hub, at: 'calm', from: zonesOf(calm)[zone]!.id });
  });

  it('goes straight to a studio: into the room it is in, with the studio for the room to open (triage t-110)', () => {
    const started: Place[] = [];
    const nav = new Navigator((p) => started.push(p), playedAtHome);
    // From home: the train table is in Cloud Meadow's first room.
    expect(nav.openStudio('calm', 'main', 'train')).toBe(true);
    expect(started).toEqual([{ scene: SceneKey.World, worldId: 'calm', zone: 0, studio: 'train' }]);
    // A double tap does not stack a second trip.
    expect(nav.openStudio('calm', 'main', 'train')).toBe(false);
    nav.arrived();
    // From inside the same world: the band jam is in another room.
    const calm = WORLDS.find((w) => w.id === 'calm')!;
    const pond = zonesOf(calm).findIndex((z) => z.id === 'music-pond');
    expect(pond).toBeGreaterThan(0);
    expect(nav.openStudio('calm', 'music-pond', 'band')).toBe(true);
    expect(started.at(-1)).toEqual({ scene: SceneKey.World, worldId: 'calm', zone: pond, studio: 'band' });
    nav.arrived();
    // Going anywhere else carries no studio along.
    expect(nav.goZone(pond - 1)).toBe(true);
    expect(started.at(-1)).not.toHaveProperty('studio');
    nav.arrived();
    // A world or a room that does not exist: nothing happens.
    expect(nav.openStudio('nope', 'main', 'train')).toBe(false);
    expect(nav.openStudio('calm', 'nope', 'train')).toBe(false);
    expect(started).toHaveLength(3);
  });

  it('ignores an activity or world that does not exist', () => {
    const start = vi.fn();
    const nav = new Navigator(start);
    expect(nav.openActivity('calm', 'nope')).toBe(false);
    expect(nav.openActivity('nope', 'breathing')).toBe(false);
    expect(start).not.toHaveBeenCalled();
  });

  it('a world played on the home map (lantern look): going in means going home to where it stands', () => {
    const started: Place[] = [];
    const nav = new Navigator((p) => started.push(p), playedAtHome);
    // At home already: nothing to load, the home scene walks the guide to the place.
    expect(nav.enterWorld('maker')).toBe(false);
    expect(nav.enterWorld('shore')).toBe(false);
    expect(started).toEqual([]);
    expect(nav.enterWorld('letters')).toBe(true);
    nav.arrived();
    // From another world (the picture map): home, at the place.
    expect(nav.jumpTo('maker')).toBe(true);
    expect(started.at(-1)).toEqual({ scene: SceneKey.Hub, at: 'maker' });
    nav.arrived();
    expect(nav.openActivity('maker', 'my-room')).toBe(false);
    expect(nav.place).toEqual({ scene: SceneKey.Hub, at: 'maker' });
    // Shell Shore too: entering from another world goes home with at: 'shore'.
    expect(nav.enterWorld('letters')).toBe(true);
    nav.arrived();
    expect(nav.enterWorld('shore')).toBe(true);
    expect(started.at(-1)).toEqual({ scene: SceneKey.Hub, at: 'shore' });
    nav.arrived();
    expect(nav.openActivity('shore', 'shell-sort')).toBe(false);
    expect(nav.place).toEqual({ scene: SceneKey.Hub, at: 'shore' });
    // In the classic look (no atHome rule), Shore still opens its own world.
    const classic: Place[] = [];
    expect(new Navigator((p) => classic.push(p)).enterWorld('shore')).toBe(true);
    expect(classic).toEqual([{ scene: SceneKey.World, worldId: 'shore', zone: 0 }]);
  });
});
