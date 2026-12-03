import { expect, test, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { DESIGN, enterPlace, expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots and a short recording for Cloud Meadow (PANT-1550), at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
/** Free draw's buttons (src/scenes/activities/calm/layout.ts, copied: that file pulls in content JSON). */
const BRUSH = (i: number) => ({ x: 110 + (i % 2) * 120, y: 432 + Math.floor(i / 2) * 120 });
const TOOL = { color: { x: 170, y: 300 }, stamps: { x: 230, y: 672 } };
const SWATCH = (i: number) => ({ x: 480 + (i % 5) * 120, y: 400 + Math.floor(i / 5) * 120 });
const DONE = { x: 900, y: 178 };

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

/** A finger stroke through design points. */
async function stroke(page: Page, pts: [number, number][]): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = ([x, y]: [number, number]) => [box.x + (x / DESIGN.width) * box.width, box.y + (y / DESIGN.height) * box.height] as const;
  await page.mouse.move(...at(pts[0]));
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(...at(p), { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(200);
}

const wave = (y: number, from = 400, to = 1040): [number, number][] =>
  Array.from({ length: 17 }, (_, i) => [from + ((to - from) * i) / 16, y + Math.sin(i / 1.6) * 40] as [number, number]);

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

test('capture Cloud Meadow and its five calm activities at 1180x820', async ({ browser }) => {
  test.setTimeout(480_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-calm`, size: SIZE } });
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
  // In summer the hub opens on Learning Lane, where Cloud Meadow's door now stands.
  const summer = await context.newPage();
  await summer.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
  await summer.goto('./');
  await expectScene(summer, 'hub');
  await summer.waitForTimeout(2500);
  await summer.screenshot({ path: `${OUT}/calm-01-hub-learning-lane.png` });
  await summer.close();

  const page = await context.newPage();
  const game = page.locator('#game');
  const shot = (name: string) => page.screenshot({ path: `${OUT}/calm-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await enterPlace(page, 'calm');
  await expectScene(page, 'world:calm');
  await page.waitForTimeout(2200);
  await shot('02-crayon-hill');

  // Tap to color: pick a crayon, tap a part, it fills.
  await open(page, { x: 190, y: 690 }, 'calm-coloring');
  await shot('03-coloring');
  await tapTargets(page, 4, 700);
  await shot('04-coloring-filling');
  await tapTargets(page, 200, 600);
  await waitClosed(page);

  // Free draw: crayon, marker and glitter strokes, a color tray, a stamp.
  await open(page, { x: 520, y: 520 }, 'free-draw');
  await shot('05-free-draw');
  await stroke(page, wave(360));
  await tapDesign(page, TOOL.color.x, TOOL.color.y);
  await page.waitForTimeout(600);
  await shot('06-free-draw-colors');
  await tapDesign(page, SWATCH(3).x, SWATCH(3).y);
  await page.waitForTimeout(400);
  await tapDesign(page, BRUSH(1).x, BRUSH(1).y);
  await stroke(page, wave(500));
  await tapDesign(page, BRUSH(2).x, BRUSH(2).y);
  await stroke(page, wave(640));
  await tapDesign(page, TOOL.stamps.x, TOOL.stamps.y);
  await page.waitForTimeout(600);
  await tapDesign(page, SWATCH(0).x, SWATCH(0).y);
  await page.waitForTimeout(400);
  for (const [x, y] of [[460, 720], [700, 430], [980, 720]] as const) {
    await tapDesign(page, x, y);
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(400);
  await shot('07-free-draw-drawing');
  await tapDesign(page, DONE.x, DONE.y);
  await waitClosed(page);

  // Mazes: the line grows from Nubbin to a friend.
  await open(page, { x: 760, y: 540 }, 'calm-maze');
  await shot('08-maze');
  await tapTargets(page, 3, 600);
  await shot('09-maze-line');
  await tapTargets(page, 200, 500);
  await waitClosed(page);

  // Dot to dot: numbers in order, then the picture colors itself in.
  await open(page, { x: 930, y: 700 }, 'dot-to-dot');
  await shot('10-dot-to-dot');
  await tapTargets(page, 4, 700);
  await shot('11-dot-to-dot-joining');
  for (let i = 0; i < 20 && !(await game.getAttribute('data-picture-done')); i++) await tapTargets(page, 1, 600);
  await page.waitForTimeout(700);
  await shot('12-dot-to-dot-picture');
  await tapTargets(page, 200, 600);
  await waitClosed(page);

  // Memory match: two cards at a time.
  await open(page, { x: 1000, y: 540 }, 'memory');
  await shot('13-memory');
  await tapTargets(page, 1, 600);
  await shot('14-memory-one-card');
  await tapTargets(page, 200, 700);
  await waitClosed(page);
  await shot('15-crayon-hill-five-stars');

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/calm.webm`);
  await rm(`${OUT}/tmp-calm`, { recursive: true, force: true });
});
