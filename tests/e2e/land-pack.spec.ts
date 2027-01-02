import { LEMON_TREES } from '../../src/core/lantern/islandThings';
import { toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { tileAt } from '../../src/core/lantern/worldMap';
import { expectScene, holdDesign, tapDesign } from './helpers';
import { expectGuideAtOrBeside, mapSettled } from './lantern-helpers';
import { installed, LAND_TILES, landSaved, sharpSaved, watchTiles } from './pack-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The land outside the core is not in the install (ow-25, .pHive/epics/open-world/docs/land-design.md): its tiles arrive
 * in the background, and until one is here the map cuts it from the picture map's sheet. Whatever is missing, the land is
 * there and everything on it works. The rules about what is fetched and when are in tests/unit/packs.test.ts; the whole
 * open map with a small download is walked in packs.spec.ts.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const FAR: TrailNode = 'pier';
const MAP = './?swoop=0';
const game = (page: Page) => page.locator('#game');
const words = async (page: Page, state: string): Promise<string[]> => ((await game(page).getAttribute(state)) ?? '').split(' ').filter(Boolean);
/** The tiles on the map that were cut from a sheet, and those that should be when none of the land is saved. */
const cut = (page: Page) => words(page, 'data-tiles-cut');
const landShown = async (page: Page) => (await words(page, 'data-world-tiles')).filter((id) => LAND_TILES.includes(id));

/** The app opens with the guide at this junction, and the land round it is there. */
async function wakeAt(page: Page, node: TrailNode, land = 4): Promise<void> {
  await page.addInitScript((homeAt) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt }] }));
  }, node);
  await open(page, node, land);
}
async function open(page: Page, node: TrailNode, land = 4): Promise<void> {
  await page.goto(MAP);
  await expectScene(page, 'home');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[node]), waitFor(40_000));
  await mapSettled(page);
  await expect.poll(async () => (await landShown(page)).length, { timeout: waitFor(20_000), message: 'land outside the core is on the map' }).toBeGreaterThanOrEqual(land);
}
async function onScreen(page: Page, at: Pt): Promise<Pt> {
  const s = toScreen(at);
  return { x: s.x - Number(await game(page).getAttribute('data-cam-x')), y: s.y - Number(await game(page).getAttribute('data-cam-y')) };
}
/** With the map up for 10 s the land arrives. */
async function landArrives(page: Page): Promise<void> {
  await installed(page);
  await page.clock.fastForward(10_000);
  await expect.poll(async () => (await landSaved(page)).length, { timeout: waitFor(40_000), message: 'land saved with no tap' }).toBe(LAND_TILES.length);
}

test('offline right after the install an island is whole: its tiles are cut from the picture map, and a lemon is picked there', async ({ page, context }) => {
  const tree = LEMON_TREES.find((t) => t.id === 'lemons-north')!;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await wakeAt(page, tree.node);
  await installed(page);
  expect(await landSaved(page), 'nothing has arrived yet').toEqual([]);
  await context.setOffline(true);
  await open(page, tree.node);
  expect(await cut(page)).toEqual((await landShown(page)).sort());
  const at = await onScreen(page, tree.parts[0]!.at);
  await holdDesign(page, at.x, at.y);
  await expect(game(page)).toHaveAttribute('data-picked', `${tree.id}/${tree.parts[0]!.id}`, { timeout: waitFor(10_000) });
  await expect(game(page), 'it is back').toHaveAttribute('data-picked', 'none', { timeout: waitFor(20_000) });
  expect(errors).toEqual([]);
  await context.setOffline(false);
});

test('a device that draws no sharp tiles fetches the land all the same; what is in view does not change, and the next time the map opens it is the real picture, offline too', async ({ page, context }) => {
  const plain = watchTiles(context, '/worlds/tiles/');
  await page.clock.install();
  await wakeAt(page, FAR);
  await installed(page);
  await open(page, FAR);
  const soft = await cut(page);
  expect(soft).toEqual((await landShown(page)).sort());
  plain.length = 0;
  await landArrives(page);
  await page.clock.runFor(2_000);
  expect(await cut(page), 'nothing changed under the child\'s eyes').toEqual(soft);
  expect(plain.filter((a) => a.worker)).toHaveLength(LAND_TILES.length);
  expect(await sharpSaved(page)).toEqual([]);

  await context.setOffline(true);
  await open(page, FAR);
  expect(await cut(page)).toEqual([]);
  await context.setOffline(false);
});

test('the map made again in the same visit, as after a room, shows the real pictures that came meanwhile', async ({ page }) => {
  await page.addInitScript(() => void ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
  await page.clock.install();
  await wakeAt(page, FAR);
  await installed(page);
  await open(page, FAR);
  expect((await cut(page)).length).toBeGreaterThan(3);
  await landArrives(page);
  await page.evaluate(() => (window as unknown as { __klaGame: { scene: { getScene(key: string): { scene: { restart(): void } } } } }).__klaGame.scene.getScene('hub').scene.restart());
  await expect.poll(() => cut(page), { timeout: waitFor(20_000) }).toEqual([]);
  await expect.poll(async () => (await landShown(page)).length, { timeout: waitFor(20_000) }).toBeGreaterThanOrEqual(4);
});

test('a saved tile the browser has let go is cut from the picture map as the child walks up to it, and the others are the real ones', async ({ page }) => {
  // One step of the trail from the third column of tiles to the fourth, where the tile beyond comes near.
  const [from, to] = TRAIL_EDGES.map(([a, b]) => (TRAIL_NODES[a].x < TRAIL_NODES[b].x ? [a, b] : [b, a]) as [TrailNode, TrailNode]).find(
    ([a, b]) => tileAt(TRAIL_NODES[a]).col === 2 && tileAt(TRAIL_NODES[b]).col === 3 && tileAt(TRAIL_NODES[b]).row === 1,
  )!;
  await page.clock.install();
  await wakeAt(page, from, 1);
  await landArrives(page);
  await open(page, from, 1);
  expect(await words(page, 'data-world-tiles')).not.toContain('c4r1');
  await page.evaluate(async () => {
    const cache = await caches.open('kla-v2-packs');
    for (const r of await cache.keys()) if (r.url.includes('/worlds/tiles/c4r1.webp')) await cache.delete(r);
  });
  const at = await onScreen(page, TRAIL_NODES[to]);
  await holdDesign(page, at.x, at.y);
  await expect(game(page)).toHaveAttribute('data-world-tiles', /(^| )c4r1( |$)/, { timeout: waitFor(30_000) });
  expect(await cut(page)).toEqual(['c4r1']);
  expect(await words(page, 'data-world-tiles')).toContain('c4r0');
});

test('with "Keep the download small" no land is asked for while the child walks on it', async ({ page, context }) => {
  const asked = watchTiles(context, '/worlds/tiles/');
  await page.addInitScript(() => localStorage.setItem('kla.small-download.v1', '1'));
  await page.clock.install();
  await wakeAt(page, FAR);
  await installed(page);
  await open(page, FAR);
  asked.length = 0;
  await page.clock.fastForward(40_000);
  // The farthest step of the way to the last island that is on the screen.
  let next: Pt | null = null;
  for (const id of trailBetween(FAR, 'southTip').slice(1)) {
    const at = await onScreen(page, TRAIL_NODES[id]);
    if (at.x < 1060 && at.x > 120 && at.y > 150 && at.y < 760) next = at;
  }
  const stood = await game(page).getAttribute('data-guide-at');
  await tapDesign(page, next!.x, next!.y);
  await expect(game(page)).not.toHaveAttribute('data-guide-at', stood!, { timeout: waitFor(15_000) });
  await mapSettled(page);
  expect(await landSaved(page)).toEqual([]);
  expect(asked.filter((a) => LAND_TILES.some((t) => a.url.includes(`/${t}.webp`)))).toEqual([]);
  expect(await cut(page)).toEqual((await landShown(page)).sort());
});

test.describe('a page with no worker in charge', () => {
  test.use({ serviceWorkers: 'block' });

  test('takes the land straight from the server', async ({ page }) => {
    await wakeAt(page, FAR);
    expect(await cut(page)).toEqual([]);
  });

  test('cuts it from the picture map when the server does not give it, and the map opens with no "try again"', async ({ page }) => {
    await page.route(/\/worlds\/tiles\/c[3-6]r-?\d\.webp/, (route) => route.abort());
    await wakeAt(page, FAR);
    expect(await cut(page)).toEqual((await landShown(page)).sort());
  });
});
