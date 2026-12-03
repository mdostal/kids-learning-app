import { expect, test, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots and a short recording for the Letter Garden's phonics games (PANT-1662), at 1180x820. */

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
  await expect(async () => {
    await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
    await expect(page.locator('#game')).toHaveAttribute('data-scene', `world:letters:${zone}`, { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
  await page.waitForTimeout(2200);
}

/** Tap somewhere in `spots` that isn't the answer, until the game gives a hint. */
async function tapWrong(page: Page, spots: { x: number; y: number }[]): Promise<void> {
  const game = page.locator('#game');
  const target = await game.getAttribute('data-target');
  for (const at of spots) {
    if (target === `${at.x},${at.y}`) continue;
    await tapDesign(page, at.x, at.y);
    await page.waitForTimeout(300);
    if ((await game.getAttribute('data-hint')) !== 'none') return;
  }
}

test('capture the Letter Garden phonics games in their zones at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-phonics`, size: SIZE } });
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
  const shot = (name: string) => page.screenshot({ path: `${OUT}/phonics-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await enterPlace(page, 'letters');
  await expectScene(page, 'world:letters');
  await page.waitForTimeout(2200);
  await shot('01-sprout-patch');

  // Letter pairs (SP-02): drag (or tap) the seed to the pot with its partner letter.
  await open(page, { x: 560, y: 520 }, 'letter-pairs');
  await shot('02-letter-pairs');
  await tapTargets(page, 1, 900);
  await shot('03-letter-pairs-planted');
  await tapTargets(page, 200, 800);
  await waitClosed(page);

  // Letter sounds (SP-03): the bee buzzes a sound; tap the letter that makes it.
  await open(page, { x: 800, y: 540 }, 'letter-sounds');
  await shot('04-letter-sounds');
  await tapWrong(page, [500, 610, 720, 830, 940].map((x) => ({ x, y: 490 })));
  await page.waitForTimeout(500);
  await shot('05-letter-sounds-hint');
  await page.waitForTimeout(2500);
  await tapTargets(page, 200, 800);
  await waitClosed(page);

  // ABC train (SP-05): put the missing letters on the train in order.
  await open(page, { x: 1040, y: 580 }, 'abc-train');
  await shot('06-abc-train');
  await tapTargets(page, 1, 700);
  await shot('07-abc-train-letter-picked');
  await tapTargets(page, 300, 700);
  await waitClosed(page);
  await shot('08-sprout-patch-four-stars');

  // On through Block Bridge to Picture Pond.
  await walkTo(page, 'block-bridge');
  await shot('09-block-bridge');
  await walkTo(page, 'picture-pond');
  await shot('10-picture-pond');

  // First sound (SP-04): a picture on the lily pad; hop on the stone with its first letter.
  await open(page, { x: 820, y: 520 }, 'first-sound');
  await shot('11-first-sound');
  await tapTargets(page, 200, 800);
  await waitClosed(page);

  // Rhyme time (SP-10): which picture rhymes with this one?
  await open(page, { x: 380, y: 700 }, 'rhyme-time');
  await shot('12-rhyme-time');
  await tapTargets(page, 200, 800);
  await waitClosed(page);

  // Syllable clap (SP-15): tap the drum once for each beat in the word.
  await open(page, { x: 660, y: 710 }, 'syllable-clap');
  await shot('13-syllable-clap');
  await tapDesign(page, 590, 650);
  await page.waitForTimeout(250);
  await shot('14-syllable-clap-tapping');
  await page.waitForTimeout(3500);
  await tapTargets(page, 300, 450);
  await waitClosed(page);

  // Blend it (SP-16): the robot says the sounds; tap the picture they make.
  await open(page, { x: 940, y: 690 }, 'blend-it');
  await shot('15-blend-it');
  await tapTargets(page, 200, 800);
  await waitClosed(page);
  await page.waitForTimeout(1200);
  await shot('16-picture-pond-stars');

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/phonics.webm`);
  await rm(`${OUT}/tmp-phonics`, { recursive: true, force: true });
});
