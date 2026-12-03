import { expect, test } from '@playwright/test';
import { expectScene, mapSpot, openMap, SPOTS, tapDesign, tapSpot } from './helpers';
import { answerCard, mapSettled, signOnScreen, tapSign } from './lantern-helpers';

test.describe('the lantern look (behind ?look=lantern)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
    });
  });

  test('the classic look is still what opens, and the switch is remembered on the device', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');

    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(page.locator('#game')).toHaveAttribute('data-look', 'lantern');
    await page.goto('./');
    await expectScene(page, 'home');

    await page.goto('./?look=classic');
    await expectScene(page, 'hub');
    await page.goto('./');
    await expectScene(page, 'hub');
  });

  test('tap a sign: the guide walks there and asks; stay keeps you home, go takes you in, home brings you back', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const start = await page.locator('#game').getAttribute('data-guide-at');

    await tapSign(page, 'letters');
    expect(await page.locator('#game').getAttribute('data-guide-at')).not.toBe(start); // it walked
    await answerCard(page, 'stay');
    await expectScene(page, 'home');

    await tapSign(page, 'letters');
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters');
    expect(errors).toEqual([]); // leaving home must not break the frame it happens in

    await page.waitForTimeout(600); // the place fades in
    await tapSpot(page, SPOTS.homeDoor);
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'home', { timeout: 30_000 });
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
    expect(errors).toEqual([]);
  });

  test('a far place: the map button walks the guide there, and the card still works after the map has scrolled', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    expect(await signOnScreen(page, 'shore')).toBeNull(); // too far east to see from the plaza

    await openMap(page);
    await tapSpot(page, mapSpot('shore'));
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'shore', { timeout: 30_000 });
    expect(Number(await page.locator('#game').getAttribute('data-cam-x'))).toBeGreaterThan(0);
    // Stay must mean stay wherever the camera is (the buttons once drifted with the map).
    await answerCard(page, 'stay');
    await expectScene(page, 'home');

    await tapSign(page, 'shore');
    await answerCard(page, 'go');
    await expectScene(page, 'world:shore');
  });

  test('a path that is not open yet says so and stays home', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // Walk north first so the canyon sign comes into view.
    await openMap(page);
    await tapSpot(page, mapSpot('hanukkah'));
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'hanukkah', { timeout: 30_000 });
    await answerCard(page, 'stay');
    await mapSettled(page);
    const canyon = await signOnScreen(page, 'canyon');
    expect(canyon).not.toBeNull();
    await tapDesign(page, canyon!.x, canyon!.y);
    await page.waitForTimeout(6000);
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
    await expectScene(page, 'home');
  });
});
