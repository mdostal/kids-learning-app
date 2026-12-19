import { expect, test } from './test';
import { expectScene, openMap, SPOTS, tapDesign, tapSpot } from './helpers';
import { BOOK } from '../../src/core/layout';

test('the book and the map close from their chevrons, from their buttons again, and today\'s path opens from its lantern', async ({ page }) => {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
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
  // The map is the same sheet with the same chevron (ui-redo slice 3), and its button puts it away too.
  await openMap(page);
  await tapSpot(page, SPOTS.mapClose);
  await expect(game).toHaveAttribute('data-map', '0');
  await expect(game).toHaveAttribute('data-muted', '0');
  await openMap(page);
  await tapSpot(page, SPOTS.map);
  await expect(game).toHaveAttribute('data-map', '0');
  // Today's path has its own lantern now, not a pill on the map.
  await tapSpot(page, SPOTS.pathLantern);
  await expect(page.getByRole('dialog', { name: 'Learning Trail' })).toBeVisible();
});
