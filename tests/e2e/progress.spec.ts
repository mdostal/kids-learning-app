import { expect, test, waitFor } from './test';
import { earnStar, expectScene, openActivity, passGate, playToEnd, SPOTS, tapSpot, enterPlace } from './helpers';
import { BOOK } from '../../src/core/layout';

const PROGRESS_KEY = 'kla.progress';
const saved = (page: import('@playwright/test').Page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), PROGRESS_KEY);

test.describe('hub, stars and the sticker book', () => {
  test.setTimeout(waitFor(120_000));
  test('a star earned in a world is saved on the device and still there after a reload', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-stars', '0');

    await enterPlace(page, 'letters');
    await expectScene(page, 'world:letters');
    await earnStar(page, SPOTS.star1);
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
    expect((await saved(page)).children[0].done).toEqual(['letters/find-letter']);

    // Playing the same activity again gives no second star.
    await openActivity(page, SPOTS.star1, 'find-letter');
    await playToEnd(page, 'find-letter');
    await page.waitForTimeout(1500);
    await expect(game).toHaveAttribute('data-stars', '1');

    await page.reload();
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-stars', '1');
  });

  test('the sticker book shows earned stickers and closes back to play', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');

    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open');
    await expect(game).toHaveAttribute('data-stickers', '0');
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');

    await enterPlace(page, 'letters');
    await expectScene(page, 'world:letters');
    await earnStar(page, SPOTS.star2);
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });

    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open');
    await expect(game).toHaveAttribute('data-stickers', '1');
    // While the book is open, taps don't reach the world: the home door is under the page.
    await tapSpot(page, SPOTS.homeDoor);
    await page.waitForTimeout(800);
    await expect(game).toHaveAttribute('data-book', 'open');
    // Letter pairs is in the Sprout Patch, the garden's second zone since the Reading Cabin (PANT-2636).
    await expectScene(page, 'world:letters:sprout-patch');
    // Tapping the dimmed band outside the sheet (above it, between the top bar's buttons) closes the book, and nothing else happens.
    await tapSpot(page, { x: 600, y: BOOK.sheet.top - 30 });
    await expect(game).toHaveAttribute('data-book', 'closed');
    await page.waitForTimeout(800);
    await expectScene(page, 'world:letters:sprout-patch');
  });
});

test.describe('grown-up gate and parent area', () => {
  test('the padlock opens the gate; a short press is not enough', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-parent', 'gate');
    await expect(page.locator('#parent .p-settings')).toHaveCount(0);

    await page.locator('#parent .p-hold').click({ delay: 500 });
    await page.waitForTimeout(300);
    await expect(page.locator('#parent .p-sum')).toHaveCount(0);

    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(game).toHaveAttribute('data-parent', 'closed');
  });

  test('credits are plain text behind the gate on the Device tab', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    const credits = page.locator('#parent .p-credits');
    await tapSpot(page, SPOTS.grownUp);
    await expect(credits).toHaveCount(0);
    await passGate(page);
    await page.locator('#parent [data-tab="device"]').click();
    await expect(credits).toContainText('Credits and licences');
    await expect(credits.locator('a, button, input, iframe')).toHaveCount(0);
    await credits.locator('p').last().scrollIntoViewIfNeeded();
    await expect(credits.locator('p').last()).toBeInViewport();
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(credits).toBeHidden();
  });

  test('Easy/Hard switch and sound setting are saved on the device', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);

    await expect(page.locator('#parent [data-mode="easy"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#parent [data-mode="hard"]').click();
    await expect(page.locator('#parent [data-mode="hard"]')).toHaveAttribute('aria-pressed', 'true');
    expect((await saved(page)).children[0].mode).toBe('hard');

    await page.locator('#parent [data-tab="device"]').click();
    await page.locator('#parent [data-sound="off"]').click();
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '1');

    await page.reload();
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page); // locked again after a reload
    await expect(page.locator('#parent [data-mode="hard"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#parent [data-tab="device"]').click();
    await expect(page.locator('#parent [data-sound="off"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('reset progress erases stars after a second tap', async ({ page }) => {
    test.slow(); // the walk through the map plus a full game runs close to 30 s on a loaded machine
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await enterPlace(page, 'letters');
    await expectScene(page, 'world:letters');
    await earnStar(page, SPOTS.star1);
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });

    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await expect(page.locator('#parent .p-stars')).toHaveText('Fox: 1 star earned so far.');
    await page.getByRole('button', { name: 'Reset progress' }).click();
    await page.getByRole('button', { name: /Tap again/ }).click();
    await expect(page.locator('#parent .p-stars')).toHaveText('Fox: 0 stars earned so far.');
    await page.getByRole('button', { name: 'Back to play' }).click();

    await expect(game).toHaveAttribute('data-stars', '0');
    // Find the letter is in the Sprout Patch (PANT-2636): back to play lands where the child was.
    await expectScene(page, 'world:letters:sprout-patch');
    expect((await saved(page)).children[0].done).toEqual([]);
  });
});

test.describe('bands D and E, and the big-kid marker (W4a)', () => {
  test('a grown-up sets band D; the badge wears the big-kid mark and the save persists', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);

    // Band D appears in the Age band toggles with its plain label.
    const bandD = page.locator('#parent [data-band="d"]');
    await expect(bandD).toHaveText('D (9 to 11)');
    await expect(bandD).toHaveAttribute('aria-pressed', 'false');
    // No big-kid mark while the child is still in band A.
    await expect(page.locator('#parent .p-big-kid')).toHaveCount(0);

    await bandD.click();
    await expect(bandD).toHaveAttribute('aria-pressed', 'true');
    // The big-kid mark now sits on the child's badge in the picker and on the children row.
    await expect(page.locator('#parent .p-badge[data-badge="fox"] .p-big-kid')).toHaveCount(1);
    await expect(page.locator('#parent .p-child[data-child="c1"] .p-big-kid')).toHaveCount(1);

    expect((await saved(page)).children[0].band).toBe('d');

    // Closing and reopening: band D and the mark are still there.
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'closed');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await expect(page.locator('#parent [data-band="d"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#parent .p-child[data-child="c1"] .p-big-kid')).toHaveCount(1);

    // Switching back to band A removes the mark.
    await page.locator('#parent [data-band="a"]').click();
    await expect(page.locator('#parent .p-big-kid')).toHaveCount(0);
    expect((await saved(page)).children[0].band).toBe('a');
  });

  test('band E is also a big-kid band: the mark appears and the band persists across a reload', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);

    await page.locator('#parent [data-band="e"]').click();
    await expect(page.locator('#parent [data-band="e"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#parent .p-child[data-child="c1"] .p-big-kid')).toHaveCount(1);

    await page.reload();
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await expect(page.locator('#parent [data-band="e"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#parent .p-child[data-child="c1"] .p-big-kid')).toHaveCount(1);
    expect((await saved(page)).children[0].band).toBe('e');
  });

  test('bands B and C do not wear the big-kid mark', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);

    for (const band of ['b', 'c']) {
      await page.locator(`#parent [data-band="${band}"]`).click();
      await expect(page.locator(`#parent [data-band="${band}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#parent .p-big-kid')).toHaveCount(0);
    }
  });
});
