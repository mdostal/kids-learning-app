import { mapSheets } from '../../src/core/lantern/mapStops';
import { MAP_SHEET_TILES, sharpLimit } from '../../src/core/lantern/worldMap';
import { PACKS } from '../../src/core/packList';
import { HOME_SPOTS } from '../../src/core/lantern/homeMap';
import { blockCells, OPEN_BLOCK, tileId } from '../../src/core/lantern/worldMap';
import { expectScene, openMap, passGate, SPOTS, tapSpot, type SignId } from './helpers';
import { mapSettled, openHomeGame } from './lantern-helpers';
import { hopTo, installed, LAND_TILES, packArrives, SHARP_TILES, sharpSaved, sharpShown, watchSharp } from './pack-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The sharp map tiles arrive in the background (ow-07, .pHive/epics/open-world/docs/packs-design.md): what a family meets
 * in a real browser with the real service worker. The rules about files, hashes, updates and words are in
 * tests/unit/packs.test.ts, which also holds the contract; what the install holds is in open-south.spec.ts.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const MAP = './?tiles=large&swoop=0';
/** The sharp tiles of the open block. */
const ALL = blockCells(OPEN_BLOCK).map((c) => tileId(c.col, c.row)).sort();

/** Through the gate to "On this tablet". */
async function openOnThisTablet(page: Page): Promise<void> {
  await mapSettled(page);
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent [data-tab="device"]').click();
}
const line = (page: Page) => page.locator('#parent .p-install [data-packs]');
const smallSwitch = (page: Page, to: 'on' | 'off') => page.locator(`#parent .p-install [data-small-download="${to}"]`);

/** Every sharp picture the map has shown since this was called, however briefly. */
async function noteShown(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const w = window as unknown as { __sharpSeen: string[] };
    const game = document.getElementById('game')!;
    w.__sharpSeen = [];
    new MutationObserver(() => w.__sharpSeen.push(...(game.dataset.tilesLarge ?? '').split(' ').filter(Boolean))).observe(game, { attributes: true, attributeFilter: ['data-tiles-large'] });
  });
  return () => page.evaluate(() => (window as unknown as { __sharpSeen: string[] }).__sharpSeen);
}

test('with no tap the sharp tiles are saved once the map has been up for 10 s, and then they show offline (AC2)', async ({ page, context }) => {
  const asked = watchSharp(context);
  await page.clock.install();
  await page.goto(MAP);
  await expectScene(page, 'home');
  await packArrives(page);
  expect(await sharpSaved(page)).toEqual(ALL);
  expect(ALL).toHaveLength(36);
  // The worker fetched each once; the map itself asked the server for none.
  expect(asked.filter((a) => a.worker)).toHaveLength(SHARP_TILES);

  await context.setOffline(true);
  await page.goto(MAP);
  await expectScene(page, 'home');
  await expect.poll(() => sharpShown(page), { timeout: waitFor(30_000) }).toContain('home');
  await hopTo(page, 'shapes');
  await expect.poll(() => sharpShown(page), { timeout: waitFor(30_000) }).toContain('c0r2');
  await context.setOffline(false);
});

test('a tile in view does not change when its sharp picture arrives; it is sharp when it comes into view again (AC3)', async ({ page }) => {
  await page.clock.install();
  await page.goto(MAP);
  await expectScene(page, 'home');
  await expect(page.locator('#game')).toHaveAttribute('data-tiles', 'large');
  const seen = await noteShown(page);
  expect(await sharpShown(page), 'a first visit starts with the normal tiles').toEqual([]);
  await packArrives(page);
  // The map looks at its tiles four times a second, and once tried a failed one again after 30 s: let both pass.
  await page.clock.runFor(1_000);
  await page.clock.fastForward(31_000);
  await page.clock.runFor(1_000);
  expect(await seen(), 'nothing changed under the child\'s eyes').toEqual([]);

  // Walk on: the tiles that come into view are sharp, and so is the first one when the child comes back to it.
  await hopTo(page, 'shapes');
  await expect.poll(() => sharpShown(page), { timeout: waitFor(30_000) }).toContain('c0r2');
  await hopTo(page, 'christmas');
  await expect.poll(() => sharpShown(page), { timeout: waitFor(30_000) }).toContain('home');
});

test('each sheet of the picture map weighs as much as three tiles: the sharp tiles are as many as memory allows with it, while it is open and after (ow-10, ow-16)', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'plazaE' }] }));
  });
  await page.clock.install();
  await page.goto(MAP);
  await expectScene(page, 'home');
  await packArrives(page);
  await page.goto(MAP);
  await expectScene(page, 'home');
  await expect.poll(async () => (await sharpShown(page)).length, { timeout: waitFor(40_000), message: 'four tiles are in view here, all sharp' }).toBe(4);
  await openMap(page);
  // Room is made for every sheet the map has: two since the coast (ow-18).
  const sheets = mapSheets(OPEN_BLOCK).length;
  const allowed = async (): Promise<number> => sharpLimit(((await page.locator('#game').getAttribute('data-world-tiles')) ?? '').split(' ').filter(Boolean).length + sheets * MAP_SHEET_TILES);
  expect((await sharpShown(page)).length, 'sharp tiles under the open map').toBe(await allowed());
  await page.clock.runFor(2_000); // the sheet of the picture map arrives
  await tapSpot(page, SPOTS.map);
  await expect(page.locator('#game')).toHaveAttribute('data-map', '0');
  await page.clock.runFor(3_000);
  expect((await sharpShown(page)).length, 'sharp tiles after it closed').toBe(await allowed());
});

test('"Keep the download small": nothing sharp is asked for, the words say so, and switched off the tiles arrive (AC6)', async ({ page, context }) => {
  const asked = watchSharp(context);
  // The browser's data saver is on, so the switch starts on.
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: Object.assign(new EventTarget(), { saveData: true }), configurable: true }));
  await page.clock.install();
  await page.goto(MAP);
  await expectScene(page, 'home');
  await expect(page.locator('#game')).toHaveAttribute('data-tiles', 'large');
  await installed(page);
  await page.clock.fastForward(10_000);
  await hopTo(page, 'shapes');
  await page.clock.fastForward(31_000);
  await hopTo(page, 'christmas');

  await openOnThisTablet(page);
  await expect(page.locator('#parent .p-install')).toContainText('Keep the download small');
  await expect(smallSwitch(page, 'on')).toHaveAttribute('aria-pressed', 'true');
  await expect(line(page)).toHaveText('Sharper pictures: not downloaded.');
  expect(asked, 'the server was asked for no sharp tile').toEqual([]);

  // A grown-up may want them all the same, and that choice stays.
  await smallSwitch(page, 'off').click();
  await expect(smallSwitch(page, 'off')).toHaveAttribute('aria-pressed', 'true');
  await expect(line(page)).toHaveText(/^Sharper pictures: \d+ of 52 saved\. The rest arrive while the game is open\.$/);
  await page.goto(MAP);
  await expectScene(page, 'home');
  await packArrives(page);
  await openOnThisTablet(page);
  await expect(line(page)).toHaveText(`Sharper pictures: saved on this tablet (${Math.round(PACKS.flatMap((p) => p.files).reduce((n, f) => n + f.size, 0) / 1048576)} MB).`);
});

test('with a small download from the first launch, the whole open map and a game in each opened place play offline (AC1)', async ({ page, context }) => {
  test.setTimeout(waitFor(600_000));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('kla.small-download.v1', '1'));
  await page.goto(MAP);
  await expectScene(page, 'home');
  await installed(page);
  expect(await sharpSaved(page), 'the install holds no sharp tile').toEqual([]);
  await context.setOffline(true);

  // The tiles round the woods in the north, round the farm shop in the south, and round Cloud Meadow and the book house
  // in the west, round Word Beach and the oasis on the coast, and round the pier, the hamlet and the last island, are the whole open block.
  const game = page.locator('#game');
  const seen = new Set<string>();
  const soft = new Set<string>();
  await page.goto(MAP);
  await expectScene(page, 'home');
  const around = async (tile: string, col: number, row: number): Promise<void> => {
    await expect(game).toHaveAttribute('data-world-tile', tile, { timeout: waitFor(15_000) });
    const cells = blockCells(OPEN_BLOCK).filter((c) => Math.abs(c.col - col) <= 1 && Math.abs(c.row - row) <= 1).map((c) => (c.col === 0 && c.row === 0 ? 'home' : tileId(c.col, c.row)));
    for (const id of cells) {
      await expect(game, `${id} is there`).toHaveAttribute('data-world-tiles', new RegExp(`(^| )${id}( |$)`), { timeout: waitFor(15_000) });
      seen.add(id);
    }
    for (const id of ((await game.getAttribute('data-tiles-cut')) ?? '').split(' ').filter(Boolean)) soft.add(id);
  };
  for (const [sign, tile, col, row] of [['woods', 'c0r-1', 0, -1], ['shapes', 'c0r2', 0, 2], ['calm', 'c-1r0', -1, 0], ['sounds', 'c-1r1', -1, 1]] as const) {
    await hopTo(page, sign);
    await around(tile, col, row);
  }
  // No sign asks "go in?" on the coast: the child wakes up there.
  for (const [node, tile, col, row] of [['huts', 'c3r1', 3, 1], ['oasis', 'c2r-1', 2, -1], ['pier', 'c4r1', 4, 1], ['hamlet', 'c5r-1', 5, -1], ['southTip', 'c6r1', 6, 1]] as const) {
    await page.evaluate((at) => {
      const saved = JSON.parse(localStorage.getItem('kla.progress')!);
      for (const c of saved.children) c.homeAt = at;
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    }, node);
    await page.goto(MAP);
    await expectScene(page, 'home');
    await around(tile, col, row);
  }
  expect(seen.size).toBe(36);
  expect([...soft].sort(), 'the land outside the install is drawn from the picture map (ow-25)').toEqual(LAND_TILES);
  expect(await sharpShown(page)).toEqual([]);

  // The first game of every place on the map, by the grown-ups' list, each from a cold start.
  const places = [...new Set(HOME_SPOTS.flatMap((s) => (s.placeId ? [s.placeId as SignId] : [])))];
  expect(places.length).toBeGreaterThanOrEqual(10);
  for (const place of places) {
    await page.goto(MAP);
    await expectScene(page, 'home');
    await mapSettled(page);
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="jump"]').click();
    if (place === 'shore' || place === 'maker') {
      // Played on the map itself: the list leads to the sign, and the game beside it opens over the map.
      await page.locator(`#parent .p-jump-place[data-place="${place}"]`).click();
      await expect(game).toHaveAttribute('data-parent', 'closed');
      const kind = place === 'shore' ? 'color-hunt' : 'my-room';
      await openHomeGame(page, `${place}/${kind}`, kind);
      continue;
    }
    await page.locator(`#parent details.p-jump-world[data-place="${place}"] summary .p-jump-count`).click();
    await page.locator(`#parent .p-jump-act[data-place="${place}"]`).first().click();
    await expect(game, `a game in ${place}`).toHaveAttribute('data-activity', /:play$/, { timeout: waitFor(45_000) });
  }
  expect(await sharpSaved(page)).toEqual([]);
  expect(errors).toEqual([]);
  await context.setOffline(false);
});
