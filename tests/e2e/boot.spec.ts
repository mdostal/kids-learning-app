import { expect, test, SCALE, type Page } from './test';
import { expectScene } from './helpers';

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

  test('the classic look fills the bar too and the boot screen goes', async ({ page }) => {
    await watchBoot(page);
    await page.goto('./?look=classic');
    await expectScene(page, 'hub');
    expectBarFilled(await bootLog(page));
    await expect(page.locator('#boot')).toHaveCount(0);
  });
});
