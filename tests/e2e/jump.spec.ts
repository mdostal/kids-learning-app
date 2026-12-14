import { expect, test, waitFor } from './test';
import { expectScene, passGate, SPOTS, tapSpot } from './helpers';

test.describe('grown-up quick jump', () => {
  test.setTimeout(waitFor(90_000));

  test('from the grown-up area, one tap lands in a world and one tap opens a game', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);

    await page.locator('#parent [data-tab="jump"]').click();
    await page.locator('#parent .p-jump-place[data-place="letters"]').click();
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'closed');
    await expectScene(page, 'world:letters');

    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="jump"]').click();
    await page.locator('#parent details.p-jump-world[data-place="letters"] summary .p-jump-count').click();
    await page.locator('#parent .p-jump-act[data-place="letters"][data-activity="find-letter"]').click();
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'closed');
    await expect(page.locator('#game')).toHaveAttribute('data-activity', 'find-letter:play', { timeout: waitFor(45_000) });
  });
});
