import { expect, test, type Page } from '@playwright/test';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots for the holiday finds (PANT-1658): the zones and the six walk-and-collect activities, at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
type Pt = { x: number; y: number };
const NEXT: Pt = { x: 1110, y: 795 };
const FIRST: Pt = { x: 470, y: 640 };
const SECOND: Pt = { x: 820, y: 620 };
const WORLDS = {
  christmas: { door: { x: 460, y: 480 }, zone: 'gingerbread-lane', finds: ['ornament-hunt', 'wreath-walk'] },
  hanukkah: { door: { x: 710, y: 520 }, zone: 'window-street', finds: ['gelt-hunt', 'dreidel-letters'] },
  kwanzaa: { door: { x: 200, y: 480 }, zone: 'harvest-yard', finds: ['harvest-walk', 'corn-for-each'] },
} as const;

const tap = (page: Page, p: Pt) => tapDesign(page, p.x, p.y);
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/finds-${name}.png` });

/** Tap what the game marks as the next right move, `n` times. */
async function play(page: Page, n: number): Promise<void> {
  const g = page.locator('#game');
  for (let i = 0; i < n; i++) {
    const t = await g.getAttribute('data-target');
    if (t) {
      const [x, y] = t.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(1100);
  }
}

async function open(page: Page, at: Pt, kind: string): Promise<void> {
  await tap(page, at);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 10_000 });
  await page.waitForTimeout(900);
}

async function playToStar(page: Page, kind: string, name: string): Promise<void> {
  const g = page.locator('#game');
  for (let i = 0; i < 40 && (await g.getAttribute('data-activity')) === `${kind}:play`; i++) await play(page, 1);
  await expect(g).toHaveAttribute('data-activity', `${kind}:done`, { timeout: 20_000 });
  await page.waitForTimeout(900);
  await shot(page, name);
  await expect(g).toHaveAttribute('data-activity', 'none', { timeout: 15_000 });
  await page.waitForTimeout(2600);
}

async function hard(page: Page, kind: string): Promise<void> {
  await tap(page, ACTIVITY_BAR.hard);
  await expect(page.locator('#game')).toHaveAttribute('data-mode', 'hard');
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`);
  await page.waitForTimeout(1200);
}

async function close(page: Page): Promise<void> {
  await tap(page, ACTIVITY_BAR.close);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', 'none');
  await page.waitForTimeout(800);
}

test('capture the holiday finds at 1180x820', async ({ browser }) => {
  test.setTimeout(400_000);
  for (const [world, w] of Object.entries(WORLDS)) {
    // A fresh device per world (progress and Easy / Hard are saved).
    const context = await browser.newContext({ viewport: SIZE, hasTouch: true });
    // Headless Chromium has no voices; a stand-in "speaks" each line for 1 s so lines chain.
    await context.addInitScript(() => {
      const synth = {
        speak(u: SpeechSynthesisUtterance) {
          setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 1000);
        },
        cancel() {},
      };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    });
    const page = await context.newPage();
    await page.goto('./');
    await expectScene(page, 'hub');
    await page.waitForTimeout(600);
    await tap(page, w.door);
    await expectScene(page, `world:${world}`);
    await page.waitForTimeout(1500);
    await shot(page, `${world}-01-zone-sign`);
    await tap(page, NEXT);
    await expectScene(page, `world:${world}:${w.zone}`);
    await page.waitForTimeout(1800);
    await shot(page, `${world}-02-zone`);

    const [a, b] = w.finds;
    await open(page, FIRST, a);
    await shot(page, `${world}-03-${a}-easy`);
    await play(page, 2);
    await shot(page, `${world}-04-${a}-collecting`);
    await playToStar(page, a, `${world}-05-${a}-star`);

    await open(page, SECOND, b);
    await shot(page, `${world}-06-${b}-easy`);
    await play(page, 2);
    await shot(page, `${world}-07-${b}-collecting`);
    await playToStar(page, b, `${world}-08-${b}-star`);
    await shot(page, `${world}-09-zone-two-stars`);

    // Hard: both again, a few moves in.
    await open(page, FIRST, a);
    await hard(page, a);
    await shot(page, `${world}-10-${a}-hard`);
    await close(page);
    await open(page, SECOND, b);
    await page.waitForTimeout(world === 'kwanzaa' ? 4500 : 0); // the corn family hides after a look
    await play(page, world === 'kwanzaa' ? 1 : 2);
    await shot(page, `${world}-11-${b}-hard`);
    await close(page);
    if (world === 'kwanzaa') {
      // Sorting: Nubbin carries the item to its basket.
      await open(page, FIRST, a);
      const g = page.locator('#game');
      const t = (await g.getAttribute('data-target'))!.split(',').map(Number);
      await tapDesign(page, t[0], t[1]);
      await page.waitForTimeout(1200);
      await shot(page, `${world}-12-${a}-hard-carrying`);
      await close(page);
    }
    await context.close();
  }
});

test('capture the My finds shelf at 1180x820', async ({ browser }) => {
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true });
  // Some of each world found, some still to find.
  await context.addInitScript(() => {
    const finds = ['ornament-red', 'ornament-blue', 'ornament-purple', 'pinecone', 'gelt', 'letter-nun', 'letter-shin', 'apple', 'carrot', 'wheat', 'corn'];
    localStorage.setItem('kla.progress', JSON.stringify({ v: 1, mode: 'easy', done: ['christmas/tree'], finds }));
  });
  const page = await context.newPage();
  await page.goto('./');
  await expectScene(page, 'hub');
  await tap(page, { x: 72, y: 70 });
  await expect(page.locator('#game')).toHaveAttribute('data-book', 'open');
  await tap(page, { x: 290, y: 170 });
  await expect(page.locator('#game')).toHaveAttribute('data-finds', '11');
  await page.waitForTimeout(600);
  await shot(page, 'shelf');
  await context.close();
});
