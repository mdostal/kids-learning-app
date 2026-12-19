import { expect, test, type Page } from './test';
import { mapSettled } from './lantern-helpers';
import { expectScene, tapDesign, toMyStickers } from './helpers';
import { toScreen, type Pt } from '../../src/core/lantern/homeMap';
import { GARDEN_STORY, MOUNDS, SHELL_STORY, SOUP_STORY, STORIES } from '../../src/core/lantern/stories';
import { ERRANDS } from '../../src/core/lantern/errands';
import { BOOK, FINDS_SHELF, HUD } from '../../src/core/layout';

/**
 * The shell's keepsake on the finds basket's stories shelf, and its play-again disc 130 px under it
 * (StickerBookScene drawStories: the stories' keepsakes, then the errands', spread over the plank).
 */
const SHELL_KEEPSAKE = {
  x: BOOK.finds.left + FINDS_SHELF.itemX(STORIES.findIndex((s) => s.id === 'shell'), STORIES.length + ERRANDS.length),
  // On the plank (its top 250 px under the page's top), a 96 px keepsake standing 4 px above it.
  y: BOOK.finds.top + 250 - 96 / 2 - 4,
};
const SHELL_REPLAY = { x: SHELL_KEEPSAKE.x, y: SHELL_KEEPSAKE.y + 130 };

test.use({ pinLook: null });

async function open(page: Page, shore = false) {
  await page.goto('./?look=lantern&quality=lite');
  await expectScene(page, 'home');
  await page.evaluate((shore) => {
    const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
    const child = saved.children[0];
    child.homeAt = shore ? 'sands' : 'farm';
    child.stories = { mitten: { beat: 5, keepsake: true } };
    if (shore) child.stories.soup = { beat: 5, keepsake: true };
    localStorage.setItem('kla.progress', JSON.stringify(saved));
  }, shore);
  await reload(page);
}

async function reload(page: Page) {
  await page.reload();
  await expectScene(page, 'home');
  await mapSettled(page);
}

function controls(page: Page, id: string) {
  const game = page.locator('#game');
  const state = (value: string) => expect(game).toHaveAttribute('data-story-' + id, value);
  async function tap(pt: Pt, dy = 0, swipe = false) {
    const at = toScreen(pt);
    const x = at.x - Number(await game.getAttribute('data-cam-x'));
    const y = at.y - Number(await game.getAttribute('data-cam-y')) + dy;
    if (!swipe) return tapDesign(page, x, y);
    await page.mouse.move(x-40,y);
    await page.mouse.down();
    await page.mouse.move(x+40,y,{ steps: 6 });
    await page.mouse.move(x-30,y,{ steps: 4 });
    await page.mouse.up();
  }
  return { game, state, tap };
}

test('wash before cooking, keep washed roots and empty the paw on plop', async ({ page }, info) => {
  await open(page);
  const { game, state, tap } = controls(page, 'soup');
  const { turnips, barrel, pot } = GARDEN_STORY;
  await tap(SOUP_STORY.waitAt, -72);
  await state('1/5');
  await page.screenshot({ path: info.outputPath('garden.png') });
  for (const i of [2,0,1]) await tap(turnips[i]);
  await state('2/5');
  await tap(pot);
  await state('2/5');
  await tap(barrel,0,true);
  await state('2/5:1');
  await reload(page);
  await expect(game).toHaveAttribute('data-story-carry', 'basketcmm');
  await tap(barrel);
  await tap(barrel);
  await state('3/5');
  await tap(pot);
  await state('3/5:1');
  await expect(game).toHaveAttribute('data-story-carry', '');
  await tap(pot);
  await tap(pot);
  await state('4/5');
  await tap(SOUP_STORY.waitAt,-72);
  await state('5/5:kept');
  await page.waitForTimeout(850);
  await page.screenshot({ path: info.outputPath('hug.png') });
});

test('brush in any order, reject the wrong size and hand over the spiral', async ({ page }, info) => {
  await open(page,true);
  const { game, state, tap } = controls(page, 'shell');
  await tap(SHELL_STORY.waitAt);
  await state('1/4');
  await tap(MOUNDS[2],0,true);
  await state('1/4:1');
  await reload(page);
  await state('1/4:1');
  await tap(MOUNDS[0]);
  await tap(MOUNDS[1]);
  await state('2/4');
  await page.screenshot({ path: info.outputPath('sizes.png') });
  await tap(MOUNDS[1]);
  await state('2/4');
  await tap(MOUNDS[2]);
  await expect(game).toHaveAttribute('data-story-carry', 'spiral');
  await tap(SHELL_STORY.waitAt);
  await state('4/4:kept');
  await page.waitForTimeout(850);
  await page.screenshot({ path: info.outputPath('shimmy.png') });
  await page.waitForTimeout(1300);
  await tapDesign(page, HUD.book.x, HUD.book.y);
  await expect(game).toHaveAttribute('data-book', 'open');
  await toMyStickers(page);
  await tapDesign(page, BOOK.findsTab.x, BOOK.findsTab.y);
  await expect(game).toHaveAttribute('data-book-page', 'finds');
  for (let i=0; i<20 && await game.getAttribute('data-book-kind') !== 'stories'; i++) {
    await tapDesign(page, BOOK.next.x, BOOK.next.y);
    await page.waitForTimeout(100);
  }
  await expect(game).toHaveAttribute('data-story-keepsakes', 'mitten soup shell');
  await tapDesign(page, SHELL_KEEPSAKE.x, SHELL_KEEPSAKE.y);
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('stickers.png') });
  await tapDesign(page, SHELL_REPLAY.x, SHELL_REPLAY.y);
  await state('0/4:kept');
});
