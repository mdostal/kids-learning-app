import { expect, test, waitFor } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';
import { studioOpen } from '../../src/core/lantern/studios';

/** The bead sign in the Tide Pools hut window (src/scenes/lantern/studioSigns.ts, `jeweler`). */
const SIGN = { x: 590, y: 230 };

// Closed until its hands-on revamp (src/core/lantern/studios.ts): this spec runs again when the studio opens.
test.skip(!studioOpen('jeweler'), 'studio closed until its hands-on revamp');
test.describe('Charm Jeweler (PANT-2840)', () => {
  test('the Tide Pools sign opens the bead shop; beads are named, it closes back to the hut', async ({ page }) => {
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
    const dialog = page.getByRole('dialog', { name: 'Charm Jeweler' });
    await expect(dialog).toBeVisible({ timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-studio', 'jeweler');
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toContainEqual(expect.stringMatching(/pearl/i));

    // Name the four beads and the clasp: the AB pattern card appears.
    for (const p of ['pearl', 'cube', 'star', 'bell', 'clasp']) await dialog.getByRole('button', { name: p, exact: true }).click();
    await expect(dialog.locator('.pattern')).toBeVisible();

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog).toBeHidden();
    await expect(game).toHaveAttribute('data-studio', 'none');
    await expectScene(page, 'world:numbers');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? '{}') as { children?: { jeweler?: { step: number } }[] });
    expect(saved.children?.[0]?.jeweler?.step).toBe(1);
    expect(errors).toEqual([]);
  });
});
