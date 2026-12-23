/**
 * The tablet's own backup keeps the progress (tablet apps only; the browser version does none of
 * this). The game saves in the web view's storage, which a device backup is not a safe place to
 * rely on: on Android the backup leaves the web view's files out (android/app/src/main/res/xml/),
 * because a half-restored browser profile is worse than none. So after each save the same text is
 * also written to the app's small native settings store (Capacitor Preferences: SharedPreferences
 * on Android, UserDefaults on iPad), which the device's backup does carry. On a new or wiped
 * tablet the copy comes back from there before the game reads its progress.
 *
 * No account, no network call by the game: whether the device backs up, and where to, is the
 * grown-up's own device setting. The stores are passed in, so the rules are tested without a tablet.
 *
 * The rules:
 * - Restore only when the device has no usable progress and the backup copy has one. If both
 *   exist the device's own wins: it is the live one.
 * - The three records are one set, joined by the child's id. While the device's progress is one
 *   the game can read, the backup copy follows the device: a changed record is written, and a
 *   side record the device no longer has (a brought-back copy came without it) is taken out, so
 *   one child's reading path can never come back attached to another child.
 * - While the device's progress is missing or unreadable, nothing is written or taken out, so a
 *   broken or wiped save can't overwrite a good backup copy.
 * - Nothing is written until the launch restore has finished, and nothing at all this launch
 *   when the backup store could not be read and the device has no progress of its own, so a
 *   fresh start can't overwrite a backup copy.
 */

import { COPY_KEYS } from './progressCopy';
import { PROGRESS_KEY, readProgress } from './progress';
import type { KeyValueStore } from './sound';

/** The keys kept in the backup: the progress and the two records joined to it by the child's id. */
export const MIRRORED_KEYS: readonly string[] = COPY_KEYS;

/** The native settings store (async: it is across the app's bridge). */
export interface MirrorStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export type RestoreResult = 'restored' | 'kept' | 'nothing';

function localGet(local: KeyValueStore, key: string): string | null {
  try {
    return local.getItem(key);
  } catch {
    return null;
  }
}

/**
 * At launch, before the game reads its progress. 'restored': the device had no usable progress
 * and the backup copy was put in. 'kept': the device has its own (it wins). 'nothing': neither.
 * `seen` is filled with what the backup holds, so the mirror need not write it again.
 */
export async function restoreFromMirror(local: KeyValueStore, mirror: MirrorStore, seen: Map<string, string> = new Map()): Promise<RestoreResult> {
  // Decided before the backup store answers: a save the game makes while this waits (a slow
  // tablet, a child already tapping) is a fresh start's, and must not count as the device's own.
  const hadOwn = readProgress(localGet(local, PROGRESS_KEY)) !== null;
  const held = new Map<string, string>();
  for (const key of MIRRORED_KEYS) {
    const value = await mirror.get(key);
    if (typeof value === 'string') held.set(key, value);
  }
  held.forEach((value, key) => seen.set(key, value));
  if (hadOwn) return 'kept';
  const saved = held.get(PROGRESS_KEY);
  if (saved === undefined || !readProgress(saved)) return 'nothing';
  // The progress goes in last: if the store refuses half-way, the next launch tries again.
  for (const key of MIRRORED_KEYS) {
    const value = held.get(key);
    if (key !== PROGRESS_KEY && value !== undefined) local.setItem(key, value);
  }
  local.setItem(PROGRESS_KEY, saved);
  return 'restored';
}

export interface MirrorTimers {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

const REAL_TIMERS: MirrorTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) };

/** How long after a save the copy is written: play never waits on it, and a burst of saves is one write. */
export const MIRROR_DELAY_MS = 1500;

export class BackupMirror {
  /** What the backup store holds, as far as this launch knows. */
  private readonly seen = new Map<string, string>();
  /** The keys the backup store is known not to hold. Unknown (a failed read) counts as held. */
  private readonly absent = new Set<string>();
  private timer: unknown = null;
  private isReady = false;
  /** Writes go one after another, so an older text can never land after a newer one. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly local: KeyValueStore,
    private readonly mirror: MirrorStore,
    private readonly timers: MirrorTimers = REAL_TIMERS,
    private readonly delayMs = MIRROR_DELAY_MS,
  ) {}

  /** The launch step: restore if the rules say so, then let the mirror write. Never throws. */
  async start(): Promise<RestoreResult> {
    const hadOwn = readProgress(localGet(this.local, PROGRESS_KEY)) !== null;
    let result: RestoreResult = 'nothing';
    try {
      result = await restoreFromMirror(this.local, this.mirror, this.seen);
      for (const key of MIRRORED_KEYS) if (!this.seen.has(key)) this.absent.add(key);
    } catch {
      // The backup store could not be read, so what it holds is unknown. Play goes on with what
      // the device has; a device with no progress of its own writes nothing this launch, so a
      // fresh start can't replace a backup copy that was only unreadable for a moment.
      if (!hadOwn) return result;
    }
    this.isReady = true;
    // Always once after the launch: a tablet that had progress before the mirror existed (an app
    // update) gets its first copy without waiting for the next save. Nothing changed, nothing written.
    this.touch();
    return result;
  }

  /** A mirrored key was saved: write the copy soon. */
  touch(): void {
    if (!this.isReady || this.timer !== null) return;
    this.timer = this.timers.set(() => {
      this.timer = null;
      void this.flush();
    }, this.delayMs);
  }

  /** Write what changed now (the app is going to the background). Resolves when it is written. */
  flush(): Promise<void> {
    if (this.timer !== null) {
      this.timers.clear(this.timer);
      this.timer = null;
    }
    if (!this.isReady) return this.queue;
    this.queue = this.queue.then(() => this.write());
    return this.queue;
  }

  private async write(): Promise<void> {
    // No progress the game can read: leave the whole backup copy as it is.
    if (!readProgress(localGet(this.local, PROGRESS_KEY))) return;
    for (const key of MIRRORED_KEYS) {
      const value = localGet(this.local, key);
      try {
        if (value === null) {
          if (this.absent.has(key)) continue;
          await this.mirror.remove(key);
          this.seen.delete(key);
          this.absent.add(key);
        } else if (value !== this.seen.get(key)) {
          await this.mirror.set(key, value);
          this.seen.set(key, value);
          this.absent.delete(key);
        }
      } catch {
        // Not written this time: the next save tries again. Play is never told.
      }
    }
  }
}

/** The same store, telling `onWrite` after each save of a mirrored key. */
export function watched(store: KeyValueStore, onWrite: () => void): KeyValueStore {
  return {
    getItem: (key) => store.getItem(key),
    setItem: (key, value) => {
      store.setItem(key, value);
      if (MIRRORED_KEYS.includes(key)) onWrite();
    },
  };
}

/** How long the launch waits for the backup store before the game starts anyway. */
export const RESTORE_WAIT_MS = 2000;

/**
 * Start the game once the launch restore has had its turn. The backup store answers in a few
 * milliseconds; if it has not after `waitMs`, the game starts anyway (play never waits), and if a
 * copy then does come back, `reload` starts the page again so the child sees their stars.
 */
export function launchAfterRestore(mirror: Pick<BackupMirror, 'start'>, launch: () => void, reload: () => void, timers: MirrorTimers = REAL_TIMERS, waitMs = RESTORE_WAIT_MS): void {
  let launched = false;
  const go = (): void => {
    if (launched) return;
    launched = true;
    launch();
  };
  const late = timers.set(go, waitMs);
  void mirror.start().then((result) => {
    timers.clear(late);
    if (launched && result === 'restored') reload();
    else go();
  });
}
