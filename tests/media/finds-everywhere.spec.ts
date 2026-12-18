import { expect, test, type Page } from '@playwright/test';
import { enterPlace, expectScene, tapDesign } from '../e2e/helpers';
import { BOOK, HUD } from '../../src/core/layout';

/* PR screenshots for Finds everywhere (PANT-1663, story K14), at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
const SIGN_NEXT = { x: 1110, y: 795 };

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(1500);
}

/** Tap what the game marks next, `taps` times (or to the end). */
async function play(page: Page, kind: string, taps = 200): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < taps; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) return;
    const target = await game.getAttribute('data-target');
    if (target) {
      const [x, y] = target.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(600);
  }
}

async function finish(page: Page, kind: string, shot: () => Promise<unknown>): Promise<void> {
  await play(page, kind);
  await shot();
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1800);
}

test('capture Whisper Woods, Shell Shore, daily finds and the critter parade at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const speech = () => {
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 900);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  };
  // Summer: the hub opens on Learning Lane, with the two new doors open.
  const summerContext = await browser.newContext({ viewport: SIZE, hasTouch: true });
  await summerContext.addInitScript(speech);
  const summer = await summerContext.newPage();
  await summer.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
  await summer.goto('./');
  await expectScene(summer, 'hub');
  await summer.waitForTimeout(2500);
  await summer.screenshot({ path: `${OUT}/finds-01-hub-new-doors.png` });
  await summerContext.close();

  const context = await browser.newContext({ viewport: SIZE, hasTouch: true });
  await context.addInitScript(speech);
  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: `${OUT}/finds-${name}.png` });
  const game = page.locator('#game');

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(2000);
  await shot('02-hub-daily-finds');

  // Whisper Woods: Leafy Trail.
  await enterPlace(page, 'woods');
  await page.waitForTimeout(2200);
  await shot('03-woods-leafy-trail');
  await open(page, { x: 560, y: 600 }, 'leaf-sort');
  await shot('04-leaf-sort');
  await play(page, 'leaf-sort', 3);
  await shot('05-leaf-sort-sorting');
  await finish(page, 'leaf-sort', () => shot('06-leaf-sort-done'));
  // The critter of Leafy Trail.
  const [cx, cy] = (await game.getAttribute('data-critter-at'))!.split(',').map(Number);
  await tapDesign(page, cx, cy);
  await page.waitForTimeout(700);
  await shot('07-critter-found');
  await page.waitForTimeout(2500);

  // Firefly Glen.
  await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
  await expectScene(page, 'world:woods:firefly-glen');
  await page.waitForTimeout(1800);
  await shot('08-woods-firefly-glen');
  await open(page, { x: 600, y: 600 }, 'firefly-numbers');
  await shot('09-firefly-numbers');
  await play(page, 'firefly-numbers', 3);
  await shot('10-firefly-numbers-counting');
  await finish(page, 'firefly-numbers', () => page.waitForTimeout(300).then(() => shot('11-firefly-numbers-let-go')));

  // Shell Shore: Sandy Bay.
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1200);
  await enterPlace(page, 'shore');
  await page.waitForTimeout(2200);
  await shot('12-shore-sandy-bay');
  await open(page, { x: 470, y: 640 }, 'shell-sort');
  await shot('13-shell-sort');
  await finish(page, 'shell-sort', () => shot('14-shell-sort-done'));
  await open(page, { x: 820, y: 620 }, 'color-hunt');
  await shot('15-color-hunt');
  await play(page, 'color-hunt', 3);
  await shot('16-color-hunt-marks');
  await finish(page, 'color-hunt', () => shot('17-color-hunt-done'));

  // Tide Rocks.
  await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
  await expectScene(page, 'world:shore:tide-rocks');
  await page.waitForTimeout(1800);
  await shot('18-shore-tide-rocks');
  await open(page, { x: 600, y: 600 }, 'tide-pool-count');
  await shot('19-tide-pool-count');
  await play(page, 'tide-pool-count', 3);
  await shot('20-tide-pool-count-photos');
  await finish(page, 'tide-pool-count', () => shot('21-tide-pool-count-done'));

  // The sticker book: the home tab's stickers (next to last on the strip), then the finds side.
  await tapDesign(page, HUD.book.x, HUD.book.y);
  await expect(game).toHaveAttribute('data-book', 'open');
  await page.waitForTimeout(800);
  await shot('22-book-stickers');
  await tapDesign(page, BOOK.tabAt(BOOK.tab.count - 2).x, BOOK.tabAt(BOOK.tab.count - 2).y);
  await page.waitForTimeout(600);
  await shot('23-book-stickers-page-2');
  await tapDesign(page, BOOK.tabAt(BOOK.tab.count - 1).x, BOOK.tabAt(BOOK.tab.count - 1).y);
  await page.waitForTimeout(600);
  await tapDesign(page, BOOK.next.x, BOOK.next.y);
  await page.waitForTimeout(600);
  await shot('24-book-shelf-woods-shore');
  await tapDesign(page, BOOK.next.x, BOOK.next.y);
  await page.waitForTimeout(600);
  await shot('25-book-daily-finds');
  await tapDesign(page, BOOK.next.x, BOOK.next.y);
  await page.waitForTimeout(600);
  await shot('26-book-critter-parade');
  await context.close();
});
