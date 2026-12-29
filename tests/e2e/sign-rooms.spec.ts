import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, passGate, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot, walkToZone, welcomed, type SignId } from './helpers';
import { answerCard, expectGuideAtOrBeside, mapSettled, tapSign } from './lantern-helpers';
import { HOME_SPOTS, spotFor, spotNode, toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { guideTouchBox, paintedPlace } from '../../src/core/lantern/places';
import { covers } from '../../src/core/walk';
import { tileAt } from '../../src/core/lantern/worldMap';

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

  // Joined rooms stay joined: through the archway to Block Bridge, back through its own, and out.
  await tapSign(page, 'letters');
  await answerCard(page, 'go');
  await inRoom(page, 'sprout-patch-shed');
  await walkToZone(page, 'world:letters:block-bridge', patch.wayOn!);
  await walkToZone(page, 'world:letters:sprout-patch', paintedPlace('letters', 'block-bridge')!.wayBack);
  await tapDesign(page, patch.wayBack.x, patch.wayBack.y);
  await outsideAt(page, 'letters');
});

test('the red letter box opens Paper Porch, with Loop Lane through its archway, which leads out to the letter box', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  const porch = paintedPlace('writing', 'paper-porch')!;
  const attic = paintedPlace('writing', 'loop-lane')!;

  await goIn(page, 'mail', 'paper-porch');
  await walkToZone(page, 'world:writing:loop-lane', porch.wayBack);
  await inRoom(page, 'loop-lane-attic');
  await tapDesign(page, attic.wayBack.x, attic.wayBack.y);
  await outsideAt(page, 'mail');

  await tapSign(page, 'mail');
  await answerCard(page, 'go');
  await inRoom(page, 'paper-porch');

  // The other side of that cut: Little Letters' archway leads to the Writing sign.
  // From inside a room the map goes straight into the next one, with no card at the door.
  await openMap(page);
  await tapMapPlace(page, 'writing');
  await inRoom(page, 'big-letters-cabin');
  await walkToZone(page, 'world:writing:little-letters', paintedPlace('writing', 'main')!.wayOn!);
  const garden = paintedPlace('writing', 'little-letters')!;
  await tapDesign(page, garden.wayOn!.x, garden.wayOn!.y);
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
  const pins = ((await game.getAttribute('data-map-pins')) ?? '').split(' ').map((p) => p.split(':')[0]);
  expect([...pins].sort()).toEqual([...signs].sort());
  expect(pins).toContain('sounds');
  expect(pins).toContain('mail');
  const cards: [SignId, string, string][] = [
    ['sounds', 'sounds:main', '1'],
    ['letters', 'letters:sprout-patch', '2'],
    ['words', 'words:word-tree', '2'],
    ['shapes', 'shapes:shape-shop', '2'],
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
 * The south (ow-04): the schoolhouse and the farm shop. A room that a sign opens has its own way outside
 * (triage t-135), and so has the room through its archway.
 */
for (const south of [
  { about: 'the schoolhouse opens the Word Tree library, with Picture Pond through its archway', place: 'letters', main: 'word-tree', room: 'word-tree-library', other: 'picture-pond', otherRoom: 'picture-pond-clearing', tile: { col: -1, row: 2 } },
  { about: 'the farm shop opens the Shape Shop, with Number Pier through its archway', place: 'numbers', main: 'shape-shop', room: 'shape-shop', other: 'number-pier', otherRoom: 'number-pier', tile: { col: 0, row: 2 } },
]) {
  test(`${south.about}; each room has its own way outside, to that sign`, async ({ page }) => {
    const sign = spotFor(south.place, south.main)!;
    expect(tileAt(sign.sign), `the sign of ${south.main}`).toMatchObject(south.tile);
    const id = sign.id as SignId;
    await page.goto('./');
    await expectScene(page, 'home');
    await goIn(page, id, south.room);
    await tapWayOutside(page);
    await outsideAt(page, id);

    await tapSign(page, id);
    await answerCard(page, 'go');
    await inRoom(page, south.room);
    await walkToZone(page, `world:${south.place}:${south.other}`, paintedPlace(south.place, south.main)!.wayBack);
    await inRoom(page, south.otherRoom);
    // The archway to the room before is a cut now: it leads outside.
    await expect(page.locator('#game')).toHaveAttribute('data-zone-back', 'none');
    await tapWayOutside(page);
    await outsideAt(page, id);
  });
}

test('Paper Porch has its own way outside, to the letter box: a child does not have to go through Loop Lane (t-135)', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'mail', 'paper-porch');
  await tapWayOutside(page);
  await outsideAt(page, 'mail');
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

test('after the game nearest the archway outside of Paper Porch, the guide stands beside it and its middle still leads out', async ({ page }) => {
  await page.goto('./');
  await expectScene(page, 'home');
  await goIn(page, 'mail', 'paper-porch');
  const game = page.locator('#game');
  const porch = paintedPlace('writing', 'paper-porch')!;
  const pencil = porch.spots['free-letters']!;
  await tapDesign(page, pencil.standAt.x, pencil.standAt.y);
  await expect(game).toHaveAttribute('data-guide-at', `${pencil.standAt.x},${pencil.standAt.y}`, { timeout: waitFor(15_000) });
  await tapWayOutside(page);
  await outsideAt(page, 'mail');
});
