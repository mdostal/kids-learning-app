import type { Page } from '@playwright/test';
import { expect, test } from './test';
import { expectScene, passGate, SPOTS, tapSpot } from './helpers';

/*
 * Keep the tablet on Ramble Hollow (t-107; founder, 2026-12-26: "lock the device to the screen ... so
 * that the kid can more easily basically stay on the screen and you can hand it over without worrying
 * that they're going to get into another app"). Only the Android app can ask the tablet to pin it, so
 * here a page global stands in for the tablet (src/main.ts testPinner); the real pinning is checked in
 * the emulator (docs/android.md). What this holds: the switch, the wait in front of the game, and
 * that nothing under the wait can be played.
 */
test.use({ pinLook: null });

type Tablet = { mode: 'none' | 'pinned' | 'locked'; answer: 'yes' | 'no' };

async function withTablet(page: Page, tablet: Tablet): Promise<void> {
  await page.addInitScript((t) => {
    // Kept across reloads of this page, as a tablet keeps its own state while the app restarts.
    const saved = sessionStorage.getItem('test-tablet');
    const w = window as unknown as { __klaTestPinner: Tablet };
    w.__klaTestPinner = saved ? (JSON.parse(saved) as Tablet) : t;
    addEventListener('pagehide', () => sessionStorage.setItem('test-tablet', JSON.stringify(w.__klaTestPinner)));
  }, tablet);
}

const setTablet = (page: Page, change: Partial<Tablet>) =>
  page.evaluate((c) => Object.assign((window as unknown as { __klaTestPinner: Tablet }).__klaTestPinner, c), change);

test.describe('keep the tablet on Ramble Hollow', () => {
  test('in a browser there is no switch and no cover: the Lock tab gives the steps for the tablet', async ({ page }) => {
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-stay', 'off');
    await expect(page.locator('#stay-cover')).toBeHidden();
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await expect(page.locator('#parent .p-stay')).toHaveAttribute('data-stay', 'steps');
    await expect(page.locator('#parent [data-stay-lock]')).toHaveCount(0);
    await expect(page.locator('#parent .p-stay')).toContainText('A web page cannot hold the screen');
  });

  test('on a tablet that can pin: the switch pins, a child who gets out meets the wait, nothing plays under it, and the grown-up can turn it off from there', async ({ page }) => {
    test.slow(); // two trips through the grown-up gate and a reload
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    const cover = page.locator('#stay-cover');
    await withTablet(page, { mode: 'none', answer: 'yes' });
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-stay', 'off');

    // The grown-up turns it on: the tablet is asked at once and says yes.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent [data-stay-lock="on"]').click();
    await expect(game).toHaveAttribute('data-stay', 'pinned');
    await expect(page.locator('#parent .p-stay-now')).toContainText('pinned now');
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(game).toHaveAttribute('data-parent', 'closed');
    await expect(cover).toBeHidden();

    // Pinned, the game plays as ever.
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open');
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');

    // She unpins with the tablet's own buttons: within a few seconds the game is covered.
    await setTablet(page, { mode: 'none' });
    await expect(game).toHaveAttribute('data-stay', 'waiting', { timeout: 10_000 });
    await expect(cover).toBeVisible();
    // Nothing under the cover can be played: a press where the book button is does not open the book.
    await tapSpot(page, SPOTS.book);
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-book', 'closed');

    // "No thanks" on the tablet's question keeps the cover; yes takes it away.
    await setTablet(page, { answer: 'no' });
    await page.locator('#stay-cover [data-stay-pin]').click();
    await page.waitForTimeout(400);
    await expect(cover).toBeVisible();
    await setTablet(page, { answer: 'yes' });
    await page.locator('#stay-cover [data-stay-pin]').click();
    await expect(game).toHaveAttribute('data-stay', 'pinned');
    await expect(cover).toBeHidden();
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open');
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');

    // The app is closed and opened while the tablet is not pinned: the wait is there before any play.
    await setTablet(page, { mode: 'none' });
    await page.reload();
    await expect(cover).toBeVisible();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-stay', 'waiting');

    // The small padlock on the cover opens the grown-ups' gate, over the cover; off unpins and the cover goes.
    await page.locator('#stay-cover [data-stay-grown-ups]').click();
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await expect(page.locator('#parent .p-stay-now')).toContainText('not pinned yet');
    await page.locator('#parent [data-stay-lock="off"]').click();
    await expect(game).toHaveAttribute('data-stay', 'off');
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(game).toHaveAttribute('data-parent', 'closed');
    await expect(cover).toBeHidden();
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open');
    expect(errors).toEqual([]);
  });
});
