import { BOOK, boxMiddle, placeCardLayout } from '../../src/core/layout';
import { signKey } from '../../src/core/lantern/assets';
import { PIER_THINGS } from '../../src/core/lantern/islandPaint';
import { ISLAND_HOUSES, LEMON_TREES, ROWING_BOATS } from '../../src/core/lantern/islandThings';
import { HOME_DOORS, HOME_MAP, restNode, toScreen, trailBetween, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { insideOutline } from '../../src/core/lantern/paintedGround';
import type { WorldThing } from '../../src/core/lantern/worldThings';
import { answerGameCard, expectScene, holdDesign, mapSpot, openMap, passGate, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot, welcomed } from './helpers';
import { expectGuideAtOrBeside, gameOnScreen, mapSettled, signOnScreen } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The islands open (ow-22): what needs a browser. Number Pier is a real pier on the map with a sign and no room behind it;
 * its five games stand there, each by a painted thing. White houses are knocked on, boats splash, lemons are picked, and
 * the picture map has a third stop. The rules about the land, the sign and the doors are in tests/unit/openIslands.test.ts.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const FIVE = Object.keys(PIER_THINGS) as (keyof typeof PIER_THINGS)[];
const PIER: TrailNode = 'pier';
const GREETING = 'This is Number Pier! The planks, buoys and stones all have numbers.';
const game = (page: Page) => page.locator('#game');
const doorOf = (id: string) => HOME_DOORS.find((d) => d.placeId === 'numbers' && d.activityId === id)!;
/** The junction a game is played at: its own, or the sign's. */
const nodeOf = (id: string): TrailNode => doorOf(id).node ?? PIER;

interface Saved {
  done: string[];
  skills?: Record<string, unknown>;
  homeAt?: string;
}
const child = (page: Page): Promise<Saved> => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0]);

/** A child with this saved, before the app starts. */
async function saved(page: Page, own: { homeAt?: string; done?: string[]; calm?: boolean }): Promise<void> {
  await page.addInitScript((json) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
  }, JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], ...own }] }));
}

/** The guide stands at this junction and the map has come to rest. */
async function standsAt(page: Page, node: TrailNode): Promise<void> {
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[node]), waitFor(40_000));
  await mapSettled(page);
}

/** The app opens with the guide at this junction. */
async function wakeAt(page: Page, node: TrailNode, own: { done?: string[]; calm?: boolean } = {}): Promise<void> {
  await saved(page, { homeAt: node, ...own });
  await page.goto('./');
  await expectScene(page, 'home');
  await standsAt(page, node);
}

/** A point of the painting, on the screen now. */
async function onScreen(page: Page, at: Pt): Promise<Pt> {
  const s = toScreen(at);
  return { x: s.x - Number(await game(page).getAttribute('data-cam-x')), y: s.y - Number(await game(page).getAttribute('data-cam-y')) };
}

/** The picture map's three stops. */
const STOPS = ['c-2r-1', 'c0r-1', 'c3r-1'] as const;
/** Press the picture map's arrow and wait until the land rests on the next stop that way. */
async function onwards(page: Page, side: 'left' | 'right'): Promise<void> {
  const from = STOPS.indexOf((await game(page).getAttribute('data-map-stop')) as (typeof STOPS)[number]);
  const [x, y] = new RegExp(`${side}[*@]*:(\\d+),(\\d+)`).exec((await game(page).getAttribute('data-map-arrows'))!)!.slice(1).map(Number);
  await holdDesign(page, x!, y!);
  await expect(game(page)).toHaveAttribute('data-map-stop', STOPS[from + (side === 'right' ? 1 : -1)]!);
  await expect(game(page)).toHaveAttribute('data-map-slide', 'still', { timeout: waitFor(5_000) });
  await page.waitForTimeout(450); // a tap right after the land has come to rest is left unanswered
}

/** A point of a game's painted thing that no round sign covers. */
function onThing(id: (typeof FIVE)[number]): Pt {
  const { x, y, width, height } = doorOf(id).thing;
  const clear = (p: Pt): boolean => insideOutline(p, PIER_THINGS[id]) && HOME_DOORS.every((d) => Math.hypot(d.at.x - p.x, d.at.y - p.y) > 60);
  const all = [0, -0.2, 0.2, -0.35, 0.35].flatMap((u) => [0, -0.2, 0.2, -0.35, 0.35].map((v) => ({ x: x + u * width, y: y + v * height })));
  return all.find(clear)!;
}

/** Where the guide stands, in painting pixels. */
async function guideOnMap(page: Page): Promise<Pt> {
  const [x, y] = (await game(page).getAttribute('data-guide-at'))!.split(',').map(Number);
  return { x: x! / HOME_MAP.scale, y: y! / HOME_MAP.scale };
}

const quiet = (lines: string[]): void => expect(lines.filter((l) => /\bsoon\b|go in/i.test(l))).toEqual([]);

test.describe('the sign of Number Pier (AC5, AC7)', () => {
  test('a press on it: the guide walks there and greets in the recorded voice, and nothing asks "go in?" or says "soon"', async ({ page }) => {
    await recordSpeech(page);
    await wakeAt(page, PIER);
    // Off to a game's stand first, so there is a walk back to the sign.
    const away = await gameOnScreen(page, 'numbers/number-line');
    expect(away, 'the frog\'s round sign is on screen').not.toBeNull();
    await holdDesign(page, away!.x, away!.y);
    await answerGameCard(page, 'stay');
    await mapSettled(page);
    const before = (await spoken(page)).length;
    const sign = await signOnScreen(page, 'pier');
    expect(sign, 'the sign of Number Pier is on screen').not.toBeNull();
    await holdDesign(page, sign!.x, sign!.y);
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(40_000) }).toContain(GREETING);
    await standsAt(page, PIER);
    await expect(game(page)).toHaveAttribute('data-card', 'none');
    await expect(game(page)).toHaveAttribute('data-game-card', 'none');
    quiet((await spoken(page)).slice(before));
  });

  test('from the village the islands are two taps of the arrow away, and the pin takes the child to the pier', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'home');
    await openMap(page);
    await expect(game(page)).toHaveAttribute('data-map-stop', STOPS[0]);
    await onwards(page, 'right');
    expect(await game(page).getAttribute('data-map-pins-shown')).not.toContain('pier');
    await onwards(page, 'right');
    expect(await game(page).getAttribute('data-map-pins-shown')).toContain('pier');
    await expect(game(page), 'the land ends here').toHaveAttribute('data-map-arrows', /^left[*@]*:\d+,\d+$/);
    await tapMapPlace(page, 'pier');
    await expect(game(page)).toHaveAttribute('data-map', '0');
    await standsAt(page, PIER);
    await expect.poll(() => spoken(page), { timeout: waitFor(20_000) }).toContain(GREETING);
    await expect(game(page)).toHaveAttribute('data-card', 'none');
    quiet(await spoken(page));
    // And the map opened from here shows the islands first, with the child on it.
    await openMap(page);
    await expect(game(page)).toHaveAttribute('data-map-stop', STOPS[2]);
  });
});

test.describe('the five games (AC2, AC3)', () => {
  for (const id of FIVE) {
    const key = `numbers/${id}`;
    test(`${id} opens over the map from its round sign and from its painted thing, and its star is counted once`, async ({ page }) => {
      test.setTimeout(waitFor(360_000));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const door = doorOf(id);
      await wakeAt(page, nodeOf(id));
      const open = async (at: Pt): Promise<void> => {
        await holdDesign(page, at.x, at.y);
        await expect(game(page)).toHaveAttribute('data-game-card', key, { timeout: waitFor(30_000) });
        await answerGameCard(page, 'go');
        await expect(game(page)).toHaveAttribute('data-activity', `${id}:play`, { timeout: waitFor(30_000) });
        await expect(game(page)).toHaveAttribute('data-home-game', key);
        await expect(game(page)).toHaveAttribute('data-scene', 'home');
      };
      const round = await gameOnScreen(page, key);
      expect(round, 'its round sign is on screen').not.toBeNull();
      await open(round!);
      await playToEnd(page, id, 200);
      await expect(game(page)).toHaveAttribute('data-scene', 'home');
      await expect(game(page)).toHaveAttribute('data-home-earned', new RegExp(`(^| )${key}( |$)`), { timeout: waitFor(20_000) });
      await expect(game(page)).toHaveAttribute('data-stars', '1', { timeout: waitFor(20_000) });
      await expect(game(page)).toHaveAttribute('data-home-game', 'none', { timeout: waitFor(20_000) });

      await mapSettled(page);
      await open(await onScreen(page, onThing(id)));

      const now = await child(page);
      expect(now.done).toEqual([key]);
      expect(Object.keys(now.skills ?? {}).filter((k) => k !== key), 'a level kept under another name').toEqual([]);
      expect(now.homeAt).toBe(restNode(door.stand));
      expect(errors).toEqual([]);
    });
  }

  test('stars won in the room are on the signs at the pier and counted there; the card of the farm shop has the Shape Shop alone', async ({ page }) => {
    const done = FIVE.map((id) => `numbers/${id}`);
    await wakeAt(page, PIER, { done });
    await expect(game(page)).toHaveAttribute('data-stars', '5');
    expect((await game(page).getAttribute('data-home-earned'))!.split(' ').filter((k) => k.startsWith('numbers/')).sort()).toEqual(done.sort());
    await openMap(page);
    await expect(game(page)).toHaveAttribute('data-map-chips', 'pier=5');
    await onwards(page, 'left');
    await onwards(page, 'left');
    await tapSpot(page, await mapSpot(page, 'shapes'));
    await expect(game(page)).toHaveAttribute('data-map-rooms', /^shapes:/);
    expect(await game(page).getAttribute('data-map-rooms')).not.toContain('number-pier');
  });

  test('a child a grown-up locked to the room Number Pier has its five games there, and comes out to the pier when the lock ends', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('locked')) localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'world', worldId: 'numbers', zoneId: 'number-pier' }));
      sessionStorage.setItem('locked', '1');
    });
    await page.goto('./');
    await expectScene(page, 'world:numbers:number-pier');
    await welcomed(page);
    const rooms = (await game(page).getAttribute('data-spots'))!.split(' ').map((s) => s.split('@')[0]!).sort();
    expect(rooms).toEqual([...FIVE].sort());
    await expect(game(page)).toHaveAttribute('data-way-home', 'none');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent [data-lock-clear="1"]').click();
    if (await page.locator('#parent .p-close').isVisible()) await page.locator('#parent .p-close').click();
    await expect(game(page)).toHaveAttribute('data-area-lock', 'none');
    await expectScene(page, 'home');
    await standsAt(page, PIER);
  });

  test('a game that was open when the lock ended goes on at the pier', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('locked')) localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'activity', worldId: 'numbers', activityId: 'number-line' }));
      sessionStorage.setItem('locked', '1');
    });
    await page.goto('./');
    await expect(game(page)).toHaveAttribute('data-activity', 'number-line:play', { timeout: waitFor(40_000) });
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent [data-lock-clear="1"]').click();
    if (await page.locator('#parent .p-close').isVisible()) await page.locator('#parent .p-close').click();
    await expect(game(page)).toHaveAttribute('data-area-lock', 'none');
    await expect(game(page)).toHaveAttribute('data-home-game', 'numbers/number-line', { timeout: waitFor(40_000) });
    await expect(game(page)).toHaveAttribute('data-activity', 'number-line:play');
    await expect(game(page)).toHaveAttribute('data-scene', 'home');
  });
});

test.describe('every other way to a game leads to the pier (AC4)', () => {
  test('the grown-ups\' Jump list', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'home');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="jump"]').click();
    await page.locator('#parent details.p-jump-world[data-place="numbers"] summary .p-jump-count').click();
    await page.locator('#parent .p-jump-act[data-place="numbers"][data-activity="hungry-fish"]').click();
    await expect(game(page)).toHaveAttribute('data-parent', 'closed');
    await expect(game(page)).toHaveAttribute('data-activity', 'hungry-fish:play', { timeout: waitFor(90_000) });
    await expect(game(page)).toHaveAttribute('data-scene', 'home');
    await expect(game(page)).toHaveAttribute('data-home-game', 'numbers/hungry-fish');
    await expect(game(page)).toHaveAttribute('data-world-tile', 'c4r1');
  });

  test('the card of Number Pier on the picture map lists the five games, and its play button opens one over the map', async ({ page }) => {
    await wakeAt(page, PIER);
    await openMap(page);
    const pin = await mapSpot(page, 'pier');
    await holdDesign(page, pin.x, pin.y);
    await expect(game(page)).toHaveAttribute('data-map-rooms', /^pier:/);
    await expect(game(page)).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    const tiles = (await game(page).getAttribute('data-map-tiles'))!.split(' ');
    expect([...tiles].sort()).toEqual([...FIVE].sort());
    const play = boxMiddle(placeCardLayout('right', 1, 5).tiles[tiles.indexOf('order-numbers')]!.play);
    await holdDesign(page, play.x, play.y);
    await expect(game(page)).toHaveAttribute('data-home-game', 'numbers/order-numbers', { timeout: waitFor(40_000) });
    await expect(game(page)).toHaveAttribute('data-scene', 'home');
  });
});

test('the sticker book and today\'s path show the sign of the pier when the next Numbers game is there, and the path opens it (AC4)', async ({ page }) => {
  await page.addInitScript(() => void ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
  await page.goto('./');
  await expectScene(page, 'home');
  // Every game of Numbers that is not at the pier is done.
  await page.evaluate((five) => {
    const all = (window as unknown as { __klaGames(): { worldId: string; activityId: string }[] }).__klaGames();
    const done = [...all.filter((g) => g.worldId === 'numbers' && !five.includes(g.activityId)).map((g) => `numbers/${g.activityId}`)];
    localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done }] }));
  }, FIVE as string[]);
  await page.goto('./');
  await expectScene(page, 'home');
  await welcomed(page);

  await tapSpot(page, SPOTS.book);
  await expect(game(page)).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
  await tapDesign(page, BOOK.mineTab.x, BOOK.mineTab.y);
  await expect(game(page)).toHaveAttribute('data-book-place', 'numbers', { timeout: waitFor(5_000) });
  const pictures = await page.evaluate(() => {
    type Thing = { texture?: { key: string }; list?: Thing[] };
    const keys: string[] = [];
    const walk = (list: Thing[]): void => list.forEach((o) => (o.texture && keys.push(o.texture.key), o.list && walk(o.list)));
    walk((window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Thing[] } } } } }).__klaGame.scene.getScene('book').children.list);
    return keys;
  });
  expect(pictures).toContain(signKey('pier'));
  await tapSpot(page, SPOTS.book); // the same button puts it away
  await expect(game(page)).toHaveAttribute('data-book', 'closed', { timeout: waitFor(10_000) });

  // Today's plan is made when the path is first opened; put a game of the pier in the place of its Numbers stop.
  await tapSpot(page, SPOTS.pathLantern);
  await expect(game(page)).toHaveAttribute('data-trail', 'open');
  const id = 'missing-number';
  await page.evaluate((key) => {
    const all = JSON.parse(localStorage.getItem('kla.adaptive.v1')!);
    const plan = Object.values(all as Record<string, { path?: { keys: string[] } }>).find((c) => c.path)!.path!;
    plan.keys = plan.keys.map((k) => (k.startsWith('numbers/') ? key : k));
    localStorage.setItem('kla.adaptive.v1', JSON.stringify(all));
  }, `numbers/${id}`);
  await page.goto('./');
  await expectScene(page, 'home');
  await tapSpot(page, SPOTS.pathLantern);
  await expect(game(page)).toHaveAttribute('data-trail', 'open');
  const stop = page.locator(`[data-trail-stop="numbers/${id}"]`);
  await expect(stop.locator('.lt-stop-sign')).toHaveAttribute('src', /signs\/pier\.webp$/);
  await page.waitForTimeout(700); // a tap right after the sheet has come is taken for a stray one
  await stop.click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(game(page)).toHaveAttribute('data-activity', `${id}:play`, { timeout: waitFor(60_000) });
});

test('the critter that hid in the room is found on the sand by the pier (AC4)', async ({ page }) => {
  const CRITTER = 'critter-numbers-number-pier';
  await wakeAt(page, PIER);
  const entry = (await game(page).getAttribute('data-home-critter'))!.split(' ').find((e) => e.startsWith(`${CRITTER}:`))!;
  const [x, y] = entry.split(':')[1]!.split(',').map(Number);
  await holdDesign(page, x! - Number(await game(page).getAttribute('data-cam-x')), y! - Number(await game(page).getAttribute('data-cam-y')));
  await expect(game(page)).not.toHaveAttribute('data-home-critter', new RegExp(`${CRITTER}:`), { timeout: waitFor(30_000) });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].finds)).toContain(CRITTER);
});

test.describe('houses and boats answer (AC6)', () => {
  const some = (id: string, all: readonly WorldThing[]): WorldThing => all.find((t) => t.id === id)!;
  const things = [
    some('white-dome', ISLAND_HOUSES), some('island-dome', ISLAND_HOUSES), some('hamlet-dome', ISLAND_HOUSES),
    some('boat-south', ROWING_BOATS), some('boat-pier', ROWING_BOATS),
  ];
  for (const calm of [false, true]) {
    for (const thing of things) {
      test(`${thing.id} answers a tap${calm ? ' without moving in Calm' : ''}, the guide stays, and the map goes on`, async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await wakeAt(page, thing.node, { calm });
        // The water splashes at the edge of the hull; the boat itself is what is pressed (of the one by the pier only the bow shows).
        const at = await onScreen(page, thing.id === 'boat-pier' ? { x: 6785, y: 1138 } : thing.tap === 'splash' ? thing.area : thing.parts[0]!.at);
        expect(at.y, 'it is under the top bar').toBeGreaterThan(118);
        const stood = await game(page).getAttribute('data-guide-at');
        await tapDesign(page, at.x, at.y);
        await expect(game(page)).toHaveAttribute('data-things-tapped', new RegExp(`^${thing.id}/`), { timeout: waitFor(10_000) });
        await expect(game(page)).toHaveAttribute('data-thing-moved', new RegExp(`^${thing.id}/[^:]+:`), { timeout: waitFor(30_000) });
        const [, turned, went] = /:([\d.]+)deg,([\d.]+)px/.exec((await game(page).getAttribute('data-thing-moved'))!)!.map(Number);
        if (calm || thing.tap === 'knock') expect([turned, went! <= 3], 'nothing turns or travels').toEqual([0, true]);
        expect(await game(page).getAttribute('data-guide-at')).toBe(stood);
        await expect(game(page)).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(15_000) });
        expect(errors).toEqual([]);
      });
    }
  }
});

test.describe('a lemon is picked and grows back (AC6)', () => {
  // One test a tree: a child that is saved already stays where it is when the page opens again.
  for (const tree of ['lemons-north', 'lemons-beach'].map((id) => LEMON_TREES.find((t) => t.id === id)!)) {
    for (const calm of [false, true]) {
      test(`${tree.id}: ${calm ? 'in Calm it only fades' : 'it flies up'}, and the guide stays`, async ({ page }) => {
        await wakeAt(page, tree.node, { calm });
        const at = await onScreen(page, tree.parts[0]!.at);
        expect(at.y, 'it is under the top bar').toBeGreaterThan(118);
        const stood = await game(page).getAttribute('data-guide-at');
        await holdDesign(page, at.x, at.y);
        await expect(game(page)).toHaveAttribute('data-picked', `${tree.id}/${tree.parts[0]!.id}`, { timeout: waitFor(10_000) });
        await expect(game(page)).toHaveAttribute('data-thing-moved', new RegExp(`^${tree.id}/[^:]+:`), { timeout: waitFor(20_000) });
        const went = Number(/,([\d.]+)px/.exec((await game(page).getAttribute('data-thing-moved'))!)![1]);
        if (calm) expect(went, 'px').toBeLessThanOrEqual(3);
        else expect(went, 'px').toBeGreaterThan(30);
        await expect(game(page), 'it is back').toHaveAttribute('data-picked', 'none', { timeout: waitFor(20_000) });
        expect(await game(page).getAttribute('data-guide-at')).toBe(stood);
      });
    }
  }
});

test.describe('every lemon that is seen from the path is picked (ow-24)', () => {
  for (const node of [...new Set(LEMON_TREES.map((t) => t.node))])
    test(`from ${node}; a tap on the leaves picks one too, and the guide stays`, async ({ page }) => {
      await page.addInitScript(() => void ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
      await wakeAt(page, node);
      // The makers' buttons lie over the lowest trees. The public game has none.
      await page.evaluate(() => {
        interface Named { name: string; setVisible(on: boolean): void }
        const { scene } = (window as unknown as { __klaGame: { scene: { getScene(key: string): { children: { list: Named[] } } } } }).__klaGame;
        for (const o of scene.getScene('hub').children.list) if (o.name?.startsWith('preview-')) o.setVisible(false);
      });
      const stood = await game(page).getAttribute('data-guide-at');
      for (const tree of LEMON_TREES.filter((t) => t.node === node)) {
        for (const lemon of tree.parts) {
          const at = await onScreen(page, lemon.at);
          expect(at.x > 15 && at.x < 1165 && at.y > 118 && at.y < 805, `${tree.id}/${lemon.id} is in view at ${at.x},${at.y}`).toBe(true);
          await holdDesign(page, at.x, at.y);
          await expect(game(page), `${tree.id}/${lemon.id}`).toHaveAttribute('data-picked', new RegExp(`${tree.id}/${lemon.id}( |,|$)`), { timeout: waitFor(10_000) });
        }
      }
      await expect(game(page)).toHaveAttribute('data-picked', 'none', { timeout: waitFor(25_000) });
      const tree = LEMON_TREES.find((t) => t.node === node)!;
      // Leaves only: the patch a picked lemon is mended with lies on no lemon.
      const { at, mend } = tree.parts[0]!;
      const leaves = await onScreen(page, { x: at.x + mend!.clean.x, y: at.y + mend!.clean.y });
      await holdDesign(page, leaves.x, leaves.y);
      await expect(game(page), 'a tap on the leaves').toHaveAttribute('data-picked', new RegExp(`^${tree.id}/`), { timeout: waitFor(10_000) });
      expect(await game(page).getAttribute('data-guide-at')).toBe(stood);
    });
});

test('on the far island the village\'s own picture is let go, the picture map still opens painted, and it is back when the child is (memory, AC8)', async ({ page }) => {
  await wakeAt(page, 'islandHouses');
  await expect(game(page)).toHaveAttribute('data-world-tile', 'c6r0');
  await expect(game(page)).not.toHaveAttribute('data-world-tiles', /(^| )home( |$)/, { timeout: waitFor(15_000) });
  await openMap(page);
  await expect(game(page)).toHaveAttribute('data-map-stop', STOPS[2]);
  await onwards(page, 'left');
  await onwards(page, 'left');
  await tapMapPlace(page, 'christmas');
  await expect(game(page)).toHaveAttribute('data-card', 'christmas', { timeout: waitFor(60_000) });
  await expect(game(page)).toHaveAttribute('data-world-tile', 'home');
  await expect(game(page)).toHaveAttribute('data-world-tiles', /(^| )home( |$)/, { timeout: waitFor(15_000) });
});

test('the trail goes on over the flat stones: from the stage the guide walks to the first island', async ({ page }) => {
  await wakeAt(page, 'skipStones');
  const goal: TrailNode = 'islandOne';
  // A tap on the path as far on as the screen shows, again and again, as a child does.
  for (let i = 0; i < 12 && !(await game(page).getAttribute('data-guide-at'))!.startsWith(String(Math.round(toScreen(TRAIL_NODES[goal]).x))); i++) {
    const walk = trailBetween(restNode(await guideOnMap(page)), goal);
    let next: Pt | null = null;
    for (const id of walk.slice(1)) {
      const at = await onScreen(page, TRAIL_NODES[id]);
      if (at.x < 1060 && at.x > 120 && at.y > 150 && at.y < 760) next = at;
    }
    expect(next, 'the path goes on, on the screen').not.toBeNull();
    await tapDesign(page, next!.x, next!.y);
    await mapSettled(page);
  }
  await standsAt(page, goal);
});

test('offline the guide wakes at the pier and a game there plays (AC10)', async ({ page, context }) => {
  await wakeAt(page, PIER);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto('./');
  await expectScene(page, 'home');
  await standsAt(page, PIER);
  await expect(game(page)).toHaveAttribute('data-world-tile', 'c4r1');
  const at = await gameOnScreen(page, 'numbers/hungry-fish');
  expect(at, 'a game of the pier is on screen').not.toBeNull();
  await holdDesign(page, at!.x, at!.y);
  await answerGameCard(page, 'go');
  await expect(game(page)).toHaveAttribute('data-activity', 'hungry-fish:play', { timeout: waitFor(40_000) });
  await playToEnd(page, 'hungry-fish', 200);
  await expect(game(page)).toHaveAttribute('data-stars', '1', { timeout: waitFor(20_000) });
  await context.setOffline(false);
});

for (const homeAt of ['islandHouses', 'huts'])
  test(`the opening flight lands on the painted village when the guide was left at ${homeAt}, and lets it go after`, async ({ page }) => {
    await page.addInitScript((node) => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: ['numbers/number-line'], homeAt: node }] }));
      const seen = ((window as unknown as { __village: string[] }).__village = [] as string[]);
      new MutationObserver(() => {
        const d = document.getElementById('game')?.dataset;
        if (d?.flyIn) seen.push(`${d.flyIn}:${(d.worldTiles ?? '').split(' ').includes('home')}`);
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-fly-in', 'data-world-tiles'] });
    }, homeAt);
    await page.goto('./?swoop=1');
    await expect(page.locator('#game')).toHaveAttribute('data-fly-in', 'done', { timeout: waitFor(60_000) });
    const seen = await page.evaluate(() => (window as unknown as { __village: string[] }).__village);
    const flying = seen.filter((s) => !s.startsWith('done'));
    expect(flying.length).toBeGreaterThan(0);
    expect(flying.filter((s) => s.endsWith('false')), seen.join(' ')).toEqual([]);
    await expect(page.locator('#game')).not.toHaveAttribute('data-world-tiles', /(^| )home( |$)/);
  });
