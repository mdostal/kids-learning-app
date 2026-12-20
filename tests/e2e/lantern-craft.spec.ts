import { expect, test, waitFor } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';

/** The lantern sign in Firefly Glen (src/scenes/lantern/WorldScene.ts addLanternCraftSign). */
const SIGN = { x: 1060, y: 250 };

test.describe('Lantern Workshop (PANT-2836)', () => {
  test('the Firefly Glen sign opens the workshop; shapes are named, it closes back to the glen', async ({ page }) => {
    test.setTimeout(waitFor(180_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page);
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, 'woods');
    await expect(game).toHaveAttribute('data-card', 'woods', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:woods');
    await page.waitForTimeout(600); // the place fades in
    const way = paintedPlace('woods', 'main')!.wayOn!;
    await tapDesign(page, way.x, way.y);
    await expectScene(page, 'world:woods:firefly-glen');
    await expect(game).toHaveAttribute('data-place', 'firefly-glen');
    await page.waitForTimeout(600);

    await tapDesign(page, SIGN.x, SIGN.y);
    const dialog = page.getByRole('dialog', { name: 'Lantern Workshop' });
    await expect(dialog).toBeVisible({ timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-studio', 'lantern-craft');
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toContainEqual(expect.stringMatching(/circle/i));

    // Name the four shapes in order: the fold lesson's half shape appears.
    for (const s of ['circle', 'triangle', 'star', 'crescent']) await dialog.getByRole('button', { name: s, exact: true }).click();
    await expect(dialog.locator('.fold')).toBeVisible();

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog).toBeHidden();
    await expect(game).toHaveAttribute('data-studio', 'none');
    await expectScene(page, 'world:woods:firefly-glen');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? '{}') as { children?: { lanternCraft?: { step: number } }[] });
    expect(saved.children?.[0]?.lanternCraft?.step).toBe(1);
    expect(errors).toEqual([]);
  });
});
