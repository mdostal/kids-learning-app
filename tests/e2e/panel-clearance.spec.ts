import { expect, test } from './test';
import { expectScene, openMap, SPOTS, tapDesign, tapSpot } from './helpers';
import { BOOK } from '../../src/core/layout';

test('the book closes from its chevron, and the Map Close and Learning Trail clear the persistent HUD', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'hub');
  const game = page.locator('#game');
  await tapSpot(page, SPOTS.book);
  await expect(game).toHaveAttribute('data-book', 'open');
  // The book's close moved to the sheet's lower corner, in thumb reach (ui-redo slice 2); the top bar is untouched by the sheet.
  await tapDesign(page, BOOK.close.right.x, BOOK.close.right.y);
  await expect(game).toHaveAttribute('data-book', 'closed');
  // The book button again puts it away too.
  await tapSpot(page, SPOTS.book);
  await expect(game).toHaveAttribute('data-book', 'open');
  await tapSpot(page, SPOTS.book);
  await expect(game).toHaveAttribute('data-book', 'closed');
  await openMap(page);
  await tapDesign(page, 1075, 136);
  await expect(game).toHaveAttribute('data-map', '0');
  await expect(game).toHaveAttribute('data-muted', '0');
  await openMap(page);
  await tapDesign(page, 306, 138);
  await expect(page.getByRole('dialog', { name: 'Learning Trail' })).toBeVisible();
});
