import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, waitFor } from './test';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';
import { textHash } from '../../src/core/voicePack';

const lettersLines = JSON.parse(readFileSync('content/lines/letters.json', 'utf8')).lines as Record<string, { text: string }>;
/** Whether a default voice set in content/voice (e.g. the founder's phonics sounds) has a clip for these words. */
function defaultSetHas(text: string): boolean {
  const h = textHash(text.trim());
  return readdirSync('content/voice')
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(`content/voice/${f}`, 'utf8')) as { default?: boolean; hashes?: string[] })
    .some((p) => p.default === true && (p.hashes ?? []).includes(h));
}

const guideLines = JSON.parse(readFileSync('content/lines/guide.json', 'utf8')).lines as Record<string, { text: string }>;

/**
 * The founder's Voice Studio (`?voiceStudio=1`, src/ui/voiceStudio/voiceStudioPage.ts) with Chrome's fake
 * microphone: record a line, keep it through a reload, then hear it in the game from a blob: URL.
 */
// The fake microphone flags are in both configs (FAKE_MIC in playwright.config.ts), so this spec runs on the
// run's own renderer: setting launchOptions here would replace the WebGL run's GPU flags with Canvas ones.
// On Firefox (playwright.firefox.config.ts) the fake mic comes from prefs: it has no microphone permission to grant.
test.use({ permissions: async ({ browserName }, use) => use(browserName === 'chromium' ? ['microphone'] : []) });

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
  await expect(page.getByTestId('vs-totals')).toContainText(/^founder: [1-9]\d* \/ /);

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

test('run a phonics section with the fake mic, rerun just the redo line, and switch voice sets', async ({ page }) => {
  test.slow();
  const studio = page.locator('#voice-studio');
  const runner = page.getByTestId('vs-runner');
  const words = page.getByTestId('vs-run-words');
  await page.goto('./?voiceStudio=1');
  await expect(studio).toHaveAttribute('data-ready', '1', { timeout: waitFor(30_000) });
  await page.evaluate(() => localStorage.setItem('kla.voiceStudio.runOpts.v1', JSON.stringify({ ref: false, countIn: true, playBack: false })));

  // The Phonics group lists sounds in teaching order with what each should be.
  await page.getByTestId('vs-group-phonics').click();
  await expect(page.locator('.vs-list-head').first()).toContainText('Unit 1');
  await expect(page.locator('.vs-row').first()).toHaveAttribute('data-line-id', 'letters.phoneme.s');
  await page.locator('.vs-row[data-line-id="letters.phoneme.t"]').click();
  await expect(page.getByTestId('vs-direction')).toContainText('/t/');
  await expect(page.getByTestId('vs-direction')).toContainText('"tap"');
  // The "uh" flag marks a made clip that still says "tuh"; once a default voice set (his recordings) has /t/, it is gone.
  await expect(page.locator('.vs-row[data-line-id="letters.phoneme.t"] .t-uh')).toHaveCount(defaultSetHas(lettersLines['phoneme.t'].text) ? 0 : 1);

  // Run Unit 1: record the first sound, keep it; mark the second redo and skip it; close.
  await page.getByTestId('vs-run').click();
  await page.locator('[data-testid="vs-picker"] [data-section="phonics:u1"]').click();
  await expect(runner).toBeVisible();
  await expect(words).toHaveText('Sss.');
  await expect(page.getByTestId('vs-run-pos')).toHaveText(/^1 \/ \d+$/);
  await expect(runner.getByTestId('vs-direction')).toContainText('/s/');
  await page.keyboard.press('Space');
  await page.getByTestId('vs-mic-ok').click();
  await expect(page.getByTestId('vs-run-record')).toHaveText(/Stop/, { timeout: waitFor(10_000) });
  await page.waitForTimeout(2200);
  await page.keyboard.press('Space');
  await expect(runner.locator('.vs-tag.t-recorded')).toBeVisible({ timeout: waitFor(15_000) });
  await expect(page.getByTestId('vs-run-record')).toHaveText(/Again/);
  await expect(page.getByTestId('vs-run-keep')).toBeEnabled();
  await page.keyboard.press('k');
  await expect(words).toHaveText('S, like sun.');
  await page.keyboard.press('r');
  await expect(runner.locator('.vs-tag.t-redo')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('vs-run-pos')).toHaveText(/^3 \/ /);
  await page.keyboard.press('Escape');
  await expect(runner).toBeHidden();
  await expect(page.locator('.vs-row[data-line-id="letters.phoneme.s"]')).toHaveAttribute('data-state', 'recorded');

  // The run is remembered: rerun just the line marked redo.
  await page.getByTestId('vs-run').click();
  const run = page.locator('.vs-pick-run[data-session="founder|phonics:u1"]');
  await expect(run).toContainText('round 1');
  await run.getByTestId('vs-run-redo').click();
  await expect(words).toHaveText('S, like sun.');
  await expect(page.getByTestId('vs-run-pos')).toHaveText('1 / 1');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('vs-run-done')).toBeVisible();
  await page.getByTestId('vs-run-finish').click();

  // A second reader: a new voice set has no takes of its own; the founder's are still his.
  await page.getByTestId('vs-new-voice').click();
  await page.getByTestId('vs-new-voice-name').fill('Reader Two');
  await page.getByTestId('vs-new-voice-ok').click();
  await expect(page.getByTestId('vs-voice')).toHaveValue('reader-two');
  await expect(page.getByTestId('vs-totals')).toContainText(/^reader-two: 0 \//);
  await expect(page.locator('.vs-row[data-line-id="letters.phoneme.s"]')).toHaveAttribute('data-state', 'none');
  await page.reload();
  await expect(studio).toHaveAttribute('data-ready', '1', { timeout: waitFor(30_000) });
  await expect(page.getByTestId('vs-voice')).toHaveValue('reader-two');
  await page.getByTestId('vs-voice').selectOption('founder');
  await page.getByTestId('vs-group-phonics').click();
  await expect(page.locator('.vs-row[data-line-id="letters.phoneme.s"]')).toHaveAttribute('data-state', 'recorded');

  // The made Kore sample: auditioned clip by clip in its own set.
  await page.getByTestId('vs-voice').selectOption('kore');
  await expect(page.locator('.vs-row[data-line-id="letters.phoneme.s"] .t-shipped')).toHaveText('kore clip');
});
