import { expect, test } from '@playwright/test';
import { audioContexts, countAudioContexts, expectScene, tapDesign } from './helpers';

test.describe('smoke', () => {
  test('loads the hub with no errors and no sound before a tap', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await countAudioContexts(page);

    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(page.locator('#game canvas')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await audioContexts(page)).toBe(0);
    expect(errors).toEqual([]);
  });

  test('first tap unlocks sound; mute button toggles', async ({ page }) => {
    await countAudioContexts(page);
    await page.goto('./');
    await expectScene(page, 'hub');

    await tapDesign(page, 400, 700); // open ground
    await expect.poll(() => audioContexts(page)).toBe(1);

    await expect(page.locator('#game')).toHaveAttribute('data-muted', '0');
    await tapDesign(page, 1116, 64); // mute button, top right
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '1');
    await page.reload();
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '1'); // remembered on the device
    await tapDesign(page, 1116, 64);
    await expect(page.locator('#game')).toHaveAttribute('data-muted', '0');
  });

  test('walk through the door into the stub world and back home', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapDesign(page, 940, 480); // the door
    await expectScene(page, 'world:stub');
    await tapDesign(page, 140, 540); // the home door
    await expectScene(page, 'hub');
  });

  test('installable manifest: landscape, icons present', async ({ page, request }) => {
    await page.goto('./');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const manifest = await (await request.get(href!)).json();
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.display).toBe('fullscreen');
    for (const icon of manifest.icons as { src: string; sizes: string }[]) {
      const res = await request.get(icon.src);
      expect(res.ok(), icon.src).toBe(true);
    }
    expect((manifest.icons as { sizes: string }[]).map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  });

  test('runs offline after the first visit', async ({ page, context }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Reload once so the page is controlled by the service worker.
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expectScene(page, 'hub');
    await tapDesign(page, 940, 480);
    await expectScene(page, 'world:stub');
    await context.setOffline(false);
  });
});
