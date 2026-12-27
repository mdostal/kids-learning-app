/*
 * A clock that only moves when it is told to, for playing a dialog in a bare page: a made-up child's
 * five minutes pass in a moment, and every wait of the screen (something moving, a celebration, a
 * line being said) falls where it would. It stands in for the page's timers and Date.now while installed,
 * and for its animation frames: one every 16 ms, as a screen draws them.
 */

interface Timer {
  id: number;
  at: number;
  fn: () => void;
  every?: number;
}

export interface FakeClock {
  now(): number;
  /** Let this much time pass: every timer due in it runs, in order. */
  advance(ms: number): void;
  /** How many timers have run so far: unchanged means nothing happened in the page since it was last read. */
  ran(): number;
  /** What a timer threw while it ran (a page would report it as an error). */
  readonly errors: unknown[];
  /** Give the page its own timers back. */
  uninstall(): void;
}

/** The time between two animation frames. */
const FRAME_MS = 16;

export function fakeClock(start = Date.UTC(2027, 0, 4, 9)): FakeClock {
  let now = start;
  let ids = 0;
  let timers: Timer[] = [];
  let ran = 0;
  const errors: unknown[] = [];
  const set = (fn: unknown, ms: unknown, every: boolean): number => {
    const wait = Math.max(0, Number(ms) || 0);
    const id = ++ids;
    if (typeof fn === 'function') timers.push({ id, at: now + wait, fn: fn as () => void, every: every ? Math.max(1, wait) : undefined });
    return id;
  };
  const clear = (id: unknown): void => {
    timers = timers.filter((t) => t.id !== id);
  };
  const fakes = {
    setTimeout: (fn: unknown, ms?: unknown) => set(fn, ms, false),
    setInterval: (fn: unknown, ms?: unknown) => set(fn, ms, true),
    clearTimeout: clear,
    clearInterval: clear,
    requestAnimationFrame: (fn: unknown) => set(typeof fn === 'function' ? () => (fn as (t: number) => void)(now) : undefined, FRAME_MS, false),
    cancelAnimationFrame: clear,
  };
  type Host = Record<keyof typeof fakes, unknown>;
  const g = globalThis as unknown as Host & { window?: Host };
  const hosts = [g as Host, ...(g.window && g.window !== (g as unknown) ? [g.window] : [])];
  const kept = hosts.map((h) => ({ h, was: { setTimeout: h.setTimeout, setInterval: h.setInterval, clearTimeout: h.clearTimeout, clearInterval: h.clearInterval, requestAnimationFrame: h.requestAnimationFrame, cancelAnimationFrame: h.cancelAnimationFrame } }));
  for (const h of hosts) Object.assign(h, fakes);
  const realNow = Date.now;
  Date.now = () => now;

  return {
    now: () => now,
    advance(ms) {
      const until = now + Math.max(0, ms);
      for (;;) {
        const due = timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        now = Math.max(now, due.at);
        if (due.every) due.at = now + due.every;
        else clear(due.id);
        ran++;
        try {
          due.fn();
        } catch (e) {
          errors.push(e);
        }
      }
      now = until;
    },
    ran: () => ran,
    errors,
    uninstall() {
      for (const { h, was } of kept) Object.assign(h, was);
      Date.now = realNow;
    },
  };
}
