import { expect, test, type Page } from '@playwright/test';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots for the Shape Shop activities (PANT-1668), at 1180x820. */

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
  await expect(async () => {
    if ((await game.getAttribute('data-scene')) === from) await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
    await expect(game).toHaveAttribute('data-scene', `world:numbers:${zone}`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(2200);
}

test('capture the Shape Shop activities at 1180x820', async ({ browser }) => {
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
  const shot = (name: string) => page.screenshot({ path: `${OUT}/shape-shop-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'numbers');
  await expectScene(page, 'world:numbers');
  await page.waitForTimeout(1500);

  await walkTo(page, 'hop-dock');
  await shot('01-hop-dock-balance-star');

  // Heavier or lighter (MA-20): the balance tips; tap the heavier (or lighter) thing.
  await open(page, { x: 640, y: 740 }, 'balance');
  await shot('02-balance');
  await tapTargets(page, 1, 1200);
  await shot('03-balance-answered');
  await close(page);

  await walkTo(page, 'number-pier');
  await walkTo(page, 'shape-shop');
  await shot('04-shape-shop');

  // Find the shape (MA-13): tap the shape Nubbin names.
  await open(page, { x: 260, y: 560 }, 'shape-hunt');
  await shot('05-shape-hunt');
  await tapTargets(page, 1, 900);
  await shot('06-shape-hunt-found');
  await close(page);

  // Shape sorting (MA-14): drag (or tap, then tap the bin) each block into its bin.
  await open(page, { x: 870, y: 560 }, 'shape-sort');
  await shot('07-shape-sort');
  await tapTargets(page, 2, 800);
  await shot('08-shape-sort-sorting');
  await close(page);

  // What comes next (MA-15): finish the bead string.
  await open(page, { x: 560, y: 620 }, 'patterns');
  await shot('09-patterns');
  await tapTargets(page, 1, 900);
  await shot('10-patterns-next');
  await close(page);

  // Play coins (MA-17): pay the price tag exactly; the counter adds up.
  await open(page, { x: 330, y: 730 }, 'coins');
  await shot('11-coins');
  await tapTargets(page, 2, 800);
  await shot('12-coins-paying');
  await close(page);

  // Shopkeeper (MA-18): an animal buys two toys; tap the total.
  await open(page, { x: 650, y: 750 }, 'shop-change');
  await shot('13-shop-change');
  await tapTargets(page, 1, 900);
  await shot('14-shop-change-total');
  await close(page);

  // Measuring (MA-19): tap the longer (or shorter) ribbon.
  await open(page, { x: 940, y: 710 }, 'measure');
  await shot('15-measure');
  await tapTargets(page, 1, 900);
  await shot('16-measure-answered');
  await tapTargets(page, 400, 700);
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1800);
  await shot('17-shape-shop-star-earned');

  await context.close();
});
