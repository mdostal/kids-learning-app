import { expect, test, waitFor } from './test';

/**
 * The Sound Audit's phoneme recorder (`?soundAudit=1`, src/ui/soundAuditStudio.ts) saves each clip in
 * this browser the moment it stops (src/ui/soundAuditClipStore.ts). Before, clips lived only in the
 * page and a reload lost the founder's phonics recordings. Chrome's fake microphone (FAKE_MIC in
 * playwright.config.ts) answers the prompt.
 */
test.use({ permissions: ['microphone'] });

test('a recorded phoneme clip is still there after a reload, and all clips download as one zip', async ({ page }) => {
  test.slow();
  await page.goto('./?soundAudit=1');
  const root = page.locator('#sound-audit-root');
  await expect(root).toHaveAttribute('data-clip-store', 'ready', { timeout: waitFor(30_000) });

  const rec = page.getByTestId('sa-rec-s').first();
  await rec.click();
  await expect(rec).toHaveText(/Stop/, { timeout: waitFor(10_000) });
  await page.waitForTimeout(1200);
  await page.getByTestId('sa-rec-s').first().click();
  await expect(page.locator('#sa-stats')).toHaveAttribute('data-clips-saved', 'yes', { timeout: waitFor(10_000) });
  await expect(page.locator('#sa-stats')).toContainText('1 clips (saved in this browser)', { timeout: waitFor(10_000) });

  // Kept on the device: still there after a reload.
  await page.reload();
  await expect(root).toHaveAttribute('data-clip-store', 'ready', { timeout: waitFor(30_000) });
  await expect(page.locator('#sa-stats')).toContainText('1 clips', { timeout: waitFor(10_000) });
  await expect(page.getByTestId('sa-mine-s').first()).toBeEnabled();

  // One zip with the clip and the ratings.
  await page.locator('#sa-tab-export').click();
  const download = page.waitForEvent('download');
  await page.locator('#sa-download-clips').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^ramble-hollow-phonemes-.*\.zip$/);
  const bytes = await (await file.createReadStream()).toArray();
  const zip = Buffer.concat(bytes as Buffer[]).toString('latin1');
  expect(zip.startsWith('PK')).toBe(true);
  expect(zip).toContain('clips/phoneme-s.');
  expect(zip).toContain('sound-audit.json');
});
