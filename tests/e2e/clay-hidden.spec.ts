import { expect, test } from './test';
import { expectScene, tapDesign, welcomed } from './helpers';
import { CLAY_HUT_OPEN } from '../../src/core/lantern/clay';

/*
 * The Riverbank Clay Hut is closed until its revamp (founder, 12-22; triage t-073): its sign does not
 * stand in Picture Pond, and a tap where it stood opens nothing. Since ow-18 only a child a grown-up has locked to the
 * room meets it. When CLAY_HUT_OPEN goes back to true this file goes, and the hut gets a spec of its own.
 */
test.use({ viewport: { width: 1024, height: 768 } });

test('Picture Pond has no Clay Hut sign, and a tap where it stood opens nothing', async ({ page }) => {
  expect(CLAY_HUT_OPEN).toBe(false);
  await page.addInitScript(() => localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'world', worldId: 'letters', zoneId: 'picture-pond' })));
  await page.goto('./?look=lantern');
  const game = page.locator('#game');
  await expectScene(page, 'world:letters:picture-pond');
  await expect(game).toHaveAttribute('data-place', 'picture-pond-clearing');
  await welcomed(page);
  // Where the sign stood (src/scenes/lantern/studioSigns.ts, `clay`): on the far bank, between the bubble and the lily pad.
  await tapDesign(page, 680, 255);
  await page.waitForTimeout(1500);
  await expect(page.getByRole('dialog', { name: 'Riverbank Clay Hut' })).toHaveCount(0);
  expect(await game.getAttribute('data-studio')).not.toBe('clay');
  await expectScene(page, 'world:letters:picture-pond');
});
