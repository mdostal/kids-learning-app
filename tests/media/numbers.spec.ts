import { expect, test, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots and a short recording for Counting Cove (PANT-1549), at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
const SIGN_NEXT = { x: 1110, y: 795 };
/** The two nets in more-or-less (src/scenes/activities/numbers/layout.ts NETS, copied: that file pulls in content JSON). */
const NETS = { left: { x: 330, y: 450 }, right: { x: 850, y: 450 } };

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

test('capture Counting Cove and its six counting activities at 1180x820', async ({ browser }) => {
  test.setTimeout(480_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-numbers`, size: SIZE } });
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
  const shot = (name: string) => page.screenshot({ path: `${OUT}/numbers-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await shot('01-hub-door-open');
  await enterPlace(page, 'numbers');
  await expectScene(page, 'world:numbers');
  await page.waitForTimeout(2200);
  await shot('02-tide-pools');

  // Count and tap: each crab counts once, and Nubbin says each number.
  await open(page, { x: 190, y: 690 }, 'count-tap');
  await shot('03-count-tap');
  await tapTargets(page, 2, 700);
  await shot('04-count-tap-counting');
  await tapTargets(page, 200, 600);
  await waitClosed(page);

  // Match the amount: drag (or tap) each flag to the bucket with that many shells.
  await open(page, { x: 560, y: 520 }, 'match-amount');
  await shot('05-match-amount');
  await tapTargets(page, 2, 700);
  await page.waitForTimeout(400);
  await shot('06-match-amount-placed');
  await tapTargets(page, 200, 600);
  await waitClosed(page);

  // Ten-frame boats: seat as many friends as the flag shows, then tap the sail.
  await open(page, { x: 800, y: 540 }, 'ten-frame');
  await shot('07-ten-frame');
  await tapTargets(page, 2, 700);
  await shot('08-ten-frame-seating');
  await tapTargets(page, 300, 600);
  await waitClosed(page);

  // More or less: tap the net with more fish; two misses line the fish up one to one.
  await open(page, { x: 930, y: 700 }, 'more-or-less');
  await shot('09-more-or-less');
  const want = (await game.getAttribute('data-target'))!;
  const wrong = want === `${NETS.left.x},${NETS.left.y}` ? NETS.right : NETS.left;
  await tapDesign(page, wrong.x, wrong.y);
  await page.waitForTimeout(2200);
  await tapDesign(page, wrong.x, wrong.y);
  await page.waitForTimeout(900);
  await shot('10-more-or-less-line-up-hint');
  await page.waitForTimeout(3500);
  await tapTargets(page, 200, 700);
  await waitClosed(page);
  await shot('11-tide-pools-four-stars');

  // To the Hop Dock.
  // Only tap while still in Tide Pools: the Hop Dock has a next sign in the same place (to the Number Pier).
  await expect(async () => {
    if ((await game.getAttribute('data-scene')) === 'world:numbers') await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
    await expect(game).toHaveAttribute('data-scene', 'world:numbers:hop-dock', { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(2200);
  await shot('12-hop-dock');

  // Hop in: frogs hop onto the log one at a time while Nubbin counts; then tap how many now.
  await open(page, { x: 470, y: 640 }, 'hop-in');
  await page.waitForTimeout(1800);
  await shot('13-hop-in-story');
  await expect(game).toHaveAttribute('data-target', /\d+,\d+/, { timeout: 30_000 });
  await page.waitForTimeout(500);
  await shot('14-hop-in-ask');
  await tapTargets(page, 200, 900);
  await waitClosed(page);

  // Fly away: birds fly off the wire one at a time.
  await open(page, { x: 820, y: 620 }, 'fly-away');
  await page.waitForTimeout(2600);
  await shot('15-fly-away-story');
  await expect(game).toHaveAttribute('data-target', /\d+,\d+/, { timeout: 30_000 });
  await page.waitForTimeout(500);
  await shot('16-fly-away-ask');
  await tapTargets(page, 200, 900);
  await waitClosed(page);
  await shot('17-hop-dock-stars');

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/numbers.webm`);
  await rm(`${OUT}/tmp-numbers`, { recursive: true, force: true });
});
