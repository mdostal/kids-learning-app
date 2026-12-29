import { expect, test } from './test';
import { expectScene, passGate, SPOTS, tapSpot } from './helpers';

/**
 * The page's own small motions (src/ui/motion.ts, PANT-3766) in the real page: its CSS is loaded, the grown-up tabs'
 * pill glides from one tab to the next, and reduced motion makes every move instant.
 */

/** Where the pill sits and how long it takes to move there. */
const pillState = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const pill = document.querySelector<HTMLElement>('#parent .p-tabs > .mt-pill')!;
    const picked = document.querySelector<HTMLElement>('#parent .p-tab[aria-selected="true"]')!;
    return { pillX: pill.style.getPropertyValue('--mt-pill-x'), tabX: `${picked.offsetLeft}px`, glide: getComputedStyle(pill).transitionDuration, ready: 'ready' in pill.dataset };
  });

test('the grown-up tabs glide one pill to the picked tab', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'hub');
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);

  const bar = page.locator('#parent .p-tabs');
  await expect(bar).toHaveClass(/mt-pill-list/);
  await expect(bar.locator('> .mt-pill')).toHaveCount(1);
  await expect.poll(() => pillState(page)).toMatchObject({ ready: true });
  let s = await pillState(page);
  expect(s.pillX).toBe(s.tabX);
  expect(s.glide).toContain('0.22s');

  await page.locator('#parent [data-tab="device"]').click();
  await expect(page.locator('#parent [data-tab="device"]')).toHaveAttribute('aria-selected', 'true');
  s = await pillState(page);
  expect(s.pillX).toBe(s.tabX);
  // The same bar, so the pill moved rather than being drawn again in its new place.
  await expect(bar.locator('> .mt-pill')).toHaveCount(1);
});

test('reduced motion makes the kit instant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expectScene(page, 'hub');
  const base = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--mt-duration-base').trim());
  // The production build minifies `0ms` to `0s`, so compare the duration as a number, not as text.
  expect(base).toMatch(/^[\d.]+m?s$/);
  expect(parseFloat(base)).toBe(0);
  // Calm is off for a new child: the kit follows the device, so the app sets no data-motion of its own.
  await expect(page.locator('html')).not.toHaveAttribute('data-motion', /./);
});
