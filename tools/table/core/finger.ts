/*
 * Real touches for the finger part of the table check (docs/dev.md "The table check"): what a
 * finger does that a test's tap does not. A test's tap is a press and a lift in one frame; a
 * child's finger stays down, slides, comes back twice, and is seldom alone. Every touch here goes
 * to the browser as touch events (through its debugging port), so the page gets what a tablet
 * sends: touch events, the pointer events made from them, and a click only when the browser itself
 * decides the touch was a tap.
 *
 * Nothing here knows a game. The idea of the held press is tests/e2e/helpers.ts holdDesign.
 */
import type { CDPSession, Page } from '@playwright/test';

/** Where the page keeps the touches of a double tap while it is made. */
const SEEN = '__tableDoubleTap';

export interface Point {
  x: number;
  y: number;
}

/** A contact: where it is, and (for a wide contact, a thumb or the side of a hand) how big. */
interface Contact extends Point {
  id: number;
  radiusX?: number;
  radiusY?: number;
}

export interface Finger {
  /** A press and a lift with no time between them: what a test's tap sends. */
  tap(at: Point): Promise<void>;
  /** A press that stays down for `ms` and lifts in the same place. `radius`: a wide contact. */
  hold(at: Point, ms: number, radius?: number): Promise<void>;
  /** A press that slides from `from` to `to` in small steps, then lifts. */
  slide(from: Point, to: Point, opts?: { stepPx?: number; stepMs?: number }): Promise<void>;
  /**
   * Two taps in the same place, `gapMs` apart. Returns the gap the page saw, from the first lift to
   * the second press: every message to a busy browser takes its time, so it can be longer.
   */
  doubleTap(at: Point, gapMs: number): Promise<number>;
  /** One finger rests at `rest`; while it is down a second one taps `at` and lifts; then the first lifts. */
  second(rest: Point, at: Point, opts?: { restMs?: number; tapMs?: number }): Promise<void>;
  /** Two fingers land at the same moment, stay `ms`, and lift together. */
  together(a: Point, b: Point, ms: number): Promise<void>;
  /** A finger that stays down for `ms` and trembles by a pixel or two, as a resting hand does. */
  resting(at: Point, ms: number): Promise<void>;
  done(): Promise<void>;
}

export async function finger(page: Page): Promise<Finger> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Contact[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const one = (at: Point, radius?: number): Contact => ({ x: at.x, y: at.y, id: 0, ...(radius ? { radiusX: radius, radiusY: radius } : {}) });
  const wait = (ms: number) => page.waitForTimeout(ms);
  const tap = async (at: Point) => {
    await send('touchStart', [one(at)]);
    await send('touchEnd', []);
  };
  return {
    tap,
    async hold(at, ms, radius) {
      await send('touchStart', [one(at, radius)]);
      await wait(ms);
      await send('touchEnd', []);
    },
    async slide(from, to, { stepPx = 10, stepMs = 16 } = {}) {
      const steps = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / stepPx));
      await send('touchStart', [one(from)]);
      for (let i = 1; i <= steps; i++) {
        await wait(stepMs);
        await send('touchMove', [one({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps })]);
      }
      await wait(stepMs);
      await send('touchEnd', []);
    },
    async doubleTap(at, gapMs) {
      // The page notes when the touches come, so the gap it saw can be told (found 12-28: asked for
      // 300 ms, on a busy machine the second tap came over 600 ms after the first lift).
      await page.evaluate((key) => {
        const seen: { type: string; at: number }[] = [];
        const note = (e: Event) => void seen.push({ type: e.type, at: e.timeStamp });
        for (const type of ['touchstart', 'touchend']) window.addEventListener(type, note, true);
        (window as unknown as Record<string, unknown>)[key] = { seen, stop: () => ['touchstart', 'touchend'].forEach((type) => window.removeEventListener(type, note, true)) };
      }, SEEN);
      await tap(at);
      // The gap is timed here: a wait asked of the page would be one message more.
      await new Promise((done) => setTimeout(done, gapMs));
      await tap(at);
      return page.evaluate((key) => {
        const { seen, stop } = (window as unknown as Record<string, { seen: { type: string; at: number }[]; stop: () => void }>)[key];
        stop();
        const lift = seen.find((s) => s.type === 'touchend');
        const press = seen.filter((s) => s.type === 'touchstart')[1];
        return lift && press ? Math.round(press.at - lift.at) : Infinity;
      }, SEEN);
    },
    async second(rest, at, { restMs = 300, tapMs = 80 } = {}) {
      const first: Contact = { ...rest, id: 0 };
      await send('touchStart', [first]);
      await wait(restMs);
      await send('touchStart', [first, { ...at, id: 1 }]);
      await wait(tapMs);
      await send('touchEnd', [first]);
      await wait(restMs);
      await send('touchEnd', []);
    },
    async together(a, b, ms) {
      await send('touchStart', [{ ...a, id: 0 }, { ...b, id: 1 }]);
      await wait(ms);
      await send('touchEnd', []);
    },
    async resting(at, ms) {
      await send('touchStart', [one(at)]);
      const tremble = [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 2 }, { x: -1, y: 1 }, { x: 0, y: 0 }];
      for (let t = 0, i = 0; t < ms; t += 100, i++) {
        await wait(100);
        const d = tremble[i % tremble.length];
        await send('touchMove', [one({ x: at.x + d.x, y: at.y + d.y })]);
      }
      await send('touchEnd', []);
    },
    done: () => cdp.detach(),
  };
}

/** One event the page was sent. */
export interface Sent {
  type: string;
  /** Milliseconds since the listening began. */
  t: number;
  x?: number;
  y?: number;
  /** On which thing (its name for a screen reader, or its tag). */
  on: string;
  pointerId?: number;
  primary?: boolean;
  /** The contact's size as the page is told it. */
  w?: number;
  h?: number;
  /** How many fingers are down, for a touch event. */
  touches?: number;
}

const EVENTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click', 'contextmenu', 'dblclick'];

/** Start writing down every touch, pointer and click event the page is sent. */
export async function listen(page: Page): Promise<void> {
  await page.evaluate((types) => {
    const w = window as unknown as { __tableSent?: Sent[]; __tableSince?: number; __tableListening?: boolean };
    w.__tableSent = [];
    w.__tableSince = performance.now();
    if (w.__tableListening) return;
    w.__tableListening = true;
    for (const type of types) {
      document.addEventListener(
        type,
        (e) => {
          const el = e.target as Element | null;
          const p = e as PointerEvent;
          const t = e as TouchEvent;
          const touch = t.changedTouches?.[0];
          w.__tableSent!.push({
            type,
            t: Math.round(performance.now() - (w.__tableSince ?? 0)),
            x: Math.round(touch ? touch.clientX : p.clientX),
            y: Math.round(touch ? touch.clientY : p.clientY),
            on: el?.closest('button')?.getAttribute('aria-label') ?? el?.tagName.toLowerCase() ?? '',
            pointerId: p.pointerId,
            primary: p.isPrimary,
            w: touch ? Math.round(touch.radiusX * 2) : p.width === undefined ? undefined : Math.round(p.width),
            h: touch ? Math.round(touch.radiusY * 2) : p.height === undefined ? undefined : Math.round(p.height),
            touches: t.touches?.length,
          });
        },
        { capture: true, passive: true },
      );
    }
  }, EVENTS);
}

/** The events written down since listen(), in order. */
export async function sent(page: Page): Promise<Sent[]> {
  return page.evaluate(() => (window as unknown as { __tableSent?: Sent[] }).__tableSent ?? []);
}

/** One thing a finger can aim at, measured. */
export interface Reach {
  name: string;
  /** Which group it belongs to (the selector's name), and which one of the group it is, from 0. */
  group: string;
  n: number;
  w: number;
  h: number;
  /** All of it is inside the window. */
  inside: boolean;
  /** The points, of its middle and four inner points, that belong to something else, and to what. */
  missed: { x: number; y: number; hit: string }[];
}

/**
 * Rules 4 and 5: every button under `root`, with its size, and whether a tap at its middle and at
 * four points a quarter in from its corners reaches it. `groups` names the buttons by selector.
 * `mayCover`: things that may lie over what they stand on (a figure standing on its square).
 */
export async function reach(page: Page, root: string, groups: Record<string, string>, mayCover = ''): Promise<Reach[]> {
  return page.evaluate(
    ({ root, groups, mayCover }) => {
      const host = document.querySelector(root);
      const out: Reach[] = [];
      if (!host) return out;
      for (const [group, selector] of Object.entries(groups)) {
        const all = [...host.querySelectorAll<HTMLElement>(selector)];
        for (const [n, el] of all.entries()) {
          if (el.closest('[hidden]')) continue;
          const r = el.getBoundingClientRect();
          const missed: Reach['missed'] = [];
          for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
            const [x, y] = [r.x + r.width * fx, r.y + r.height * fy];
            const hit = document.elementFromPoint(x, y);
            if (hit && (el.contains(hit) || (mayCover && hit.closest(mayCover)))) continue;
            missed.push({ x: Math.round(x), y: Math.round(y), hit: hit ? (hit.closest('button')?.getAttribute('aria-label') ?? hit.tagName.toLowerCase() + (hit.className ? '.' + String(hit.className).split(' ')[0] : '')) : 'nothing (outside the window)' });
          }
          out.push({ name: el.getAttribute('aria-label') ?? '', group, n, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, missed });
        }
      }
      return out;
    },
    { root, groups, mayCover },
  );
}

/** A point of the screen that is no button: where a hand rests without pressing anything. */
export async function restingPlace(page: Page, root: string): Promise<Point | null> {
  return page.evaluate((root) => {
    const host = document.querySelector(root);
    if (!host) return null;
    const r = host.getBoundingClientRect();
    // Down the left edge, then along the bottom: the first point that belongs to the screen and to no button.
    const tries: [number, number][] = [];
    for (let k = 1; k < 10; k++) tries.push([r.left + 8, r.top + (r.height * k) / 10]);
    for (let k = 1; k < 10; k++) tries.push([r.left + (r.width * k) / 10, r.bottom - 8]);
    for (const [x, y] of tries) {
      const hit = document.elementFromPoint(x, y);
      if (hit && host.contains(hit) && !hit.closest('button')) return { x, y };
    }
    return null;
  }, root);
}
