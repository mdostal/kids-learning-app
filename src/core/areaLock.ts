/**
 * Parental area / game lock (PANT-2430) & Subject Focus Lock:
 * lets a grown-up lock the child into a subject focus (e.g., Learn to Read with
 * an optional game goal), a single world, a single room (zone), or a single game.
 * Saved on this device only (localStorage), never sent anywhere.
 */

import { gameName } from './gameList';
import { findGameSection, isGameSectionId, sectionOfActivity, type GameSectionId } from './gameSections';
import { findPlace } from './places';
import type { KeyValueStore } from './sound';
import { allActivities, findWorld, zonesOf } from './worlds';

export type AreaLock =
  | { kind: 'world'; worldId: string; zoneId?: string }
  | { kind: 'activity'; worldId: string; activityId: string }
  | { kind: 'section'; sectionId: GameSectionId; goalGames?: number };

export const AREA_LOCK_KEY = 'kla.areaLock.v1';

/** Validate a persisted or candidate lock against the known sections, worlds, zones and activities. */
export function validateAreaLock(raw: unknown): AreaLock | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind;

  if (kind === 'section') {
    if (!isGameSectionId(obj.sectionId)) return null;
    const rawGoal = obj.goalGames;
    if (rawGoal === undefined || rawGoal === null || rawGoal === 0) {
      return { kind: 'section', sectionId: obj.sectionId };
    }
    if (typeof rawGoal !== 'number' || !Number.isInteger(rawGoal) || rawGoal < 1 || rawGoal > 20) return null;
    return { kind: 'section', sectionId: obj.sectionId, goalGames: rawGoal };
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
  if (lock.kind === 'section') {
    return lock.goalGames ? `section:${lock.sectionId}:${lock.goalGames}` : `section:${lock.sectionId}`;
  }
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
  if (lock.kind === 'section') {
    const sec = findGameSection(lock.sectionId);
    return lock.goalGames
      ? `Focused on ${sec.label} (goal: ${lock.goalGames} ${lock.goalGames === 1 ? 'game' : 'games'})`
      : `Focused on ${sec.label}`;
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

/**
 * Device-only store for the active parental area lock / subject focus lock.
 * Safe when storage is unavailable or contains stale/corrupt JSON.
 */
export class AreaLockStore {
  private current: AreaLock | null = null;
  private listeners = new Set<(lock: AreaLock | null) => void>();
  private focusDone = 0;

  constructor(private readonly store: KeyValueStore | null = null) {
    this.current = this.load();
  }

  get lock(): AreaLock | null {
    return this.current;
  }

  get locked(): boolean {
    return this.current !== null;
  }

  /** Active subject focus lock, if locked to a subject section. */
  get sectionFocus(): Extract<AreaLock, { kind: 'section' }> | null {
    return this.current?.kind === 'section' ? this.current : null;
  }

  /** Number of games completed during the current Subject Focus session. */
  get sessionCompleted(): number {
    return this.focusDone;
  }

  /** Whether the optional game-count goal for the current Subject Focus has been met. */
  get goalReached(): boolean {
    const focus = this.sectionFocus;
    return Boolean(focus?.goalGames && this.focusDone >= focus.goalGames);
  }

  set(next: AreaLock | null): AreaLock | null {
    const valid = next ? validateAreaLock(next) : null;
    this.current = valid;
    this.focusDone = 0;
    this.save(valid);
    this.listeners.forEach((fn) => fn(valid));
    return valid;
  }

  clear(): void {
    this.set(null);
  }

  /** Record a completed game during Subject Focus mode and notify listeners. */
  recordFocusCompletion(worldId: string, activityId: string): number {
    const focus = this.sectionFocus;
    if (!focus) return this.focusDone;
    if (sectionOfActivity(worldId, activityId) !== focus.sectionId) return this.focusDone;
    this.focusDone += 1;
    this.listeners.forEach((fn) => fn(this.current));
    return this.focusDone;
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

  /** Whether the child may open a specific activity under the current lock. */
  allowsActivity(worldId: string, activityId: string): boolean {
    const lock = this.current;
    if (!lock) return true;
    if (lock.kind === 'section') return sectionOfActivity(worldId, activityId) === lock.sectionId;
    if (lock.kind === 'activity') return lock.worldId === worldId && lock.activityId === activityId;
    if (lock.worldId !== worldId) return false;
    if (!lock.zoneId) return true;
    const world = findWorld(worldId);
    const zone = world ? zonesOf(world).find((z) => z.id === lock.zoneId) : undefined;
    return Boolean(zone?.activities.some((a) => a.id === activityId));
  }

  /** Whether the child may walk from one zone into `toZoneId` of `worldId`. */
  allowsZoneChange(worldId: string, toZoneId: string): boolean {
    const lock = this.current;
    if (!lock) return true;
    if (lock.kind === 'activity' || lock.kind === 'section') return false;
    if (lock.worldId !== worldId) return false;
    return !lock.zoneId || lock.zoneId === toZoneId;
  }

  /** Whether an open ActivityScene may be closed back to the world or locked Focus Hub. */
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
