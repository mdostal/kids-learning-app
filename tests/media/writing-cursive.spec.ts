import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';
import { drag, parse, writeToEnd } from '../e2e/trace';

/* PR screenshots and a short recording of Loop Lane, the cursive zone (PANT-1665), at 1180x820. */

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

test('capture Loop Lane and its five cursive activities at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const dir = `${OUT}/tmp-loop-lane`;
  const context = await recorded(browser, dir);
  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: `${OUT}/cursive-${name}.png` });
  await walkTo(page, ['little-letters', 'loop-lane']);
  await shot('01-loop-lane');

  // WR-13: the cursive moves, led by the ladybug.
  await open(page, { x: 290, y: 540 }, 'cursive-warm-up');
  await page.waitForTimeout(800);
  await shot('02-warm-up');
  await writeToEnd(page, 'cursive-warm-up');
  await waitClosed(page);

  // WR-14 and WR-15: small cursive letters, our own stroke data.
  await open(page, { x: 490, y: 520 }, 'cursive-lower-1');
  await page.waitForTimeout(800);
  await shot('03-lower-1');
  await drawDue(page);
  await page.waitForTimeout(1500);
  await shot('04-lower-1-banner');
  await writeToEnd(page, 'cursive-lower-1');
  await waitClosed(page);

  await open(page, { x: 690, y: 540 }, 'cursive-lower-2');
  await page.waitForTimeout(800);
  await shot('05-lower-2');
  await writeToEnd(page, 'cursive-lower-2');
  await waitClosed(page);

  // WR-16: cursive capitals.
  await open(page, { x: 890, y: 540 }, 'cursive-upper');
  await page.waitForTimeout(800);
  await shot('06-capitals');
  await writeToEnd(page, 'cursive-upper');
  await waitClosed(page);

  // WR-17: joined words; each word grows the caterpillar.
  await open(page, { x: 850, y: 700 }, 'cursive-joins');
  await page.waitForTimeout(800);
  await shot('07-joins');
  const game = page.locator('#game');
  const first = await game.getAttribute('data-item');
  for (let i = 0; i < 4 && (await game.getAttribute('data-item')) === first; i++) {
    await drawDue(page);
    await page.waitForTimeout(1800);
  }
  await page.waitForTimeout(1500);
  await shot('08-joins-caterpillar');
  await writeToEnd(page, 'cursive-joins');
  await waitClosed(page);
  await shot('09-loop-lane-five-stars');
  await saveVideo(page, context, dir, 'writing-loop-lane');
});

test('capture letter partners and free writing in the cursive setting at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true });
  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: `${OUT}/cursive-${name}.png` });
  // A child with the grown-up's cursive setting, seeded before the first load.
  await page.addInitScript(() => {
    const child = { id: 'c1', badge: 'fox', band: 'a', style: 'cursive', mode: 'easy', hand: 'right', calm: false, done: [], skills: {}, finds: [] };
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, children: [child], current: 'c1' }));
  });
  await walkTo(page, ['little-letters']);
  await open(page, { x: 850, y: 700 }, 'letter-partners');
  await page.waitForTimeout(800);
  await shot('10-partners-cursive');
  const game = page.locator('#game');
  const capital = await game.getAttribute('data-item');
  for (let i = 0; i < 6 && (await game.getAttribute('data-item')) === capital; i++) {
    await drawDue(page);
    await page.waitForTimeout(1800);
  }
  await page.waitForTimeout(1500);
  await shot('11-partners-cursive-small');

  await walkTo(page, ['little-letters', 'loop-lane', 'paper-porch']);
  await open(page, { x: 590, y: 560 }, 'free-letters');
  await page.waitForTimeout(800);
  await shot('12-free-letters-cursive');
  await context.close();
});
