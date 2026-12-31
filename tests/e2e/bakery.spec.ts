import { test, expect } from './test';
import { DESIGN, expectScene, holdDesign, recordSpeech, spoken } from './helpers';
import { mapSettled } from './lantern-helpers';
import { BAKERY_SIGN } from '../../src/core/lantern/bakery';
import { toScreen } from '../../src/core/lantern/homeMap';

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });
test('bakery sign ignores a slide and opens on a held press', async ({ page }) => {
  await page.goto('./?look=lantern&swoop=0');
  await expectScene(page, 'home');
  await mapSettled(page);
  const game = page.locator('#game');
  const at = toScreen(BAKERY_SIGN);
  const x = at.x - Number(await game.getAttribute('data-cam-x'));
  const y = at.y - Number(await game.getAttribute('data-cam-y'));
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
      { x: box.x + (x + 40) / DESIGN.width * box.width, y: box.y + y / DESIGN.height * box.height },
    ] });
    await page.waitForTimeout(150);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [
      { x: box.x + x / DESIGN.width * box.width, y: box.y + y / DESIGN.height * box.height },
    ] });
    await page.waitForTimeout(150);
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }
  const dialog = page.getByRole('dialog', { name: 'Village Hearth Bakery' });
  await expect(dialog).toHaveCount(0);
  await holdDesign(page, x, y);
  await expect(dialog).toBeVisible();
});

test('village bakery speaks, unlocks, serves and reopens the saved counter', async ({ page }) => {
  await recordSpeech(page);
  const dialog = page.getByRole('dialog', { name: 'Village Hearth Bakery' });
  const button = (name: string) => dialog.getByRole('button', { name, exact: true });
  async function enter() {
    await page.goto('./?look=lantern&swoop=0');
    await expectScene(page, 'home');
    await mapSettled(page);
    const game = page.locator('#game');
    const at = toScreen(BAKERY_SIGN);
    await holdDesign(page, at.x - Number(await game.getAttribute('data-cam-x')), at.y - Number(await game.getAttribute('data-cam-y')));
    await expect(dialog).toBeVisible();
  }
  await enter();
  await button('help').tap();
  await expect.poll(async () => (await spoken(page)).join(' ')).toContain('scoop of flour');
  await expect(button('scoop')).toHaveClass(/hint/);
  await button('scoop').evaluate(b => b.getAnimations().forEach(a => a.finish()));
  await button('scoop').dragTo(dialog.locator('main div:last-child'));
  for (const name of ['scoop','scoop','egg','whisk','roller','spatula','star']) await button(name).tap();
  await expect(button('orders')).toBeVisible();
  expect(await dialog.locator('button').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth;
  }))).toBe(true);
  for (const name of ['layer','layer','lime','berry','eyes','sprinkles','serve']) await button(name).tap();
  await button('home').tap();
  await expect(dialog).toHaveCount(0);
  await enter();
  await button('orders').tap();
  for (const name of ['whole','half','muffin','rose','serve','whole','gingerbread','lime','serve']) await button(name).tap();
  await expect(button('half')).toBeVisible();
});
