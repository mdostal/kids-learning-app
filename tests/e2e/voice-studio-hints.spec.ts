import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test, waitFor } from './test';
import { recordSpeech, spoken } from './helpers';
// @ts-expect-error plain JS tool, no types
import { readZip } from '../../tools/voice/import-takes.mjs';

/**
 * Sound hints in the Voice Studio (founder 12-20, src/core/soundHints.ts): he reads "This letter makes the
 * /h/ sound, like in hat, happy and heart" for the hint card, and taps each word as he says it (optional),
 * so the pictures can follow his voice. Every take saves the moment he stops, in this browser.
 */
// The founder records in Firefox: this spec also runs there (playwright.firefox.config.ts; its fake mic comes from prefs).
test.use({ permissions: async ({ browserName }, use) => use(browserName === 'chromium' ? ['microphone'] : []) });

const hints = JSON.parse(readFileSync('content/lines/hints.json', 'utf8')).lines as Record<string, { text: string; words?: string[] }>;

const ready = (page: Page) => expect(page.locator('#voice-studio')).toHaveAttribute('data-ready', '1', { timeout: waitFor(30_000) });

test.beforeEach(async ({ page }) => {
  await recordSpeech(page);
  // The mic was explained on an earlier visit.
  await page.addInitScript(() => localStorage.setItem('kla.voiceStudio.micExplained.v1', '1'));
});

test('sound hints: the group in teaching order, a take with word taps saved the moment he stops, kept through a reload and in the export', async ({ page }) => {
  test.slow();
  const deck = page.getByTestId('vs-deck');
  await page.goto('./?voiceStudio=1&group=hints');
  await ready(page);
  await expect(page.getByTestId('vs-group-hints-hint')).toHaveClass(/\bon\b/);
  await expect(page.getByTestId('vs-group-hints-three')).toBeVisible();
  const ids = await page.locator('.vs-row').evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset.lineId));
  expect(ids.slice(0, 4)).toEqual(['hints.s', 'hints.a', 'hints.t', 'hints.p']);
  expect(ids.every((id) => id?.startsWith('hints.') && !id.startsWith('hints.three.'))).toBe(true);

  await page.locator('.vs-row[data-line-id="hints.h"]').click();
  await expect(deck).toHaveAttribute('data-line-id', 'hints.h');
  await expect(deck.locator('.vs-words')).toHaveText(hints.h.text);
  await expect(page.getByTestId('vs-direction')).toContainText('BARE');
  const chips = page.getByTestId('vs-word-chip');
  await expect(chips).toHaveCount(3);
  await expect(chips.first()).toBeDisabled();
  expect(await chips.evaluateAll((c) => c.map((x) => (x as HTMLElement).dataset.word))).toEqual(['hat', 'happy', 'heart']);

  // The device never reads "/h/": the usual voice says so instead of speaking.
  await page.keyboard.press('v');
  await expect(page.getByTestId('vs-play-voice')).toBeVisible();
  await page.waitForTimeout(400);
  expect(await spoken(page)).toEqual([]);

  // Record, tapping the words as they are said: a click, the key 2, then W (the next word).
  await page.getByTestId('vs-record').click();
  await expect(page.getByTestId('vs-record')).toHaveText(/Stop/, { timeout: waitFor(10_000) });
  await expect(chips.first()).toBeEnabled();
  await page.waitForTimeout(700);
  await chips.nth(0).click();
  await page.waitForTimeout(400);
  await page.keyboard.press('2');
  await page.waitForTimeout(400);
  await page.keyboard.press('w');
  await expect(page.locator('.vs-chip.on')).toHaveCount(3);
  await page.waitForTimeout(400);
  await page.keyboard.press('Space');
  await expect(deck).toHaveAttribute('data-state', 'recorded', { timeout: waitFor(15_000) });
  await expect(page.getByTestId('vs-toast')).toContainText(/3 words timed/);
  const times = async () => (await chips.evaluateAll((c) => c.map((x) => Number((x as HTMLElement).dataset.atMs)))) as number[];
  const t1 = await times();
  expect(t1).toHaveLength(3);
  expect(t1[0]).toBeLessThan(t1[1]!);
  expect(t1[1]).toBeLessThan(t1[2]!);

  // Saved in this browser the moment it stopped: still there after a reload, times and all.
  await page.reload();
  await ready(page);
  await page.locator('.vs-row[data-line-id="hints.h"]').click();
  await expect(deck).toHaveAttribute('data-state', 'recorded');
  await expect(page.locator('.vs-chip.on')).toHaveCount(3);
  expect(await times()).toEqual(t1);

  // The export carries the times.
  const download = page.waitForEvent('download');
  await page.getByTestId('vs-export').click();
  const zip = readZip(readFileSync(await (await download).path())) as Map<string, Buffer>;
  const manifest = JSON.parse(zip.get('manifest.json')!.toString('utf8')) as { lines: { id: string; words?: { word: string; atMs: number }[] }[] };
  const entry = manifest.lines.find((l) => l.id === 'hints.h')!;
  expect(entry.words?.map((w) => w.word)).toEqual(['hat', 'happy', 'heart']);
  expect(entry.words?.map((w) => w.atMs)).toEqual(t1);

  // Recording without tapping works too.
  await page.locator('.vs-row[data-line-id="hints.s"]').click();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('vs-record')).toHaveText(/Stop/, { timeout: waitFor(10_000) });
  await page.waitForTimeout(1200);
  await page.keyboard.press('Space');
  await expect(deck).toHaveAttribute('data-state', 'recorded', { timeout: waitFor(15_000) });
  await expect(page.locator('.vs-chip.on')).toHaveCount(0);
  expect(await spoken(page)).toEqual([]);
});

test('sounds three times: its own group and run, the usual voice silent, a take saved', async ({ page }) => {
  test.slow();
  await page.goto('./?voiceStudio=1&group=three');
  await ready(page);
  await expect(page.getByTestId('vs-group-hints-three')).toHaveClass(/\bon\b/);
  await expect(page.locator('.vs-row').first()).toHaveAttribute('data-line-id', 'hints.three.s');

  // Run the section: the run opens on the first sound and never plays the device voice for "/s/".
  await page.getByTestId('vs-run').click();
  await page.locator('[data-testid="vs-picker"] [data-section="hints:three"]').click();
  const runner = page.getByTestId('vs-runner');
  await expect(runner).toBeVisible();
  await expect(page.getByTestId('vs-run-words')).toHaveText(hints['three.s'].text);
  await expect(page.getByTestId('vs-word-chips')).toHaveCount(0);
  await page.getByTestId('vs-run-record').click();
  await expect(page.getByTestId('vs-run-record')).toHaveText(/Stop/, { timeout: waitFor(10_000) });
  await page.waitForTimeout(2200);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('vs-run-record')).toHaveText(/Again/, { timeout: waitFor(15_000) });
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('vs-run-words')).toHaveText(hints['three.a'].text);
  await page.keyboard.press('Escape');
  await expect(runner).toHaveCount(0);
  await expect(page.locator('.vs-row[data-line-id="hints.three.s"]')).toHaveAttribute('data-state', 'recorded');
  expect(await spoken(page)).toEqual([]);

  // The hint run shows the word chips in the run too.
  await page.getByTestId('vs-run').click();
  await page.locator('[data-testid="vs-picker"] [data-section="hints:hint"]').click();
  await expect(page.getByTestId('vs-run-words')).toHaveText(hints.s.text);
  await expect(page.getByTestId('vs-word-chip')).toHaveCount(3);
  await page.keyboard.press('Escape');
});
