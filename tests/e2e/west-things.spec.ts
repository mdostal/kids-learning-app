import { AMBIENT_CREATURES } from '../../src/core/lantern/ambientCreatures';
import { HOME_MAP, toScreen, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { hudBox } from '../../src/core/layout';
import { tileAt } from '../../src/core/lantern/worldMap';
import { GARDEN, WORLD_THINGS, type ThingPart, type WorldThing } from '../../src/core/lantern/worldThings';
import { Tones } from '../../src/core/sound';
import { notes, recordNotes, expectScene, holdDesign } from './helpers';
import { expectGuideAtOrBeside, mapSettled } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * More to touch in the west (ow-12): what a child sees when an apple, a basket, the mill wheel or the animal is tapped.
 * The contract (names, `data-thing-moved`) is at the top of tests/unit/westThings.test.ts. The picture itself is
 * filmed here: small boxes of the canvas, read every few frames.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const s = HOME_MAP.scale;
const inWest = (p: Pt): boolean => tileAt(p).col === -2;
type Box = Pt & { width: number; height: number };
type Rgb = [number, number, number];
/** One look at a box: 12 x 12 cells, each the mean colour there. */
type Look = Rgb[];
const CELLS = 12;

/** A child whose guide was left at this junction, and the map at rest. */
async function wakeAt(page: Page, node: TrailNode, calm = false): Promise<void> {
  const json = JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: node, ...(calm ? { calm } : {}) }] });
  if (page.url() === 'about:blank') await page.addInitScript((j) => { if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', j); }, json);
  else await page.evaluate((j) => localStorage.setItem('kla.progress', j), json);
  await page.goto('./');
  await expectScene(page, 'home');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[node]), waitFor(40_000));
  await mapSettled(page);
}

/** Every note the page plays (`recordNotes`), and every value `data-thing-moved` gets. */
async function listen(page: Page): Promise<void> {
  await recordNotes(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __moves: string[] };
    w.__moves = [];
    document.addEventListener('DOMContentLoaded', () => {
      const game = document.querySelector<HTMLElement>('#game')!;
      new MutationObserver(() => w.__moves.push(game.dataset.thingMoved ?? '')).observe(game, { attributes: true, attributeFilter: ['data-thing-moved'] });
    });
  });
}
const moves = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __moves: string[] }).__moves);

/** The camera now; a box given in screen px of the world is `at - cam` on the canvas. */
async function camera(page: Page): Promise<Pt> {
  const game = page.locator('#game');
  return { x: Number(await game.getAttribute('data-cam-x')), y: Number(await game.getAttribute('data-cam-y')) };
}
/** A box round a point of the painting, moved and sized in painting px, on the canvas now. */
async function boxAt(page: Page, at: Pt, width: number, height: number, dx = 0, dy = 0): Promise<Box> {
  const cam = await camera(page);
  const mid = toScreen({ x: at.x + dx, y: at.y + dy });
  return { x: mid.x - cam.x, y: mid.y - cam.y, width: width * s, height: height * s };
}

/** Start to film these boxes; the returned function ends it and gives every frame of each. */
async function film<K extends string>(page: Page, boxes: Record<K, Box>): Promise<() => Promise<Record<K, Look[]>>> {
  await page.evaluate(({ boxes, n }: { boxes: Record<string, Box>; n: number }) => {
    const src = document.querySelector<HTMLCanvasElement>('#game canvas')!;
    const small = document.createElement('canvas');
    small.width = small.height = n;
    const ctx = small.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    const k = src.width / 1180;
    const w = window as unknown as { __film: { frames: Record<string, number[][][]>; on: boolean } };
    const reel = (w.__film = { frames: Object.fromEntries(Object.keys(boxes).map((id) => [id, [] as number[][][]])), on: true });
    let last = 0;
    const look = (t: number): void => {
      if (!reel.on) return;
      requestAnimationFrame(look);
      if (t - last < 40) return;
      last = t;
      for (const [id, b] of Object.entries(boxes)) {
        ctx.drawImage(src, (b.x - b.width / 2) * k, (b.y - b.height / 2) * k, b.width * k, b.height * k, 0, 0, n, n);
        const d = ctx.getImageData(0, 0, n, n).data;
        reel.frames[id]!.push(Array.from({ length: n * n }, (_, i) => [d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!]));
      }
    };
    requestAnimationFrame(look);
  }, { boxes: boxes as Record<string, Box>, n: CELLS });
  await page.waitForFunction(() => Object.values((window as unknown as { __film: { frames: Record<string, unknown[]> } }).__film.frames).every((f) => f.length > 0));
  return () =>
    page.evaluate(() => {
      const reel = (window as unknown as { __film: { frames: unknown; on: boolean } }).__film;
      reel.on = false;
      return reel.frames;
    }) as Promise<Record<K, Look[]>>;
}
/** One look at each box, now. */
async function look<K extends string>(page: Page, boxes: Record<K, Box>): Promise<Record<K, Look>> {
  const frames = await (await film(page, boxes))();
  return Object.fromEntries(Object.entries(frames).map(([id, f]) => [id, (f as Look[]).at(-1)!])) as Record<K, Look>;
}

const cellDiff = (a: Rgb, b: Rgb): number => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;
/** How different two looks are: over the whole box, and in the cell that differs most (0 to 255). */
const differ = (a: Look, b: Look): number => a.reduce((t, c, i) => t + cellDiff(c, b[i]!), 0) / a.length;
const spot = (a: Look, b: Look): number => Math.max(...a.map((c, i) => cellDiff(c, b[i]!)));
/** The part of the box, 0 to 1, that is plainly different: what an eye catches, not one bright dot. */
const share = (a: Look, b: Look): number => a.filter((c, i) => cellDiff(c, b[i]!) > 20).length / a.length;
const mean = (a: Look): Rgb => [0, 1, 2].map((k) => a.reduce((t, c) => t + c[k]!, 0) / a.length) as Rgb;
/** Cells as red as an apple. */
const red = (a: Look): number => a.filter(([r, g]) => r > 110 && r - g > 60).length;

/** The last move told: how far the thing was really drawn from its rest. */
async function movedBy(page: Page, key: string): Promise<{ angle: number; lift: number; lines: number }> {
  const game = page.locator('#game');
  await expect(game, `${key} says how far it went`).toHaveAttribute('data-thing-moved', new RegExp(`^${key}:`), { timeout: waitFor(10_000) });
  const [angle, lift, lines] = (await game.getAttribute('data-thing-moved'))!.slice(key.length + 1).split(',').map((v) => Number.parseFloat(v));
  return { angle: angle!, lift: lift!, lines: lines! };
}

const picksOf = (leaves: WorldThing['leaves'], where: (t: WorldThing) => boolean = () => true): { thing: WorldThing; part: ThingPart } => {
  const thing = WORLD_THINGS.find((t) => t.tap === 'pick' && t.leaves === leaves && where(t));
  expect(thing, `a thing to pick that leaves ${leaves}`).toBeDefined();
  return { thing: thing!, part: thing!.parts[0]! };
};
const mill = (): { thing: WorldThing; part: ThingPart } => {
  const thing = WORLD_THINGS.find((t) => t.id === 'mill-wheel');
  expect(thing, 'the mill wheel is one of the things that answer a tap').toBeDefined();
  return { thing: thing!, part: thing!.parts[0]! };
};

/** The clay basket, by the foot of its wall (measured on the painting). */
const CLAY_BASKET: Pt = { x: -2439, y: 2234 };
/** The basket of pears, on its back rim: its front lies below the open land. */
const PEAR_RIM: Pt = { x: -2424, y: 2255 };

/** One thing to pick, by its name. */
const pickable = (id: string): { thing: WorldThing; part: ThingPart } => picksOf(WORLD_THINGS.find((t) => t.id === id)?.leaves, (t) => t.id === id);

/** Tap a thing to pick and film it until it has gone, then until it is back. */
async function pickIt(page: Page, { thing, part }: { thing: WorldThing; part: ThingPart }, foot?: Pt, beside: Pt = { x: part.r * 2.2, y: part.r * 0.6 }) {
  const game = page.locator('#game');
  const key = `${thing.id}/${part.id}`;
  const { r } = part;
  const boxes = {
    itself: await boxAt(page, part.at, r * 1.2, r * 1.2),
    // Where a picked thing flies to: more than its own height above where it lay.
    above: await boxAt(page, part.at, r * 3, r * 3.5, 0, -r * 4),
    beside: await boxAt(page, part.at, r, r, beside.x, beside.y),
    foot: await boxAt(page, foot ?? part.at, 36, 14),
  };
  const before = await look(page, boxes);
  const end = await film(page, boxes);
  await holdDesign(page, boxes.itself.x, boxes.itself.y);
  await expect(game).toHaveAttribute('data-picked', key, { timeout: waitFor(10_000) });
  const move = await movedBy(page, key);
  const frames = await end();
  await expect(game, 'it is still gone').toHaveAttribute('data-picked', key);
  // The film's own last frame: on a busy machine a new look could come after it has grown back.
  const gone = Object.fromEntries(Object.entries(frames).map(([id, f]) => [id, f.at(-1)!])) as Record<keyof typeof boxes, Look>;
  await expect(game, 'it is back').toHaveAttribute('data-picked', 'none', { timeout: waitFor(15_000) });
  await page.waitForTimeout(200);
  const after = await look(page, boxes);
  expect(differ(after.itself, before.itself), `${key} is as it was painted`).toBeLessThan(3);
  return { before, gone, move, flew: Math.max(...frames.above.map(red)) - red(before.above) };
}

test('an apple pops out of the grass and leaves grass, on both tiles and in the shade (t-154); the garden still leaves soil (AC1)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const north = picksOf('grass', (t) => tileAt(t.area).row === 1);
  const south = picksOf('grass', (t) => tileAt(t.area).row === 2);
  const dark = pickable('apple-dark');
  for (const apple of [north, south, dark]) {
    await wakeAt(page, apple.thing.node);
    const { before, gone, move, flew } = await pickIt(page, apple, undefined, apple === dark ? { x: -6, y: 30 } : undefined); // a tree stands right of the dark one
    const name = `${apple.thing.id}/${apple.part.id}`;
    expect(red(before.itself), `${name} is red`).toBeGreaterThan(CELLS);
    expect(red(gone.itself), `${name}: nothing red is left`).toBe(0);
    const [ground, grass] = [mean(gone.itself), mean(gone.beside)];
    expect(ground[1], `${name}: green ground, not soil`).toBeGreaterThan(ground[0]);
    expect(cellDiff(ground, grass), `${name}: as the grass beside it`).toBeLessThan(25);
    expect(flew, `${name}: the apple itself is seen in the air`).toBeGreaterThan(0);
    expect(move.lift, 'px').toBeGreaterThan(30);
  }
  await wakeAt(page, GARDEN.node);
  const { gone, flew } = await pickIt(page, { thing: GARDEN, part: GARDEN.parts.find((p) => p.id === 'tomato')! });
  const [r, g] = mean(gone.itself);
  expect(r, 'brown soil').toBeGreaterThan(g);
  expect(r, 'dark soil').toBeLessThan(110);
  expect(flew, 'the tomato is seen in the air').toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test.describe('the lemon trees', () => {
  test.use({ serviceWorkers: 'block' }); // a page with no worker takes the land from the server, or cuts it from the picture map (ow-25)
  for (const [land, soft] of [['on the real land', false], ['on land cut from the picture map', true]] as const)
    test(`a lemon leaves only leaves on its tree, and is back as it was painted (ow-22), ${land}`, async ({ page }) => {
      if (soft) await page.route(/\/worlds\/tiles\/c[3-6]r-?\d\.webp/, (route) => route.abort());
      const yellow = (l: Look): number => { const [r, g, b] = mean(l); return Math.min(r, g) - b; };
      // Each in the middle of its tree: beside one at the edge the box would hold the sand behind the tree too.
      for (const [id, part] of [['lemons-north', 'lemon-1'], ['lemons-sunny', 'lemon-2'], ['lemons-path', 'lemon-1'], ['lemons-east', 'lemon-2']] as const) {
        const { thing } = pickable(id);
        const lemon = { thing, part: thing.parts.find((p) => p.id === part)! };
        await wakeAt(page, lemon.thing.node);
        if (soft) await expect(page.locator('#game')).toHaveAttribute('data-tiles-cut', /c4r/);
        else await expect(page.locator('#game')).toHaveAttribute('data-tiles-cut', '');
        const { before, gone, move } = await pickIt(page, lemon);
        expect(yellow(before.itself) - yellow(gone.itself), `${id}: the yellow is gone`).toBeGreaterThan(25);
        const [r, g] = mean(gone.itself);
        expect(g, `${id}: green leaves`).toBeGreaterThanOrEqual(r - (soft ? 2 : 0)); // the sunny tree's leaves are as red as green, and softer paint blends a little
        expect(move.lift, 'px').toBeGreaterThan(30);
      }
    });
});

test('the fruit comes out of a basket, the basket stays, and the fruit grows back (AC1)', async ({ page }) => {
  const clay = picksOf('basket', (t) => Math.hypot(t.parts[0]!.at.x - CLAY_BASKET.x, t.parts[0]!.at.y - CLAY_BASKET.y) < 60);
  for (const [basket, foot] of [[clay, CLAY_BASKET], [pickable('pear-basket'), PEAR_RIM]] as const) {
    const name = basket.thing.id;
    await wakeAt(page, basket.thing.node);
    const { before, gone, move } = await pickIt(page, basket, foot);
    expect(differ(gone.itself, before.itself), `${name}: the fruit is gone`).toBeGreaterThan(8);
    expect(differ(gone.foot, before.foot), `${name}: the basket is still there`).toBeLessThan(6);
    expect(move.lift, `${name}: px`).toBeGreaterThan(30);
  }
});

/** The mill's boxes: the spokes above the hub, the top of the rim over them, and the water at the wheel's foot. */
async function millBoxes(page: Page) {
  const { cut, at } = mill().part;
  expect(cut, 'the box of the oval inside the rim').toBeDefined();
  return {
    spokes: await boxAt(page, cut!, cut!.width * 0.5, cut!.height * 0.25, 0, -cut!.height * 0.22),
    all: await boxAt(page, cut!, cut!.width * 1.5, cut!.height * 1.5),
    foot: await boxAt(page, at, 180, 90, 0, 85),
  };
}

test('a tap where an apple is growing back sounds like a tap, not like a mistake', async ({ page }) => {
  await listen(page);
  const pair = WORLD_THINGS.find((t) => t.leaves === 'grass' && t.parts.length > 1)!;
  const game = page.locator('#game');
  await wakeAt(page, pair.node);
  const box = await boxAt(page, pair.parts[0]!.at, 10, 10);
  await holdDesign(page, box.x, box.y);
  await expect(game).toHaveAttribute('data-picked', `${pair.id}/${pair.parts[0]!.id}`, { timeout: waitFor(10_000) });
  const before = (await notes(page)).length;
  await holdDesign(page, box.x, box.y);
  await expect.poll(async () => (await notes(page)).slice(before)).toContain(Tones.tap[0]!.freq);
  await expect(game, 'the other apple was not picked').toHaveAttribute('data-picked', `${pair.id}/${pair.parts[0]!.id}`);
  expect((await notes(page)).slice(before), 'no sound of a mistake').not.toContain(Tones.oops[0]!.freq);
});

test('Dev Mode gives no handle to what is part of the painting: it would only move where it is tapped', async ({ page }) => {
  await page.goto('./?look=lantern&devEdit=1&swoop=0');
  await expectScene(page, 'home');
  type Hooked = Window & { __rambleDevMap?: { active: boolean; object(id: string): unknown } };
  await page.waitForFunction(() => (window as Hooked).__rambleDevMap?.active === true, null, { timeout: waitFor(30_000) });
  const has = (id: string): Promise<boolean> => page.evaluate((i) => Boolean((window as Hooked).__rambleDevMap!.object(i)), `thing-${id}`);
  expect(await has(GARDEN.id), 'the garden keeps its own').toBe(true);
  for (const { id } of WORLD_THINGS.filter((t) => t.tap === 'turn' || t.leaves === 'grass' || t.leaves === 'basket')) expect(await has(id), id).toBe(false);
});

test('the mill wheel turns with a splash and the sound of water, once however often it is tapped, and rests as painted (AC2)', async ({ page }) => {
  const { thing, part } = mill();
  const key = `${thing.id}/${part.id}`;
  const game = page.locator('#game');
  await listen(page);
  await wakeAt(page, thing.node);
  const guide = await game.getAttribute('data-guide-at');
  const boxes = await millBoxes(page);
  const before = await look(page, boxes);
  const end = await film(page, boxes);
  // Its middle, which from the bridge shows between the top bar's buttons.
  const middle = await boxAt(page, part.at, 1, 1);
  await holdDesign(page, middle.x, middle.y);
  await expect(game).toHaveAttribute('data-things-moving', key, { timeout: waitFor(10_000) });
  for (let i = 0; i < 2; i++) await holdDesign(page, middle.x, middle.y, 60);
  expect((await movedBy(page, key)).angle, 'degrees').toBeGreaterThanOrEqual(45);
  await expect(game).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(10_000) });
  const frames = await end();
  await page.waitForTimeout(600);

  // The spokes go round: several looks, each unlike the painting and unlike the one before.
  const seen = frames.spokes.filter((f, i) => differ(f, before.spokes) > 4 && i > 0 && differ(f, frames.spokes[i - 1]!) > 1.5);
  expect(seen.length, 'looks at turning spokes').toBeGreaterThanOrEqual(4);
  expect(Math.max(...frames.foot.map((f) => spot(f, before.foot))), 'a splash at its foot').toBeGreaterThan(15);
  expect(differ((await look(page, boxes)).all, before.all), 'at rest it is the painted wheel').toBeLessThan(1);
  expect((await moves(page)).filter((m) => m.startsWith(key)), 'turns').toHaveLength(1);
  const water = Tones.turn.find((t) => t.freq > 0)!.freq;
  expect((await notes(page)).includes(water), 'the sound of water').toBe(true);
  expect(await game.getAttribute('data-guide-at'), 'the guide stays where he is').toBe(guide);
});

/** The one animal of the orchard, the guide on the junction nearest to it. */
async function byTheAnimal(page: Page, calm = false) {
  const here = AMBIENT_CREATURES.filter((c) => inWest(c.at));
  expect(here.map((c) => c.id), 'animals in the orchard').toHaveLength(1);
  const animal = here[0]!;
  const far = (id: TrailNode): number => Math.hypot(TRAIL_NODES[id].x - animal.at.x, TRAIL_NODES[id].y - animal.at.y);
  const node = (Object.keys(TRAIL_NODES) as TrailNode[]).sort((a, b) => far(a) - far(b))[0]!;
  await wakeAt(page, node, calm);
  const size = animal.size / s;
  const boxes = {
    itself: await boxAt(page, animal.at, size, size),
    over: await boxAt(page, animal.at, size, 16, 0, -size / 2 - 13),
  };
  expect(boxes.itself.y, 'it is on the screen, under the top bar').toBeGreaterThan(130);
  return { animal, boxes, key: `ambient-${animal.id}/${animal.art}` };
}

test('the animal of the orchard hops and calls when it is tapped (AC3)', async ({ page }) => {
  await listen(page);
  const { animal, boxes, key } = await byTheAnimal(page);
  expect(await notes(page)).not.toContain(animal.chirpHz);
  await holdDesign(page, boxes.itself.x, boxes.itself.y);
  expect((await movedBy(page, key)).lift, 'px').toBeGreaterThanOrEqual(20);
  expect(await notes(page), 'its call').toContain(animal.chirpHz);
});

for (const [how, calm] of [['with Calm', true], ['on a device that asks for less motion', false]] as const) {
  test(`${how} nothing flies, turns or swings, and each still answers (AC4)`, async ({ page }) => {
    test.setTimeout(waitFor(360_000)); // five things, each from its own junction
    if (!calm) await page.emulateMedia({ reducedMotion: 'reduce' });
    await listen(page);
    const still = (name: string, { angle, lift }: { angle: number; lift: number }): void => {
      expect(angle, `${name}: degrees`).toBe(0);
      expect(lift, `${name}: px`).toBeLessThanOrEqual(3);
    };
    const tomato = { thing: GARDEN, part: GARDEN.parts.find((p) => p.id === 'tomato')! };
    for (const [name, what] of [['the garden', () => tomato], ['an apple', () => picksOf('grass')], ['a basket', () => picksOf('basket')]] as const) {
      await test.step(name, async () => {
        const it = what();
        await wakeAt(page, it.thing.node, calm);
        const { before, gone, move, flew } = await pickIt(page, it);
        expect(flew, `${name}: nothing red goes up`).toBe(0);
        still(name, move);
        expect(differ(gone.itself, before.itself), `${name}: it is picked all the same`).toBeGreaterThan(8);
      });
    }
    await test.step('the mill wheel', async () => {
      const { thing, part } = mill();
      await wakeAt(page, thing.node, calm);
      const boxes = await millBoxes(page);
      const before = await look(page, boxes);
      const end = await film(page, boxes);
      const middle = await boxAt(page, part.at, 1, 1);
      await holdDesign(page, middle.x, middle.y);
      const move = await movedBy(page, `${thing.id}/${part.id}`);
      const frames = await end();
      still('the wheel', move);
      expect(Math.max(...frames.spokes.map((f) => differ(f, before.spokes))), 'the spokes stand still').toBeLessThan(1);
      expect(Math.max(...frames.foot.map((f) => spot(f, before.foot))), 'the splash still shows').toBeGreaterThan(15);
      // Two small drops are not an answer when the sound is off (walk of the west, F3).
      expect(Math.max(...frames.foot.map((f) => share(f, before.foot))), 'and it is easy to see').toBeGreaterThan(0.3);
    });
    await test.step('the animal', async () => {
      const { animal, boxes, key } = await byTheAnimal(page, calm);
      const before = await look(page, boxes);
      const end = await film(page, boxes);
      await holdDesign(page, boxes.itself.x, boxes.itself.y);
      still('the animal', await movedBy(page, key));
      const frames = await end();
      expect(Math.max(...frames.over.map((f) => differ(f, before.over))), 'it stays on the ground').toBeLessThan(3);
      expect(Math.max(...frames.itself.map((f) => spot(f, before.itself))), 'it stirs').toBeGreaterThan(8);
      expect(await notes(page), 'its call').toContain(animal.chirpHz);
    });
  });
}

test('the path between the top bar\'s buttons is walked like any other; right beside a button nobody walks, but the tap is answered (walk of the west, F4)', async ({ page }) => {
  await listen(page);
  await wakeAt(page, 'painting');
  const game = page.locator('#game');
  const home = await game.getAttribute('data-guide-at');
  await test.step('beside a button', async () => {
    const heard = (await notes(page)).length;
    await holdDesign(page, hudBox('map').right + 10, 60);
    await expect(game).toHaveAttribute('data-tap-nudge', /^guide:\d+$/);
    expect((await notes(page)).slice(heard), 'the soft tap').toContain(Tones.tap[0]!.freq);
    await page.waitForTimeout(600);
    expect(await game.getAttribute('data-guide-at'), 'he stays where he is').toBe(home);
  });
  await test.step('on the stones that lead to the lake', async () => {
    await holdDesign(page, 540, 60);
    // Up the path: well above where he stood.
    await expect.poll(async () => Number((await game.getAttribute('data-guide-at'))!.split(',')[1])).toBeLessThan(Number(home!.split(',')[1]) - 60);
  });
});
