import { expect, test, waitFor } from './test';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

test('the free Winter Haberdashery dresses the walker from the atelier', async ({ page }, info) => {
  test.setTimeout(waitFor(150_000));
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await recordSpeech(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({
      v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'house' }],
    }));
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  const game = page.locator('#game');
  const at = paintedPlace('house', 'main')!.props!.atelier!;
  await expect(async () => {
    if (!await game.getAttribute('data-shop')) await tapDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-shop', /slot/, { timeout: 8000 });
  }).toPass({ timeout: waitFor(45_000) });
  await tapDesign(page, 907, 184);
  const state = (goal: string) => expect(game).toHaveAttribute('data-millinery', goal);
  const choose = (i: number) => tapDesign(page, 410 + 135 * (i % 6), 360 + 140 * Math.floor(i / 6));
  await state('sun-0');
  await tapDesign(page, 943, 203);
  await expect.poll(async () => (await spoken(page)).filter(s => s.includes('sun hat')).length).toBeGreaterThan(1);
  await choose(3);
  await state('sun-0');
  // Drop just outside the mirror. The snap margin should still fit the hat.
  const box = (await game.locator('canvas').boundingBox())!;
  const move = (x: number, y: number) => page.mouse.move(box.x + x * box.width / 1180, box.y + y * box.height / 820);
  expect(124 * box.width / 1180).toBeGreaterThanOrEqual(88);
  await move(680, 360);
  await page.mouse.down();
  await move(331, 440);
  await page.mouse.up();
  await state('snow-0');
  await choose(0);
  await state('free');
  for (const i of [3, 8, 9, 10]) await choose(i);
  const design = () => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].outfits.lantern.knit);
  await expect.poll(design).toMatchObject({ hat: 'wizard', trims: ['feather', 'bow', 'badge'] });
  await expect.poll(async () => (await spoken(page)).includes('A star badge on your wizard cap!')).toBe(true);
  await page.screenshot({ path: info.outputPath('studio.png') });
  await tapDesign(page, 98, 203);
  await state('beret-0');
  for (const i of [1, 4, 5, 2, 7]) await choose(i);
  await state('stripes-0');
  for (const i of [13, 13, 14, 13, 13, 14]) await choose(i);
  await state('ears-0');
  await page.screenshot({ path: info.outputPath('ears.png') });
  await tapDesign(page, 465, 500);
  await state('ears-0');
  await tapDesign(page, 650, 500);
  await state('free');
  await tapDesign(page, 1085, 203);
  await state('closed');
  await expect(game).toHaveAttribute('data-outfit', /hat,scarf/);
  await page.screenshot({ path: info.outputPath('world.png') });
  await page.reload();
  await expectScene(page, 'home');
  expect(await design()).toMatchObject({ hat: 'earmuffs', stripes: ['red', 'red', 'cream', 'red', 'red', 'cream'] });
  expect(errors).toEqual([]);
});
