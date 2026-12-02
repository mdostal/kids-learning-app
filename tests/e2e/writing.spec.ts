import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, recordSpeech, spoken, SPOTS, tapDesign, tapSpot } from './helpers';
import { drag, parse, writeToEnd } from './trace';

/*
 * Doodle Path (story K6): six writing activities in Big Letters. Each plays
 * to its star at the lowest level by drawing along the stroke the game marks
 * in data-trace (one test each), and closing early gives no star.
 */

/** Activity spots (src/core/worlds.ts, writing world). */
const BIG_LETTERS = {
  'warm-up-lines': { x: 190, y: 690 },
  'trace-shapes': { x: 230, y: 520 },
  'print-upper-lines': { x: 560, y: 520 },
  'print-upper-slants': { x: 780, y: 540 },
  'print-upper-curves': { x: 1000, y: 540 },
  'trace-numbers': { x: 930, y: 710 },
} as const;

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

async function enterPath(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'writing');
  await expectScene(page, 'world:writing');
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  // Tap the star until the panel opens (taps wait while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
}

test.describe('Doodle Path', () => {
  // Each whole game takes about a minute on the shared box, so they run side by side, one test each.
  test.describe.configure({ mode: 'parallel' });

  test('a stroke started in the wrong place is a gentle hint, not a fail', async ({ page }) => {
    await enterPath(page);
    const game = page.locator('#game');
    await open(page, BIG_LETTERS['print-upper-lines'], 'print-upper-lines');
    await expect(game).not.toHaveAttribute('data-trace', '', { timeout: 10_000 });
    const due = parse((await game.getAttribute('data-trace'))!);
    // Draw the stroke backwards: from its end to its start.
    await drag(page, [...due].reverse());
    await expect.poll(async () => spoken(page), { timeout: 8_000 }).toContainEqual(expect.stringMatching(/./));
    const heard = await spoken(page);
    expect(heard.some((t) => [said('writing.trace.again.start'), said('writing.trace.again.direction')].includes(t))).toBe(true);
    await expect(game).toHaveAttribute('data-activity', 'print-upper-lines:play');
  });

  test('Hard: free writing gets no wrong sound; a miss shows the model, and a good numeral moves on', async ({ page }) => {
    test.setTimeout(150_000);
    await enterPath(page);
    const game = page.locator('#game');
    await open(page, BIG_LETTERS['trace-numbers'], 'trace-numbers');
    await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await expect(game).toHaveAttribute('data-item', /^free:/, { timeout: 10_000 });
    const first = await game.getAttribute('data-item');
    // A little scribble in the corner is not the numeral.
    await drag(page, [{ x: 900, y: 700 }, { x: 960, y: 720 }, { x: 910, y: 740 }]);
    await expect.poll(async () => (await spoken(page)).includes(said('writing.trace.free.again')), { timeout: 8_000 }).toBe(true);
    await expect(game).toHaveAttribute('data-hint', /.+/);
    await expect(game).toHaveAttribute('data-activity', 'trace-numbers:play');
    await expect(game).toHaveAttribute('data-item', first!);
    // Now write it well: every stroke of the numeral, in order. Lines drawn while the model still
    // plays are dropped (up to ~4 s, longer on a loaded box), so write it again until it is taken.
    await page.waitForTimeout(2500);
    await expect(async () => {
      for (const stroke of (await game.getAttribute('data-trace'))!.split('|')) await drag(page, parse(stroke));
      await expect.poll(async () => (await spoken(page)).includes(said('writing.trace.free.yes')), { timeout: 8_000 }).toBe(true);
    }).toPass({ timeout: 60_000 });
  });

  for (const [kind, at] of Object.entries(BIG_LETTERS)) {
    test(`${kind}: plays to its star in Easy`, async ({ page }) => {
      test.setTimeout(240_000);
      await enterPath(page);
      const game = page.locator('#game');
      await open(page, at, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await writeToEnd(page, kind);
      await expect(game).toHaveAttribute('data-stars', '1', { timeout: 8_000 });
      const heard = await spoken(page);
      for (const id of ['worlds.writing.arrive', `writing.${kind}.done`, ...(kind === 'trace-numbers' ? ['writing.trace-numbers.count', 'numbers.1'] : [])])
        expect(heard, id).toContain(said(id));
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
      expect(saved.children[0].done).toHaveLength(1);
      await tapSpot(page, SPOTS.book);
      await expect(game).toHaveAttribute('data-stickers', '1');
    });
  }

  for (const [kind, at] of Object.entries(BIG_LETTERS)) {
    test(`${kind}: closing early gives no star`, async ({ page }) => {
      await enterPath(page);
      const game = page.locator('#game');
      await open(page, at, kind);
      await page.waitForTimeout(500);
      await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
      await expect(game).toHaveAttribute('data-activity', 'none');
      await page.waitForTimeout(500);
      await expect(game).toHaveAttribute('data-stars', '0');
    });
  }
});
