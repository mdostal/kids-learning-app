import { expect, test } from '@playwright/test';
import { expectScene } from './helpers';

/*
 * Which renderer is this run on? The everyday run draws with Canvas (fast with no GPU); the
 * WebGL run (playwright.webgl.config.ts) must really be on WebGL, the renderer the tablets
 * use, or it proves nothing. Each config says which it expects in `metadata.renderer`.
 */
test('the game draws with the renderer this run is meant to test, in both looks', async ({ page }, info) => {
  const want = (info.config.metadata as { renderer?: string }).renderer ?? 'canvas';
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Errors, and the warnings a browser prints when the GPU refuses something (Phaser's start-up banner is a plain log).
  page.on('console', (m) => {
    if (m.type() === 'error' || (m.type() === 'warning' && /WebGL|GL_INVALID|shader|texture/i.test(m.text()))) errors.push(m.text());
  });
  await page.goto('./');
  await expectScene(page, 'hub');
  await expect(page.locator('#game')).toHaveAttribute('data-renderer', want);
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await expect(page.locator('#game')).toHaveAttribute('data-renderer', want);
  await page.waitForTimeout(1_000); // a few frames of the painted map
  expect(errors).toEqual([]);
});
