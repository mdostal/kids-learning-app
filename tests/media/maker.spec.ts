import { expect, test, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { DESIGN, enterPlace, expectScene, SPOTS, tapDesign } from '../e2e/helpers';

/* PR screenshots and a recording of the Maker Barn, the jigsaw and Nubbin's corner (PANT-1670, story K16), at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
type Pt = { x: number; y: number };

async function tapTargets(page: Page, times: number, wait = 600): Promise<void> {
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
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 40_000 });
  await page.waitForTimeout(1800);
}

async function open(page: Page, at: Pt, kind: string): Promise<void> {
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(1500);
}

async function hard(page: Page): Promise<void> {
  await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
  await expect(page.locator('#game')).toHaveAttribute('data-mode', 'hard');
  await page.waitForTimeout(1800);
}

async function close(page: Page): Promise<void> {
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await waitClosed(page);
}

/** Tap a spot given in hub coordinates, walking Nubbin until it is on screen. */
async function tapInHub(page: Page, x: number, y: number): Promise<void> {
  const game = page.locator('#game');
  const settled = async (): Promise<number> => {
    let last = NaN;
    for (let k = 0; k < 30; k++) {
      const now = Number((await game.getAttribute('data-scroll')) ?? 0);
      if (now === last) return now;
      last = now;
      await page.waitForTimeout(250);
    }
    return last;
  };
  for (let i = 0; i < 12; i++) {
    const sx = x - (await settled());
    if (sx > 120 && sx < DESIGN.width - 120) {
      await tapDesign(page, sx, y);
      return;
    }
    await tapDesign(page, sx <= 120 ? 160 : DESIGN.width - 160, 790);
    await page.waitForTimeout(2500);
  }
  throw new Error(`could not bring ${x},${y} on screen`);
}

test('capture the Maker Barn, the jigsaw and Nubbin\'s corner at 1180x820', async ({ browser }) => {
  test.setTimeout(900_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-k16`, size: SIZE } });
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
  await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
  const shot = (name: string) => page.screenshot({ path: `${OUT}/k16-${name}.png` });
  const game = page.locator('#game');

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await enterPlace(page, 'maker');
  await expectScene(page, 'world:maker');
  await page.waitForTimeout(2200);
  await shot('01-workbench');

  // BD-06 build a house: Easy builds freely; Hard copies the picture card, then the position words.
  await open(page, { x: 560, y: 520 }, 'build-house');
  await tapTargets(page, 3, 700);
  await shot('02-build-house');
  await hard(page);
  await tapTargets(page, 2, 900);
  await shot('03-build-house-card');
  await close(page);

  // BD-07 my room: furnish it to the star, so it shows in Nubbin's window.
  await open(page, { x: 800, y: 600 }, 'my-room');
  await tapTargets(page, 4, 700);
  await shot('04-my-room');
  await tapTargets(page, 200, 600);
  await waitClosed(page);

  // BD-09 the pattern quilt: Easy fills a 4 x 4 quilt; Hard mirrors a 6 x 6 one.
  await open(page, { x: 1000, y: 680 }, 'pattern-quilt');
  await tapTargets(page, 7, 500);
  await shot('05-quilt');
  await hard(page);
  await tapTargets(page, 9, 500);
  await shot('06-quilt-mirror');
  await close(page);
  await page.waitForTimeout(800);
  await shot('07-workbench-stars');

  // CA-10 the jigsaw in Cloud Meadow: one piece picked up, then all in.
  await enterPlace(page, 'calm');
  await expectScene(page, 'world:calm');
  await page.waitForTimeout(2200);
  await open(page, { x: 290, y: 520 }, 'jigsaw');
  await shot('08-jigsaw');
  await tapTargets(page, 3, 700);
  await shot('09-jigsaw-placing');
  await tapTargets(page, 100, 600);
  await waitClosed(page);

  // Nubbin's corner: back to the hub by the corner, the room in the window and the summer tree.
  await expect(async () => {
    await tapDesign(page, SPOTS.homeDoor.x, SPOTS.homeDoor.y);
    await expectScene(page, 'hub');
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  const [win, tree] = (await game.getAttribute('data-corner'))!.split(' ').map((p) => p.split(',').map(Number));
  // Walk so both stand on screen, then the shot.
  await tapInHub(page, (win[0] + tree[0]) / 2, 790);
  await page.waitForTimeout(3500);
  await shot('10-nubbins-corner');
  await expect(async () => {
    await tapInHub(page, tree[0], tree[1]);
    await expect(game).toHaveAttribute('data-activity', 'season-tree:play', { timeout: 6_000 });
  }).toPass({ timeout: 40_000 });
  await page.waitForTimeout(1500);
  await tapTargets(page, 3, 700);
  await shot('11-season-tree');
  await tapTargets(page, 100, 600);
  await waitClosed(page);
  await page.waitForTimeout(1200);
  await shot('12-season-badge');

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/k16.webm`);
  await rm(`${OUT}/tmp-k16`, { recursive: true, force: true });
});
