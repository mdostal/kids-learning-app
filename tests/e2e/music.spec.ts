import { expect, test } from '@playwright/test';
import { expectScene, tapDesign } from './helpers';
import { mapSettled } from './lantern-helpers';

// Background music (src/core/music.ts): data-music is the piece for this screen, with `:silent` while nothing may sound.
test('music: silent until the first tap, then the home piece; the mute button silences it and brings it back', async ({ page }) => {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await mapSettled(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-music', 'home:silent');
  // No audio element plays before a tap.
  expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('audio/music/')))).toBe(false);

  await tapDesign(page, 590, 700); // open snow: the first tap
  await expect(game).toHaveAttribute('data-music', 'home');
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('audio/music/home.ogg')))).toBe(true);

  await tapDesign(page, 1116, 64); // mute
  await expect(game).toHaveAttribute('data-muted', '1');
  await expect(game).toHaveAttribute('data-music', 'home:silent');
  await tapDesign(page, 1116, 64);
  await expect(game).toHaveAttribute('data-music', 'home');
});
