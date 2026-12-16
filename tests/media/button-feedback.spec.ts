import { test, expect } from '../e2e/test';
import { enterPlace, expectScene, openSign, tapDesign, walkToZone } from '../e2e/helpers';

test('Number Pier correction at tablet size', async ({ page }, info) => {
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'numbers');
  await expectScene(page, 'world:numbers');
  await walkToZone(page, 'world:numbers:hop-dock');
  await walkToZone(page, 'world:numbers:number-pier');
  await openSign(page, { x: 900, y: 560 }, 'hungry-fish');
  const game = page.locator('#game');
  const [x, y] = (await game.getAttribute('data-target'))!.split(',').map(Number);
  await expect(game).toHaveAttribute('data-guide-ring', x + ',' + y, { timeout: 11000 });
  await tapDesign(page, 1180 - x, y);
  await expect(game).toHaveAttribute('data-hint', 'say');
  await page.screenshot({ path: info.outputPath('correction.png') });
});
