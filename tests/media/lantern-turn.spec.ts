import { test } from '@playwright/test';
import { expectScene, tapDesign } from '../e2e/helpers';

const OUT = 'docs/media';

/**
 * The guide turning round, close up: standing, walking right, facing the
 * child mid-turn, walking left, standing. The body turns like a round thing
 * (the face slides across, the far arm goes behind, the tail swings out); it
 * is not a flat picture flipped over.
 */
test('capture the lantern guide turning round', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.waitForTimeout(1500);
  const game = page.locator('#game');
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = async () => {
    const [x, y] = ((await game.getAttribute('data-guide-at')) ?? '').split(',').map(Number);
    return { x: x! - Number(await game.getAttribute('data-cam-x')), y: y! - Number(await game.getAttribute('data-cam-y')) };
  };
  let n = 0;
  const shot = async (name: string) => {
    const p = await at();
    const k = box.width / 1180;
    await page.screenshot({ path: `${OUT}/lantern-turn-${++n}-${name}.png`, clip: { x: box.x + (p.x - 130) * k, y: box.y + (p.y - 250) * k, width: 260 * k, height: 290 * k } });
  };
  await shot('stand-right');
  const p0 = await at();
  await tapDesign(page, p0.x + 330, p0.y + 10);
  await page.waitForTimeout(700);
  await shot('walk-right');
  const p1 = await at();
  await tapDesign(page, p1.x - 420, p1.y);
  await page.waitForTimeout(60);
  await shot('turning');
  await page.waitForTimeout(500);
  await shot('walk-left');
  await page.waitForTimeout(3500);
  await shot('stand-left');
});
