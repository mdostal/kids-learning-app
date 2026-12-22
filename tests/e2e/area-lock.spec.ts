import { expect, test, waitFor } from './test';
import { expectScene, passGate, SPOTS, tapSpot } from './helpers';

test.describe('parental area & game lock (PANT-2430)', () => {
  test.setTimeout(waitFor(90_000));

  test('locks into a world or single activity, persists across reload, and unlocks cleanly', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-area-lock', 'none');

    // Lock to Letter Garden (whole world) via the Lock tab.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent [data-lock-world]').selectOption('letters');
    await page.locator('#parent [data-lock-scope]').selectOption('world');
    await page.locator('#parent [data-lock-apply="1"]').click();

    await expect(game).toHaveAttribute('data-parent', 'closed');
    await expect(game).toHaveAttribute('data-area-lock', 'world:letters');
    await expectScene(page, 'world:letters');
    // Home door is hidden while locked to this world.
    await expect(game).toHaveAttribute('data-way-home', 'none');

    // Reload keeps the child locked inside Letter Garden.
    await page.reload();
    await expectScene(page, 'world:letters');
    await expect(game).toHaveAttribute('data-area-lock', 'world:letters');
    await expect(game).toHaveAttribute('data-way-home', 'none');

    // Lock to a single activity (find-letter): no close button shown.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent [data-lock-world]').selectOption('letters');
    await page.locator('#parent [data-lock-scope]').selectOption('activity:find-letter');
    await page.locator('#parent [data-lock-apply="1"]').click();

    await expect(game).toHaveAttribute('data-area-lock', 'activity:letters:find-letter');
    await expect(game).toHaveAttribute('data-activity', 'find-letter:play', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-activity-close', 'hidden');

    // Unlock restores free play and close button.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent [data-lock-clear="1"]').click();
    await page.locator('#parent .p-close').click();
    await expect(game).toHaveAttribute('data-area-lock', 'none');
    await expect(game).toHaveAttribute('data-activity-close', 'shown', { timeout: waitFor(15_000) });
  });
});
