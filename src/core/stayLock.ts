/**
 * Keep the tablet on the game (backlog t-107). Founder, 2026-12-26: "lock the device to the screen ...
 * basically force turn it into the kiosk mode type of thing ... so that the kid can more easily
 * basically stay on the screen and you can hand it over without worrying that they're going to get
 * into another app."
 *
 * What a tablet allows:
 * - Android lets an app ask to be pinned to the screen (`Activity.startLockTask()`). The tablet itself
 *   asks the person holding it to agree; while pinned, Home, the list of apps and notifications are
 *   closed. Leaving is the tablet's own unpin (hold Back and Overview, or swipe up and hold), which
 *   asks for the tablet's PIN when that is switched on in the tablet's settings, or this switch.
 * - An iPad has Guided Access, which only the person can start (triple-click), so the app explains it.
 * - A web page cannot hold the screen.
 *
 * So the switch exists only where a `ScreenPinner` does (the Android app, src/native.ts). While the
 * switch is on and the screen is not pinned the game waits behind a cover (src/ui/stayCover.ts): a
 * child never plays unpinned, whichever way she got out.
 */
import type { KeyValueStore } from './sound';

/** What the tablet says: not pinned, pinned by this app's request, or fully locked by whoever manages the tablet. */
export type PinState = 'none' | 'pinned' | 'locked';

/** The tablet's own app pinning. */
export interface ScreenPinner {
  state(): Promise<PinState>;
  /** Ask the tablet to pin the app. It resolves when the question is on screen, not when it is answered. */
  start(): Promise<void>;
  stop(): Promise<void>;
}

/** The grown-up's switch, kept on the tablet ('1' on). */
export const STAY_KEY = 'kla.stayLock';

export class StayLock {
  private _wanted: boolean;
  private _state: PinState = 'none';
  private _failed = false;
  private listeners = new Set<() => void>();

  constructor(
    private readonly store: KeyValueStore | null,
    private readonly pinner: ScreenPinner | null,
  ) {
    this._wanted = pinner !== null && this.read();
  }

  /** True where the tablet can pin the app: the switch is shown only there. */
  get available(): boolean {
    return this.pinner !== null;
  }

  /** The grown-up's switch. */
  get wanted(): boolean {
    return this._wanted;
  }

  /** What the tablet last said. */
  get pinned(): boolean {
    return this._state !== 'none';
  }

  /** The tablet would not pin, or stopped answering: the switch went off by itself and the Lock tab says so. */
  get failed(): boolean {
    return this._failed;
  }

  /** The switch is on and the screen is not pinned: the game waits behind its cover. */
  get waiting(): boolean {
    return this._wanted && !this.pinned;
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** The grown-up turns the switch on: the tablet asks to pin at once. */
  async turnOn(): Promise<void> {
    if (!this.pinner) return;
    this._failed = false;
    this.setWanted(true);
    await this.pin();
  }

  /** The grown-up turns it off: the tablet is unpinned, unless whoever manages the tablet holds it. */
  async turnOff(): Promise<void> {
    if (!this.pinner) return;
    const was = this._state;
    this.setWanted(false);
    if (was === 'pinned') {
      try {
        await this.pinner.stop();
      } catch {
        // Already unpinned by the tablet's own buttons.
      }
    }
    await this.refresh();
  }

  /** The cover's button: ask the tablet again. */
  async pin(): Promise<void> {
    if (!this.pinner || !this._wanted) return;
    try {
      await this.pinner.start();
    } catch {
      this.giveUp();
      return;
    }
    await this.refresh();
  }

  /** Ask the tablet whether the screen is pinned now. Called when the app comes back and while it waits. */
  async refresh(): Promise<void> {
    if (!this.pinner) return;
    let next: PinState;
    try {
      next = await this.pinner.state();
    } catch {
      if (this._wanted) this.giveUp();
      return;
    }
    if (next === this._state) return;
    this._state = next;
    this.tell();
  }

  /** A tablet that cannot pin must never leave a child looking at a cover that will not go away. */
  private giveUp(): void {
    this._failed = true;
    this._state = 'none';
    this.setWanted(false);
  }

  private setWanted(on: boolean): void {
    this._wanted = on;
    try {
      this.store?.setItem(STAY_KEY, on ? '1' : '0');
    } catch {
      // A full or blocked store: the switch still holds until the app is closed.
    }
    this.tell();
  }

  private read(): boolean {
    try {
      return this.store?.getItem(STAY_KEY) === '1';
    } catch {
      return false;
    }
  }

  private tell(): void {
    this.listeners.forEach((fn) => fn());
  }
}
