import { describe, expect, it } from 'vitest';
import { AREA_LOCK_KEY, AreaLockStore, areaLockTag, describeAreaLock, validateAreaLock } from '../../src/core/areaLock';
import type { KeyValueStore } from '../../src/core/sound';

function memoryStore(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('AreaLockStore (PANT-2430)', () => {
  it('starts unlocked and permits all navigation', () => {
    const store = new AreaLockStore(memoryStore());
    expect(store.locked).toBe(false);
    expect(store.lock).toBeNull();
    expect(store.allowsHome()).toBe(true);
    expect(store.allowsHudOverlay()).toBe(true);
    expect(store.allowsZoneChange('letters', 'lower')).toBe(true);
    expect(store.allowsActivityClose()).toBe(true);
    expect(store.tag()).toBe('none');
    expect(store.describe()).toContain('Unlocked');
  });

  it('locks to a whole world: blocks home and HUD overlays, allows rooms & closing activities inside that world', () => {
    const mem = memoryStore();
    const store = new AreaLockStore(mem);
    store.set({ kind: 'world', worldId: 'letters' });
    expect(store.locked).toBe(true);
    expect(store.allowsHome()).toBe(false);
    expect(store.allowsHudOverlay()).toBe(false);
    expect(store.allowsZoneChange('letters', 'main')).toBe(true);
    expect(store.allowsZoneChange('letters', 'lower')).toBe(true);
    expect(store.allowsZoneChange('numbers', 'main')).toBe(false);
    expect(store.allowsActivityClose()).toBe(true);
    expect(store.tag()).toBe('world:letters');
    expect(store.describe()).toBe('Locked to Letter Garden');

    // Persists across reload
    const reloaded = new AreaLockStore(mem);
    expect(reloaded.lock).toEqual({ kind: 'world', worldId: 'letters' });
  });

  it('locks to a specific room (zone): blocks home, HUD overlays, and leaving that room', () => {
    const mem = memoryStore();
    const store = new AreaLockStore(mem);
    store.set({ kind: 'world', worldId: 'letters', zoneId: 'main' });
    expect(store.allowsHome()).toBe(false);
    expect(store.allowsHudOverlay()).toBe(false);
    expect(store.allowsZoneChange('letters', 'main')).toBe(true);
    expect(store.allowsZoneChange('letters', 'lower')).toBe(false);
    expect(store.allowsActivityClose()).toBe(true);
    expect(store.tag()).toBe('room:letters:main');
    expect(store.describe()).toContain('Letter Garden');
  });

  it('locks to a single activity: blocks home, HUD overlays, zone changes, and closing the activity', () => {
    const mem = memoryStore();
    const store = new AreaLockStore(mem);
    store.set({ kind: 'activity', worldId: 'letters', activityId: 'find-letter' });
    expect(store.allowsHome()).toBe(false);
    expect(store.allowsHudOverlay()).toBe(false);
    expect(store.allowsZoneChange('letters', 'main')).toBe(false);
    expect(store.allowsActivityClose()).toBe(false);
    expect(store.tag()).toBe('activity:letters:find-letter');
    expect(describeAreaLock(store.lock)).toContain('Letter Garden');

    // Reload preserves exact activity lock
    const reloaded = new AreaLockStore(mem);
    expect(reloaded.lock).toEqual({ kind: 'activity', worldId: 'letters', activityId: 'find-letter' });

    // Clearing unlocks and notifies listeners
    const seen: unknown[] = [];
    reloaded.onChange((l) => seen.push(l));
    reloaded.clear();
    expect(reloaded.locked).toBe(false);
    expect(seen).toEqual([null]);
    expect(new AreaLockStore(mem).locked).toBe(false);
  });

  it('supports Subject Focus Lock with optional game goal and tracks session progress', () => {
    const mem = memoryStore();
    const store = new AreaLockStore(mem);
    store.set({ kind: 'section', sectionId: 'read', goalGames: 3 });

    expect(store.locked).toBe(true);
    expect(store.sectionFocus).toEqual({ kind: 'section', sectionId: 'read', goalGames: 3 });
    expect(store.allowsHome()).toBe(false);
    expect(store.allowsHudOverlay()).toBe(false);
    expect(store.allowsActivityClose()).toBe(true);
    expect(store.allowsActivity('letters', 'find-letter')).toBe(true);
    expect(store.allowsActivity('numbers', 'count-tap')).toBe(false);
    expect(store.tag()).toBe('section:read:3');
    expect(store.describe()).toBe('Focused on Learn to Read (goal: 3 games)');

    // Session goal increments only for activities in the focused section
    expect(store.recordFocusCompletion('numbers', 'count-tap')).toBe(0);
    expect(store.recordFocusCompletion('letters', 'find-letter')).toBe(1);
    expect(store.goalReached).toBe(false);
    expect(store.recordFocusCompletion('letters', 'sound-bench')).toBe(2);
    expect(store.recordFocusCompletion('letters', 'slide-sled')).toBe(3);
    expect(store.goalReached).toBe(true);

    // Persists section focus across reload
    const reloaded = new AreaLockStore(mem);
    expect(reloaded.lock).toEqual({ kind: 'section', sectionId: 'read', goalGames: 3 });
  });

  it('ignores unknown worlds, zones, activities, sections, or corrupted storage safely', () => {
    expect(validateAreaLock(null)).toBeNull();
    expect(validateAreaLock({ kind: 'world', worldId: 'not-a-world' })).toBeNull();
    expect(validateAreaLock({ kind: 'world', worldId: 'letters', zoneId: 'missing-room' })).toBeNull();
    expect(validateAreaLock({ kind: 'activity', worldId: 'letters', activityId: 'missing-game' })).toBeNull();
    expect(validateAreaLock({ kind: 'section', sectionId: 'unknown' })).toBeNull();
    expect(validateAreaLock({ kind: 'section', sectionId: 'read', goalGames: 99 })).toBeNull();

    const mem = memoryStore();
    mem.setItem(AREA_LOCK_KEY, '{corrupt json');
    const store = new AreaLockStore(mem);
    expect(store.locked).toBe(false);
    expect(areaLockTag(null)).toBe('none');
  });
});
