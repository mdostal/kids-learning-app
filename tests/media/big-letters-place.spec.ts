import { expect, test } from '@playwright/test';
import { expectScene, mapSpot, openMap, tapDesign, tapSpot } from '../e2e/helpers';
import { answerCard } from '../e2e/lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';
import { writeToEnd } from '../e2e/trace';

const OUT = 'docs/media';

/**
 * Big Letters as a place (lantern look): the writing cabin, where each game is
 * a thing in the room. Shots: arriving, walking to the ladybug, its game open
 * with its name plate, and back in the room with the star earned.
 */
test('capture the Big Letters cabin', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
  });
  const place = paintedPlace('writing', 'main')!;
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await openMap(page);
  await tapSpot(page, mapSpot('writing'));
  await expect(page.locator('#game')).toHaveAttribute('data-card', 'writing', { timeout: 30_000 });
  await answerCard(page, 'go');
  await expectScene(page, 'world:writing');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/place-big-letters-1-arrive.png` });

  const bug = place.spots['warm-up-lines']!;
  await tapDesign(page, bug.x, bug.y);
  await page.waitForTimeout(650);
  await page.screenshot({ path: `${OUT}/place-big-letters-2-walk.png` });
  await expect(page.locator('#game')).toHaveAttribute('data-game', 'warm-up-lines', { timeout: 20_000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/place-big-letters-3-game.png` });
  await writeToEnd(page, 'warm-up-lines');
  await expect(page.locator('#game')).toHaveAttribute('data-earned', 'warm-up-lines', { timeout: 30_000 });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `${OUT}/place-big-letters-4-star.png` });
});
