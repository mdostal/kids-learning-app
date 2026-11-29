import { describe, expect, it, vi } from 'vitest';
import { Navigator, type Place } from '../../src/core/navigation';
import { SceneKey, WORLDS } from '../../src/core/worlds';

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
    expect(nav.place).toEqual({ scene: SceneKey.World, worldId });
    nav.arrived();
    expect(nav.goHome()).toBe(true);
    expect(started).toEqual([{ scene: SceneKey.World, worldId }, { scene: SceneKey.Hub }]);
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
