import { expect, test, waitFor } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';

/** The sign on the Tide Pools hut's right window (src/scenes/lantern/sandcastleSign.ts). */
const SIGN = { x: 830, y: 230 };

test.describe('Sand Beach (PANT-2845)', () => {
  test('the Tide Pools sign opens the studio; tall and short are compared, it closes back to the hut', async ({ page }) => {
    test.setTimeout(waitFor(180_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page);
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, 'numbers');
    await expect(game).toHaveAttribute('data-card', 'numbers', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:numbers');
    await expect(game).toHaveAttribute('data-place', 'tide-pools-hut');
    await page.waitForTimeout(600); // the place fades in

    await tapDesign(page, SIGN.x, SIGN.y);
    const dialog = page.getByRole('dialog', { name: 'Sand Beach' });
    await expect(dialog).toBeVisible({ timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-studio', 'sandcastle');
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toContainEqual(expect.stringMatching(/tall/i));

    // Tall is on the right, short on the left.
    await dialog.getByRole('button', { name: 'right', exact: true }).click();
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toContainEqual(expect.stringMatching(/short/i));
    await dialog.getByRole('button', { name: 'left', exact: true }).click();
    await expect(dialog.locator('.choice .bucket')).toHaveCount(2);

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog).toBeHidden();
    await expect(game).toHaveAttribute('data-studio', 'none');
    await expectScene(page, 'world:numbers');
    expect(errors).toEqual([]);
  });
});
