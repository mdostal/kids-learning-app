import { expect, test } from '@playwright/test';
import { expectScene, mapSpot, openMap, tapSpot } from '../e2e/helpers';
import { answerCard, tapSign } from '../e2e/lantern-helpers';

const OUT = 'docs/media';

test('capture the lantern look: home map, the go-in card, a walk east, and into a place, at 1180x820', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/lantern-01-home-map.png` });

  await tapSign(page, 'letters');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/lantern-02-go-in-card.png` });
  await answerCard(page, 'stay');

  // A far place, by the map button: the guide walks the trail east and the camera follows.
  await openMap(page);
  await tapSpot(page, mapSpot('shore'));
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${OUT}/lantern-03-walking-east.png` });
  await expect(page.locator('#game')).toHaveAttribute('data-card', 'shore', { timeout: 30_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/lantern-04-far-sign-card.png` });
  await answerCard(page, 'go');
  await expectScene(page, 'world:shore');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/lantern-05-inside-shell-shore.png` });
});
