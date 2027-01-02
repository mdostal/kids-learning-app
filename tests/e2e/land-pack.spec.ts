import { LEMON_TREES } from '../../src/core/lantern/islandThings';
import { toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { tileAt } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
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
/** The normal tiles of the land, at the server. */
const LAND = /\/worlds\/tiles\/c[3-6]r-?\d\.webp/;
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const FAR: TrailNode = 'pier';
const MAP = './?swoop=0';
const game = (page: Page) => page.locator('#game');
const words = async (page: Page, state: string): Promise<string[]> => ((await game(page).getAttribute(state)) ?? '').split(' ').filter(Boolean);
/** The tiles on the map that were cut from a sheet, and those that should be when none of the land is saved. */
const cut = (page: Page) => words(page, 'data-tiles-cut');
const landShown = async (page: Page) => (await words(page, 'data-world-tiles')).filter((id) => LAND_TILES.includes(id));

async function standsAt(page: Page, node: TrailNode): Promise<void> {
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[node]), waitFor(40_000));
  await mapSettled(page);
}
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
  await standsAt(page, node);
  await expect.poll(async () => (await landShown(page)).length, { timeout: waitFor(20_000), message: 'land outside the core is on the map' }).toBeGreaterThanOrEqual(land);
}
type Hub = { scene: { restart(): void }; textures: { getTextureKeys(): string[] } };
const keepGame = (page: Page) => page.addInitScript(() => void ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
/** The map is made again in the same visit, as after a room. */
const remake = (page: Page) => page.evaluate(() => (window as unknown as { __klaGame: { scene: { getScene(key: string): Hub } } }).__klaGame.scene.getScene('hub').scene.restart());
/** The names of the pictures in memory that start with this. */
const held = (page: Page, start: string) => page.evaluate((s) => (window as unknown as { __klaGame: { scene: { getScene(key: string): Hub } } }).__klaGame.scene.getScene('hub').textures.getTextureKeys().filter((k) => k.startsWith(s)), start);
const SHEETS = 'lantern.world.ground.';
/** One step of the trail from the third column of tiles to the fourth, where the tile c4r1 comes near. */
const STEP = TRAIL_EDGES.map(([a, b]) => (TRAIL_NODES[a].x < TRAIL_NODES[b].x ? [a, b] : [b, a]) as [TrailNode, TrailNode]).find(
  ([a, b]) => tileAt(TRAIL_NODES[a]).col === 2 && tileAt(TRAIL_NODES[b]).col === 3 && tileAt(TRAIL_NODES[b]).row === 1,
)!;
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
  await keepGame(page);
  await page.clock.install();
  await wakeAt(page, FAR);
  await installed(page);
  await open(page, FAR);
  expect((await cut(page)).length).toBeGreaterThan(3);
  await landArrives(page);
  // A tree that is shaken is cut from the land under it: once the real land is there, it is cut anew.
  const olive = WORLD_THINGS.find((t) => t.id === 'olive-grove-13')!;
  const shake = async (): Promise<string[]> => {
    const at = await onScreen(page, olive.parts[0]!.at);
    await holdDesign(page, at.x, at.y);
    await expect(game(page)).toHaveAttribute('data-thing-moved', new RegExp(`^${olive.id}/`), { timeout: waitFor(10_000) });
    return held(page, `lantern.thing.${olive.id}.`);
  };
  const first = await shake();
  expect(first).toHaveLength(1);
  await remake(page);
  await expect.poll(() => cut(page), { timeout: waitFor(20_000) }).toEqual([]);
  await expect.poll(async () => (await landShown(page)).length, { timeout: waitFor(20_000) }).toBeGreaterThanOrEqual(4);
  await mapSettled(page);
  await page.waitForTimeout(500);
  await expect.poll(async () => (await shake()).filter((k) => !first.includes(k)).length, { timeout: waitFor(20_000), message: 'the tree is cut from the real land' }).toBe(1);
});

test('saved land is the real picture also when the worker says late what is on the tablet', async ({ page }) => {
  await page.clock.install();
  await wakeAt(page, FAR);
  await landArrives(page);
  await page.addInitScript(() => {
    const post = ServiceWorker.prototype.postMessage as (this: ServiceWorker, ...a: unknown[]) => void;
    ServiceWorker.prototype.postMessage = function (this: ServiceWorker, ...a: unknown[]) {
      if ((a[0] as { type?: string })?.type === 'KLA_PACK_HAVE') setTimeout(() => post.apply(this, a), 6_000);
      else post.apply(this, a);
    };
  });
  await open(page, FAR);
  expect(await cut(page)).toEqual([]);
});

test('a saved tile the browser has let go is cut from the picture map as the child walks up to it, and the others are the real ones', async ({ page }) => {
  const [from, to] = STEP;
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
    await keepGame(page);
    await page.route(LAND, (route) => route.abort());
    await wakeAt(page, FAR);
    const soft = (await landShown(page)).sort();
    expect(await cut(page)).toEqual(soft);
    expect(await held(page, SHEETS), 'the sheets are let go').toEqual([]);

    // Back on the map with a line that hangs: it does not wait for land it can draw.
    await page.unroute(LAND);
    await page.route(LAND, () => undefined);
    await remake(page);
    // The words on the page are those of before, so the scene itself is asked whether it runs again.
    await page.waitForTimeout(300);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __klaGame: { scene: { isActive(key: string): boolean } } }).__klaGame.scene.isActive('hub')), { timeout: waitFor(10_000), message: 'the map is open' }).toBe(true);
    await expect.poll(() => cut(page), { timeout: waitFor(10_000) }).toEqual(soft);
  });

  test('a sheet that fails once is asked for again as the child walks on', async ({ page }) => {
    const [from, to] = STEP;
    await page.route(LAND, (route) => route.abort());
    await wakeAt(page, from, 1);
    let [asked, broken] = [0, true];
    await page.route('**/worlds/map/c*.webp', (route) => (asked++, broken ? route.abort() : route.continue()));
    const step = async (node: TrailNode): Promise<void> => {
      const at = await onScreen(page, TRAIL_NODES[node]);
      await holdDesign(page, at.x, at.y);
      await standsAt(page, node);
      await page.waitForTimeout(500);
    };
    await step(to);
    await expect.poll(() => asked, { timeout: waitFor(10_000) }).toBeGreaterThan(0);
    expect(await words(page, 'data-world-tiles')).not.toContain('c4r1');
    broken = false;
    await step(from);
    await step(to);
    await expect(game(page)).toHaveAttribute('data-tiles-cut', /(^| )c4r1( |$)/, { timeout: waitFor(15_000) });
  });

  test('a sheet still on its way when the map is left does not stay in memory', async ({ page }) => {
    const [from, to] = STEP;
    await keepGame(page);
    await page.route(LAND, (route) => route.abort());
    await wakeAt(page, from, 1);
    let send = (): void => undefined;
    const sent = new Promise<void>((done) => (send = done));
    let asked = false;
    await page.route('**/worlds/map/c*.webp', async (route) => {
      asked = true;
      await sent;
      await route.continue();
    });
    const at = await onScreen(page, TRAIL_NODES[to]);
    await holdDesign(page, at.x, at.y);
    await expect.poll(() => asked, { timeout: waitFor(30_000) }).toBe(true);
    const arrived = page.waitForResponse(/\/worlds\/map\/c/);
    await page.evaluate(() => {
      const w = window as unknown as { __klaGame: { scene: { stop(key: string): void; getScene(key: string): { textures: { on(e: string, f: (key: string) => void): void } } } }; __came: string[] };
      w.__came = [];
      w.__klaGame.scene.getScene('hub').textures.on('addtexture', (key) => w.__came.push(key));
      w.__klaGame.scene.stop('hub');
    });
    send();
    await arrived;
    await expect.poll(() => page.evaluate(() => (window as unknown as { __came: string[] }).__came.some((k) => k.startsWith('lantern.world.ground.'))), { message: 'it came all the same' }).toBe(true);
    expect(await held(page, SHEETS)).toEqual([]);
  });
});
