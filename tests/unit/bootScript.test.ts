// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* tools/boot/boot.js on a page of its own, with a clock and a network the test holds (t-130). */
const source = readFileSync('tools/boot/boot.js', 'utf8');
const SCREEN = '<div id="game"></div><div id="boot"><i class="boot-lantern"></i><button id="boot-again"></button></div>';
const heard: [EventTarget, string, EventListenerOrEventListenerObject, unknown][] = [];
let site = true;
let reloads = 0;
let hidden = false;
const boot = () => document.getElementById('boot')!;
const shown = () => boot().classList.contains('boot-wait');
const step = (v: number) => document.getElementById('game')!.setAttribute('data-boot-progress', String(v));
const hooks = () => window as unknown as { __bootFail(): void; __bootAlive(): void };
/** The test page's errors come from a window that is not the test's `window`, so the script is told where this one is from. */
let crash = (): void => {};
const press = () => document.getElementById('boot-again')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const run = () => {
  const location = { href: 'http://site/', reload: () => void reloads++ };
  const listen = (type: string, f: EventListenerOrEventListenerObject, o?: unknown) => {
    if (type === 'error') crash = () => (f as EventListener)({ target: window } as unknown as Event);
    heard.push([window, type, f, o]);
    window.addEventListener(type, f, o as boolean);
  };
  new Function('window', 'location', 'fetch', 'addEventListener', source)(window, location, () => (site ? Promise.resolve({ ok: true }) : Promise.reject(new Error('no network'))), listen);
};

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = SCREEN;
  sessionStorage.clear();
  site = true;
  reloads = 0;
  hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
});
afterEach(() => {
  for (const [on, type, f, o] of heard.splice(0)) on.removeEventListener(type, f, o as boolean);
  vi.useRealTimers();
});

describe('the script of the loading screen', () => {
  it('waits 45 s for the script and 20 s for the next picture, and takes the button away when the load goes on', async () => {
    run();
    await vi.advanceTimersByTimeAsync(44_000);
    expect(shown()).toBe(false);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(shown()).toBe(true);
    step(0.1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(shown()).toBe(false);
    await vi.advanceTimersByTimeAsync(18_000);
    expect(shown()).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(shown()).toBe(true);
    expect(reloads).toBe(0);
  });

  it('a slow line is not a standstill: parts of files count, and take a button away that came too soon', async () => {
    run();
    step(0.5);
    for (let s = 0; s < 60; s += 10) {
      await vi.advanceTimersByTimeAsync(10_000);
      hooks().__bootAlive();
      expect(shown()).toBe(false);
    }
    await vi.advanceTimersByTimeAsync(24_000);
    expect(shown()).toBe(true);
    hooks().__bootAlive();
    expect(shown()).toBe(false);
  });

  it('time out of sight does not count', async () => {
    run();
    step(0.5);
    await vi.advanceTimersByTimeAsync(2_000);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(60_000);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(shown()).toBe(false);
  });

  it('a crash straight after a step keeps its button, whatever parts still come in', async () => {
    run();
    await vi.advanceTimersByTimeAsync(3_000);
    step(0.95);
    crash();
    await vi.advanceTimersByTimeAsync(2_500);
    expect(shown()).toBe(true);
    hooks().__bootAlive();
    expect(shown()).toBe(true);
  });

  it('a file that fails before the screen is there still brings the button', async () => {
    document.body.innerHTML = '';
    Object.defineProperty(document, 'readyState', { configurable: true, get: () => 'loading' });
    run();
    hooks().__bootFail();
    document.body.innerHTML = SCREEN;
    delete (document as unknown as Record<string, unknown>).readyState;
    await vi.advanceTimersByTimeAsync(3_000);
    expect(shown()).toBe(true);
  });

  it('a press with no network ends on a whole turn of the arrow and can be pressed again; it counts as a try', async () => {
    run();
    site = false;
    hooks().__bootFail();
    await vi.advanceTimersByTimeAsync(1_600);
    press();
    await vi.advanceTimersByTimeAsync(1_100);
    expect(boot().classList.contains('boot-try')).toBe(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(boot().classList.contains('boot-try')).toBe(false);
    expect(shown()).toBe(true);
    expect(sessionStorage.getItem('kla.boot-pressed')).toBe('1');
    expect(reloads).toBe(0);
    site = true;
    press();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloads).toBe(1);
  });

  it('a load that finishes during a press is left alone', async () => {
    run();
    step(0.5);
    await vi.advanceTimersByTimeAsync(24_000);
    press();
    boot().classList.add('boot-done');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(reloads).toBe(0);
  });

  it('the network coming back loads it again at once, and only once a visit', async () => {
    run();
    site = false;
    hooks().__bootFail();
    await vi.advanceTimersByTimeAsync(11_000);
    expect(reloads).toBe(0);
    site = true;
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(reloads).toBe(1);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(reloads).toBe(1);
  });
});
