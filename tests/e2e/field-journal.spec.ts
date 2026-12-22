import { expect, test, waitFor } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';
import { JOURNAL_SIGN as SIGN } from '../../src/scenes/lantern/journalSign';

test.describe('Field Journal (PANT-2850)', () => {
  test('the trailhead notebook opens the journal; the lobed leaf is rubbed in, it closes back to the trail', async ({ page }) => {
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
    await expect(game).toHaveAttribute('data-place', 'leafy-trail');
    await page.waitForTimeout(600); // the place fades in

    await tapDesign(page, SIGN.x, SIGN.y);
    const dialog = page.getByRole('dialog', { name: 'Field Journal' });
    await expect(dialog).toBeVisible({ timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-studio', 'journal');
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toContainEqual(expect.stringMatching(/lobed/i));

    // The lobed leaf is the oak's: it is rubbed onto the page.
    await dialog.getByRole('button', { name: 'oak', exact: true }).click();
    await expect(dialog.locator('.slot[data-find=oak]')).toHaveCount(1);

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog).toBeHidden();
    await expect(game).toHaveAttribute('data-studio', 'none');
    await expectScene(page, 'world:woods');
    expect(errors).toEqual([]);
  });
});
