import { readFileSync } from 'node:fs';
import { expect, test, waitFor } from './test';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';

const guideLines = JSON.parse(readFileSync('content/lines/guide.json', 'utf8')).lines as Record<string, { text: string }>;

/**
 * The founder's Voice Studio (`?voiceStudio=1`, src/ui/voiceStudio/voiceStudioPage.ts) with Chrome's fake
 * microphone: record a line, keep it through a reload, then hear it in the game from a blob: URL.
 */
// The fake microphone flags are in both configs (FAKE_MIC in playwright.config.ts), so this spec runs on the
// run's own renderer: setting launchOptions here would replace the WebGL run's GPU flags with Canvas ones.
test.use({ permissions: ['microphone'] });

test('record a line, keep it after a reload, and hear it in the game ahead of the recorded voice', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __clips: string[]; Audio: typeof Audio };
    w.__clips = [];
    const Real = w.Audio;
    w.Audio = class extends Real {
      constructor(src?: string) {
        super(src);
        if (src) w.__clips.push(src);
      }
    };
  });
  const studio = page.locator('#voice-studio');
  const deck = page.getByTestId('vs-deck');
  const pick = async () => {
    await page.getByTestId('vs-search').fill('guide.welcome');
    await page.locator('.vs-row[data-line-id="guide.welcome"]').click();
    await expect(deck).toHaveAttribute('data-line-id', 'guide.welcome');
  };

  await page.goto('./?voiceStudio=1');
  await expect(studio).toHaveAttribute('data-ready', '1', { timeout: waitFor(30_000) });
  await expect(page.locator('#game')).toBeHidden();
  await pick();
  await expect(deck).toHaveAttribute('data-state', 'none');

  // The first take explains the mic once, then records; Space stops it.
  await page.getByTestId('vs-record').click();
  await page.getByTestId('vs-mic-ok').click();
  await expect(page.getByTestId('vs-record')).toHaveText(/Stop/, { timeout: waitFor(10_000) });
  await page.waitForTimeout(1600);
  await page.keyboard.press('Space');
  await expect(deck).toHaveAttribute('data-state', 'recorded', { timeout: waitFor(15_000) });
  await expect(page.locator('.vs-row[data-line-id="guide.welcome"]')).toHaveAttribute('data-state', 'recorded');
  await expect(page.getByTestId('vs-storage')).toContainText(/Takes \d/);

  // Kept on the device: still there after a reload.
  await page.reload();
  await expect(studio).toHaveAttribute('data-ready', '1', { timeout: waitFor(30_000) });
  await pick();
  await expect(deck).toHaveAttribute('data-state', 'recorded');
  await expect(page.getByTestId('vs-totals')).toContainText(/^[1-9]\d* \/ /);

  // Hear my takes in the game.
  await page.locator('.vs-switch').click();
  await expect(page.getByTestId('vs-hear')).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('kla.voiceStudio.hear.v1'))).toBe('1');

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(500);
  await tapDesign(page, 400, 700); // first tap: the welcome line
  const clips = () => page.evaluate(() => (window as unknown as { __clips: string[] }).__clips);
  await expect.poll(async () => (await clips()).filter((c) => c.startsWith('blob:')).length, { timeout: waitFor(8_000) }).toBeGreaterThan(0);
  expect(await spoken(page)).not.toContain(guideLines.welcome.text);
  expect(await page.evaluate(() => (window as unknown as { __voiceStudioTakes?: number }).__voiceStudioTakes)).toBe(1);

  // Switched off, the game is back to its voices (device speech in the tests).
  await page.goto('./?voiceStudio=1');
  await expect(studio).toHaveAttribute('data-ready', '1', { timeout: waitFor(30_000) });
  await page.locator('.vs-switch').click();
  await expect(page.getByTestId('vs-hear')).not.toBeChecked();
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(500);
  await tapDesign(page, 400, 700);
  await expect.poll(() => spoken(page), { timeout: waitFor(8_000) }).toContain(guideLines.welcome.text);
  expect((await clips()).filter((c) => c.startsWith('blob:'))).toEqual([]);
});
