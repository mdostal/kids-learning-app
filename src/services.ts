import type Phaser from 'phaser';
import type { Navigator } from './core/navigation';
import type { SoundGate } from './core/sound';
import type { LinePlayer } from './core/lines';
import type { Progress } from './core/progress';
import type { ParentArea } from './parent/parentArea';
import type { Pictures } from './core/pictures';
import type { SeasonSetting } from './core/season';
import type { AreaLockStore } from './core/areaLock';
import type { LearningPresetId } from './core/learningGraph';
import type { Packs } from './core/packs';
import type { LearningSessionStore } from './core/learningSession';
import type { Visitor } from './core/lantern/homeMap';
import { boot } from './ui/bootScreen';

export interface Services {
  nav: Navigator;
  sound: SoundGate;
  /** The one helper for spoken lines (content/lines/*.json). */
  lines: LinePlayer;
  /** Stars, stickers and mode, saved on this device only. */
  progress: Progress;
  /** The grown-ups' area (DOM), behind the gate. */
  parent: ParentArea;
  /** Saved decorating pictures (My pictures), on this device only. */
  pictures: Pictures;
  /** The hub tree's season (device date, or a grown-up's pick). */
  season: SeasonSetting;
  /** Optional parental area / game lock (PANT-2430), saved on this device only. */
  areaLock: AreaLockStore;
  /** Who is looking for a game, now: the look and the lock (`livesAtDoor` in src/core/lantern/homeMap.ts, ow-14). */
  visitor: () => Visitor;
  /** Which sharp map tiles are on this device (src/core/packs.ts). */
  packs: Packs;
  /** On-device adaptive learning session store (`kla.adaptive.v1`). */
  learning?: LearningSessionStore;
  /** The next game on today's path of the child playing now, or null when the path is done or play is locked to one place. */
  todaysNext?: () => { worldId: string; activityId: string } | null;
  /** Open the child-facing Adaptive Learning Trail overlay. */
  openTrail?: (opts?: { presetId?: LearningPresetId }) => void;
}

const KEY = 'services';

export function setServices(game: Phaser.Game, services: Services): void {
  game.registry.set(KEY, services);
}

export function services(scene: Phaser.Scene): Services {
  return scene.registry.get(KEY) as Services;
}

/** Marks the visible scene on the page (used by the smoke test and handy when debugging). The first place shown ends the boot screen. */
export function markScene(name: string): void {
  if (name !== 'loading') boot.finish();
  const el = document.getElementById('game');
  if (el) el.dataset.scene = name;
  stateWatchers.forEach((fn) => fn('scene', name));
}

const stateWatchers = new Set<(key: string, value: string) => void>();

/** Hear every marked state (`scene`, `activity`, ...) as it changes: the background music follows the screens this way. */
export function watchState(fn: (key: string, value: string) => void): () => void {
  stateWatchers.add(fn);
  return () => stateWatchers.delete(fn);
}

/** Sets a data attribute on the game element (used by the smoke tests and handy when debugging). */
export function markState(key: string, value: string | number): void {
  const el = document.getElementById('game');
  if (el) el.dataset[key] = String(value);
  stateWatchers.forEach((fn) => fn(key, String(value)));
}

/** Game event fired once, on the child's first tap (the moment sound may start). */
export const FIRST_TAP = 'first-tap';
