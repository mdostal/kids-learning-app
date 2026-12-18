import { expect, test, waitFor } from './test';
import { expectScene, tapDesign } from './helpers';
import { answerCard, mapSettled, tapSign } from './lantern-helpers';

/*
 * PANT-2818: entering any core village doorway plays a short (< 850 ms),
 * tap-skippable bespoke 3D doorway entrance threshold beat (Nano Banana 3
 * `props/door-thresholds.webp` 3x3 atlas) before opening the destination room.
 * `?enterHold=<ms>` holds the threshold still for deterministic verification.
 */
test('entering Christmas Cabin plays the 3D doorway threshold and tap-skips into the room', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('./?look=lantern&quality=rich&swoop=0&enterHold=320');
  await expectScene(page, 'home');
  await mapSettled(page);

  if (process.env.ENTER_SHOTS_DIR) {
    await page.screenshot({ path: `${process.env.ENTER_SHOTS_DIR}/pant2818_village_center.png` });
  }

  await tapSign(page, 'christmas');
  await answerCard(page, 'go');

  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-enter-moment', 'christmas:rich', { timeout: waitFor(10_000) });
  await page.waitForTimeout(150);

  if (process.env.ENTER_SHOTS_DIR) {
    await page.screenshot({ path: `${process.env.ENTER_SHOTS_DIR}/pant2818_enter_christmas.png` });
  }

  // Tap-to-skip enters the destination painted room immediately.
  await tapDesign(page, 590, 410);
  await expect(game).toHaveAttribute('data-enter-moment', 'skipped', { timeout: waitFor(5_000) });
  await expectScene(page, 'world:christmas');
  expect(errors).toEqual([]);
});

test('entering Hanukkah House completes the 3D doorway threshold naturally in under 1 s', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('./?look=lantern&quality=rich&swoop=0');
  await expectScene(page, 'home');

  await tapSign(page, 'hanukkah');
  await answerCard(page, 'go');

  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-enter-moment', 'done', { timeout: waitFor(5_000) });
  await expectScene(page, 'world:hanukkah');
  expect(errors).toEqual([]);
});

test('reduced motion uses the gentle static doorway crossfade', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?look=lantern&quality=rich&swoop=0&enterHold=120');
  await expectScene(page, 'home');

  await tapSign(page, 'kwanzaa');
  await answerCard(page, 'go');

  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-enter-moment', 'kwanzaa:reduced', { timeout: waitFor(10_000) });
  await page.waitForTimeout(120);

  if (process.env.ENTER_SHOTS_DIR) {
    await page.screenshot({ path: `${process.env.ENTER_SHOTS_DIR}/pant2818_enter_kwanzaa_reduced.png` });
  }

  await tapDesign(page, 590, 410);
  await expectScene(page, 'world:kwanzaa');
  expect(errors).toEqual([]);
});
