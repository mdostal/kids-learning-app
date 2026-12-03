import { expect, test, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots and a recording of the Word Tree zone and bigger words (PANT-1666), at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
const SIGN_NEXT = { x: 1110, y: 795 };

async function tapTargets(page: Page, times: number, wait = 700): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < times; i++) {
    if (!(await game.getAttribute('data-activity'))?.endsWith(':play')) return;
    const t = await game.getAttribute('data-target');
    if (t) {
      const [x, y] = t.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(wait);
  }
}

async function waitClosed(page: Page): Promise<void> {
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1800);
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(1200);
}

async function walkTo(page: Page, zone: string): Promise<void> {
  const game = page.locator('#game');
  const want = `world:letters:${zone}`;
  // Tap the sign only while still in the zone we started in: a second tap during the walk would go one zone too far.
  const from = await game.getAttribute('data-scene');
  await expect(async () => {
    if ((await game.getAttribute('data-scene')) === from) await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
    await expect(game).toHaveAttribute('data-scene', want, { timeout: 4_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(2500);
}

test('capture the Word Tree games and bigger words at 1180x820', async ({ browser }) => {
  test.setTimeout(900_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-words`, size: SIZE } });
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
  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: `${OUT}/words-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await enterPlace(page, 'letters');
  await expectScene(page, 'world:letters');
  await page.waitForTimeout(2200);

  // Bigger words (SP-17) on Block Bridge: spin blocks with 4 letters.
  await walkTo(page, 'block-bridge');
  await shot('01-block-bridge');
  await open(page, { x: 940, y: 720 }, 'big-blocks');
  await shot('02-big-blocks');
  await tapTargets(page, 4, 600);
  await shot('03-big-blocks-spinning');
  await tapTargets(page, 300, 500);
  await waitClosed(page);

  await walkTo(page, 'picture-pond');
  await walkTo(page, 'word-tree');
  await shot('04-word-tree');

  // Word families (SP-11): spin the first block to make the next word; each word grows a fruit.
  await open(page, { x: 360, y: 560 }, 'word-family');
  await shot('05-word-family');
  await tapTargets(page, 6, 600);
  await page.waitForTimeout(600);
  await shot('06-word-family-fruit');
  await tapTargets(page, 200, 600);
  await waitClosed(page);

  // Sight word pop (SP-12): Nubbin says a word; pop its bubble.
  await open(page, { x: 640, y: 520 }, 'sight-pop');
  await shot('07-sight-pop');
  await tapTargets(page, 200, 900);
  await waitClosed(page);

  // Sight word memory (SP-13): turn two cards at a time; a pair stays up.
  await open(page, { x: 920, y: 560 }, 'sight-memory');
  await shot('08-sight-memory');
  await tapTargets(page, 3, 700);
  await shot('09-sight-memory-pair');
  await tapTargets(page, 200, 700);
  await waitClosed(page);

  // Word puzzles (SP-19): the piece that fits joins the first word.
  await open(page, { x: 640, y: 720 }, 'compound-words');
  await shot('10-compound-words');
  await tapTargets(page, 2, 300);
  await page.waitForTimeout(900);
  await shot('11-compound-words-joined');
  await tapTargets(page, 200, 800);
  await waitClosed(page);
  await page.waitForTimeout(1200);
  await shot('12-word-tree-stars');

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/words.webm`);
  await rm(`${OUT}/tmp-words`, { recursive: true, force: true });
});
