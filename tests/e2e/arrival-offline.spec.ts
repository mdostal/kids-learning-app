import { expect, test, waitFor, type Page } from './test';
import { expectScene } from './helpers';
import { ARRIVAL } from '../../src/core/lantern/arrival';

/*
 * PANT-2667 (docs/plan/arrival-clip-and-exit-moments.md §6): the startup arrival in airplane mode.
 * The device installs once, goes offline and cold-starts. A clip that cannot play (evicted from the
 * precache, or blocked the way iOS Low Power Mode blocks autoplay) gives way to Lite inside the
 * 300 ms stall window, and does so in the same frame as the failure: what is up
 * stays up until Lite has drawn, so no blank frame shows.
 */

/** Install the service worker, then reload so it controls the page. */
async function install(page: Page): Promise<void> {
  await page.goto('./?look=lantern&swoop=0');
  await expectScene(page, 'home');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

interface ArrivalLog {
  states: [string, number][];
  clipShown?: number;
  clipGone?: number;
  clipFailed?: number;
  /**
   * When a probe timer of the stall window, started as the clip went up, actually fired. On a busy
   * machine the page's main thread runs late, so the game's own stall timer fires late by the same
   * amount; this is the soonest Lite could take over there.
   */
  stallProbeFired?: number;
  /** Whether the clip was still on screen when Lite took over. */
  posterUpAtFallback?: boolean;
}

/** Note when each `data-fly-in` value appears, when the clip goes up and down, and when it fails. */
async function watchArrival(page: Page): Promise<void> {
  await page.addInitScript((stallMs) => {
    const log: ArrivalLog = { states: [] };
    (window as unknown as { __arrival: ArrivalLog }).__arrival = log;
    const fail = (e: Event) => {
      if (e.target instanceof HTMLVideoElement) log.clipFailed ??= performance.now();
    };
    document.addEventListener('error', fail, true);
    document.addEventListener('stalled', fail, true);
    new MutationObserver(() => {
      const clip = document.querySelector('[data-flyin="clip"]');
      if (clip && log.clipShown === undefined) {
        log.clipShown = performance.now();
        setTimeout(() => (log.stallProbeFired = performance.now()), stallMs);
      }
      if (!clip && log.clipShown !== undefined && log.clipGone === undefined) log.clipGone = performance.now();
      const state = document.getElementById('game')?.dataset.flyIn;
      if (state && state !== log.states.at(-1)?.[0]) {
        log.states.push([state, performance.now()]);
        if (state === 'lite-fallback') log.posterUpAtFallback = !!clip;
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-fly-in'] });
  }, ARRIVAL.stallMs);
}

const arrivalLog = (page: Page) => page.evaluate(() => (window as unknown as { __arrival: ArrivalLog }).__arrival);

test.describe('the arrival in airplane mode', () => {
  test('a Rich cold start offline with the clip evicted falls back to Lite inside the stall window, with no blank frame', async ({ page, context }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page);
    // Evict the clip (on a build before the render lands, it was never in the install).
    await page.evaluate(async (clip) => {
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const req of await cache.keys()) if (new URL(req.url).pathname.endsWith(`/${clip}`)) await cache.delete(req);
      }
    }, ARRIVAL.clip);
    await context.setOffline(true);
    await watchArrival(page);
    await page.goto('./?look=lantern&quality=rich&swoop=1');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-fly-in', 'done', { timeout: waitFor(10_000) });

    const log = await arrivalLog(page);
    expect(log.states.map(([s]) => s)).toEqual(['3d', 'lite-fallback', 'done']);
    const at = Object.fromEntries(log.states);
    const ms = (n?: number) => (n === undefined ? 'none' : `${n.toFixed(1)} ms`);
    test.info().annotations.push({
      type: 'fallback',
      description: `clip up → lite-fallback ${ms(at['lite-fallback'] - log.clipShown!)}; clip up → stall probe ${ms(log.stallProbeFired === undefined ? undefined : log.stallProbeFired - log.clipShown!)}; clip failure → lite-fallback ${ms(log.clipFailed === undefined ? undefined : at['lite-fallback'] - log.clipFailed)}`,
    });
    // Lite takes over no later than the stall window (plus one frame), counted from the clip going up.
    // The window ends when a timer of that length started then actually fires: a loaded machine runs
    // the page's timers late (682 ms for a 300 ms timer at load 60), and the game's by the same amount.
    expect(log.clipShown).toBeDefined();
    const windowEnd = Math.max(log.clipShown! + ARRIVAL.stallMs, log.stallProbeFired ?? Infinity);
    expect(at['lite-fallback']).toBeLessThanOrEqual(windowEnd + 16 * waitFor(1));
    // The evicted clip fails outright offline, and Lite takes over within one frame of the failure.
    // On a loaded machine the failure can reach the page after the stall timer has already switched
    // to Lite (and the clip has come down, so its error never fires); then Lite came from the timer,
    // which must not have fired before the window was up.
    if (log.clipFailed !== undefined && log.clipFailed <= at['lite-fallback']) {
      expect(at['lite-fallback'] - log.clipFailed).toBeLessThanOrEqual(16);
    } else {
      expect(at['lite-fallback'] - log.clipShown!).toBeGreaterThanOrEqual(ARRIVAL.stallMs - 16);
    }
    // The clip was still up when Lite took over, and came down only after.
    expect(log.posterUpAtFallback).toBe(true);
    expect(log.clipGone).toBeGreaterThanOrEqual(at['lite-fallback']);
    await expect(page.locator('[data-flyin="clip"]')).toHaveCount(0);
    expect(errors).toEqual([]);
    await context.setOffline(false);
  });

  test('a Lite cold start offline plays the Lite arrival and lands', async ({ page, context }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page);
    await context.setOffline(true);
    await watchArrival(page);
    await page.goto('./?look=lantern&quality=lite&swoop=1');
    await expectScene(page, 'home');
    await expect(page.locator('#game')).toHaveAttribute('data-fly-in', 'done', { timeout: waitFor(10_000) });
    const log = await arrivalLog(page);
    expect(log.states.map(([s]) => s)).toEqual(['lite', 'done']);
    expect(log.clipShown).toBeUndefined();
    expect(errors).toEqual([]);
    await context.setOffline(false);
  });

  // t-161: the ground did not answer during the arrival, but the signs and painted things on it did.
  test('a tap on a sign during the arrival speeds it up and sends the guide nowhere', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __tapped?: string };
      new MutationObserver(() => {
        const game = document.getElementById('game');
        if (game?.dataset.flyIn !== 'lite' || w.__tapped) return;
        w.__tapped = 'soon';
        setTimeout(() => {
          const canvas = game.querySelector('canvas')!;
          const box = canvas.getBoundingClientRect();
          const cam = { x: Number(game.dataset.camX), y: Number(game.dataset.camY) };
          const signs = (game.dataset.signs ?? '').split(' ').map((one) => {
            const [id, at] = one.split(':') as [string, string];
            const [x, y] = at.split(',').map(Number) as [number, number];
            return { id, x: x - cam.x, y: y - cam.y };
          });
          const sign = signs.find((one) => one.x > 60 && one.x < 1120 && one.y > 200 && one.y < 640);
          if (!sign) return;
          w.__tapped = `${sign.id} while ${game.dataset.flyIn}`;
          const at = { clientX: box.left + (sign.x / 1180) * box.width, clientY: box.top + (sign.y / 820) * box.height, bubbles: true, cancelable: true };
          canvas.dispatchEvent(new MouseEvent('mousedown', { ...at, buttons: 1 }));
          setTimeout(() => canvas.dispatchEvent(new MouseEvent('mouseup', at)), 60);
        }, 250);
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-fly-in'] });
    });
    await page.goto('./?look=lantern&quality=lite&swoop=1');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-fly-in', 'done', { timeout: waitFor(15_000) });
    expect(await page.evaluate(() => (window as unknown as { __tapped?: string }).__tapped)).toMatch(/^\S+ while lite$/);
    const at = await game.getAttribute('data-guide-at');
    await page.waitForTimeout(waitFor(1_500));
    expect(await game.getAttribute('data-guide-at'), 'the guide stays where he is').toBe(at);
    await expect(game).toHaveAttribute('data-card', 'none');
  });

  test('offline, the precached clip is served whole and in byte ranges (skipped until the clip is rendered)', async ({ page, context, request }) => {
    test.slow();
    const sw = await (await request.get('sw.js')).text();
    test.skip(!sw.includes(`url:"${ARRIVAL.clip}"`), `${ARRIVAL.clip} is not in the install yet (PANT-2725)`);
    const real = await (await request.get(ARRIVAL.clip)).body();
    await install(page);
    await context.setOffline(true);
    const got = await page.evaluate(async (url) => {
      const whole = await fetch(url);
      const part = await fetch(url, { headers: { Range: 'bytes=0-1023' } });
      return { status: whole.status, size: (await whole.arrayBuffer()).byteLength, partStatus: part.status, range: part.headers.get('content-range'), type: part.headers.get('content-type') };
    }, ARRIVAL.clip);
    expect(got).toEqual({ status: 200, size: real.length, partStatus: 206, range: `bytes 0-1023/${real.length}`, type: 'video/mp4' });
    await context.setOffline(false);
  });
});
