/**
 * Parental area / game lock (PANT-2430): lets a grown-up lock the child into
 * a single world, a single room (zone) inside a world, or a single activity.
 * Saved on this device only (localStorage), never sent anywhere.
 */

import { gameName } from './gameList';
import { findPreset, LEARNING_PRESETS, type LearningPresetId } from './learningGraph';
import { findPlace } from './places';
import type { KeyValueStore } from './sound';
import { allActivities, findWorld, zonesOf } from './worlds';

export type AreaLock =
  | { kind: 'world'; worldId: string; zoneId?: string }
  | { kind: 'activity'; worldId: string; activityId: string }
  | { kind: 'learning'; presetId: LearningPresetId };

export const AREA_LOCK_KEY = 'kla.areaLock.v1';

/** Validate a persisted or candidate lock against the known worlds, zones, activities, and learning presets. */
export function validateAreaLock(raw: unknown): AreaLock | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind;

  if (kind === 'learning') {
    if (typeof obj.presetId !== 'string') return null;
    const preset = LEARNING_PRESETS.find((p) => p.id === obj.presetId);
    if (!preset) return null;
    return { kind: 'learning', presetId: preset.id };
  }

  const worldId = typeof obj.worldId === 'string' ? obj.worldId : '';
  const world = findWorld(worldId);
  if (!world) return null;

  if (kind === 'world') {
    if (obj.zoneId === undefined || obj.zoneId === '') {
      return { kind: 'world', worldId: world.id };
    }
    if (typeof obj.zoneId !== 'string') return null;
    const zone = zonesOf(world).find((z) => z.id === obj.zoneId);
    if (!zone) return null;
    return { kind: 'world', worldId: world.id, zoneId: zone.id };
  }

  if (kind === 'activity') {
    if (typeof obj.activityId !== 'string') return null;
    const spot = allActivities(world).find((a) => a.id === obj.activityId && a.kind);
    if (!spot) return null;
    return { kind: 'activity', worldId: world.id, activityId: spot.id };
  }

  return null;
}

/** Stable short tag for data-area-lock / debug context. */
export function areaLockTag(lock: AreaLock | null): string {
  if (!lock) return 'none';
  if (lock.kind === 'learning') return `learning:${lock.presetId}`;
  if (lock.kind === 'activity') return `activity:${lock.worldId}:${lock.activityId}`;
  return lock.zoneId ? `room:${lock.worldId}:${lock.zoneId}` : `world:${lock.worldId}`;
}

/** Human-readable name for a world id. */
export function worldLabel(worldId: string): string {
  return findPlace(worldId)?.name ?? worldId;
}

/** Human-readable name for a zone id (e.g. "main" -> "Main room", "number-pier" -> "Number Pier"). */
export function zoneLabel(zoneId: string): string {
  if (zoneId === 'main') return 'Main room';
  return zoneId
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** Human-readable summary shown to grown-ups. */
export function describeAreaLock(lock: AreaLock | null): string {
  if (!lock) return 'Unlocked (child can explore everywhere)';
  if (lock.kind === 'learning') {
    const preset = findPreset(lock.presetId);
    return `Locked to Learning Trail (${preset.label})`;
  }
  const world = findWorld(lock.worldId);
  const worldName = worldLabel(lock.worldId);
  if (lock.kind === 'activity') {
    const spot = world ? allActivities(world).find((a) => a.id === lock.activityId) : undefined;
    const label = spot?.kind ? gameName(spot.kind) : lock.activityId;
    return `Locked to ${label} (${worldName})`;
  }
  if (lock.zoneId && world) {
    const zone = zonesOf(world).find((z) => z.id === lock.zoneId);
    if (zone) return `Locked to ${worldName} — ${zoneLabel(zone.id)}`;
  }
  return `Locked to ${worldName}`;
}

/** Whether a child under `lock` (none: null) may go from one room of a world into `toZoneId` of `worldId`. */
export function lockAllowsZone(lock: AreaLock | null, worldId: string, toZoneId: string): boolean {
  if (!lock) return true;
  if (lock.kind === 'activity' || lock.kind === 'learning') return false;
  if (lock.worldId !== worldId) return false;
  return !lock.zoneId || lock.zoneId === toZoneId;
}

/**
 * Device-only store for the active parental area lock.
 * Safe when storage is unavailable or contains stale/corrupt JSON.
 */
export class AreaLockStore {
  private current: AreaLock | null = null;
  private listeners = new Set<(lock: AreaLock | null) => void>();

  constructor(private readonly store: KeyValueStore | null = null) {
    this.current = this.load();
  }

  get lock(): AreaLock | null {
    return this.current;
  }

  get locked(): boolean {
    return this.current !== null;
  }

  set(next: AreaLock | null): AreaLock | null {
    const valid = next ? validateAreaLock(next) : null;
    this.current = valid;
    this.save(valid);
    this.listeners.forEach((fn) => fn(valid));
    return valid;
  }

  clear(): void {
    this.set(null);
  }

  onChange(fn: (lock: AreaLock | null) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Whether the child may leave a world back to the home map. */
  allowsHome(): boolean {
    return this.current === null;
  }

  /** Whether top-bar overlays that leave the area (Picture Map, Sticker Book) are allowed. */
  allowsHudOverlay(): boolean {
    return this.current === null;
  }

  /** Whether the child may walk from one zone into `toZoneId` of `worldId`. */
  allowsZoneChange(worldId: string, toZoneId: string): boolean {
    return lockAllowsZone(this.current, worldId, toZoneId);
  }

  /** Whether an open ActivityScene may be closed back to the world. */
  allowsActivityClose(): boolean {
    return this.current?.kind !== 'activity';
  }

  describe(): string {
    return describeAreaLock(this.current);
  }

  tag(): string {
    return areaLockTag(this.current);
  }

  private load(): AreaLock | null {
    if (!this.store) return null;
    try {
      const raw = this.store.getItem(AREA_LOCK_KEY);
      if (!raw) return null;
      return validateAreaLock(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  private save(lock: AreaLock | null): void {
    if (!this.store) return;
    try {
      if (lock) this.store.setItem(AREA_LOCK_KEY, JSON.stringify(lock));
      else this.store.setItem(AREA_LOCK_KEY, '');
    } catch {
      // Storage full or private window: keep in memory for this session.
    }
  }
}
