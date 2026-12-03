import { expect, test, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots and a short recording for Music Pond (PANT-1671, story K18), at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
/** Spots (src/core/worlds.ts, Music Pond zone), the next-zone sign and the hub's cloud button (HUD.breathe). */
const SPOT = {
  xylophone: { x: 470, y: 640 },
  'sound-match': { x: 820, y: 620 },
  rhythm: { x: 640, y: 500 },
  breathing: { x: 940, y: 720 },
} as const;
const NEXT_SIGN = { x: 1110, y: 795 };
const CLOSE = ACTIVITY_BAR.close;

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
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1800);
}

async function open(page: Page, kind: keyof typeof SPOT): Promise<void> {
  await expect(async () => {
    await tapDesign(page, SPOT[kind].x, SPOT[kind].y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(1200);
}

async function enterPond(page: Page): Promise<void> {
  await enterPlace(page, 'calm');
  await expectScene(page, 'world:calm');
  await page.waitForTimeout(1500);
  await expect(async () => {
    await tapDesign(page, NEXT_SIGN.x, NEXT_SIGN.y);
    await expectScene(page, 'world:calm:music-pond');
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(2200);
}

/** A fresh start for the child's activities, at a reading band: B starts each activity at L2, C at L3. */
async function restartAtBand(page: Page, band: 'b' | 'c'): Promise<void> {
  await page.evaluate((b) => {
    const p = JSON.parse(localStorage.getItem('kla.progress')!);
    Object.assign(p.children[0], { band: b, done: [], skills: {} });
    localStorage.setItem('kla.progress', JSON.stringify(p));
  }, band);
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
}

test('capture Music Pond and its four activities at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-music`, size: SIZE } });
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
  const shot = (name: string) => page.screenshot({ path: `${OUT}/music-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(2500);
  await shot('01-hub-cloud-button');
  await enterPond(page);
  await shot('02-music-pond');

  // Rainbow xylophone, L1: free play, every bar once.
  await open(page, 'xylophone');
  await shot('03-xylophone');
  await tapTargets(page, 3, 600);
  await shot('04-xylophone-playing');
  await tapTargets(page, 60, 600);
  await waitClosed(page);

  // Sound match, L1: two pictures.
  await open(page, 'sound-match');
  await page.waitForTimeout(1500);
  await shot('05-sound-match');
  await tapTargets(page, 60, 900);
  await waitClosed(page);

  // Rhythm drums, L1: tap along with the frog.
  await open(page, 'rhythm');
  await shot('06-rhythm-frog');
  await tapTargets(page, 60, 600);
  await waitClosed(page);

  // Breathing buddy: tap the balloon, then slow breaths in and out.
  await open(page, 'breathing');
  await shot('07-breathing');
  await tapTargets(page, 1, 600);
  await page.locator('#game[data-breath="out"]').waitFor({ timeout: 20_000 });
  await shot('08-breathing-in-full');
  await waitClosed(page);
  await shot('09-music-pond-four-stars');

  // Band B (reads a little): L2 of each.
  await restartAtBand(page, 'b');
  await enterPond(page);
  await open(page, 'xylophone');
  await page.locator('#game[data-tune="ready"]').waitFor({ timeout: 30_000 });
  await shot('10-xylophone-echo');
  await tapDesign(page, CLOSE.x, CLOSE.y);
  await waitClosed(page);
  await open(page, 'sound-match');
  await page.waitForTimeout(1500);
  await shot('11-sound-match-four-with-word');
  await tapDesign(page, CLOSE.x, CLOSE.y);
  await waitClosed(page);
  await open(page, 'rhythm');
  await page.locator('#game[data-rhythm="ready"]').waitFor({ timeout: 30_000 });
  await shot('12-rhythm-copy');
  await tapDesign(page, CLOSE.x, CLOSE.y);
  await waitClosed(page);

  // Band C: L3 of each (tunes of five notes, sound memory, long and short beats).
  await restartAtBand(page, 'c');
  await enterPond(page);
  await open(page, 'sound-match');
  await tapTargets(page, 1, 600);
  await page.waitForTimeout(400);
  await shot('13-sound-memory');
  await tapDesign(page, CLOSE.x, CLOSE.y);
  await waitClosed(page);
  await open(page, 'rhythm');
  await page.locator('#game[data-rhythm="ready"]').waitFor({ timeout: 30_000 });
  await shot('14-rhythm-long-short');
  await tapDesign(page, CLOSE.x, CLOSE.y);
  await waitClosed(page);

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/music-pond.webm`);
  await rm(`${OUT}/tmp-music`, { recursive: true, force: true });
});
