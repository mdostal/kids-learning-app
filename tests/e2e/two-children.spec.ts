import { expect, test } from './test';
import { expectScene, tapDesign } from './helpers';

/** Two or more children on one tablet, in the painted look (backlog t-128). The picker's other tests use the classic look. */
test.describe('two children, painted look', () => {
  test.use({ pinLook: null });

  test('two children on the tablet: the picker follows the boot screen in the painted look, and the game runs on', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }, { id: 'c2', badge: 'owl', done: [] }] }));
    });
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1');
    await expect(page.locator('#boot')).toHaveCount(0);
    // The game stopped here before: the picker drew a picture the home map had just replaced.
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
    // The badges sit in one row, 240 px apart, centred: the owl is right of the middle.
    await tapDesign(page, 590 + 120, 550);
    await expect(game).toHaveAttribute('data-who', '0');
    expect(errors).toEqual([]);
  });
});
