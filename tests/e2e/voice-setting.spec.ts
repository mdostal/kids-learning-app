import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, waitFor } from './test';
import { expectScene, passGate, recordSpeech, SPOTS, tapDesign, tapSpot } from './helpers';
import { textHash } from '../../src/core/voicePack';

const guideLines = JSON.parse(readFileSync('content/lines/guide.json', 'utf8')).lines as Record<string, { text: string }>;
/** The top voice for a child on the usual voice: the first default set in content/voice (by name, as voiceLayers orders them), else Leda. */
const USUAL_TOP = (() => {
  const sets = readdirSync('content/voice')
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(`content/voice/${f}`, 'utf8')) as { voice: string; default?: boolean })
    .filter((p) => p.default === true && p.voice !== 'leda')
    .map((p) => p.voice)
    .sort();
  return sets[0] ?? 'leda';
})();

/**
 * The grown-ups' Voice setting (Kids tab, per child; src/core/voicePack.ts voiceChoices): it lists only
 * confirmed voice sets this device can play, plus the usual voice. A made-up second set comes in through
 * the browser-test global (TEST_VOICES_GLOBAL) so the spec does not need a real one.
 */
test.describe('the grown-ups’ Voice setting', () => {
  test.use({ pinVoice: null });
  test.setTimeout(waitFor(150_000));

  test('lists confirmed sets only; a child’s pick plays that set first, kept per child after a reload', async ({ page }) => {
    const welcome = guideLines.welcome.text.trim();
    await recordSpeech(page);
    await page.addInitScript((hash) => {
      const w = window as unknown as { __clips: string[]; Audio: typeof Audio; __klaTestVoices: unknown };
      w.__klaTestVoices = {
        'test/reader2.json': { voice: 'reader2', label: 'Reader Two', confirmed: true, install: true, hashes: [hash] },
        'test/draft.json': { voice: 'draft', label: 'Draft', hashes: [hash] },
      };
      w.__clips = [];
      const Real = w.Audio;
      w.Audio = class extends Real {
        constructor(src?: string) {
          super(src);
          if (src) w.__clips.push(src);
        }
      };
    }, textHash(welcome));
    const clips = () => page.evaluate(() => (window as unknown as { __clips: string[] }).__clips.filter((c) => c.includes('audio/voice/')));
    const game = page.locator('#game');

    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-voice-set', USUAL_TOP);

    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    const voiceButtons = page.locator('#parent [data-voice]');
    await expect(voiceButtons).toHaveText(['Usual voice', 'Reader Two']);
    await expect(page.locator('#parent [data-voice="default"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#parent [data-voice="draft"]')).toHaveCount(0);
    await page.locator('#parent [data-voice="reader2"]').click();
    await expect(page.locator('#parent [data-voice="reader2"]')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(game).toHaveAttribute('data-parent', 'closed');
    await expect(game).toHaveAttribute('data-voice-set', 'reader2');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].voice)).toBe('reader2');

    // A fresh launch: the welcome comes from the chosen set; a line it does not have falls back to the usual voice.
    await page.reload();
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-voice-set', 'reader2');
    await page.waitForTimeout(500);
    await tapDesign(page, 400, 700);
    await expect.poll(clips, { timeout: waitFor(8_000) }).toContain(`audio/voice/reader2/${textHash(welcome)}.ogg`);

    // Back to the usual voice.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-voice="default"]').click();
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(game).toHaveAttribute('data-voice-set', USUAL_TOP);
  });

  test('with only the usual voice there is no Voice setting at all', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await expect(page.locator('#parent .p-child-settings')).toBeVisible();
    await expect(page.locator('#parent [data-voice]')).toHaveCount(0);
  });
});
