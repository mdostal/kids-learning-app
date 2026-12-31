import { expect, test, type Page } from './test';
import { expectScene, tapDesign } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';
test.use({ pinLook: null });
const KEY = 'kla.progress';
/** A fresh device with `hearts` in the jar, saved in the Dress-up House, then into the house. */
async function intoHouse(page: Page, hearts: number): Promise<void> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.evaluate(
    ({ k, hearts }) => {
      const saved = JSON.parse(localStorage.getItem(k) ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'house';
      saved.children[0].wallet = { hearts, bonusStars: 0, starsSpent: 0, owned: [] };
      localStorage.setItem(k, JSON.stringify(saved));
    },
    { k: KEY, hearts },
  );
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  await expect(page.locator('#game')).toHaveAttribute('data-place', 'dress-up-house');
}

test('Cobbler Nook matches boots, demonstrates, splashes and redisplays a custom pair', async ({ page }, info) => {
  await intoHouse(page, 0);
  const dialog = page.getByRole('dialog', { name: 'Fashion Quarter Cobbler Nook' });
  const button = (name: string) => dialog.getByRole('button', { name, exact: true });
  const shelf = paintedPlace('house', 'main')!.props!.cobbler!;
  async function open() {
    await expect(async () => {
      if (!await dialog.isVisible()) await tapDesign(page, shelf.x, shelf.y);
      await expect(dialog).toBeVisible({ timeout: 2500 });
    }).toPass({ timeout: 30000 });
  }
  await open();
  await button('help').tap();
  await expect(button('rain')).toHaveClass(/hint/);
  await page.screenshot({ path: info.outputPath('guided.png') });
  await button('rain').tap();
  await expect(button('right')).toHaveAttribute('aria-pressed', 'true');
  await button('rain').tap();
  await expect(button('learn')).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await button('cowboy').dragTo(button('right'));
  await button('trim').tap();
  await button('laces').tap();
  await button('left').tap();
  await button('sparkle').tap();
  await button('dye').tap();
  await button('berry').tap();
  for (const box of await dialog.locator('button').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()))) {
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(88);
    expect(box.right).toBeLessThanOrEqual(1024);
    expect(box.bottom).toBeLessThanOrEqual(768);
  }
  await button('splash').tap();
  await expect(dialog.locator('.bench')).toHaveAttribute('data-wet', /jump|still/);
  await page.screenshot({ path: info.outputPath('splash.png') });
  await button('close').tap();
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k)!).children[0].cobbler, KEY)).toMatchObject({
    left: { dye: 'berry', trim: 'sparkle' }, right: { shape: 'cowboy', trim: 'laces' }, step: 2,
  });
  await page.screenshot({ path: info.outputPath('shelf.png') });
  await open();
  await button('learn').tap();
  await expect(button('free play')).toBeVisible();
  await button('sneaker').tap();
  await expect(button('laces')).toBeVisible();
});
