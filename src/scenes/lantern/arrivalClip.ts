/**
 * Plays the pre-rendered arrival clip and decides when it is done or stuck (plan §3.4). Only the
 * `<video>` calls it needs, so the unit tests can hand it a stand-in.
 */
import { ARRIVAL, clipStuck, tapAction } from '../../core/lantern/arrival';

export interface ClipVideo {
  play(): Promise<void> | void;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
  addEventListener(type: 'ended' | 'error' | 'stalled', fn: () => void): void;
  currentTime: number;
  readonly duration: number;
  playbackRate: number;
}

export interface ClipClock {
  now(): number;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

export interface ClipCallbacks {
  /** The clip reached its held landing frame (or a second tap jumped there): time for the match-cut. */
  readonly onCut: () => void;
  /** The clip cannot play (Low Power Mode, decode error, not cached): switch to the Lite path. */
  readonly onStuck: () => void;
}

export interface ClipControl {
  /** A tap anywhere over the clip: the first plays it 2.5× faster, the next jumps to the cut. */
  tap(): void;
  cancel(): void;
}

const browserClock: ClipClock = {
  now: () => performance.now(),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id),
};

export function playClip(video: ClipVideo, cb: ClipCallbacks, clock: ClipClock = browserClock, stallMs: number = ARRIVAL.stallMs): ClipControl {
  let settled = false;
  let taps = 0;
  const started = clock.now();
  const settle = (fn: () => void): void => {
    if (settled) return;
    settled = true;
    clock.clearTimeout(check);
    clock.clearTimeout(cap);
    fn();
  };
  const stuck = (p: Parameters<typeof clipStuck>[0]): void => {
    if (clipStuck(p)) settle(cb.onStuck);
  };
  const probe = () => ({ stallMs, sinceMs: clock.now() - started, currentTime: video.currentTime });

  video.addEventListener('ended', () => settle(cb.onCut));
  video.addEventListener('error', () => stuck({ ...probe(), errored: true }));
  video.addEventListener('stalled', () => stuck({ ...probe(), stalledEarly: video.currentTime <= 0 }));
  const check = clock.setTimeout(() => stuck({ ...probe(), sinceMs: Math.max(stallMs, clock.now() - started) }), stallMs);
  // A clip that stops partway (and never ends) still gives way to the map.
  const cap = clock.setTimeout(() => settle(cb.onCut), ARRIVAL.clipMaxMs);
  try {
    const playing = video.play();
    if (playing) playing.catch(() => stuck({ ...probe(), playRejected: true }));
  } catch {
    stuck({ ...probe(), playRejected: true });
  }

  return {
    tap() {
      if (settled) return;
      if (tapAction(taps++) === 'speed') {
        video.playbackRate = ARRIVAL.fastForward;
        return;
      }
      if (Number.isFinite(video.duration)) video.currentTime = Math.max(0, video.duration - ARRIVAL.holdS);
      settle(cb.onCut);
    },
    cancel() {
      settled = true;
      clock.clearTimeout(check);
      clock.clearTimeout(cap);
    },
  };
}

/** Let go of the clip so iOS frees the hardware decoder. */
export function releaseClip(video: ClipVideo): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}
