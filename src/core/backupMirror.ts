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
 * - A game that had to start without the backup store's answer (it could not be read, or it was
 *   slower than the launch waits) while the device had no progress is "unsure": what it saves may
 *   be a fresh start beside a good backup copy. The device remembers that. The next launch that
 *   does get an answer settles it: the one with more stars stays (the backup copy on a tie).
 * - A backup copy that comes back after the game has already started: the game stops saving the
 *   mirrored records and the page starts again, so the fresh start can't land on top of it.
 */

import { COPY_KEYS } from './progressCopy';
import { PROGRESS_KEY, readProgress, type ProgressData } from './progress';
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

/**
 * Set on the device while its progress may be a fresh start made beside a backup copy that was
 * not read (see the rules above). Never mirrored and never in a copy file.
 */
export const UNSURE_KEY = 'kla.backup.unsure';

/** The device store; localStorage can also forget a key. */
export type LocalStore = KeyValueStore & { removeItem?(key: string): void };

const stars = (p: ProgressData): number => p.children.reduce((n, c) => n + c.done.length, 0);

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
 * `unsure`: the device's progress may be a fresh start made while the backup could not be read;
 * then the one with more stars stays, and the backup copy on a tie.
 */
export async function restoreFromMirror(local: LocalStore, mirror: MirrorStore, seen: Map<string, string> = new Map(), unsure = false): Promise<RestoreResult> {
  // Decided before the backup store answers: a save the game makes while this waits (a slow
  // tablet, a child already tapping) is a fresh start's, and must not count as the device's own.
  const own = readProgress(localGet(local, PROGRESS_KEY));
  const held = new Map<string, string>();
  for (const key of MIRRORED_KEYS) {
    const value = await mirror.get(key);
    if (typeof value === 'string') held.set(key, value);
  }
  held.forEach((value, key) => seen.set(key, value));
  if (own && !unsure) return 'kept';
  const saved = held.get(PROGRESS_KEY);
  const backedUp = saved === undefined ? null : readProgress(saved);
  if (saved === undefined || !backedUp) return own ? 'kept' : 'nothing';
  if (own && stars(own) > stars(backedUp)) return 'kept';
  // The progress goes in last: if the store refuses half-way, the next launch tries again.
  for (const key of MIRRORED_KEYS) {
    if (key === PROGRESS_KEY) continue;
    const value = held.get(key);
    if (value !== undefined) local.setItem(key, value);
    // Replacing an unsure start: a side record of its own must not stay under the restored child's id.
    else if (own && localGet(local, key) !== null) forget(local, key);
  }
  local.setItem(PROGRESS_KEY, saved);
  return 'restored';
}

/** Take a side record off the device ("{}" reads as none where the store can't forget a key). */
function forget(local: LocalStore, key: string): void {
  if (local.removeItem) local.removeItem(key);
  else local.setItem(key, '{}');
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
  /** The backup store has answered this launch. */
  private answered = false;
  /** This launch began with no progress the device could call its own. */
  private blind = false;
  private isFrozen = false;
  /** Writes go one after another, so an older text can never land after a newer one. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly local: LocalStore,
    private readonly mirror: MirrorStore,
    private readonly timers: MirrorTimers = REAL_TIMERS,
    private readonly delayMs = MIRROR_DELAY_MS,
  ) {}

  /** The launch step: restore if the rules say so, then let the mirror write. Never throws. */
  async start(): Promise<RestoreResult> {
    const unsure = localGet(this.local, UNSURE_KEY) === '1';
    const hadOwn = !unsure && readProgress(localGet(this.local, PROGRESS_KEY)) !== null;
    this.blind = !hadOwn;
    let result: RestoreResult = 'nothing';
    try {
      result = await restoreFromMirror(this.local, this.mirror, this.seen, unsure);
      for (const key of MIRRORED_KEYS) if (!this.seen.has(key)) this.absent.add(key);
      this.answered = true;
      // Settled, whichever way it went: what the device holds now is its own.
      this.setUnsure(false);
    } catch {
      // The backup store could not be read, so what it holds is unknown. Play goes on with what
      // the device has; a device with no progress of its own writes nothing this launch, and what
      // it saves stays "unsure", so a fresh start can't replace a backup copy that was only
      // unreadable for a moment: not now, and not at the next launch either.
      if (!hadOwn) {
        this.setUnsure(true);
        return result;
      }
    }
    this.isReady = true;
    // Always once after the launch: a tablet that had progress before the mirror existed (an app
    // update) gets its first copy without waiting for the next save. Nothing changed, nothing written.
    this.touch();
    return result;
  }

  /**
   * The game is starting before the backup store has answered. With no progress of its own on the
   * device, what it saves from here is unsure until an answer comes (this launch or a later one).
   */
  startedBlind(): void {
    if (!this.answered && this.blind) this.setUnsure(true);
  }

  /** A backup copy came back under a game that is already running: its saves must not land on it. */
  freeze(): void {
    this.isFrozen = true;
  }

  get frozen(): boolean {
    return this.isFrozen;
  }

  /**
   * A grown-up took the device back to having no progress (Undo of a bring-back on a tablet that
   * had none): the backup copy goes too, or the next launch would bring the undone copy back.
   * Only once the backup store has answered this launch, so an unread copy is never taken out.
   */
  forget(): Promise<void> {
    if (!this.isReady || !this.answered) return this.queue;
    this.queue = this.queue.then(async () => {
      if (readProgress(localGet(this.local, PROGRESS_KEY))) return;
      for (const key of MIRRORED_KEYS) {
        if (this.absent.has(key)) continue;
        try {
          await this.mirror.remove(key);
          this.seen.delete(key);
          this.absent.add(key);
        } catch {
          // Not taken out this time; play is never told.
        }
      }
    });
    return this.queue;
  }

  private setUnsure(on: boolean): void {
    try {
      if (on) this.local.setItem(UNSURE_KEY, '1');
      else if (localGet(this.local, UNSURE_KEY) !== null) {
        if (this.local.removeItem) this.local.removeItem(UNSURE_KEY);
        else this.local.setItem(UNSURE_KEY, '');
      }
    } catch {
      // A store that refuses: the launch goes on.
    }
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

/**
 * The same store, telling `onWrite` after each save of a mirrored key. While `frozen` says so, a
 * save of a mirrored key is dropped: a backup copy has just come back and the page is starting again.
 */
export function watched(store: KeyValueStore, onWrite: () => void, frozen: () => boolean = () => false): KeyValueStore {
  return {
    getItem: (key) => store.getItem(key),
    setItem: (key, value) => {
      const mirrored = MIRRORED_KEYS.includes(key);
      if (mirrored && frozen()) return;
      store.setItem(key, value);
      if (mirrored) onWrite();
    },
  };
}

/** How long the launch waits for the backup store before the game starts anyway. */
export const RESTORE_WAIT_MS = 2000;

/**
 * Start the game once the launch restore has had its turn. The backup store answers in a few
 * milliseconds; if it has not after `waitMs`, the game starts anyway (play never waits), and if a
 * copy then does come back, the game's saves are frozen and `reload` starts the page again so the
 * child sees their stars.
 */
export function launchAfterRestore(mirror: Pick<BackupMirror, 'start'> & Partial<Pick<BackupMirror, 'startedBlind' | 'freeze'>>, launch: () => void, reload: () => void, timers: MirrorTimers = REAL_TIMERS, waitMs = RESTORE_WAIT_MS): void {
  let launched = false;
  const go = (): void => {
    if (launched) return;
    launched = true;
    launch();
  };
  const late = timers.set(() => {
    mirror.startedBlind?.();
    go();
  }, waitMs);
  void mirror.start().then((result) => {
    timers.clear(late);
    if (launched && result === 'restored') {
      mirror.freeze?.();
      reload();
    } else go();
  });
}
