import { expect, test } from '@playwright/test';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { expectScene, mapSpot, openMap, tapDesign, tapSpot } from '../e2e/helpers';
import { answerCard, mapSettled, openHomeGame, tapSign } from '../e2e/lantern-helpers';

const OUT = 'docs/media';

test('capture the lantern look: home map, the go-in card, a walk east, Shell Shore on the sand, and a game over the map, at 1180x820', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/lantern-01-home-map.png` });

  await tapSign(page, 'hanukkah');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/lantern-02-go-in-card.png` });
  await answerCard(page, 'stay');

  // A far place, by the map button: the guide walks the trail east and the camera follows, off the
  // village tile and onto the coast, where Shell Shore's games stand on the sand (no card, no hop).
  await openMap(page);
  await tapSpot(page, mapSpot('shore'));
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${OUT}/lantern-03-walking-east.png` });
  const sands = toScreen(TRAIL_NODES.sands);
  await expect(page.locator('#game')).toHaveAttribute('data-guide-at', `${Math.round(sands.x)},${Math.round(sands.y)}`, { timeout: 60_000 });
  await mapSettled(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/lantern-04-shell-shore-on-the-sand.png` });

  await openHomeGame(page, 'shore/shell-sort', 'shell-sort');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/lantern-05-shore-game-over-the-map.png` });
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await expect(page.locator('#game')).toHaveAttribute('data-home-game', 'none');

  // The last game, with the tide pool and its critter in view.
  await openHomeGame(page, 'shore/treasure-map', 'treasure-map');
  await page.waitForTimeout(500);
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await expect(page.locator('#game')).toHaveAttribute('data-home-game', 'none');
  await mapSettled(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/lantern-06-shore-tide-pool.png` });
});
