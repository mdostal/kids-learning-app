import { expect, test, type Page } from '@playwright/test';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, tapDesign, toMyStickers } from '../e2e/helpers';
import { HUD } from '../../src/core/layout';

/* PR screenshots for the learning walks (PANT-1669, story K15), at 1180x820. */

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
    await page.waitForTimeout(700);
  }
}

async function finish(page: Page, kind: string, shot: () => Promise<unknown>): Promise<void> {
  await play(page, kind);
  await shot();
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1800);
}

/** The same activity on its hardest level (Hard mode), then closed. */
async function hard(page: Page, kind: string, shot: () => Promise<unknown>, taps = 0): Promise<void> {
  await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
  await expect(page.locator('#game')).toHaveAttribute('data-mode', 'hard');
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`);
  await page.waitForTimeout(1500);
  await play(page, kind, taps);
  await shot();
  await tapDesign(page, ACTIVITY_BAR.easy.x, ACTIVITY_BAR.easy.y);
  await expect(page.locator('#game')).toHaveAttribute('data-mode', 'easy');
  await page.waitForTimeout(800);
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 10_000 });
  await page.waitForTimeout(1200);
}

test('capture the seven learning walks at 1180x820', async ({ browser }) => {
  test.setTimeout(600_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true });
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
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = (name: string) => page.screenshot({ path: `${OUT}/walks-${name}.png` });

  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);

  // Whisper Woods: Leafy Trail.
  await enterPlace(page, 'woods');
  await page.waitForTimeout(2200);
  await shot('01-woods-leafy-trail');

  await open(page, { x: 272, y: 560 }, 'letter-leaves');
  await shot('02-letter-leaves');
  await play(page, 'letter-leaves', 2);
  await shot('03-letter-leaves-spelling');
  await finish(page, 'letter-leaves', () => page.waitForTimeout(200).then(() => shot('04-letter-leaves-spelled')));
  await open(page, { x: 272, y: 560 }, 'letter-leaves');
  await hard(page, 'letter-leaves', () => shot('05-letter-leaves-hard-no-picture'));

  await open(page, { x: 370, y: 720 }, 'first-sound-hunt');
  await shot('06-first-sound-hunt');
  await finish(page, 'first-sound-hunt', () => shot('07-first-sound-hunt-done'));
  await open(page, { x: 370, y: 720 }, 'first-sound-hunt');
  await hard(page, 'first-sound-hunt', () => shot('08-first-sound-hunt-hard-two-baskets'), 1);

  await open(page, { x: 820, y: 560 }, 'shape-walk');
  await shot('09-shape-walk');
  await finish(page, 'shape-walk', () => shot('10-shape-walk-done'));
  await open(page, { x: 820, y: 560 }, 'shape-walk');
  await hard(page, 'shape-walk', () => shot('11-shape-walk-hard-two-signs'), 1);

  await open(page, { x: 960, y: 700 }, 'season-sort');
  await shot('12-season-sort');
  await play(page, 'season-sort', 3);
  await shot('13-season-sort-carrying');
  await finish(page, 'season-sort', () => shot('14-season-sort-done'));
  await open(page, { x: 960, y: 700 }, 'season-sort');
  await hard(page, 'season-sort', () => shot('15-season-sort-hard-year'), 2);

  // Firefly Glen: the scavenger list.
  await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
  await expectScene(page, 'world:woods:firefly-glen');
  await page.waitForTimeout(1800);
  await open(page, { x: 330, y: 620 }, 'scavenger-list');
  await shot('16-scavenger-list');
  await play(page, 'scavenger-list', 2);
  await shot('17-scavenger-list-ticked');
  await finish(page, 'scavenger-list', () => shot('18-scavenger-list-done'));
  await open(page, { x: 330, y: 620 }, 'scavenger-list');
  await hard(page, 'scavenger-list', () => shot('19-scavenger-list-hard-four-places'), 3);

  // Shell Shore: Sandy Bay.
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1200);
  await enterPlace(page, 'shore');
  await page.waitForTimeout(2200);
  await open(page, { x: 272, y: 540 }, 'rhyme-basket');
  await shot('20-rhyme-basket');
  await finish(page, 'rhyme-basket', () => shot('21-rhyme-basket-done'));
  await open(page, { x: 272, y: 540 }, 'rhyme-basket');
  await hard(page, 'rhyme-basket', () => shot('22-rhyme-basket-hard-two-baskets'), 1);

  // Tide Rocks: the treasure map.
  await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
  await expectScene(page, 'world:shore:tide-rocks');
  await page.waitForTimeout(1800);
  await open(page, { x: 880, y: 650 }, 'treasure-map');
  await shot('23-treasure-map');
  await finish(page, 'treasure-map', () => page.waitForTimeout(400).then(() => shot('24-treasure-map-chest')));
  await open(page, { x: 880, y: 650 }, 'treasure-map');
  await hard(page, 'treasure-map', () => shot('25-treasure-map-hard-hand'));

  // The new stickers in the book: it opens on the play pages; "my stickers" opens on the first place with a sticker earned.
  await tapDesign(page, HUD.book.x, HUD.book.y);
  await expect(page.locator('#game')).toHaveAttribute('data-book', 'open');
  await toMyStickers(page);
  await page.waitForTimeout(1400);
  await shot('26-book-stickers');
  await context.close();
  expect(errors).toEqual([]);
});
