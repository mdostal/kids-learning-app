import { expect, test, SCALE, type Page } from './test';
import { expectScene, tapDesign } from './helpers';

/** C6: the first motion on the boot screen must come within this long of the page starting to load. */
const MOTION_MS = 300;

interface BootLog {
  /** Page time (ms since navigation) the lantern was first seen in two different places. */
  movedAt: number | null;
  /**
   * Every value data-boot-progress (with whether the bar was on screen) and data-scene took, in
   * order. Kept as one list because the observer hears changes in batches, after both have landed.
   */
  changes: ({ scene: string } | { progress: number; bar: boolean })[];
}

/** Watches the boot from the first byte: the lantern's motion each frame and every change on the game element. */
async function watchBoot(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const log: BootLog = { movedAt: null, changes: [] };
    (window as unknown as { bootLog: BootLog }).bootLog = log;
    let first: string | null = null;
    const frame = (): void => {
      const lantern = document.querySelector('#boot .boot-lantern');
      if (lantern) {
        const at = getComputedStyle(lantern).transform;
        if (first === null) first = at;
        else if (at !== first && log.movedAt === null) log.movedAt = performance.now();
      }
      if (log.movedAt === null && document.getElementById('boot') !== null) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    new MutationObserver((changes) => {
      for (const c of changes) {
        const el = c.target as HTMLElement;
        if (el.id !== 'game') continue;
        // The value each change set is the next change's old value, or the element's value for the last one.
        const later = changes.slice(changes.indexOf(c) + 1).find((n) => n.target === el && n.attributeName === c.attributeName);
        const value = later ? (later.oldValue ?? '') : (el.getAttribute(c.attributeName!) ?? '');
        if (c.attributeName === 'data-scene') log.changes.push({ scene: value });
        else {
          const bar = document.querySelector('#boot .boot-bar')?.getBoundingClientRect();
          log.changes.push({ progress: Number(value), bar: !!bar && bar.width > 0 && bar.height > 0 });
        }
      }
    }).observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-scene', 'data-boot-progress'] });
  });
}

function bootLog(page: Page): Promise<BootLog> {
  return page.evaluate(() => (window as unknown as { bootLog: BootLog }).bootLog);
}

/** The bar climbed (never back) to 1 while on screen, and reached 1 before any place showed. */
function expectBarFilled(log: BootLog): void {
  const firstScene = log.changes.findIndex((c) => 'scene' in c);
  const shown = log.changes.slice(0, firstScene < 0 ? undefined : firstScene);
  const progress = log.changes.filter((c) => 'progress' in c);
  const values = progress.map((p) => p.progress);
  expect(values.length, `progress ${values.join(' -> ')}`).toBeGreaterThanOrEqual(3);
  values.forEach((v, i) => i > 0 && expect(v, `progress ${values.join(' -> ')}`).toBeGreaterThan(values[i - 1]));
  expect(values[values.length - 1]).toBe(1);
  expect(progress.every((p) => p.bar), 'the bar is on screen until it is full').toBe(true);
  expect(shown.filter((c) => 'progress' in c).length, 'full before the first place shows').toBe(progress.length);
}

test.describe('boot screen (C6)', () => {
  test.use({ pinLook: null });

  test('the lantern moves within 300 ms and the bar fills to the end before the Lantern home map shows', async ({ page }) => {
    await watchBoot(page);
    await page.goto('./');
    // From the first byte: the boot screen is up with an empty bar.
    await expect(page.locator('#game')).toHaveAttribute('data-boot-progress', /.+/);
    await expectScene(page, 'home');
    const log = await bootLog(page);
    expect(log.movedAt, 'the lantern never moved').not.toBeNull();
    // Stretched on a busy machine like every wait here; scripts/deploy-check.mjs holds the deployed site to 300 ms on a GPU.
    expect(log.movedAt!).toBeLessThanOrEqual(MOTION_MS * SCALE);
    expectBarFilled(log);
    expect(log.changes.find((c) => 'scene' in c)).toEqual({ scene: 'home' });
    // The boot screen fades and goes, leaving the map to the child.
    await expect(page.locator('#boot')).toHaveCount(0);
    await expect(page.locator('#game')).toHaveAttribute('data-boot-progress', '1');
  });

  test('panes clear and lanterns light in step with the loading, in the rectangle the game uses, and the stylesheet never holds the first paint', async ({ page }) => {
    // Every script and the stylesheet held back: the first paint and its motion come from the page alone.
    await page.route(/\.(js|css)$/, (route) => route.abort());
    for (const [width, height] of [[1180, 820], [844, 390], [390, 844]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('./');
      const set = (value: number) => page.evaluate((v) => document.getElementById('boot')!.style.setProperty('--boot-progress', String(v)), value);
      const seen = (what: 'frost' | 'lit') => page.evaluate((w) => [...document.querySelectorAll(`.boot-${w}`)].map((e) => Math.round(Number(getComputedStyle(e).opacity) * 100) / 100), what);
      await expect.poll(() => seen('frost')).toEqual([0.97, 0.97, 0.97, 0.97]);
      expect(await seen('lit')).toEqual([0, 0, 0, 0]);
      // Two panes clear and their lanterns lit, the third on its way (0.705 - 0.5) / 0.235, the last untouched.
      await set(0.5);
      await expect.poll(() => seen('frost')).toEqual([0, 0, 0.87, 0.97]);
      await expect.poll(() => seen('lit')).toEqual([1, 1, 0, 0]);
      await set(0.95);
      await expect.poll(() => seen('frost')).toEqual([0, 0, 0, 0]);
      await expect.poll(() => seen('lit')).toEqual([1, 1, 1, 1]);
      // Everything that counts is on screen, and the grown view is the game's rectangle (Phaser FIT, centred).
      const inside = await page.evaluate(() => [...document.querySelectorAll('.boot-window, .boot-light, .boot-guide')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.width > 8; }));
      expect(inside, `${width}x${height}`).toBe(true);
      await page.evaluate(() => document.getElementById('boot')!.classList.add('boot-done'));
      // An upright touch screen: the page is a quarter turn round (stay-wide.spec.ts), so the game's rectangle stands along the long side.
      const [w, h] = width < height ? [820, 1180] : [1180, 820];
      const scale = Math.min(width / w, height / h);
      const off = (): Promise<number> =>
        page.evaluate(
          (want) => {
            const r = document.querySelector('.boot-view')!.getBoundingClientRect();
            return Math.max(Math.abs(r.x - want.x), Math.abs(r.y - want.y), Math.abs(r.width - want.width), Math.abs(r.height - want.height));
          },
          { x: (width - w * scale) / 2, y: (height - h * scale) / 2, width: w * scale, height: h * scale },
        );
      await expect.poll(off, { message: `the grown view at ${width}x${height}` }).toBeLessThan(2);
    }
  });

  test('reduced motion: nothing travels, hops, falls or grows', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route(/\.(js|css)$/, (route) => route.abort());
    await page.goto('./');
    const moving = await page.evaluate(() => {
      document.getElementById('boot')!.classList.add('boot-done');
      return document.getAnimations().flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k))).filter((k) => k === 'transform');
    });
    expect(moving).toEqual([]);
    expect(await page.locator('#boot .boot-window').evaluate((e) => getComputedStyle(e).transform)).toBe('none');
  });

  test('the boot screen is up until the opening clip or its stand-in shows, then goes', async ({ page }) => {
    await page.addInitScript(() => {
      const log: { state: string; boot: boolean }[] = [];
      (window as unknown as { hand: typeof log }).hand = log;
      new MutationObserver(() => {
        const state = document.getElementById('game')?.dataset.flyIn;
        if (state && state !== log.at(-1)?.state) log.push({ state, boot: !!document.querySelector('#boot:not(.boot-gone)') });
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-fly-in'] });
    });
    await page.goto('./?swoop=1');
    await expect(page.locator('#game')).toHaveAttribute('data-fly-in', 'done', { timeout: 15_000 * SCALE });
    const log = await page.evaluate(() => (window as unknown as { hand: { state: string; boot: boolean }[] }).hand);
    expect(log[0].boot, 'the map must not blink between the boot screen and the arrival').toBe(true);
    await expect(page.locator('#boot')).toHaveCount(0);
  });

  test('two children on the tablet: the picker follows the boot screen in the painted look, and the game runs on', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }, { id: 'c2', badge: 'owl', done: [] }] }));
    });
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1');
    await expect(page.locator('#boot')).toHaveCount(0);
    // The game stopped here before: the picker drew a picture the home map had just replaced.
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
    // The badges sit in one row, 240 px apart, centred: the owl is right of the middle.
    await tapDesign(page, 590 + 120, 550);
    await expect(game).toHaveAttribute('data-who', '0');
    expect(errors).toEqual([]);
  });

  test('the classic look fills the bar too and the boot screen goes', async ({ page }) => {
    await watchBoot(page);
    await page.goto('./?look=classic');
    await expectScene(page, 'hub');
    expectBarFilled(await bootLog(page));
    await expect(page.locator('#boot')).toHaveCount(0);
  });
});
