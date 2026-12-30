import type { Page } from '@playwright/test';
import { expect, test, waitFor } from './test';
import { expectScene, holdDesign, passGate, SPOTS, tapSpot } from './helpers';

/*
 * The sound lock (founder, 2026-12-26: "a way to lock the sound on or off ... so that they can't
 * turn it on and off. She accidentally turns the sound off a lot, or she turns it back on when I
 * don't want it back on."). A grown-up sets the sound and locks it behind the gate; after that the
 * speaker button in the top bar changes nothing, for a quick tap and for a finger that rests on it.
 */
test.use({ pinLook: null });

async function openGrownUps(page: Page): Promise<void> {
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
}

async function backToPlay(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Back to play' }).click();
  await expect(page.locator('#game')).toHaveAttribute('data-parent', 'closed');
}

test.describe('a grown-up locks the sound', () => {
  test('locked, the speaker button changes nothing, on or off, for a tap or a resting finger, and it stays locked after a reload', async ({ page }) => {
    test.slow(); // three trips through the grown-up gate, each a three-second hold
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-mute-lock', '0');
    await expect(game).toHaveAttribute('data-muted', '0');

    // The lock is the first thing after the gate: no tab to find.
    await openGrownUps(page);
    const lock = page.locator('#parent [data-sound-lock]');
    await expect(lock).toBeVisible();
    await expect(lock).toHaveAttribute('aria-pressed', 'false');
    await lock.click();
    await expect(lock).toHaveAttribute('aria-pressed', 'true');
    await expect(game).toHaveAttribute('data-mute-lock', '1');
    await backToPlay(page);

    // Locked on. A quick tap: the button says no and the sound stays on.
    await tapSpot(page, SPOTS.mute);
    await expect(game).toHaveAttribute('data-mute-refused', '1');
    await expect(game).toHaveAttribute('data-muted', '0');
    await expect(game).toHaveAttribute('data-mute-icon', 'on');
    // A finger that rests on it, as a small child's does.
    await holdDesign(page, SPOTS.mute.x, SPOTS.mute.y, 400);
    await expect(game).toHaveAttribute('data-mute-refused', '2');
    await expect(game).toHaveAttribute('data-muted', '0');
    // A keyboard or a screen reader reaches the same button through the page: the same lock, and its name says so.
    const mirror = page.locator('#a11y-mirrors button[aria-label="Sound, locked by a grown-up"]');
    await expect(mirror).toHaveCount(1, { timeout: waitFor(10_000) });
    await expect(page.locator('#a11y-mirrors button[aria-label="Sound"]')).toHaveCount(0);
    await mirror.evaluate((b: HTMLButtonElement) => b.click());
    await expect(game).toHaveAttribute('data-mute-refused', '3');
    await expect(game).toHaveAttribute('data-muted', '0');
    // Over the open sticker book too, where the speaker stays on top.
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await tapSpot(page, SPOTS.mute);
    await expect(game).toHaveAttribute('data-mute-refused', '4');
    await expect(game).toHaveAttribute('data-muted', '0');
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');

    // The lock is kept on the tablet.
    await page.reload();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-mute-lock', '1');
    await tapSpot(page, SPOTS.mute);
    await expect(game).toHaveAttribute('data-mute-refused', '1');
    await expect(game).toHaveAttribute('data-muted', '0');

    // Locked off: the grown-up's own switch still works, and the child's button does not bring the sound back.
    await openGrownUps(page);
    await expect(lock).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#parent [data-sound="off"]').click();
    await expect(game).toHaveAttribute('data-muted', '1');
    await backToPlay(page);
    await tapSpot(page, SPOTS.mute);
    await expect(game).toHaveAttribute('data-mute-refused', '2');
    await expect(game).toHaveAttribute('data-muted', '1');
    await expect(game).toHaveAttribute('data-mute-icon', 'off');
    await holdDesign(page, SPOTS.mute.x, SPOTS.mute.y, 400);
    await expect(game).toHaveAttribute('data-mute-refused', '3');
    await expect(game).toHaveAttribute('data-muted', '1');

    // Unlocked again, the button works as it did.
    await openGrownUps(page);
    await lock.click();
    await expect(lock).toHaveAttribute('aria-pressed', 'false');
    await expect(game).toHaveAttribute('data-mute-lock', '0');
    await backToPlay(page);
    await tapSpot(page, SPOTS.mute);
    await expect(game).toHaveAttribute('data-muted', '0');
    await expect(game).toHaveAttribute('data-mute-icon', 'on');
    expect(errors).toEqual([]);
  });
});
