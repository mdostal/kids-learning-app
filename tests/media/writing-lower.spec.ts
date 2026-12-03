import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';
import { drag, parse, writeToEnd } from '../e2e/trace';

/* PR screenshots and a short recording of each new Doodle Path zone (PANT-1664), at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
const SIGN_NEXT = { x: 1110, y: 795 };

async function recorded(browser: Browser, dir: string): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir, size: SIZE } });
  // Headless Chromium has no voices; a stand-in "speaks" each line for 0.9 s so lines chain.
  await context.addInitScript(() => {
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 900);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  });
  return context;
}

async function saveVideo(page: Page, context: BrowserContext, dir: string, name: string): Promise<void> {
  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/${name}.webm`);
  await rm(dir, { recursive: true, force: true });
}

async function walkTo(page: Page, zones: string[]): Promise<void> {
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await enterPlace(page, 'writing');
  await expectScene(page, 'world:writing');
  for (const zone of zones) {
    await expect(async () => {
      await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
      await expect(page.locator('#game')).toHaveAttribute('data-scene', `world:writing:${zone}`, { timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
  }
  await page.waitForTimeout(2500);
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(1200);
}

async function waitClosed(page: Page): Promise<void> {
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1800);
}

/** Draw every stroke marked now (free strokes split by "|"). */
async function drawDue(page: Page): Promise<void> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-trace', /\d/, { timeout: 15_000 });
  for (const stroke of (await game.getAttribute('data-trace'))!.split('|')) await drag(page, parse(stroke));
}

test('capture Little Letters and its five activities at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const dir = `${OUT}/tmp-little-letters`;
  const context = await recorded(browser, dir);
  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: `${OUT}/writing-lower-${name}.png` });
  await walkTo(page, ['little-letters']);
  await shot('01-little-letters');

  // c a d g o q: the curve letters, first stroke led by the star.
  await open(page, { x: 290, y: 540 }, 'print-lower-c');
  await page.waitForTimeout(800);
  await shot('02-c-letters-lead');
  for (let i = 0; i < 3; i++) {
    await drawDue(page);
    await page.waitForTimeout(800);
  }
  await page.waitForTimeout(1200);
  await shot('03-c-letters-banner');
  await writeToEnd(page, 'print-lower-c');
  await waitClosed(page);

  await open(page, { x: 490, y: 520 }, 'print-lower-down');
  await shot('04-down-letters');
  await writeToEnd(page, 'print-lower-down');
  await waitClosed(page);

  await open(page, { x: 690, y: 540 }, 'print-lower-humps');
  await shot('05-hump-letters');
  await writeToEnd(page, 'print-lower-humps');
  await waitClosed(page);

  await open(page, { x: 890, y: 540 }, 'print-lower-rest');
  await shot('06-rest-letters');
  await writeToEnd(page, 'print-lower-rest');
  await waitClosed(page);

  // Letter partners: the capital stays as its small partner is written; each pair fills a heart.
  await open(page, { x: 850, y: 700 }, 'letter-partners');
  await shot('07-partners-capital');
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-item', /:[A-Z]$/, { timeout: 10_000 });
  const capital = await game.getAttribute('data-item');
  // One stroke at a time, waiting out the praise between (drawDue would otherwise draw the small letter too).
  for (let i = 0; i < 6 && (await game.getAttribute('data-item')) === capital; i++) {
    await drawDue(page);
    await page.waitForTimeout(1800);
  }
  await expect(game).toHaveAttribute('data-item', /:[a-z]$/, { timeout: 10_000 });
  await page.waitForTimeout(1500);
  await shot('08-partners-small');
  await writeToEnd(page, 'letter-partners');
  await waitClosed(page);
  await shot('09-little-letters-five-stars');
  await saveVideo(page, context, dir, 'writing-little-letters');
});

test('capture Paper Porch and free writing at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const dir = `${OUT}/tmp-paper-porch`;
  const context = await recorded(browser, dir);
  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: `${OUT}/writing-lower-${name}.png` });
  await walkTo(page, ['little-letters', 'loop-lane', 'paper-porch']);
  await shot('10-paper-porch');

  // Write it yourself: a tiny model in the corner at level 1; a not-yet shows the model, no wrong sound.
  await open(page, { x: 590, y: 560 }, 'free-letters');
  await page.waitForTimeout(800);
  await shot('11-free-letters');
  await drag(page, [
    { x: 450, y: 470 },
    { x: 520, y: 560 },
    { x: 470, y: 620 },
  ]);
  await page.waitForTimeout(2300);
  await shot('12-free-letters-model');
  await page.waitForTimeout(3000);
  await drawDue(page);
  await page.waitForTimeout(1600);
  await shot('13-free-letters-row');
  await writeToEnd(page, 'free-letters');
  await waitClosed(page);
  await shot('14-paper-porch-star');
  await saveVideo(page, context, dir, 'writing-paper-porch');
});
