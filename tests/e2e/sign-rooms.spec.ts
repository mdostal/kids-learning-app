import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, passGate, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot, walkToZone, welcomed, type SignId } from './helpers';
import { answerCard, expectGuideAtOrBeside, mapSettled, tapSign } from './lantern-helpers';
import { HOME_SPOTS, spotFor, spotNode, toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { guideTouchBox, paintedPlace } from '../../src/core/lantern/places';
import { covers } from '../../src/core/walk';
import { tileAt } from '../../src/core/lantern/worldMap';
import { ROOM_DOORS } from '../unit/roomDoors';

/*
 * A sign names its rooms (epic open-world, story ow-02). The book house has its own sign for the Reading Cabin
 * and the red letter box has one for Paper Porch and Loop Lane, so an archway whose next room has another sign
 * leads outside, to the sign of the room the child is leaving. A child a grown-up locked to a place never goes
 * outside, so every archway leads on to the next room for them.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const spotOf = (id: SignId) => HOME_SPOTS.find((s) => s.id === id)!;
const child = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0]);

/** Go in at a sign from the picture map, and wait for the room it opens. */
async function goIn(page: Page, id: SignId, room: string): Promise<void> {
  const game = page.locator('#game');
  await openMap(page);
  await tapMapPlace(page, id);
  await expect(game).toHaveAttribute('data-card', id, { timeout: waitFor(40_000) });
  await answerCard(page, 'go');
  await inRoom(page, room);
}

async function inRoom(page: Page, room: string): Promise<void> {
  // The scene first: the room's own marker still says the last room visited while the map is up.
  await expect(page.locator('#game')).toHaveAttribute('data-scene', /^world:/, { timeout: waitFor(30_000) });
  await expect(page.locator('#game')).toHaveAttribute('data-place', room, { timeout: waitFor(30_000) });
  await welcomed(page);
}

/** Outside again, with the guide by this sign (and the sign's junction saved as where this child is). */
async function outsideAt(page: Page, id: SignId): Promise<void> {
  await expect(page.locator('#game')).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });
  await expect.poll(async () => (await child(page)).homeAt, { timeout: waitFor(10_000) }).toBe(spotNode(spotOf(id)));
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[spotNode(spotOf(id))!]));
}

test('the book house opens the Reading Cabin, and both its ways out lead back to its own sign', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expectScene(page, 'home');
  const game = page.locator('#game');
  const cabin = paintedPlace('letters', 'main')!;

  await goIn(page, 'sounds', 'reading-cabin');
  // The archway is a way out here, never an arch to the next room.
  await expect(game).toHaveAttribute('data-zone-next', 'none');
  await expect(game).toHaveAttribute('data-way-out', /^\d+,\d+$/);
  await tapDesign(page, cabin.wayOn!.x, cabin.wayOn!.y);
  await outsideAt(page, 'sounds');

  // In again by tapping the sign itself, and out by the door.
  await tapSign(page, 'sounds');
  await answerCard(page, 'go');
  await inRoom(page, 'reading-cabin');
  await tapDesign(page, cabin.wayBack.x, cabin.wayBack.y);
  await outsideAt(page, 'sounds');
  expect(errors).toEqual([]);
});

test('the Letters sign opens Sprout Patch; its way back leads outside, and the rooms further in stay joined to it', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  const game = page.locator('#game');
  const patch = paintedPlace('letters', 'sprout-patch')!;

  await goIn(page, 'letters', 'sprout-patch-shed');
  await expect(game).toHaveAttribute('data-zone-back', 'none');
  await tapDesign(page, patch.wayBack.x, patch.wayBack.y);
  await outsideAt(page, 'letters');

  // Joined rooms stay joined: through the archway to Block Bridge, back through the one there, and out.
  await tapSign(page, 'letters');
  await answerCard(page, 'go');
  await inRoom(page, 'sprout-patch-shed');
  await walkToZone(page, 'world:letters:block-bridge', patch.wayOn!);
  await walkToZone(page, 'world:letters:sprout-patch', paintedPlace('letters', 'block-bridge')!.wayOn!);
  await tapDesign(page, patch.wayBack.x, patch.wayBack.y);
  await outsideAt(page, 'letters');
});

test('the red letter box opens Paper Porch, with Loop Lane through its small arch, whose door leads out to the letter box', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  const porch = paintedPlace('writing', 'paper-porch')!;
  const attic = paintedPlace('writing', 'loop-lane')!;

  await goIn(page, 'mail', 'paper-porch');
  await walkToZone(page, 'world:writing:loop-lane', porch.arch!);
  await inRoom(page, 'loop-lane-attic');
  await tapDesign(page, attic.wayOn!.x, attic.wayOn!.y);
  await outsideAt(page, 'mail');

  await tapSign(page, 'mail');
  await answerCard(page, 'go');
  await inRoom(page, 'paper-porch');

  // The other side of that cut: Little Letters' door leads to the Writing sign.
  // From inside a room the map goes straight into the next one, with no card at the door.
  await openMap(page);
  await tapMapPlace(page, 'writing');
  await inRoom(page, 'big-letters-cabin');
  await walkToZone(page, 'world:writing:little-letters', paintedPlace('writing', 'main')!.wayOn!);
  const garden = paintedPlace('writing', 'little-letters')!;
  await tapDesign(page, garden.wayBack.x, garden.wayBack.y);
  await outsideAt(page, 'writing');
});

test('a child locked to Letters walks through all five rooms and back, and never outside', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  const game = page.locator('#game');
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent [data-tab="lock"]').click();
  await page.locator('#parent [data-lock-world]').selectOption('letters');
  await page.locator('#parent [data-lock-scope]').selectOption('world');
  await page.locator('#parent [data-lock-apply="1"]').click();
  await expect(game).toHaveAttribute('data-area-lock', 'world:letters');
  await expectScene(page, 'world:letters');
  await welcomed(page);

  const rooms = ['main', 'sprout-patch', 'block-bridge', 'picture-pond', 'word-tree'];
  const scene = (zone: string) => (zone === 'main' ? 'world:letters' : `world:letters:${zone}`);
  const neverOut = async () => {
    await expect(game).toHaveAttribute('data-way-home', 'none');
    await expect(game).toHaveAttribute('data-way-out', 'none');
  };
  for (const [i, zone] of rooms.entries()) {
    await expectScene(page, scene(zone));
    await neverOut();
    const next = rooms[i + 1];
    if (next) await walkToZone(page, scene(next), paintedPlace('letters', zone)!.wayOn!);
  }
  for (let i = rooms.length - 1; i > 0; i--) await walkToZone(page, scene(rooms[i - 1]!), paintedPlace('letters', rooms[i]!)!.wayBack);
  await expectScene(page, 'world:letters');
  await neverOut();
});

test('what 1.1.6 saved reads back: the guide stands on the saved junction, and stars, stickers and finds are untouched', async ({ page }) => {
  const saved = {
    id: 'c1',
    badge: 'fox',
    done: ['letters/find-letter', 'letters/letter-pairs', 'writing/warm-up-lines', 'christmas/decorate'],
    finds: ['critter-letters-word-tree'],
    homeAt: 's1p8', // on the trail the letter box's sign now stands beside
  };
  await page.addInitScript((json) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
  }, JSON.stringify({ v: 2, current: 'c1', children: [saved] }));
  await page.goto('./');
  await expectScene(page, 'home');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES.s1p8));
  expect(await child(page)).toMatchObject(saved);
  // Into a room behind a new sign and out again: only where the guide stands has changed.
  await goIn(page, 'sounds', 'reading-cabin');
  await tapSpot(page, SPOTS.homeDoor);
  await outsideAt(page, 'sounds');
  expect(await child(page)).toMatchObject({ ...saved, homeAt: 'sounds' });
});

test('the picture map has one pin for each sign, and a card shows only the rooms behind it', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  const game = page.locator('#game');
  await mapSettled(page);
  const signs = ((await game.getAttribute('data-signs')) ?? '').split(' ').map((s) => s.split(':')[0]);
  await openMap(page);
  const shown = async () => ((await game.getAttribute('data-map-pins')) ?? '').split(' ').map((p) => p.split(':')[0]);
  const pins = await shown();
  // Word Beach is one stop on (ow-16, ow-18), Number Pier two (ow-22).
  const arrow = async (side: 'left' | 'right') => {
    const [x, y] = new RegExp(`${side}[*@]*:(\\d+),(\\d+)`).exec((await game.getAttribute('data-map-arrows'))!)!.slice(1).map(Number);
    await tapDesign(page, x!, y!);
  };
  const seen = new Set(pins);
  for (const [side, stop] of [['right', 'c0r-1'], ['right', 'c3r-1'], ['left', 'c0r-1'], ['left', 'c-2r-1']] as const) {
    await arrow(side);
    await expect(game).toHaveAttribute('data-map-stop', stop);
    await expect(game).toHaveAttribute('data-map-slide', 'still', { timeout: waitFor(5_000) });
    await page.waitForTimeout(450); // a tap right after the land has come to rest is left unanswered
    for (const id of await shown()) seen.add(id);
  }
  expect([...seen].sort()).toEqual([...signs].sort());
  expect(pins).toContain('sounds');
  expect(pins).toContain('mail');
  const cards: [SignId, string, string][] = [
    ['sounds', 'sounds:main', '1'],
    ['letters', 'letters:sprout-patch', '2'],
    ['words', 'words:word-tree', '1'],
    ['shapes', 'shapes:shape-shop', '1'],
    ['mail', 'mail:paper-porch', '2'],
    ['writing', 'writing:main', '2'],
  ];
  for (const [id, room, count] of cards) {
    const at = ((await game.getAttribute('data-map-pins')) ?? '').split(' ').find((p) => p.startsWith(`${id}:`))!.split(':')[1]!.split(',').map(Number);
    await tapDesign(page, at[0]!, at[1]!);
    await expect(game).toHaveAttribute('data-map-rooms', room);
    await expect(game).toHaveAttribute('data-map-room-count', count);
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    await tapSpot(page, SPOTS.mapClose); // the card first, then the map
    await expect(game).toHaveAttribute('data-map-card', 'none');
  }
});

/** The room's own way outside (its door, or an archway where the row is cut), where the room says it is. */
async function tapWayOutside(page: Page): Promise<void> {
  const game = page.locator('#game');
  const ways = [await game.getAttribute('data-way-home'), await game.getAttribute('data-way-out')].filter((w) => w && w !== 'none');
  expect(ways, 'a way outside in the room itself').not.toEqual([]);
  const [x, y] = ways[0]!.split(',').map(Number);
  await tapDesign(page, x!, y!);
}

/*
 * A room that a sign opens has its own way outside (triage t-135), and so has the room through its archway. The farm shop
 * had two such rooms until Number Pier's games went to the pier (ow-22); the letter box still has.
 */
test('the letter box opens Paper Porch, with Loop Lane through its archway; each room has its own way outside, to that sign', async ({ page }) => {
  expect(tileAt(spotFor('writing', 'paper-porch')!.sign)).toMatchObject({ col: -1, row: 1 });
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'mail', 'paper-porch');
  await tapWayOutside(page);
  await outsideAt(page, 'mail');

  await tapSign(page, 'mail');
  await answerCard(page, 'go');
  await inRoom(page, 'paper-porch');
  await walkToZone(page, 'world:writing:loop-lane', paintedPlace('writing', 'paper-porch')!.arch!);
  await inRoom(page, 'loop-lane-attic');
  // The archway to the room before is a cut: it leads outside.
  await expect(page.locator('#game')).toHaveAttribute('data-zone-back', 'none');
  await tapWayOutside(page);
  await outsideAt(page, 'mail');
});

test('the farm shop opens the Shape Shop alone: no arch to Number Pier, whose games stand at the real pier (ow-22), and a way outside', async ({ page }) => {
  expect(tileAt(spotFor('numbers', 'shape-shop')!.sign)).toMatchObject({ col: 0, row: 2 });
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'shapes', 'shape-shop');
  await expect(page.locator('#game')).toHaveAttribute('data-arches', /^(none)?$/);
  await expect(page.locator('#game')).toHaveAttribute('data-zone-back', 'none');
  await tapWayOutside(page);
  await outsideAt(page, 'shapes');
});

test('the schoolhouse opens the Word Tree library alone: no arch to Picture Pond, whose games stand at the beach (ow-18), and a way outside', async ({ page }) => {
  expect(tileAt(spotFor('letters', 'word-tree')!.sign)).toMatchObject({ col: -1, row: 2 });
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'words', 'word-tree-library');
  await expect(page.locator('#game')).toHaveAttribute('data-arches', /^(none)?$/);
  await expect(page.locator('#game')).toHaveAttribute('data-zone-back', 'none');
  await tapWayOutside(page);
  await outsideAt(page, 'words');
});

test('the reading medallion in Sprout Patch leads into the Reading Cabin, which welcomes the child to itself and not to the Letter Garden (t-135)', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'letters', 'sprout-patch-shed');
  const [x, y] = ((await page.locator('#game').getAttribute('data-medallion')) ?? '').split(',').map(Number);
  expect(y, 'the medallion stands in Sprout Patch').toBeGreaterThan(0);
  const before = (await spoken(page)).length;
  await tapDesign(page, x!, y!);
  await inRoom(page, 'reading-cabin');
  await expect(page.locator('#game')).toHaveAttribute('data-welcome', 'said');
  await expect.poll(async () => (await spoken(page)).slice(before).length, { timeout: waitFor(10_000) }).toBeGreaterThanOrEqual(2); // the medallion's line, then the welcome
  const heard = (await spoken(page)).slice(before);
  expect(heard.filter((l) => /Letter Garden/.test(l))).toEqual([]);
  expect(heard.at(-1)).toMatch(/Reading Cabin/);
  // A place of its own now: out of it, the child is at its own sign.
  await tapWayOutside(page);
  await outsideAt(page, 'sounds');
});

test('a way out under the guide still answers: he stands on the medallion, a tap on it goes to the Reading Cabin, a tap elsewhere on him says hello', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'letters', 'sprout-patch-shed');
  const game = page.locator('#game');
  const patch = paintedPlace('letters', 'sprout-patch')!;
  const medal = patch.medallion!;
  // Onto the floor just under the medallion: he covers it.
  const feet = { x: medal.x, y: 712 };
  await tapDesign(page, feet.x, feet.y);
  await expect(game).toHaveAttribute('data-guide-at', `${feet.x},${feet.y}`, { timeout: waitFor(15_000) });
  expect(covers(guideTouchBox(patch, feet), medal), 'he covers its middle').toBe(true);

  const before = (await spoken(page)).length;
  await tapDesign(page, feet.x, feet.y - 20); // his feet, below the medallion
  await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(10_000) }).toBeGreaterThan(before);
  await inRoom(page, 'sprout-patch-shed');
  await tapDesign(page, medal.x, medal.y);
  await inRoom(page, 'reading-cabin');
});

test('after the game nearest the small arch of Paper Porch, the guide stands beside it, its middle still leads through, and the door still leads out', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'mail', 'paper-porch');
  const game = page.locator('#game');
  const porch = paintedPlace('writing', 'paper-porch')!;
  const pencil = porch.spots['free-letters']!;
  await tapDesign(page, pencil.standAt.x, pencil.standAt.y);
  await expect(game).toHaveAttribute('data-guide-at', `${pencil.standAt.x},${pencil.standAt.y}`, { timeout: waitFor(15_000) });
  await walkToZone(page, 'world:writing:loop-lane', porch.arch!);
  await inRoom(page, 'loop-lane-attic');
  await tapWayOutside(page);
  await outsideAt(page, 'mail');
});

/*
 * The big door goes outside, and another room is a small arch with its picture (ow-06). That this holds in all 25
 * rooms is in tests/unit/bigDoor.test.ts; here a finger does it, in the rooms where it was most wrong.
 */
test('one tap on the big door leads outside: from the library, from the middle room of three, and from a last room that had no way out', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  const visits: { sign: SignId; first: string; then?: { scene: string; room: string } }[] = [
    { sign: 'words', first: 'word-tree-library' }, // the last room of a row: its door went to Picture Pond
    { sign: 'christmas', first: 'christmas-living-room', then: { scene: 'world:christmas:gingerbread-lane', room: 'gingerbread-lane' } }, // its door went on to the Snow Yard
    { sign: 'woods', first: 'leafy-trail', then: { scene: 'world:woods:firefly-glen', room: 'firefly-glen' } },
  ];
  for (const { sign, first, then } of visits) {
    await test.step(then?.room ?? first, async () => {
      await goIn(page, sign, first);
      if (then) {
        await walkToZone(page, then.scene, ROOM_DOORS[first]!.others![0]!.at);
        await inRoom(page, then.room);
      }
      const { door } = ROOM_DOORS[then?.room ?? first]!;
      await tapDesign(page, door.x, door.y); // once
      await outsideAt(page, sign);
    });
  }
});

/** Tap the arch that shows this room (a painted place's id), where the room says it is, once its picture is seen to be drawn there. */
async function tapArch(page: Page, to: string): Promise<void> {
  // The arches of the room, as `data-spots` lists its games: "<painted place>@<x>,<y>", the middle of each picture.
  const arches = ((await page.locator('#game').getAttribute('data-arches')) ?? '').split(' ');
  const at = arches.find((a) => a.startsWith(`${to}@`));
  expect(at, `an arch that shows ${to}, among [${arches.join(' ')}]`).toBeDefined();
  const [x, y] = at!.split('@')[1]!.split(',').map(Number);
  const pictures = await page.evaluate(([px, py]) => {
    type Drawn = { texture?: { key: string }; visible: boolean; getBounds?: () => { contains(x: number, y: number): boolean } };
    const { __klaGame: g } = window as unknown as { __klaGame: { scene: { getScenes(active: boolean): { children: { list: Drawn[] } }[] } } };
    return g.scene.getScenes(true).flatMap((s) => s.children.list).filter((o) => o.visible && o.texture && o.getBounds?.().contains(px!, py!)).map((o) => o.texture!.key);
  }, [x!, y!]);
  expect(pictures.filter((key) => key.includes(to)), `a picture of ${to} at ${x},${y}`).not.toEqual([]);
  await tapDesign(page, x!, y!);
}

/** Whether each thing of this name in the room is seen. (Needs `__klaTapSweep`: the game on window.) */
const drawnNamed = (page: Page, name: string): Promise<boolean[]> =>
  page.evaluate((wanted) => {
    const { __klaGame: g } = window as unknown as { __klaGame: { scene: { getScenes(active: boolean): { children: { list: { name: string; visible: boolean }[] } }[] } } };
    return g.scene.getScenes(true).flatMap((s) => s.children.list).filter((o) => o.name === wanted).map((o) => o.visible);
  }, name);

test('the small arch shows the next room and leads there, and the one in that room leads back', async ({ page }) => {
  await page.addInitScript(() => ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true)); // the game on window, to see what is drawn
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'mail', 'paper-porch');
  await tapArch(page, 'loop-lane-attic');
  await inRoom(page, 'loop-lane-attic');
  await tapArch(page, 'paper-porch');
  await inRoom(page, 'paper-porch');
});

test.describe('a picture that does not load', () => {
  // Without the offline copy, which would hand over the picture that is blocked here.
  test.use({ serviceWorkers: 'block' });

  test('an arch whose picture does not load still stands there, is not said to show the room, and leads to it', async ({ page }) => {
    await page.addInitScript(() => ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
    const blocked: string[] = [];
    await page.route(/arch-rooms\.webp/, (route) => {
      blocked.push(route.request().url());
      return route.abort();
    });
    await page.goto('./');
    await expectScene(page, 'home');
    await goIn(page, 'mail', 'paper-porch');
    const { x, y } = paintedPlace('writing', 'paper-porch')!.arch!;
    await expect(page.locator('#game')).toHaveAttribute('data-arches', `empty@${x},${y}`);
    expect(blocked.length).toBeGreaterThan(0);
    expect(await drawnNamed(page, 'arch-picture')).toEqual([true]);
    await tapDesign(page, x, y);
    await inRoom(page, 'loop-lane-attic');
  });
});

test('a child locked to Paper Porch, in Calm, sees no way outside, and the big door lights up at a tap and stays shut', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true;
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], calm: true }] }));
  });
  await page.goto('./');
  await expectScene(page, 'home');
  const game = page.locator('#game');
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent [data-tab="lock"]').click();
  await page.locator('#parent [data-lock-world]').selectOption('writing');
  await page.locator('#parent [data-lock-scope]').selectOption('room:paper-porch');
  await page.locator('#parent [data-lock-apply="1"]').click();
  await expect(game).toHaveAttribute('data-area-lock', 'room:writing:paper-porch');
  await inRoom(page, 'paper-porch');
  for (const way of ['way-home', 'way-out', 'zone-back', 'zone-next']) await expect(game).toHaveAttribute(`data-${way}`, 'none');

  const before = await game.getAttribute('data-tap-nudge');
  const { door } = ROOM_DOORS['paper-porch']!;
  expect(await drawnNamed(page, 'shut-door-lit')).toEqual([false]);
  // The light is on for less than a second, so every frame is watched for it.
  await page.evaluate(() => {
    type Named = { visible: boolean };
    const w = window as unknown as { __shutLit: boolean; __klaGame: { scene: { getScenes(active: boolean): { children: { getByName(name: string): Named | null } }[] } } };
    w.__shutLit = false;
    const look = (): void => {
      if (w.__klaGame.scene.getScenes(true).some((s) => s.children.getByName('shut-door-lit')?.visible)) w.__shutLit = true;
      else requestAnimationFrame(look);
    };
    look();
  });
  await tapDesign(page, door.x, door.y);
  // The answer every tap with nowhere to go gives (src/scenes/tapNudge.ts): a sound, and what answered.
  await expect.poll(async () => game.getAttribute('data-tap-nudge'), { timeout: waitFor(10_000) }).not.toBe(before);
  await expect(game).toHaveAttribute('data-tap-nudge', /door/);
  // Seen as well as heard: the door is lit, still, for a moment, and then as before.
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shutLit: boolean }).__shutLit)).toBe(true);
  await expect.poll(() => drawnNamed(page, 'shut-door-lit'), { timeout: waitFor(10_000) }).toEqual([false]);
  await page.waitForTimeout(1500); // long enough to have walked over and gone through
  await expect(game).toHaveAttribute('data-scene', 'world:writing:paper-porch');
});

test('a tap on the farm shop walks the guide over and opens its card; a tap on the schoolhouse beside him opens its own (t-142)', async ({ page }) => {
  // On the path to the shop, a few steps short of its sign.
  await page.addInitScript((json) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
  }, JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 's41p4' }] }));
  await page.goto('./');
  await expectScene(page, 'home');
  const game = page.locator('#game');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES.s41p4));
  /** Tap a painted spot of the land (painting px). */
  const tapLand = async (x: number, y: number) => {
    await mapSettled(page);
    const s = toScreen({ x, y });
    await tapDesign(page, s.x - Number(await game.getAttribute('data-cam-x')), s.y - Number(await game.getAttribute('data-cam-y')));
  };
  await tapLand(555, 1890); // the shop's door
  await expect(game).toHaveAttribute('data-card', 'shapes', { timeout: waitFor(30_000) });
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES.shapes));
  await answerCard(page, 'stay');
  // He stands there already: the foot of the door, beside him, still opens the card.
  await tapLand(535, 1950);
  await expect(game).toHaveAttribute('data-card', 'shapes', { timeout: waitFor(30_000) });
  await answerCard(page, 'stay');
  // Nor is a tap on the ground there silent: he comes to the path, and once he is on it he waves.
  await expect(async () => {
    await tapLand(480, 2075);
    expect(await game.getAttribute('data-tap-nudge')).toMatch(/^guide:/);
  }).toPass({ timeout: waitFor(30_000) });

  await openMap(page);
  await tapMapPlace(page, 'words');
  await expect(game).toHaveAttribute('data-card', 'words', { timeout: waitFor(60_000) });
  await answerCard(page, 'stay');
  await tapLand(-780, 2015); // the foot of the middle side window (the door is off the screen from the sign)
  await expect(game).toHaveAttribute('data-card', 'words', { timeout: waitFor(30_000) });
  await answerCard(page, 'stay');
  await tapLand(-714, 1920); // the window nearest the sign
  await expect(game).toHaveAttribute('data-card', 'words', { timeout: waitFor(30_000) });
});
