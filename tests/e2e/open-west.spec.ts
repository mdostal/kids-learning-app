import { readFileSync } from 'node:fs';
import { boxMiddle, placeCardLayout } from '../../src/core/layout';
import * as homeMap from '../../src/core/lantern/homeMap';
import { restNode, toScreen, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { insideOutline, PAINTED_BLOCKERS, shareInside } from '../../src/core/lantern/paintedGround';
import { CLOUD_MEADOW_SKY, spotsFor } from '../../src/core/lantern/places';
import { tileAt } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS, type WorldThing } from '../../src/core/lantern/worldThings';
import { answerGameCard, expectScene, holdDesign, mapSpot, openMap, passGate, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot, welcomed } from './helpers';
import { expectGuideAtOrBeside, gameOnScreen, mapSettled, signOnScreen } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The west opens (ow-10): what needs a browser. The painting orchard has a sign with no room behind it and three games
 * of Cloud Meadow standing beside it, and two things in the north answer a touch. The rules about the land, the sign
 * and the doors are in tests/unit/openWest.test.ts, with the names these tests count on; nothing here knows where a
 * thing is painted, it asks the data.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const DOORS = [
  { id: 'free-draw', kind: 'free-draw' },
  { id: 'coloring', kind: 'calm-coloring' },
  { id: 'dot-to-dot', kind: 'dot-to-dot' },
] as const;
const PAINTING = 'painting' as TrailNode;
const GREETING = 'The painting orchard! Paint, color, or join the dots. Tap one!';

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

const far = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

const doorOf = (id: string) => {
  expect(homeMap.HOME_DOORS, 'HOME_DOORS').toBeDefined();
  const door = homeMap.HOME_DOORS.find((d) => d.placeId === 'calm' && d.activityId === id);
  expect(door, `the second door of ${id}`).toBeDefined();
  return door!;
};

/** The guide stands by the Painting sign and the map has come to rest. */
async function byTheSign(page: Page): Promise<void> {
  expect(TRAIL_NODES[PAINTING], 'the junction of the Painting sign').toBeDefined();
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[PAINTING]), waitFor(40_000));
  await mapSettled(page);
}

/** A point of the painting, on the screen now. */
async function onScreen(page: Page, at: Pt): Promise<Pt> {
  const game = page.locator('#game');
  const s = toScreen(at);
  return { x: s.x - Number(await game.getAttribute('data-cam-x')), y: s.y - Number(await game.getAttribute('data-cam-y')) };
}

test.describe('the Painting sign (AC2)', () => {
  test('a press on it: the guide walks there and greets, and nothing asks "go in?" or says "soon"', async ({ page }) => {
    const door = doorOf('coloring'); // it stands beside the sign
    await recordSpeech(page);
    await saved(page, { homeAt: PAINTING });
    await page.goto('./');
    await expectScene(page, 'home');
    await byTheSign(page);
    // Off to a game's stand first, so there is a walk back to the sign.
    const game = page.locator('#game');
    const away = await gameOnScreen(page, `calm/${door.activityId}`);
    expect(away, 'the coloring sign is on screen from the Painting sign').not.toBeNull();
    await holdDesign(page, away!.x, away!.y);
    await answerGameCard(page, 'stay');
    await mapSettled(page);

    const before = (await spoken(page)).length;
    const sign = await signOnScreen(page, 'painting');
    expect(sign, 'the Painting sign is on screen').not.toBeNull();
    await holdDesign(page, sign!.x, sign!.y);
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(40_000) }).toContain(GREETING);
    await byTheSign(page);
    await expect(game).toHaveAttribute('data-card', 'none');
    await expect(game).toHaveAttribute('data-game-card', 'none');
    expect((await spoken(page)).slice(before).filter((l) => /\bsoon\b|go in/i.test(l))).toEqual([]);
    await expect.poll(async () => (await child(page)).homeAt, { timeout: waitFor(10_000) }).toBe('painting');
  });

  // Where he greets, most of the board shows between the top bar's buttons: a press there used to do nothing at all.
  test('a press high on its board answers too, from where the guide greets', async ({ page }) => {
    await recordSpeech(page);
    await saved(page, { homeAt: PAINTING });
    await page.goto('./');
    await expectScene(page, 'home');
    await byTheSign(page);
    const foot = await onScreen(page, homeMap.findSpot('painting')!.sign);
    const board = { x: foot.x, y: foot.y - 100 };
    expect(board.y, 'this part of the board is beside the buttons of the top bar').toBeLessThan(118);
    const before = (await spoken(page)).length;
    await holdDesign(page, board.x, board.y);
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(40_000) }).toContain(GREETING);
  });

  test('from the village, by its pin: the guide is at the sign and greets, with no card', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, 'painting');
    await expect(page.locator('#game')).toHaveAttribute('data-map', '0');
    await byTheSign(page);
    await expect.poll(() => spoken(page), { timeout: waitFor(20_000) }).toContain(GREETING);
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
    expect((await spoken(page)).filter((l) => /\bsoon\b|go in/i.test(l))).toEqual([]);
  });
});

test.describe('the second doors (AC3)', () => {
  test('from the path to the lake the guide goes round the paint table, not through it', async ({ page }) => {
    const door = doorOf('coloring');
    const table = PAINTED_BLOCKERS.find((b) => b.id === 'paint-table')!;
    // The nearest point of the path from which the straight way leads through the table.
    const start = (Object.keys(TRAIL_NODES) as TrailNode[])
      .filter((id) => shareInside(TRAIL_NODES[id], door.stand, table.outline) > 0.1)
      .sort((a, b) => far(TRAIL_NODES[a], door.stand) - far(TRAIL_NODES[b], door.stand))[0]!;
    await saved(page, { homeAt: start });
    await page.goto('./');
    await expectScene(page, 'home');
    await mapSettled(page);
    await page.evaluate(() => {
      const game = document.querySelector<HTMLElement>('#game')!;
      const w = window as unknown as { __way: string[] };
      w.__way = [];
      new MutationObserver(() => w.__way.push(game.dataset.guideAt ?? '')).observe(game, { attributes: true, attributeFilter: ['data-guide-at'] });
    });
    const at = await gameOnScreen(page, 'calm/coloring');
    expect(at, 'the coloring sign is on screen from the path').not.toBeNull();
    await holdDesign(page, at!.x, at!.y);
    await expect(page.locator('#game')).toHaveAttribute('data-game-card', 'calm/coloring', { timeout: waitFor(40_000) });
    const way = await page.evaluate(() => (window as unknown as { __way: string[] }).__way);
    const inTable = way.filter((p) => {
      const [x, y] = p.split(',').map(Number) as [number, number];
      return insideOutline({ x: x / homeMap.HOME_MAP.scale, y: y / homeMap.HOME_MAP.scale }, table.outline);
    });
    expect(way.length, 'he walked').toBeGreaterThan(3);
    expect(inTable, 'steps inside the table').toEqual([]);
  });

  for (const { id, kind } of DOORS) {
    const key = `calm/${id}`;

    test(`${id} opens over the map from its round sign and from the painted thing, and its star is Cloud Meadow's, counted once`, async ({ page }) => {
      test.setTimeout(waitFor(360_000)); // two whole games
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const door = doorOf(id);
      await saved(page, { homeAt: PAINTING });
      await page.goto('./');
      await expectScene(page, 'home');
      await byTheSign(page);
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-stars', '0');

      const places: [string, () => Promise<Pt | null>][] = [
        ['its round sign', () => gameOnScreen(page, key)],
        ['the painted thing', () => onScreen(page, door.thing)],
      ];
      for (const [from, where] of places) {
        await test.step(`from ${from}`, async () => {
          await mapSettled(page);
          const at = await where();
          expect(at, `${from} is on screen`).not.toBeNull();
          await holdDesign(page, at!.x, at!.y);
          await expect(game).toHaveAttribute('data-game-card', key, { timeout: waitFor(30_000) });
          await answerGameCard(page, 'go');
          await expect(game).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(30_000) });
          await expect(game).toHaveAttribute('data-home-game', key);
          await expect(game).toHaveAttribute('data-scene', 'home'); // over the map, not in Cloud Meadow
          await playToEnd(page, kind, 200);
          // The reward is here on the map, and the second time it is no new star.
          await expect(game).toHaveAttribute('data-scene', 'home');
          await expect(game).toHaveAttribute('data-home-earned', new RegExp(`(^| )${key}( |$)`), { timeout: waitFor(20_000) });
          await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(20_000) });
          await expect(game).toHaveAttribute('data-home-game', 'none', { timeout: waitFor(20_000) });
        });
      }

      const now = await child(page);
      expect(now.done).toEqual([key]);
      expect(Object.keys(now.skills ?? {}).filter((k) => k !== key), 'a level kept under another name').toEqual([]);
      // Woken again, the child is by this game, not in the village.
      expect(now.homeAt).toBe(restNode(door.stand));

      // The star is counted at the Painting pin and at no other (ow-14). Cloud Meadow's room has neither the game nor its star.
      await openMap(page);
      await expect(game).toHaveAttribute('data-map-chips', 'painting=1');
      await tapMapPlace(page, 'calm');
      await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(40_000) });
      const [x, y] = (await game.getAttribute('data-card-go'))!.split(',').map(Number);
      await holdDesign(page, x!, y!);
      await expectScene(page, 'world:calm');
      await welcomed(page);
      expect(roomGames(await game.getAttribute('data-spots'))).toEqual(MEADOW);
      expect((await game.getAttribute('data-earned')) ?? '').toBe('');
      await expect(game).toHaveAttribute('data-stars', '1');
      expect(errors).toEqual([]);
    });
  }

  test('a star won in Cloud Meadow is on the sign in the orchard', async ({ page }) => {
    doorOf('coloring');
    await saved(page, { homeAt: PAINTING, done: ['calm/coloring'] });
    await page.goto('./');
    await expectScene(page, 'home');
    await byTheSign(page);
    await expect(page.locator('#game')).toHaveAttribute('data-home-earned', 'calm/coloring');
    await expect(page.locator('#game')).toHaveAttribute('data-stars', '1');
  });
});

/** The games in Cloud Meadow's first room, by id: the three that stay (ow-14), and all six for a child locked in. */
const MEADOW = ['jigsaw', 'mazes', 'memory'];
const SIX = ['coloring', 'dot-to-dot', 'free-draw', 'jigsaw', 'mazes', 'memory'];
/** The ids of the games in the room (`data-spots`: `id@kind@x,y`). */
const roomGames = (spots: string | null): string[] => (spots ?? '').split(' ').filter(Boolean).map((s) => s.split('@')[0]!).sort();

test.describe('the Painting pin (AC4)', () => {
  /** Raise the pin's card and press the picture of this game. */
  async function pick(page: Page, id: string): Promise<void> {
    const game = page.locator('#game');
    const pin = await mapSpot(page, 'painting');
    await holdDesign(page, pin.x, pin.y);
    await expect(game).toHaveAttribute('data-map-rooms', /^painting:/);
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    const tiles = ((await game.getAttribute('data-map-tiles')) ?? '').split(' ');
    expect([...tiles].sort()).toEqual(['coloring', 'dot-to-dot', 'free-draw']);
    const play = boxMiddle(placeCardLayout('right', 1, 3).tiles[tiles.indexOf(id)]!.play);
    await holdDesign(page, play.x, play.y);
  }

  for (const [i, { id, kind }] of DOORS.entries()) {
    const inRoom = i === 1; // one of the three from inside a room, where the map button is too
    test(`its card lists the three games, and ${id} goes to the orchard and opens over the map${inRoom ? ', from inside a room too' : ''}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const game = page.locator('#game');
      await page.goto('./');
      await expectScene(page, 'home');
      await openMap(page);
      if (inRoom) {
        await tapMapPlace(page, 'calm');
        await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(40_000) });
        const [x, y] = (await game.getAttribute('data-card-go'))!.split(',').map(Number);
        await holdDesign(page, x!, y!);
        await expectScene(page, 'world:calm');
        await welcomed(page);
        await openMap(page);
      }
      await pick(page, id);
      await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(20_000) });
      await expect(game).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(60_000) });
      await expect(game).toHaveAttribute('data-scene', 'home');
      await expect(game).toHaveAttribute('data-home-game', `calm/${id}`);
      const { col, row } = tileAt(doorOf(id).at);
      await expect(game).toHaveAttribute('data-world-tile', `c${col}r${row}`);
      expect(errors).toEqual([]);
    });
  }

  test('picked while another game is open over the map: the first closes and the new one opens, the press is not lost', async ({ page }) => {
    const game = page.locator('#game');
    await page.goto('./');
    await expectScene(page, 'home');
    await openMap(page);
    await pick(page, 'coloring');
    await expect(game).toHaveAttribute('data-activity', 'calm-coloring:play', { timeout: waitFor(60_000) });
    await openMap(page);
    await pick(page, 'dot-to-dot');
    await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-activity', `${DOORS.find((d) => d.id === 'dot-to-dot')!.kind}:play`, { timeout: waitFor(60_000) });
    await expect(game).toHaveAttribute('data-home-game', 'calm/dot-to-dot');
  });

  test('a child a grown-up locked to Cloud Meadow sees no change: its six games in its room, opened there, and no way out', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'world', worldId: 'calm' })));
    await page.goto('./');
    await expectScene(page, 'world:calm');
    await welcomed(page);
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-area-lock', 'world:calm');
    await expect(game).toHaveAttribute('data-way-home', 'none');
    await expect(game).toHaveAttribute('data-way-out', 'none');
    const spots = (await game.getAttribute('data-spots'))!;
    expect(roomGames(spots)).toEqual(SIX);
    // Each sign where it always stood for this child: none is moved to fill a gap that is not there.
    for (const [id, at] of Object.entries(CLOUD_MEADOW_SKY.spots)) expect(spots.split(' ').find((s) => s.startsWith(`${id}@`))?.split('@')[2], id).toBe(`${at.x},${at.y}`);
    const [x, y] = spots.split(' ').find((s) => s.startsWith('coloring@'))!.split('@')[2]!.split(',').map(Number);
    await holdDesign(page, x!, y!);
    await answerGameCard(page, 'go');
    await expect(game).toHaveAttribute('data-activity', 'calm-coloring:play', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-scene', 'world:calm');
    await expect(game).toHaveAttribute('data-area-lock', 'world:calm');
  });
});

/*
 * Drawing lives in the orchard only (ow-14; founder, 2027-01-01). The rule and its arithmetic are in
 * tests/unit/drawingInOrchard.test.ts; here the built game is asked what a child meets.
 */
test.describe('drawing lives in the orchard only (ow-14)', () => {
  const THREE = DOORS.map((d) => d.id as string).sort();
  const POND = ['breathing', 'rhythm', 'sound-match', 'xylophone'];
  const said = (id: string): string => {
    const [file, ...rest] = id.split('.');
    return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')]!.text;
  };
  const EVERY_STAR = said('worlds.calm.all');
  const A_STAR = said('worlds.calm.star');

  /** Into Cloud Meadow's first room by its pin, as a child goes. */
  async function intoMeadow(page: Page): Promise<void> {
    const game = page.locator('#game');
    await openMap(page);
    await tapMapPlace(page, 'calm');
    await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(40_000) });
    const [x, y] = (await game.getAttribute('data-card-go'))!.split(',').map(Number);
    await holdDesign(page, x!, y!);
    await expectScene(page, 'world:calm');
    await welcomed(page);
  }

  /** Where the sign of a game in the room is (`data-spots`). */
  async function roomSign(page: Page, id: string): Promise<Pt> {
    const spot = ((await page.locator('#game').getAttribute('data-spots')) ?? '').split(' ').find((s) => s.startsWith(`${id}@`));
    expect(spot, `the sign of ${id} in the room`).toBeDefined();
    const [x, y] = spot!.split('@')[2]!.split(',').map(Number);
    return { x: x!, y: y! };
  }

  /** The tiles on the open card of the big map. */
  const tiles = async (page: Page): Promise<string[]> => ((await page.locator('#game').getAttribute('data-map-tiles')) ?? '').split(' ').filter(Boolean);

  test('AC1, AC5: the room has mazes, memory and the jigsaw, spread on its painted things, and a press on each opens it', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    await page.goto('./');
    await expectScene(page, 'home');
    await intoMeadow(page);
    expect(roomGames(await game.getAttribute('data-spots'))).toEqual(MEADOW);
    // No sign, picture or word of the three is left behind in the room.
    expect((await game.getAttribute('data-game-labels')) ?? '').not.toMatch(/free-draw|coloring|dot-to-dot/);
    const places = spotsFor(CLOUD_MEADOW_SKY, MEADOW);
    for (const id of MEADOW) {
      const at = await roomSign(page, id);
      expect(at, `${id} stands on its painted thing`).toEqual({ x: places[id]!.x, y: places[id]!.y });
      await holdDesign(page, at.x, at.y);
      await expect(game, `a press on ${id}`).toHaveAttribute('data-game-card', `calm/${id}`, { timeout: waitFor(30_000) });
      await answerGameCard(page, 'stay');
    }
    // Where the jigsaw's sign stood, by the arch, and where the other two drawing signs hung: a press opens nothing.
    for (const id of ['jigsaw', 'free-draw', 'dot-to-dot']) {
      const old = CLOUD_MEADOW_SKY.spots[id]!;
      await holdDesign(page, old.x, old.y);
      await page.waitForTimeout(1200);
      await expect(game, `the old place of ${id}`).toHaveAttribute('data-game-card', 'none');
      expect((await game.getAttribute('data-activity')) ?? 'none').toBe('none'); // unset until a first game opens
    }
    expect(errors).toEqual([]);
  });

  test('AC2: the big map lists each game once: Cloud Meadow its three and Music Pond\'s four, Painting the three', async ({ page }) => {
    const game = page.locator('#game');
    await page.goto('./');
    await expectScene(page, 'home');
    await openMap(page);
    const listed: string[] = [];
    const calm = await mapSpot(page, 'calm');
    await holdDesign(page, calm.x, calm.y);
    await expect(game).toHaveAttribute('data-map-rooms', 'calm:main');
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    expect([...(await tiles(page))].sort()).toEqual(MEADOW);
    listed.push(...(await tiles(page)));
    // Its other room, by its tab.
    const tab = boxMiddle(placeCardLayout('right', 2, MEADOW.length).rooms[1]!);
    await holdDesign(page, tab.x, tab.y);
    await expect(game).toHaveAttribute('data-map-rooms', 'calm:music-pond', { timeout: waitFor(10_000) });
    expect([...(await tiles(page))].sort()).toEqual(POND);
    listed.push(...(await tiles(page)));
    // The map again, and Painting's card.
    await page.goto('./');
    await expectScene(page, 'home');
    await openMap(page);
    const pin = await mapSpot(page, 'painting');
    await holdDesign(page, pin.x, pin.y);
    await expect(game).toHaveAttribute('data-map-rooms', /^painting:/);
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    expect([...(await tiles(page))].sort()).toEqual(THREE);
    listed.push(...(await tiles(page)));
    expect(listed.filter((id, i) => listed.indexOf(id) !== i), 'games on two cards').toEqual([]);
    expect(listed).toHaveLength(10);
  });

  for (const from of ['the map', 'a room', 'the big map open', 'the book open'] as const) {
    test(`AC2: the grown-ups' Jump list, from ${from}: Free Draw opens in the orchard, over the map, not in a room`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const game = page.locator('#game');
      await page.goto('./');
      await expectScene(page, 'home');
      if (from === 'a room') await intoMeadow(page);
      if (from === 'the big map open') await openMap(page);
      if (from === 'the book open') {
        await tapSpot(page, SPOTS.book);
        await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(20_000) });
      }
      await tapSpot(page, SPOTS.grownUp);
      await passGate(page);
      await page.locator('#parent [data-tab="jump"]').click();
      await page.locator('#parent details.p-jump-world[data-place="calm"] summary .p-jump-count').click();
      await page.locator('#parent .p-jump-act[data-place="calm"][data-activity="free-draw"]').click();
      await expect(game).toHaveAttribute('data-parent', 'closed');
      await expect(game).toHaveAttribute('data-activity', 'free-draw:play', { timeout: waitFor(90_000) });
      await expect(game).toHaveAttribute('data-scene', 'home');
      await expect(game).toHaveAttribute('data-home-game', 'calm/free-draw');
      const { col, row } = tileAt(doorOf('free-draw').at);
      await expect(game).toHaveAttribute('data-world-tile', `c${col}r${row}`);
      expect(errors).toEqual([]);
    });
  }

  test('a jump to the room the child is in, with the big map open over a game there: the game goes on, nothing is left asleep', async ({ page }) => {
    await page.addInitScript(() => ((window as unknown as Record<string, unknown>).__klaTapSweep = true));
    const game = page.locator('#game');
    await page.goto('./');
    await expectScene(page, 'home');
    await intoMeadow(page);
    const at = await roomSign(page, 'mazes');
    await holdDesign(page, at.x, at.y);
    await answerGameCard(page, 'go');
    await expect(game).toHaveAttribute('data-activity', 'calm-maze:play', { timeout: waitFor(30_000) });
    await openMap(page);
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="jump"]').click();
    await page.locator('#parent .p-jump-place[data-place="calm"]').click();
    await expect(game).toHaveAttribute('data-parent', 'closed');
    const awake = (key: string) => page.evaluate((k) => (window as unknown as { __klaGame: { scene: { isActive(key: string): boolean } } }).__klaGame.scene.isActive(k), key);
    await expect.poll(() => awake('activity'), { timeout: waitFor(15_000) }).toBe(true);
    expect(await awake('world'), 'the room waits under the game').toBe(false);
  });

  test('AC4: a child with stars from before keeps every one: three at Painting, the rest at Cloud Meadow, each shown where its game is', async ({ page }) => {
    const done = [...SIX, 'xylophone'].map((id) => `calm/${id}`);
    await saved(page, { done });
    const game = page.locator('#game');
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-stars', String(done.length));
    await openMap(page);
    const chips = ((await game.getAttribute('data-map-chips')) ?? '').split(' ');
    expect(chips).toContain('painting=3');
    expect(chips).toContain('calm=4');
    expect(chips.map((c) => Number(c.split('=')[1])).reduce((a, b) => a + b, 0), 'stars on the pins').toBe(done.length);
    // In the orchard the three signs wear their stars.
    await tapMapPlace(page, 'painting');
    await expect(game).toHaveAttribute('data-map', '0');
    await byTheSign(page);
    expect(((await game.getAttribute('data-home-earned')) ?? '').split(' ').filter((k) => k.startsWith('calm/')).sort()).toEqual(THREE.map((id) => `calm/${id}`));
    // In the room the three that stay wear theirs, and the count in the corner is the same everywhere.
    await intoMeadow(page);
    await expect.poll(async () => ((await game.getAttribute('data-earned')) ?? '').split(' ').filter(Boolean).sort(), { timeout: waitFor(20_000) }).toEqual(MEADOW);
    await expect(game).toHaveAttribute('data-stars', String(done.length));
    expect((await child(page)).done.sort()).toEqual([...done].sort());
  });

  test('AC4: with the last game of Cloud Meadow done the guide says so, though nothing was drawn in the orchard', async ({ page }) => {
    test.setTimeout(waitFor(360_000));
    await recordSpeech(page);
    await saved(page, { done: ['memory', 'jigsaw', ...POND].map((id) => `calm/${id}`) });
    const game = page.locator('#game');
    await page.goto('./');
    await expectScene(page, 'home');
    await intoMeadow(page);
    const at = await roomSign(page, 'mazes');
    await holdDesign(page, at.x, at.y);
    await answerGameCard(page, 'go');
    await expect(game).toHaveAttribute('data-activity', 'calm-maze:play', { timeout: waitFor(30_000) });
    await playToEnd(page, 'calm-maze', 200);
    await expect(game).toHaveAttribute('data-stars', '7', { timeout: waitFor(20_000) });
    await expect.poll(() => spoken(page), { timeout: waitFor(30_000) }).toContain(EVERY_STAR);
  });

  for (const lock of [{ kind: 'world', worldId: 'calm' }, { kind: 'activity', worldId: 'calm', activityId: 'dot-to-dot' }]) {
    test(`AC4: a drawing game finished after the ${lock.kind} lock was taken off gives its star, and is not "every star in Cloud Meadow"`, async ({ page }) => {
      test.setTimeout(waitFor(360_000));
      await recordSpeech(page);
      await page.addInitScript((json) => {
        if (!sessionStorage.getItem('locked')) localStorage.setItem('kla.areaLock.v1', json);
        sessionStorage.setItem('locked', '1');
        (window as unknown as Record<string, unknown>).__klaTapSweep = true;
      }, JSON.stringify(lock));
      await saved(page, { done: [...MEADOW, ...POND].map((id) => `calm/${id}`) });
      const game = page.locator('#game');
      await page.goto('./');
      await expectScene(page, 'world:calm');
      if (lock.kind === 'world') {
        await welcomed(page);
        const at = await roomSign(page, 'dot-to-dot');
        await holdDesign(page, at.x, at.y);
        await answerGameCard(page, 'go');
      }
      await expect(game).toHaveAttribute('data-activity', 'dot-to-dot:play', { timeout: waitFor(40_000) });
      await tapSpot(page, SPOTS.grownUp);
      await passGate(page);
      await page.locator('#parent [data-tab="lock"]').click();
      await page.locator('#parent [data-lock-clear="1"]').click();
      await page.locator('#parent .p-close').click();
      await expect(game).toHaveAttribute('data-area-lock', 'none');
      await expect(game).toHaveAttribute('data-activity-close', 'shown', { timeout: waitFor(15_000) });
      await expect(game).toHaveAttribute('data-activity', 'dot-to-dot:play');
      // The room that was redrawn under the game waits there: it hears no taps.
      await expect.poll(() => page.evaluate(() => (window as unknown as { __klaGame: { scene: { isPaused(key: string): boolean } } }).__klaGame.scene.isPaused('world')), { timeout: waitFor(20_000) }).toBe(true);
      await playToEnd(page, 'dot-to-dot', 200);
      await expect(game).toHaveAttribute('data-stars', '8', { timeout: waitFor(20_000) });
      await expect.poll(() => spoken(page), { timeout: waitFor(30_000) }).toContain(A_STAR);
      expect(await spoken(page)).not.toContain(EVERY_STAR);
      // And the room is awake: a press on a sign is answered.
      const maze = await roomSign(page, 'mazes');
      await holdDesign(page, maze.x, maze.y);
      await expect(game).toHaveAttribute('data-game-card', 'calm/mazes', { timeout: waitFor(30_000) });
    });
  }

  test('AC4: the last drawing game in the orchard gives its star and its own words, not "every star in Cloud Meadow"', async ({ page }) => {
    test.setTimeout(waitFor(360_000));
    await recordSpeech(page);
    await saved(page, { homeAt: PAINTING, done: [...SIX.filter((id) => id !== 'dot-to-dot'), ...POND].map((id) => `calm/${id}`) });
    const game = page.locator('#game');
    await page.goto('./');
    await expectScene(page, 'home');
    await byTheSign(page);
    const at = await gameOnScreen(page, 'calm/dot-to-dot');
    expect(at, 'the dot-to-dot sign is on screen').not.toBeNull();
    await holdDesign(page, at!.x, at!.y);
    await expect(game).toHaveAttribute('data-game-card', 'calm/dot-to-dot', { timeout: waitFor(30_000) });
    await answerGameCard(page, 'go');
    await expect(game).toHaveAttribute('data-activity', 'dot-to-dot:play', { timeout: waitFor(30_000) });
    await playToEnd(page, 'dot-to-dot', 200);
    await expect(game).toHaveAttribute('data-stars', '10', { timeout: waitFor(20_000) });
    await expect.poll(() => spoken(page), { timeout: waitFor(30_000) }).toContain(A_STAR);
    expect(await spoken(page)).not.toContain(EVERY_STAR);
  });
});

/*
 * Things that answer a touch (AC8). The new ones are the first spin and the first swing in the west; the same two
 * answers are used by the ice pond and the porch lanterns in the village, and they follow the same rule.
 * `data-thing-moved` says how far the thing was really drawn from its rest: "<thing>/<part>:<degrees>deg,<px>px,<n>lines"
 * (lines: the sparkles of a spin). Phaser counts an angle from -180 to 180, so a whole turn reads as up to 180.
 */
const inWest = (t: WorldThing): boolean => tileAt(t.area).col === -2;
const THINGS: [string, 'spin' | 'swing', (t: WorldThing) => boolean][] = [
  ['the frozen lake', 'spin', inWest],
  ['the lantern on the deck', 'swing', inWest],
  ['the ice pond in the village', 'spin', (t) => t.id === 'ice-pond'],
  ['the porch lanterns in the village', 'swing', (t) => t.id === 'porch-lanterns'],
];

/** Touch the thing and read how far it went. */
async function touched(page: Page, thing: WorldThing): Promise<{ angle: number; lines: number }> {
  const game = page.locator('#game');
  await page.goto('./');
  await expectScene(page, 'home');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[thing.node]), waitFor(40_000));
  await mapSettled(page);
  const part = thing.parts[0]!;
  const at = await onScreen(page, part.at);
  await tapDesign(page, at.x, at.y);
  await expect(game).toHaveAttribute('data-things-tapped', new RegExp(`^${thing.id}/`), { timeout: waitFor(10_000) });
  await expect(game, 'it says how far it went').toHaveAttribute('data-thing-moved', new RegExp(`^${thing.id}/`), { timeout: waitFor(30_000) });
  const [angle, , lines] = (await game.getAttribute('data-thing-moved'))!.split(':')[1]!.split(',').map((v) => Number.parseFloat(v));
  await expect(game).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(20_000) });
  return { angle: angle!, lines: lines! };
}

for (const [name, tap, which] of THINGS) {
  const find = (): WorldThing => {
    const thing = WORLD_THINGS.find((t) => t.tap === tap && which(t));
    expect(thing, `${name}: a thing that answers with "${tap}"`).toBeDefined();
    return thing!;
  };
  const still = ({ angle, lines }: { angle: number; lines: number }): void => {
    if (tap === 'spin') {
      expect(angle, 'degrees: he does not turn').toBe(0);
      expect(lines, 'sparkles: a few, so the touch is still answered').toBeGreaterThan(0);
      expect(lines, 'sparkles: a few').toBeLessThanOrEqual(6);
    } else {
      expect(angle, 'degrees: it stirs').toBeGreaterThan(0);
      expect(angle, 'degrees: it only stirs').toBeLessThanOrEqual(3);
    }
  };

  test.describe(`${name} answers a touch (AC8)`, () => {
    test('with motion on: in full', async ({ page }) => {
      const thing = find();
      await saved(page, { homeAt: thing.node });
      expect((await touched(page, thing)).angle, 'degrees').toBeGreaterThan(tap === 'spin' ? 90 : 6);
    });

    test('in Calm: a still version', async ({ page }) => {
      const thing = find();
      await saved(page, { homeAt: thing.node, calm: true });
      still(await touched(page, thing));
    });

    test.describe('on a device that asks for less motion', () => {
      test.use({ reducedMotion: 'reduce' });
      test('a still version', async ({ page }) => {
        const thing = find();
        await saved(page, { homeAt: thing.node });
        still(await touched(page, thing));
      });
    });
  });
}
