import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { DESIGN, enterPlace, expectScene, recordSpeech, spoken, tapDesign } from './helpers';

/*
 * Doodle Path (story K6): six writing activities in Big Letters. Each plays
 * to its star at the lowest level by drawing along the stroke the game marks
 * in data-trace, and closing early gives no star.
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

type Pt = { x: number; y: number };
const parse = (s: string): Pt[] =>
  s.split(';').map((p) => {
    const [x, y] = p.split(',').map(Number);
    return { x, y };
  });

/** Draw one line through design-pixel points with the mouse, like a finger pulling along. */
async function drag(page: Page, pts: Pt[]): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (p: Pt) => ({ x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height });
  const first = at(pts[0]);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    // Small steps, so a long gap between two marked points still reads as a smooth line.
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12));
    for (let k = 1; k <= steps; k++) {
      const p = at({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
      await page.mouse.move(p.x, p.y);
    }
  }
  await page.mouse.up();
}

/** Play an open writing activity to the end by drawing what data-trace marks (each free stroke, split by "|"). */
async function writeToEnd(page: Page, kind: string, maxLines = 120): Promise<void> {
  const game = page.locator('#game');
  let last = '';
  let same = 0;
  for (let i = 0; i < maxLines; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) break;
    const trace = (await game.getAttribute('data-trace')) ?? '';
    // The same mark again means the last line was not taken yet (a show, a lead or speech): give it a moment.
    if (!trace || (trace === last && same++ < 3)) {
      await page.waitForTimeout(500);
      continue;
    }
    if (trace !== last) same = 0;
    last = trace;
    for (const stroke of trace.split('|')) await drag(page, parse(stroke));
    await page.waitForTimeout(600);
  }
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: 20_000 });
}

test.describe('Doodle Path', () => {
  test('all six activities play to their star in Easy; each gives a sticker', async ({ page }) => {
    test.setTimeout(600_000); // six whole games in one test; the shared build box is often heavily loaded
    await enterPath(page);
    const game = page.locator('#game');
    let stars = 0;
    for (const [kind, at] of Object.entries(BIG_LETTERS)) {
      await open(page, at, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await writeToEnd(page, kind);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: 8_000 });
    }
    const heard = await spoken(page);
    for (const id of [
      'worlds.writing.arrive',
      'writing.warm-up-lines.done',
      'writing.trace-shapes.done',
      'writing.print-upper-lines.done',
      'writing.print-upper-slants.done',
      'writing.print-upper-curves.done',
      'writing.trace-numbers.done',
      'writing.trace-numbers.count',
    ])
      expect(heard, id).toContain(said(id));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(6);
  });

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
