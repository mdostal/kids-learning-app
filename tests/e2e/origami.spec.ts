import { expect, test, waitFor } from './test';
import { paintedPlace } from '../../src/core/lantern/places';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace, walkToZone } from './helpers';
import { answerCard } from './lantern-helpers';

/** The paper boat on Hop Dock's water (src/scenes/lantern/studioSigns.ts, `origami`). */
const SIGN = { x: 720, y: 170 };

test.describe('Origami Folding Bench (PANT-2847)', () => {
  test('the Hop Dock paper boat opens the bench; a crease folds the paper; it closes back to the dock', async ({ page }) => {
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
    await walkToZone(page, 'world:numbers:hop-dock', paintedPlace('numbers', 'main')!.wayOn!);
    await expect(game).toHaveAttribute('data-place', 'hop-dock');
    await page.waitForTimeout(600); // the place fades in

    await tapDesign(page, SIGN.x, SIGN.y);
    const dialog = page.getByRole('dialog', { name: 'Folding Bench' });
    await expect(dialog).toBeVisible({ timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-studio', 'origami');
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toContainEqual(expect.stringMatching(/in half/i));

    // Pick the half crease, then the paper glows to be folded.
    await dialog.getByRole('button', { name: 'half', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Paper', exact: true })).toHaveClass(/hint/);

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog).toBeHidden();
    await expect(game).toHaveAttribute('data-studio', 'none');
    await expectScene(page, 'world:numbers:hop-dock');
    expect(errors).toEqual([]);
  });
});
