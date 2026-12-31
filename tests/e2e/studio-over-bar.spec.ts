import { HUD } from '../../src/core/layout';
import { paintedPlace } from '../../src/core/lantern/places';
import { expectScene, openMap, tapDesign, tapMapPlace } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * A studio lies over its place, and the top bar's buttons are still under it. A tap in the studio is the studio's
 * alone: closing the Cobbler Nook also opened the picture map, whose button lies under its × (found 12-30).
 * The studios a sign opens do this in one step (openStudioOver); those here are opened by a place in its own way.
 */
test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

/** Open a studio by a tap at `at`, tap where the map's and the sound's buttons lie under it, and see that neither heard. */
async function tapsStayIn(page: Page, dialog: string, at: { x: number; y: number }): Promise<void> {
  const game = page.locator('#game');
  const studio = page.locator(`dialog.${dialog}`);
  const place = await game.getAttribute('data-place');
  const muted = await game.getAttribute('data-muted');
  for (const under of [HUD.map, HUD.mute]) {
    await expect(async () => {
      if (!(await studio.isVisible())) await tapDesign(page, at.x, at.y);
      await expect(studio).toBeVisible({ timeout: 2500 });
    }).toPass({ timeout: waitFor(20_000) });
    await tapDesign(page, under.x, under.y);
    await page.waitForTimeout(700);
    await expect(game, 'the picture map').not.toHaveAttribute('data-map', '1');
    expect(await game.getAttribute('data-muted'), 'the sound').toBe(muted);
  }
  // The studio closed: the bar's buttons answer again.
  await page.evaluate((name) => document.querySelector<HTMLDialogElement>(`dialog.${name}`)?.close(), dialog);
  await expect(studio).toBeHidden();
  await expect(game).toHaveAttribute('data-place', place!);
  await openMap(page);
}

for (const [name, at] of [
  ['cobbler', paintedPlace('house', 'main')!.props!.cobbler!],
  ['dollhouse', paintedPlace('house', 'main')!.props!.dollhouse!],
  ['clinic', { x: 873, y: 172 }],
] as const) {
  test(`${name}: the top bar under it hears no tap`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'house' }] }));
    });
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await tapSign(page, 'house');
    await answerCard(page, 'go');
    await expectScene(page, 'world:house');
    await tapsStayIn(page, name, at);
  });
}

test('glasshouse: the top bar under it hears no tap', async ({ page }) => {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(page.locator('#game')).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await tapsStayIn(page, 'glasshouse', { x: 600, y: 206 });
});
