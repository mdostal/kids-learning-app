import { expect, test } from './test';
import { expectScene, openMap, SPOTS, tapDesign, tapSpot } from './helpers';

test('upper edges of Book and Map Close and Learning Trail clear the persistent HUD', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'hub');
  const game = page.locator('#game');
  await tapSpot(page, SPOTS.book);
  await expect(game).toHaveAttribute('data-book', 'open');
  await tapDesign(page, 1075, 136);
  await expect(game).toHaveAttribute('data-book', 'closed');
  await openMap(page);
  await tapDesign(page, 1075, 136);
  await expect(game).toHaveAttribute('data-map', '0');
  await expect(game).toHaveAttribute('data-muted', '0');
  await openMap(page);
  await tapDesign(page, 306, 138);
  await expect(page.getByRole('dialog', { name: 'Learning Trail' })).toBeVisible();
});
