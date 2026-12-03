import { expect, test, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';
import { drag, parse, writeToEnd } from '../e2e/trace';

/* PR screenshots and a short recording for Doodle Path (PANT-1661), at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };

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

/** The stroke marked now, once there is one. */
async function due(page: Page): Promise<string> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-trace', /\d/, { timeout: 15_000 });
  return (await game.getAttribute('data-trace'))!;
}

test('capture Doodle Path and its six writing activities at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-writing`, size: SIZE } });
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
  // In summer the hub opens on Learning Lane, where the Doodle Path door now stands open. The
  // fixed clock is set on a context of its own: Playwright's clock belongs to the whole context, and
  // a frozen Date.now() stops every Phaser tween (their manager times itself with it).
  const summerContext = await browser.newContext({ viewport: SIZE, hasTouch: true });
  const summer = await summerContext.newPage();
  await summer.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
  await summer.goto('./');
  await expectScene(summer, 'hub');
  await summer.waitForTimeout(2500);
  await summer.screenshot({ path: `${OUT}/writing-01-hub-learning-lane.png` });
  await summerContext.close();

  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: `${OUT}/writing-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await enterPlace(page, 'writing');
  await expectScene(page, 'world:writing');
  await page.waitForTimeout(2200);
  await shot('02-big-letters');

  // Warm-up lines: pull the ladybug home; the road fills with color behind it.
  await open(page, { x: 190, y: 690 }, 'warm-up-lines');
  await shot('03-warm-up');
  const road = parse(await due(page));
  const half = { x: (road[0].x + road[road.length - 1].x) / 2, y: (road[0].y + road[road.length - 1].y) / 2 };
  await drag(page, [road[0], half], { up: false });
  await page.waitForTimeout(300);
  await shot('04-warm-up-pulling');
  // The ladybug waits where the finger is, so carry on from there.
  await drag(page, [half, road[road.length - 1]], { down: false });
  await writeToEnd(page, 'warm-up-lines');
  await waitClosed(page);

  // Trace shapes: the traced circle becomes a sun.
  await open(page, { x: 272, y: 520 }, 'trace-shapes');
  await shot('05-trace-shapes');
  await drag(page, parse(await due(page)));
  await page.waitForTimeout(700);
  await shot('06-shape-becomes');
  await writeToEnd(page, 'trace-shapes');
  await waitClosed(page);

  // Straight-line capitals: green start dot, stroke numbers and arrows; the star leads at level 1.
  await open(page, { x: 560, y: 520 }, 'print-upper-lines');
  await page.waitForTimeout(800);
  await shot('07-capitals-lead');
  await drag(page, parse(await due(page)));
  await page.waitForTimeout(900);
  await shot('08-capitals-first-stroke');
  await writeToEnd(page, 'print-upper-lines');
  await waitClosed(page);

  // Slants: the banner fills as letters stamp onto it.
  await open(page, { x: 780, y: 540 }, 'print-upper-slants');
  for (let i = 0; i < 4; i++) {
    await drag(page, parse(await due(page)));
    await page.waitForTimeout(700);
  }
  await page.waitForTimeout(1500);
  await shot('09-slants-banner');
  await writeToEnd(page, 'print-upper-slants');
  await waitClosed(page);

  // Curves.
  await open(page, { x: 1000, y: 540 }, 'print-upper-curves');
  await shot('10-curves');
  await writeToEnd(page, 'print-upper-curves');
  await waitClosed(page);

  // Trace numbers: the fish swim into the bowl while Nubbin counts.
  await open(page, { x: 930, y: 710 }, 'trace-numbers');
  await shot('11-numbers');
  const game = page.locator('#game');
  const firstItem = await game.getAttribute('data-item');
  for (let i = 0; i < 6 && (await game.getAttribute('data-item')) === firstItem; i++) {
    await drag(page, parse(await due(page)));
    await page.waitForTimeout(700);
  }
  await page.waitForTimeout(2600);
  await shot('12-numbers-fish');
  await writeToEnd(page, 'trace-numbers');
  await waitClosed(page);
  await shot('13-big-letters-six-stars');

  // Hard: free writing on the lines. A miss plays no wrong sound; the model fades in under the child's lines.
  await open(page, { x: 930, y: 710 }, 'trace-numbers');
  await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
  await expect(game).toHaveAttribute('data-item', /^free:/, { timeout: 10_000 });
  await page.waitForTimeout(1500);
  await shot('14-free-writing');
  await drag(page, [
    { x: 450, y: 470 },
    { x: 520, y: 560 },
    { x: 470, y: 620 },
  ]);
  await page.waitForTimeout(2300);
  await shot('15-free-writing-model');
  await page.waitForTimeout(2500);

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/writing.webm`);
  await rm(`${OUT}/tmp-writing`, { recursive: true, force: true });
});
