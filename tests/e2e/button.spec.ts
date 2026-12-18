import { expect, test, type Page } from './test';
import { expectScene, tapDesign } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';

test.use({ pinLook: null });

async function enter(page: Page) {
  await page.reload();
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
}

test('brush, carry, resume stitching and twirl once for the wooden keepsake', async ({ page }, info) => {
  await page.goto('./?look=lantern&quality=lite');
  await expectScene(page, 'home');
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? {
      v: 2,
      current: 'c1',
      children: [{ id: 'c1', badge: 'fox', done: [] }],
    };
    const child = saved.children[0];
    child.homeAt = 'house';
    child.stories = { mitten: { beat: 5, keepsake: true }, soup: { beat: 5, keepsake: true }, shell: { beat: 4, keepsake: true } };
    localStorage.setItem('kla.progress', JSON.stringify(saved));
  });
  const game = page.locator('#game');
  const state = (value: string) => expect(game).toHaveAttribute('data-story-button', value);
  const spots = paintedPlace('house', 'main')!.storySpots!;
  const tap = (id: string) => tapDesign(page, spots[id].x, spots[id].y);
  await enter(page);
  await state('0/5');
  await page.screenshot({ path: info.outputPath('nook.png') });
  await tap('nubbin');
  await state('1/5');
  await page.mouse.move(210, 600);
  await page.mouse.down();
  await page.mouse.move(290, 600, { steps: 6 });
  await page.mouse.up();
  await state('1/5:1');
  await tap('boot-tray');
  await state('2/5');
  await tap('boot-tray');
  await state('3/5');
  await expect(game).toHaveAttribute('data-story-carry', 'button');
  await tap('sewing-basket');
  await state('3/5:1');
  await tap('sewing-basket');
  await state('3/5:2');
  await enter(page);
  await state('3/5:2');
  await expect(game).toHaveAttribute('data-story-carry', '');
  await tap('mirror');
  await state('3/5:2');
  await tap('sewing-basket');
  await state('3/5:3');
  await tap('sewing-basket');
  await state('4/5');
  await tap('mirror');
  await state('5/5:kept');
  await page.waitForTimeout(630); // the cheer pose after the turn
  await page.screenshot({ path: info.outputPath('mirror.png') });
  const child = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0]);
  expect(child.wallet.hearts).toBe(7);
  expect(child.stories.button.plays).toBe(1);
  await page.reload();
  await expectScene(page, 'home');
  await tapDesign(page, 72, 70);
  await expect(game).toHaveAttribute('data-book', 'open');
  await tapDesign(page, 290, 170);
  await expect(game).toHaveAttribute('data-book-page', 'finds');
  for (let i = 0; i < 20 && (await game.getAttribute('data-book-kind')) !== 'stories'; i++) {
    await tapDesign(page, 1096, 440);
    await page.waitForTimeout(100);
  }
  await expect(game).toHaveAttribute('data-story-keepsakes', 'mitten soup shell button');
  await page.screenshot({ path: info.outputPath('stickers.png') });
  // Five stories and three errands put the fourth sticker and its replay disc at x=595.
  await tapDesign(page, 595, 308);
  await tapDesign(page, 595, 438);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].stories.button.beat)).toBe(0);
});
