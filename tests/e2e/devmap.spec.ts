import { readFileSync } from 'node:fs';
import { expect, test, waitFor, type Page } from './test';
import { expectScene } from './helpers';
import { DEFAULT_VILLAGE_TREES, DEV_MAP_STORAGE_KEY } from '../../src/core/lantern/devMapEditor';
import type { DevMapTestHook } from '../../src/scenes/lantern/devMapOverlay';

/**
 * Dev Mode's map editor (t-033/t-034): move a whole prop, turn it, undo and redo, export it for
 * `npm run devmap:apply`, and find it where it was left after a reload. And the founder's own
 * browser patch, loaded over the layout it was baked into, is no change at all.
 */

type Hooked = Window & { __rambleDevMap?: DevMapTestHook };

async function openDevMode(page: Page): Promise<void> {
  await page.goto('./?look=lantern&devEdit=1&swoop=0');
  await expectScene(page, 'home');
  await page.waitForFunction(() => (window as Hooked).__rambleDevMap?.active === true, null, { timeout: waitFor(30_000) });
}

const object = (page: Page, id: string) => page.evaluate((i) => (window as Hooked).__rambleDevMap!.object(i), id);
const changes = (page: Page) => page.evaluate(() => (window as Hooked).__rambleDevMap!.changes());

test.describe('Dev Mode map editor', () => {
  test.setTimeout(waitFor(120_000));

  test('moves and turns the whole chime footbridge, undoes and redoes, exports it, and keeps it after a reload', async ({ page }) => {
    // A clean editor the first time only: the reload below must find what was saved.
    await page.addInitScript((key) => {
      if (!sessionStorage.getItem('devmap-spec')) {
        sessionStorage.setItem('devmap-spec', '1');
        localStorage.removeItem(key);
      }
    }, DEV_MAP_STORAGE_KEY);
    await openDevMode(page);
    await expect(page.locator('#ramble-dev-map-toolbar')).toBeVisible();

    // The bridge stands where the founder put it (12-20): flat on the Sled Hill trail, a size bigger.
    const baked = (await object(page, 'chime-bridge'))!;
    expect(baked.pt).toEqual({ x: 427, y: 560 });
    expect(baked.pose).toEqual({ rotation: 0, scale: 1.1 });
    expect(await changes(page)).toEqual([]);

    // Drag it: the whole prop moves, with no snapping.
    await page.evaluate((pt) => (window as Hooked).__rambleDevMap!.focus(pt), baked.pt);
    await page.waitForTimeout(400);
    const from = await page.evaluate((pt) => (window as Hooked).__rambleDevMap!.screenOf(pt), baked.pt);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 37, from.y + 23, { steps: 8 });
    await page.mouse.up();
    const moved = (await object(page, 'chime-bridge'))!;
    expect(moved.pt.x).toBeGreaterThan(baked.pt.x + 20);
    expect(moved.pt.y).toBeGreaterThan(baked.pt.y + 10);
    expect(moved.pose).toEqual({ rotation: 0, scale: 1.1 });

    // Turn it twice and make it bigger, from the inspector.
    await page.click('#dev-rot-cw');
    await page.click('#dev-rot-cw');
    await page.click('#dev-size-up');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 30, scale: 1.21 });

    // "What changed" lists just the bridge.
    await page.click('#dev-changes');
    await expect(page.locator('#ramble-dev-map-changes .dev-change')).toHaveCount(1);
    await expect(page.locator('#ramble-dev-map-changes .dev-change')).toHaveAttribute('data-id', 'chime-bridge');

    // Undo the resize and one turn, redo the turn.
    await page.click('#dev-undo');
    await page.click('#dev-undo');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 15, scale: 1.1 });
    await page.click('#dev-redo');
    await expect.poll(async () => (await object(page, 'chime-bridge'))!.pose).toEqual({ rotation: 30, scale: 1.1 });
    const placed = (await object(page, 'chime-bridge'))!;

    // Export: the file devmap:apply reads has the bridge's place and turn.
    await page.click('#dev-tool-export');
    await expect(page.locator('#dev-export-code')).toContainText('chime-bridge');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#dev-export-download')]);
    const exported = JSON.parse(readFileSync((await download.path())!, 'utf8')) as { props: Record<string, unknown> };
    expect(exported.props['chime-bridge']).toEqual({ x: placed.pt.x, y: placed.pt.y, rotation: 30, scale: 1.1 });

    // A reload draws it where it was left.
    await page.keyboard.press('Escape');
    await openDevMode(page);
    const again = (await object(page, 'chime-bridge'))!;
    expect(again.pt).toEqual(placed.pt);
    expect(again.pose).toEqual({ rotation: 30, scale: 1.1 });
    expect(await changes(page)).toEqual([expect.stringContaining('chime-bridge')]);
  });

  test("the founder's 12-19 patch, still in his browser, loads over the baked map as no change and draws no tree twice", async ({ page }) => {
    const exportText = readFileSync('content/devmap/exports/2026-12-19.json', 'utf8');
    await page.addInitScript(([key, text]) => localStorage.setItem(key!, text!), [DEV_MAP_STORAGE_KEY, exportText]);
    await openDevMode(page);
    expect(await changes(page)).toEqual([]);
    const trees = await page.evaluate(() => (window as Hooked).__rambleDevMap!.objects().filter((o) => o.kind === 'tree' && !o.hidden));
    // Every tree once: the trees he added are baked now, and his patch moves them where they already stand.
    expect(new Set(trees.map((t) => t.id)).size).toBe(trees.length);
    expect(trees.map((t) => t.id).sort()).toEqual(DEFAULT_VILLAGE_TREES.map((t) => t.id).sort());
  });
});
