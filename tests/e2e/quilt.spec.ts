import { expect, test, waitFor } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';
import { studioOpen } from '../../src/core/lantern/studios';

/** The quilt on the Reading Cabin's wall (src/scenes/lantern/WorldScene.ts addQuiltSign). */
const SIGN = { x: 775, y: 190 };

// Closed until its hands-on revamp (src/core/lantern/studios.ts): this spec runs again when the studio opens.
test.skip(!studioOpen('quilt'), 'studio closed until its hands-on revamp');
test.describe('Quilt Corner (PANT-2837)', () => {
  test('the Reading Cabin quilt opens the studio; shapes are named, it closes back to the cabin', async ({ page }) => {
    test.setTimeout(waitFor(180_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page);
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, 'letters');
    await expect(game).toHaveAttribute('data-card', 'letters', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters');
    await expect(game).toHaveAttribute('data-place', 'reading-cabin');
    await page.waitForTimeout(600); // the place fades in

    await tapDesign(page, SIGN.x, SIGN.y);
    const dialog = page.getByRole('dialog', { name: 'Quilt Corner' });
    await expect(dialog).toBeVisible({ timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-studio', 'quilt');
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toContainEqual(expect.stringMatching(/square/i));

    // Name the two shapes: the tiling lesson's first half-square patch glows.
    for (const s of ['square', 'triangle']) await dialog.getByRole('button', { name: s, exact: true }).click();
    await expect(dialog.locator('.patch.hint')).toHaveCount(1);

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog).toBeHidden();
    await expect(game).toHaveAttribute('data-studio', 'none');
    await expectScene(page, 'world:letters');
    expect(errors).toEqual([]);
  });
});
