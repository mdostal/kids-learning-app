import { expect, test, waitFor } from './test';
import { CLOUD_MEADOW_SKY, STAR_SIGN } from '../../src/core/lantern/places';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace, walkToZone } from './helpers';
import { answerCard } from './lantern-helpers';

/*
 * PANT-2849 (docs/plan/stargazer.md): the Stargazer studio opens from the star chart in
 * Music Pond's dusk sky. The first lesson joins a kite of stars, counting them.
 */
// Reduced motion stills the hint star's twinkle (Calm Mode), so Playwright sees the star as stable and can tap it.
test.use({ viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' });

test.describe('Star Hill (PANT-2849)', () => {
  test('the star chart over Music Pond opens the studio; the kite stars join, it closes back to the pond', async ({ page }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page);
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, 'calm');
    await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:calm');
    await expect(game).toHaveAttribute('data-place', CLOUD_MEADOW_SKY.id);
    await walkToZone(page, 'world:calm:music-pond', CLOUD_MEADOW_SKY.wayOn!);
    await expect(game).toHaveAttribute('data-place', 'music-pond');
    await page.waitForTimeout(600); // the place fades in

    await tapDesign(page, STAR_SIGN.x, STAR_SIGN.y);
    const dialog = page.getByRole('dialog', { name: 'Star Hill' });
    await expect(dialog).toBeVisible({ timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-studio', 'stargazer');
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toContainEqual(expect.stringMatching(/join the stars/i));

    for (const n of [1, 2, 3, 4, 1]) await dialog.getByRole('button', { name: `star ${n}`, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-lesson', 'crown');

    await dialog.getByRole('button', { name: 'Free play' }).click();
    const sky = dialog.locator('.sky');
    const box = (await sky.boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    async function stroke(y: number) {
      for (let i = 0; i <= 6; i++) {
        await touch.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: box.x + box.width * (0.1 + i * 0.115), y: box.y + box.height * y }],
        });
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await stroke(0.45);
    await expect(sky.locator('.joins line')).toHaveCount(6);
    await expect(sky.locator('.star[aria-pressed=true]')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'violet cloud' }).click();
    await stroke(0.7);
    await expect(sky.locator('ellipse')).toHaveCount(7);

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog).toBeHidden();
    await expect(game).toHaveAttribute('data-studio', 'none');
    expect(errors).toEqual([]);
  });
});
