import { expect, test, waitFor } from './test';
import { earnStar, expectScene, openActivity, passGate, playToEnd, SPOTS, tapSpot, enterPlace } from './helpers';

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
    await expectScene(page, 'world:letters');
    // Tapping the dimmed edge outside the page closes the book, and nothing else happens.
    await tapSpot(page, { x: 40, y: 800 });
    await expect(game).toHaveAttribute('data-book', 'closed');
    await page.waitForTimeout(800);
    await expectScene(page, 'world:letters');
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

  test('Easy/Hard switch and sound setting are saved on the device', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);

    await expect(page.locator('#parent [data-mode="easy"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#parent [data-mode="hard"]').click();
    await expect(page.locator('#parent [data-mode="hard"]')).toHaveAttribute('aria-pressed', 'true');
    expect((await saved(page)).children[0].mode).toBe('hard');

    await page.locator('#parent [data-sound="off"]').click();
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '1');

    await page.reload();
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page); // locked again after a reload
    await expect(page.locator('#parent [data-mode="hard"]')).toHaveAttribute('aria-pressed', 'true');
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
    await expectScene(page, 'world:letters');
    expect((await saved(page)).children[0].done).toEqual([]);
  });
});
