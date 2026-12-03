import { expect, test, type Page } from '@playwright/test';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots for the number sense activities (PANT-1667), at 1180x820. */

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

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(1200);
}

async function close(page: Page): Promise<void> {
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1200);
}

async function walkTo(page: Page, zone: string): Promise<void> {
  const game = page.locator('#game');
  const from = await game.getAttribute('data-scene');
  // Tap the next sign until the walk starts (it waits while Nubbin is still walking in). Only tap
  // while still in the zone we started in: the new zone has a next sign in the same place.
  await expect(async () => {
    if ((await game.getAttribute('data-scene')) === from) await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
    await expect(game).toHaveAttribute('data-scene', `world:numbers:${zone}`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(2200);
}

test('capture the number sense activities and the Number Pier at 1180x820', async ({ browser }) => {
  test.setTimeout(480_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true });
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
  const game = page.locator('#game');
  const shot = (name: string) => page.screenshot({ path: `${OUT}/number-sense-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'numbers');
  await expectScene(page, 'world:numbers');
  await page.waitForTimeout(2200);
  await shot('01-tide-pools-quick-look-star');

  // Quick look (MA-03): the turtle shows the dots for a moment; tap how many.
  await open(page, { x: 680, y: 700 }, 'quick-look');
  await page.waitForTimeout(600);
  await shot('02-quick-look');
  await tapTargets(page, 1, 1800);
  await shot('03-quick-look-next');
  await close(page);

  await walkTo(page, 'hop-dock');
  await shot('04-hop-dock-make-ten-star');

  // Make ten (MA-07): tap or drag apples into the empty basket until the balance levels.
  await open(page, { x: 990, y: 600 }, 'make-ten');
  await shot('05-make-ten');
  await tapTargets(page, 1, 900);
  await shot('06-make-ten-filling');
  await close(page);

  await walkTo(page, 'number-pier');
  await shot('07-number-pier');

  // Number line (MA-08): Nubbin says "jump 3 forward"; tap the plank the frog lands on.
  await open(page, { x: 290, y: 560 }, 'number-line');
  await shot('08-number-line');
  await tapTargets(page, 1, 1200);
  await shot('09-number-line-jumped');
  await close(page);

  // Missing numbers (MA-09): buoys go in the gaps in the pier.
  await open(page, { x: 600, y: 580 }, 'missing-number');
  await shot('10-missing-number');
  await tapTargets(page, 1, 900);
  await shot('11-missing-number-placed');
  await close(page);

  // Bigger number (MA-11): the hungry fish eats the bigger number.
  await open(page, { x: 900, y: 560 }, 'hungry-fish');
  await shot('12-hungry-fish');
  const [tx, ty] = (await game.getAttribute('data-target'))!.split(',').map(Number);
  await tapDesign(page, tx, ty);
  await page.waitForTimeout(700);
  await shot('13-hungry-fish-eats');
  await page.waitForTimeout(1500);
  await close(page);

  // Small to big (MA-12): seals hand their balls down into a row, smallest first.
  await open(page, { x: 430, y: 730 }, 'order-numbers');
  await shot('14-order-numbers');
  await tapTargets(page, 2, 800);
  await shot('15-order-numbers-row');
  await close(page);

  // Skip counting (MA-16): the frog crosses on stones 10, 20, 30...
  await open(page, { x: 790, y: 730 }, 'skip-count');
  await shot('16-skip-count');
  await tapTargets(page, 3, 800);
  await shot('17-skip-count-hopping');
  await tapTargets(page, 400, 700);
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1800);
  await shot('18-number-pier-star-earned');

  await context.close();
});
