import { BOOK, boxMiddle, placeCardLayout } from '../../src/core/layout';
import { signKey } from '../../src/core/lantern/assets';
import { BEACH_HUTS } from '../../src/core/lantern/beachHuts';
import { findSpot, HOME_DOORS, restNode, toScreen, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { insideOutline } from '../../src/core/lantern/paintedGround';
import { tileAt, tileId } from '../../src/core/lantern/worldMap';
import { LIGHTHOUSE, SEWING_BARN, type WorldThing } from '../../src/core/lantern/worldThings';
import { answerGameCard, expectScene, holdDesign, mapSpot, openMap, passGate, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot, welcomed } from './helpers';
import { answerCard, expectGuideAtOrBeside, gameOnScreen, mapSettled, signOnScreen } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The coast opens (ow-18): what needs a browser. Word Beach has a sign with no room behind it and six word games that
 * stood in Picture Pond, each by a hut (one by the deck chair); the lighthouse and the barn are knocked on from afar.
 * The rules about the land, the sign and the doors are in tests/unit/openEast.test.ts.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const SIX = Object.keys(BEACH_HUTS) as (keyof typeof BEACH_HUTS)[];
const HUTS = 'huts' as TrailNode;
const SIGN = findSpot('huts')!;
const GREETING = 'Word Beach! Every little hut has a word game. Tap one!';
const game = (page: Page) => page.locator('#game');
const doorOf = (id: string) => HOME_DOORS.find((d) => d.placeId === 'letters' && d.activityId === id)!;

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
async function wakeAt(page: Page, node: TrailNode, own: { done?: string[] } = {}): Promise<void> {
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

/** The picture map's first two stops; the islands are the third (open-islands.spec.ts). */
const WEST = 'c-2r-1';
const EAST = 'c0r-1';
/** The stop of the islands (ow-22). Word Beach lies on both this and the coast's. */
const ISLES = 'c3r-1';
/** Press the picture map's arrow towards that stop and wait until the land rests on it. */
const otherSide = (page: Page, stop: string): Promise<void> => press(page, stop === EAST ? 'right' : 'left', stop);
async function press(page: Page, side: 'left' | 'right', stop: string): Promise<void> {
  const [x, y] = new RegExp(`${side}[*@]*:(\\d+),(\\d+)`).exec((await game(page).getAttribute('data-map-arrows'))!)!.slice(1).map(Number);
  await holdDesign(page, x!, y!);
  await expect(game(page)).toHaveAttribute('data-map-stop', stop);
  await expect(game(page)).toHaveAttribute('data-map-slide', 'still', { timeout: waitFor(5_000) });
  await page.waitForTimeout(450); // a tap right after the land has come to rest is left unanswered
}

const quiet = (lines: string[]): void => expect(lines.filter((l) => /\bsoon\b|go in/i.test(l))).toEqual([]);

test('a double tap on a round sign leaves its card open; a tap beside it after a pause puts it away (ow-20)', async ({ page }) => {
  await wakeAt(page, HUTS);
  const at = await gameOnScreen(page, 'letters/rhyme-time');
  await holdDesign(page, at!.x, at!.y);
  await answerGameCard(page, 'stay'); // he stands at the sign now: the next tap opens the card at once
  await mapSettled(page);
  const here = (await gameOnScreen(page, 'letters/rhyme-time'))!;
  // Both taps are made in the page: from here the second could come seconds later on a slow computer.
  const second = await page.evaluate(async ({ x, y }) => {
    const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
    const el = document.querySelector<HTMLElement>('#game')!;
    const canvas = el.querySelector('canvas')!;
    const box = canvas.getBoundingClientRect();
    const at = { clientX: box.left + (x / 1180) * box.width, clientY: box.top + (y / 820) * box.height, button: 0, bubbles: true, cancelable: true };
    const tap = async (): Promise<void> => {
      canvas.dispatchEvent(new MouseEvent('mousedown', { ...at, buttons: 1 }));
      await wait(50);
      canvas.dispatchEvent(new MouseEvent('mouseup', { ...at, buttons: 0 }));
    };
    const card = (): string => el.dataset.gameCard ?? 'none';
    await tap();
    while (card() === 'none') await wait(10);
    await wait(100);
    await tap();
    await wait(500);
    return card();
  }, here);
  expect(second, 'the card stays').toBe('letters/rhyme-time');
  await page.waitForTimeout(600);
  await holdDesign(page, here.x, here.y, 60);
  await expect(game(page), 'a later tap beside it means not now').toHaveAttribute('data-game-card', 'none');
});

test.describe('the sign of Word Beach (AC5, AC7)', () => {
  test('a press on it: the guide walks there and greets, and nothing asks "go in?" or says "soon"', async ({ page }) => {
    await recordSpeech(page);
    await wakeAt(page, HUTS);
    // Off to a game's stand first, so there is a walk back to the sign.
    const away = await gameOnScreen(page, 'letters/rhyme-time');
    expect(away, 'the sign of the green hut is on screen').not.toBeNull();
    await holdDesign(page, away!.x, away!.y);
    await answerGameCard(page, 'stay');
    await mapSettled(page);
    const before = (await spoken(page)).length;
    const sign = await signOnScreen(page, 'huts');
    expect(sign, 'the sign of Word Beach is on screen').not.toBeNull();
    await holdDesign(page, sign!.x, sign!.y);
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(40_000) }).toContain(GREETING);
    await standsAt(page, HUTS);
    await expect(game(page)).toHaveAttribute('data-card', 'none');
    await expect(game(page)).toHaveAttribute('data-game-card', 'none');
    quiet((await spoken(page)).slice(before));
  });

  test('from the village the huts are one tap of the arrow away, and their pin takes the child there', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'home');
    await openMap(page);
    await expect(game(page)).toHaveAttribute('data-map-stop', WEST);
    expect(await game(page).getAttribute('data-map-pins-shown')).not.toContain('huts');
    await otherSide(page, EAST);
    expect(await game(page).getAttribute('data-map-pins-shown')).toContain('huts');
    await tapMapPlace(page, 'huts');
    await expect(game(page)).toHaveAttribute('data-map', '0');
    await standsAt(page, HUTS);
    await expect.poll(() => spoken(page), { timeout: waitFor(20_000) }).toContain(GREETING);
    await expect(game(page)).toHaveAttribute('data-card', 'none');
    quiet(await spoken(page));
    // And the map opened from here shows the stop with the child nearest its middle: the beach with the islands beside it.
    await openMap(page);
    await expect(game(page)).toHaveAttribute('data-map-stop', ISLES);
    expect(await game(page).getAttribute('data-map-pins-shown')).toContain('huts');
  });
});

test.describe('the six games (AC2, AC3)', () => {
  for (const id of SIX) {
    const key = `letters/${id}`;
    test(`${id} opens over the map from its round sign and from its hut, and its star is counted once`, async ({ page }) => {
      test.setTimeout(waitFor(360_000));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const door = doorOf(id);
      await wakeAt(page, restNode(door.stand));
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
      const hut = { x: door.thing!.x, y: door.thing!.y };
      expect(insideOutline(hut, BEACH_HUTS[id]), 'the middle of the hut is on it').toBe(true);
      await open(await onScreen(page, hut));

      const now = await child(page);
      expect(now.done).toEqual([key]);
      expect(Object.keys(now.skills ?? {}).filter((k) => k !== key), 'a level kept under another name').toEqual([]);
      expect(now.homeAt).toBe(restNode(door.stand));
      expect(errors).toEqual([]);
    });
  }

  test('stars won in Picture Pond are on the signs at the beach and counted there; the pin of Words counts the Word Tree alone', async ({ page }) => {
    const done = [...SIX.map((id) => `letters/${id}`)];
    await wakeAt(page, HUTS, { done });
    await expect(game(page)).toHaveAttribute('data-stars', '6');
    expect((await game(page).getAttribute('data-home-earned'))!.split(' ').filter((k) => k.startsWith('letters/')).sort()).toEqual(done.sort());
    await openMap(page);
    await expect(game(page)).toHaveAttribute('data-map-chips', 'huts=6');
    await expect(game(page)).toHaveAttribute('data-map-stop', ISLES);
    await press(page, 'left', EAST);
    await press(page, 'left', WEST);
    await tapSpot(page, await mapSpot(page, 'words'));
    await expect(game(page)).toHaveAttribute('data-map-rooms', /^words:/);
    expect(await game(page).getAttribute('data-map-rooms')).not.toContain('picture-pond');
  });

  test('a child a grown-up locked to Picture Pond has its six games there, and comes out to the beach when the lock ends', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('locked')) localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'world', worldId: 'letters', zoneId: 'picture-pond' }));
      sessionStorage.setItem('locked', '1');
    });
    await page.goto('./');
    await expectScene(page, 'world:letters:picture-pond');
    await welcomed(page);
    const rooms = (await game(page).getAttribute('data-spots'))!.split(' ').map((s) => s.split('@')[0]!).sort();
    expect(rooms).toEqual([...SIX].sort());
    await expect(game(page)).toHaveAttribute('data-way-home', 'none');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent [data-lock-clear="1"]').click();
    if (await page.locator('#parent .p-close').isVisible()) await page.locator('#parent .p-close').click();
    await expect(game(page)).toHaveAttribute('data-area-lock', 'none');
    await expectScene(page, 'home');
    await standsAt(page, HUTS);
  });

  test('a game that was open when the lock ended goes on at the beach', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('locked')) localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'activity', worldId: 'letters', activityId: 'rhyme-time' }));
      sessionStorage.setItem('locked', '1');
    });
    await page.goto('./');
    await expect(game(page)).toHaveAttribute('data-activity', 'rhyme-time:play', { timeout: waitFor(40_000) });
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="lock"]').click();
    await page.locator('#parent [data-lock-clear="1"]').click();
    if (await page.locator('#parent .p-close').isVisible()) await page.locator('#parent .p-close').click();
    await expect(game(page)).toHaveAttribute('data-area-lock', 'none');
    await expect(game(page)).toHaveAttribute('data-home-game', 'letters/rhyme-time', { timeout: waitFor(40_000) });
    await expect(game(page)).toHaveAttribute('data-activity', 'rhyme-time:play');
    await expect(game(page)).toHaveAttribute('data-scene', 'home');
  });
});

test.describe('every other way to a game leads to the beach (AC4)', () => {
  for (const from of ['the map', 'a room'] as const) {
    test(`the grown-ups' Jump list, from ${from}`, async ({ page }) => {
      await page.goto('./');
      await expectScene(page, 'home');
      if (from === 'a room') {
        await openMap(page);
        await tapMapPlace(page, 'words');
        await expect(game(page)).toHaveAttribute('data-card', 'words', { timeout: waitFor(40_000) });
        await answerCard(page, 'go');
        await expectScene(page, 'world:letters:word-tree');
        await welcomed(page);
      }
      await tapSpot(page, SPOTS.grownUp);
      await passGate(page);
      await page.locator('#parent [data-tab="jump"]').click();
      await page.locator('#parent details.p-jump-world[data-place="letters"] summary .p-jump-count').click();
      await page.locator('#parent .p-jump-act[data-place="letters"][data-activity="blend-it"]').click();
      await expect(game(page)).toHaveAttribute('data-parent', 'closed');
      await expect(game(page)).toHaveAttribute('data-activity', 'blend-it:play', { timeout: waitFor(90_000) });
      await expect(game(page)).toHaveAttribute('data-scene', 'home');
      await expect(game(page)).toHaveAttribute('data-home-game', 'letters/blend-it');
      await expect(game(page)).toHaveAttribute('data-world-tile', /^c3r/);
    });
  }

  test('the card of Word Beach on the picture map lists the six games, and its play button opens one over the map', async ({ page }) => {
    await wakeAt(page, HUTS);
    await openMap(page);
    const pin = await mapSpot(page, 'huts');
    await holdDesign(page, pin.x, pin.y);
    await expect(game(page)).toHaveAttribute('data-map-rooms', /^huts:/);
    await expect(game(page)).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    const tiles = (await game(page).getAttribute('data-map-tiles'))!.split(' ');
    expect([...tiles].sort()).toEqual([...SIX].sort());
    const play = boxMiddle(placeCardLayout('right', 1, 6).tiles[tiles.indexOf('picture-word')]!.play);
    await holdDesign(page, play.x, play.y);
    await expect(game(page)).toHaveAttribute('data-home-game', 'letters/picture-word', { timeout: waitFor(40_000) });
    await expect(game(page)).toHaveAttribute('data-scene', 'home');
  });
});

test.describe('without the offline copy, which would bring every picture at once', () => {
  test.use({ serviceWorkers: 'block' });

  test('while the picture of the beach is still on its way, its card shows plain warm ground, not a room (ow-20)', async ({ page }) => {
    const beach = tileAt(SIGN.sign);
    await page.route(`**/tiles/${tileId(beach.col, beach.row)}.*`, (r) => r.abort());
    await saved(page, {});
    await page.goto('./');
    await expectScene(page, 'home');
    await mapSettled(page);
    await openMap(page);
    if ((await game(page).getAttribute('data-map-stop')) !== EAST) await otherSide(page, EAST);
    const pin = await mapSpot(page, 'huts');
    await holdDesign(page, pin.x, pin.y);
    await expect(game(page)).toHaveAttribute('data-map-rooms', /^huts:/);
    await expect(game(page)).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    const { panel } = placeCardLayout('right', 1, 6);
    const at = [0.08, 0.92].flatMap((u) => [0.45, 0.6, 0.9].map((v) => ({ x: panel.left + u * (panel.right - panel.left), y: panel.top + v * (panel.bottom - panel.top) })));
    const colors = await page.evaluate(
      (points) =>
        new Promise<string[]>((done) =>
          requestAnimationFrame(() => {
            const src = document.querySelector<HTMLCanvasElement>('#game canvas')!;
            const small = document.createElement('canvas');
            small.width = small.height = 1;
            const ctx = small.getContext('2d', { willReadFrequently: true })!;
            done(points.map((p) => (ctx.drawImage(src, (p.x * src.width) / 1180, (p.y * src.height) / 820, 1, 1, 0, 0, 1, 1), [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(','))));
          }),
        ),
      at,
    );
    expect(colors).toEqual(at.map(() => '230,207,159'));
  });
});

test('the sticker book and today\'s path show the beach sign when the next Letters game is there, and the path opens it (AC4)', async ({ page }) => {
  await page.addInitScript(() => void ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
  await page.goto('./');
  await expectScene(page, 'home');
  // Every game of Letters that is not on the beach is done.
  await page.evaluate((six) => {
    const all = (window as unknown as { __klaGames(): { worldId: string; activityId: string }[] }).__klaGames();
    const done = [...all.filter((g) => g.worldId === 'letters' && !six.includes(g.activityId)).map((g) => `letters/${g.activityId}`), 'shore/rhyme-basket', 'woods/letter-leaves', 'woods/first-sound-hunt'];
    localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done }] }));
  }, SIX as string[]);
  await page.goto('./');
  await expectScene(page, 'home');
  await welcomed(page);

  await tapSpot(page, SPOTS.book);
  await expect(game(page)).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
  await tapDesign(page, BOOK.mineTab.x, BOOK.mineTab.y);
  await expect(game(page)).toHaveAttribute('data-book-place', 'letters', { timeout: waitFor(5_000) });
  const pictures = await page.evaluate(() => {
    type Thing = { texture?: { key: string }; list?: Thing[] };
    const keys: string[] = [];
    const walk = (list: Thing[]): void => list.forEach((o) => (o.texture && keys.push(o.texture.key), o.list && walk(o.list)));
    walk((window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Thing[] } } } } }).__klaGame.scene.getScene('book').children.list);
    return keys;
  });
  expect(pictures).toContain(signKey('huts'));
  await tapSpot(page, SPOTS.book); // the same button puts it away
  await expect(game(page)).toHaveAttribute('data-book', 'closed', { timeout: waitFor(10_000) });

  // Today's plan is made when the path is first opened; put a beach game in the place of its Letters stop.
  await tapSpot(page, SPOTS.pathLantern);
  await expect(game(page)).toHaveAttribute('data-trail', 'open');
  const id = 'rhyme-time';
  await page.evaluate((key) => {
    const all = JSON.parse(localStorage.getItem('kla.adaptive.v1')!);
    const plan = Object.values(all as Record<string, { path?: { keys: string[] } }>).find((c) => c.path)!.path!;
    plan.keys = plan.keys.map((k) => (k.startsWith('letters/') ? key : k));
    localStorage.setItem('kla.adaptive.v1', JSON.stringify(all));
  }, `letters/${id}`);
  await page.goto('./');
  await expectScene(page, 'home');
  await tapSpot(page, SPOTS.pathLantern);
  await expect(game(page)).toHaveAttribute('data-trail', 'open');
  const stop = page.locator(`[data-trail-stop="letters/${id}"]`);
  await expect(stop.locator('.lt-stop-sign')).toHaveAttribute('src', /signs\/huts\.webp$/);
  await page.waitForTimeout(700); // a tap right after the sheet has come is taken for a stray one
  await stop.click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(game(page)).toHaveAttribute('data-activity', `${id}:play`, { timeout: waitFor(60_000) });
});

test('the critter that hid in Picture Pond is found on the beach (AC4)', async ({ page }) => {
  const CRITTER = 'critter-letters-picture-pond';
  await wakeAt(page, 's55p6' as TrailNode);
  const entry = (await game(page).getAttribute('data-home-critter'))!.split(' ').find((e) => e.startsWith(`${CRITTER}:`))!;
  const [x, y] = entry.split(':')[1]!.split(',').map(Number);
  await holdDesign(page, x! - Number(await game(page).getAttribute('data-cam-x')), y! - Number(await game(page).getAttribute('data-cam-y')));
  await expect(game(page)).not.toHaveAttribute('data-home-critter', new RegExp(`${CRITTER}:`), { timeout: waitFor(30_000) });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].finds)).toContain(CRITTER);
});

test.describe('a knock from afar (AC6)', () => {
  for (const [name, thing] of [['the lighthouse', LIGHTHOUSE], ['the sewing barn', SEWING_BARN]] as [string, WorldThing][]) {
    test(`${name}: a window lights up, the guide looks and does not walk, and the map goes on`, async ({ page }) => {
      await wakeAt(page, thing.node);
      const part = thing.parts[0]!;
      const at = await onScreen(page, part.at);
      expect(at.y, 'the window is under the top bar').toBeGreaterThan(118);
      const stood = await game(page).getAttribute('data-guide-at');
      await tapDesign(page, at.x, at.y);
      await expect(game(page)).toHaveAttribute('data-things-tapped', new RegExp(`^${thing.id}/`), { timeout: waitFor(10_000) });
      await expect(game(page)).toHaveAttribute('data-thing-moved', new RegExp(`^${thing.id}/[^:]+:0.0deg,0.0px,2lines`), { timeout: waitFor(30_000) });
      expect(await game(page).getAttribute('data-guide-at')).toBe(stood);
      await expect(game(page)).toHaveAttribute('data-things-moving', 'none');
      // A tap on the path still sends him there.
      const here = TRAIL_NODES[thing.node];
      const far = (id: TrailNode): number => Math.hypot(TRAIL_NODES[id].x - here.x, TRAIL_NODES[id].y - here.y);
      const next = (Object.keys(TRAIL_NODES) as TrailNode[]).filter((id) => far(id) > 90).sort((a, b) => far(a) - far(b))[0]!;
      const ground = await onScreen(page, TRAIL_NODES[next]);
      await tapDesign(page, ground.x, ground.y);
      await expect(game(page)).not.toHaveAttribute('data-guide-at', stood!, { timeout: waitFor(15_000) });
    });
  }
});

test('offline the guide wakes on the beach and a hut game plays (AC10)', async ({ page, context }) => {
  await wakeAt(page, HUTS);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto('./');
  await expectScene(page, 'home');
  await standsAt(page, HUTS);
  await expect(game(page)).toHaveAttribute('data-world-tile', 'c3r1');
  const at = await gameOnScreen(page, 'letters/first-sound');
  expect(at, 'a hut game is on screen').not.toBeNull();
  await holdDesign(page, at!.x, at!.y);
  await answerGameCard(page, 'go');
  await expect(game(page)).toHaveAttribute('data-activity', 'first-sound:play', { timeout: waitFor(40_000) });
  await playToEnd(page, 'first-sound', 200);
  await expect(game(page)).toHaveAttribute('data-stars', '1', { timeout: waitFor(20_000) });
  await context.setOffline(false);
});
