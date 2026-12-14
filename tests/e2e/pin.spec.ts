import { expect, test, waitFor } from './test';
import { expectScene, passGate, SPOTS, tapSpot } from './helpers';

const PIN_KEY = 'kla.pin';

/** Type a PIN on the keypad and tap OK. */
async function typePin(page: import('@playwright/test').Page, pin: string) {
  for (const d of pin) {
    await page.locator('#parent .p-pin-key', { hasText: new RegExp(`^${d}$`) }).click();
  }
  await page.locator('#parent .p-pin-key', { hasText: /^OK$/ }).click();
}

test.describe('the grown-up PIN', () => {
  test.setTimeout(waitFor(60_000));

  test('set a PIN behind the gate, close, reopen — the PIN keypad appears and the right PIN opens settings', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');

    // Open the parent area and pass the gate (sum flow, no PIN yet).
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'settings');

    // Set a PIN (on Lock tab).
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent button', { hasText: 'Set a PIN' }).click();
    await expect(page.locator('#parent .p-pin-pad')).toBeVisible();
    await typePin(page, '5678');
    // Confirm: type it again.
    await expect(page.locator('#parent .p-card')).toContainText('Type it again');
    await typePin(page, '5678');
    // Back to settings, PIN is set.
    await expect(page.locator('#parent .p-settings')).toBeVisible({ timeout: waitFor(5_000) });
    await expect(page.locator('#parent button', { hasText: 'Change PIN' })).toBeVisible();
    await expect(page.locator('#parent button', { hasText: 'Remove PIN' })).toBeVisible();

    // Verify the PIN is not stored in plaintext.
    const raw = await page.evaluate((k) => localStorage.getItem(k), PIN_KEY);
    expect(raw).not.toContain('5678');
    expect(raw).toBeTruthy();

    // Close the parent area.
    await page.locator('#parent .p-close', { hasText: 'Back to play' }).click();
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'closed');

    // Reopen: the PIN keypad appears instead of the sum.
    await tapSpot(page, SPOTS.grownUp);
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'gate');
    const hold = page.locator('#parent .p-hold');
    const box = (await hold.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.locator('#parent .p-pin-pad')).toBeVisible({ timeout: waitFor(6_000) });
    await page.mouse.up();
    // No sum shown.
    await expect(page.locator('#parent .p-sum')).not.toBeVisible();

    // Type the right PIN.
    await typePin(page, '5678');
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'settings', { timeout: waitFor(5_000) });
  });

  test('a wrong PIN shows an error; removing the PIN restores the sum', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');

    // Set a PIN first.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent button', { hasText: 'Set a PIN' }).click();
    await typePin(page, '1234');
    await expect(page.locator('#parent .p-card')).toContainText('Type it again');
    await typePin(page, '1234');
    await expect(page.locator('#parent .p-settings')).toBeVisible({ timeout: waitFor(5_000) });

    // Close and reopen.
    await page.locator('#parent .p-close', { hasText: 'Back to play' }).click();
    await tapSpot(page, SPOTS.grownUp);
    const hold = page.locator('#parent .p-hold');
    const box = (await hold.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.locator('#parent .p-pin-pad')).toBeVisible({ timeout: waitFor(6_000) });
    await page.mouse.up();

    // Wrong PIN shows an error.
    await typePin(page, '9999');
    await expect(page.locator('#parent .p-wrong')).toBeVisible({ timeout: waitFor(5_000) });

    // Right PIN still works after a wrong try.
    await typePin(page, '1234');
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'settings', { timeout: waitFor(5_000) });

    // Remove the PIN.
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent button', { hasText: 'Remove PIN' }).click();
    await expect(page.locator('#parent button', { hasText: 'Set a PIN' })).toBeVisible({ timeout: waitFor(5_000) });

    // Close and reopen: the sum is back.
    await page.locator('#parent .p-close', { hasText: 'Back to play' }).click();
    await tapSpot(page, SPOTS.grownUp);
    const hold2 = page.locator('#parent .p-hold');
    const box2 = (await hold2.boundingBox())!;
    await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
    await page.mouse.down();
    await expect(page.locator('#parent .p-sum')).toBeVisible({ timeout: waitFor(6_000) });
    await page.mouse.up();
    // No PIN keypad.
    await expect(page.locator('#parent .p-pin-pad')).not.toBeVisible();
  });
});
