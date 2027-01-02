import { CLAY_OVENS, CLOTH_LINE, COAST_THINGS, LIGHTHOUSE_LAMP, OASIS_POOL, POST_BOX, SPOOLS } from '../../src/core/lantern/coastThings';
import { TRAIL_EDGES, TRAIL_NODES, toScreen, HOME_MAP, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { insideOutline } from '../../src/core/lantern/paintedGround';
import { tileAt, tileId } from '../../src/core/lantern/worldMap';
import type { ThingPart, WorldThing } from '../../src/core/lantern/worldThings';
import { DESIGN, endSpeech, expectScene, holdDesign, recordSpeech, spoken, tapDesign } from './helpers';
import { expectGuideAtOrBeside, mapSettled } from './lantern-helpers';
import { packArrives, sharpShown } from './pack-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * More to touch on the coast (ow-19): what a child sees when the lamp, the post box, a spool, an oven, a cloth or the
 * pool is tapped. What the lists say is in tests/unit/coastThings.test.ts. The picture itself is filmed here: small
 * boxes of the canvas, read every few frames.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

type Box = Pt & { width: number; height: number };
type Look = [number, number, number][];
const CELLS = 12;

/** A child whose guide was left at this junction, and the map at rest. */
async function wakeAt(page: Page, node: TrailNode, calm = false, address = './'): Promise<void> {
  const json = JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: node, ...(calm ? { calm } : {}) }] });
  if (page.url() === 'about:blank') await page.addInitScript((j) => { if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', j); }, json);
  else await page.evaluate((j) => localStorage.setItem('kla.progress', j), json);
  await page.goto(address);
  await expectScene(page, 'home');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[node]), waitFor(40_000));
  await mapSettled(page);
}

/** A point of the painting, on the canvas now. */
async function onScreen(page: Page, p: Pt): Promise<Pt> {
  const game = page.locator('#game');
  const at = toScreen(p);
  return { x: at.x - Number(await game.getAttribute('data-cam-x')), y: at.y - Number(await game.getAttribute('data-cam-y')) };
}
async function boxAt(page: Page, at: Pt, width: number, height: number, dx = 0, dy = 0): Promise<Box> {
  return { ...(await onScreen(page, { x: at.x + dx, y: at.y + dy })), width: width * HOME_MAP.scale, height: height * HOME_MAP.scale };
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
      const now: Record<string, number[][]> = {};
      for (const [id, b] of Object.entries(boxes)) {
        ctx.drawImage(src, (b.x - b.width / 2) * k, (b.y - b.height / 2) * k, b.width * k, b.height * k, 0, 0, n, n);
        const d = ctx.getImageData(0, 0, n, n).data;
        now[id] = Array.from({ length: n * n }, (_, i) => [d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!]);
      }
      // Under WebGL with the test's own clock a look can come when the canvas has just been wiped: black everywhere.
      if (Object.values(now).every((cells) => cells.every((c) => c[0]! + c[1]! + c[2]! === 0))) return;
      for (const [id, cells] of Object.entries(now)) reel.frames[id]!.push(cells);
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

/** How different two looks are where they differ most (0 to 255), and over the whole box. */
const cells = (a: Look, b: Look): number[] => a.map((c, i) => (Math.abs(c[0] - b[i]![0]) + Math.abs(c[1] - b[i]![1]) + Math.abs(c[2] - b[i]![2])) / 3);
const spot = (a: Look, b: Look): number => Math.max(...cells(a, b));
const differ = (a: Look, b: Look): number => cells(a, b).reduce((t, v) => t + v, 0) / a.length;
const light = (a: Look): number => a.reduce((t, c) => t + c[0] + c[1] + c[2], 0) / a.length / 3;

/** The last move told: how far the thing was really drawn from its rest. */
async function movedBy(page: Page, key: string): Promise<{ angle: number; lift: number; lines: number }> {
  const game = page.locator('#game');
  await expect(game, `${key} says how far it went`).toHaveAttribute('data-thing-moved', new RegExp(`^${key}:`), { timeout: waitFor(10_000) });
  const [angle, lift, lines] = (await game.getAttribute('data-thing-moved'))!.slice(key.length + 1).split(',').map((v) => Number.parseFloat(v));
  return { angle: angle!, lift: lift!, lines: lines! };
}

/** Tap one part and film where its answer shows, until it is over. */
async function tapAndFilm<K extends string>(page: Page, thing: WorldThing, part: ThingPart, boxes: Record<K, Box>) {
  const game = page.locator('#game');
  const key = `${thing.id}/${part.id}`;
  const end = await film(page, boxes);
  const guide = await game.getAttribute('data-guide-at');
  const at = await onScreen(page, part.at);
  await holdDesign(page, at.x, at.y);
  const move = await movedBy(page, key);
  await expect(game).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(10_000) });
  await page.waitForTimeout(150); // it is free again only when nothing of it shows any more
  const frames = await end();
  expect(await game.getAttribute('data-guide-at'), 'the guide stays where he is').toBe(guide);
  return { move, frames };
}

/** The most any frame differs from the first one, and the last one from it. */
const seen = (f: Look[]): { most: number; after: number } => ({ most: Math.max(...f.map((l) => spot(l, f[0]!))), after: differ(f.at(-1)!, f[0]!) });

test('the lamp lights up once and its beam goes over the sand from right to left; it never flashes (AC1, AC3)', async ({ page }) => {
  await wakeAt(page, LIGHTHOUSE_LAMP.node);
  const lamp = LIGHTHOUSE_LAMP.parts[0]!;
  const { move, frames } = await tapAndFilm(page, LIGHTHOUSE_LAMP, lamp, {
    lamp: await boxAt(page, lamp.at, 40, 40),
    right: await boxAt(page, lamp.at, 60, 40, 200, 30),
    left: await boxAt(page, lamp.at, 60, 40, -200, 30),
  });
  expect(move.angle, 'degrees, over the front').toBeGreaterThan(170);
  /** The frame in which a box is lightest: when the beam is over it. */
  const peak = (f: Look[]): number => f.reduce((best, l, i) => (light(l) > light(f[best]!) ? i : best), 0);
  for (const side of ['right', 'left'] as const) expect(light(frames[side][peak(frames[side])]!) - light(frames[side][0]!), `the beam is seen on the ${side}`).toBeGreaterThan(8);
  expect(peak(frames.right), 'right before left').toBeLessThan(peak(frames.left));
  for (const [name, f] of Object.entries(frames)) {
    const levels = f.map(light);
    const [low, high] = [Math.min(...levels), Math.max(...levels)];
    const ups = levels.filter((v, i) => i > 0 && v >= (low + high) / 2 && levels[i - 1]! < (low + high) / 2).length;
    expect(ups, `${name} gets light once`).toBe(1);
    expect(seen(f).after, `${name} is as it was painted`).toBeLessThan(3);
  }
});

test('the lid of the post box opens, someone looks out, and it shuts (AC1)', async ({ page }) => {
  await wakeAt(page, POST_BOX.node);
  const lid = POST_BOX.parts[0]!;
  const { move, frames } = await tapAndFilm(page, POST_BOX, lid, { mouth: await boxAt(page, lid.at, 24, 20), over: await boxAt(page, lid.at, 24, 8, 0, -15) });
  expect(move.lift, 'px').toBeGreaterThan(10);
  const eyes = (l: Look): number => l.filter(([r, g, b]) => Math.min(r, g, b) > 190).length;
  expect(eyes(frames.mouth[0]!), 'nobody is seen before').toBe(0);
  expect(Math.max(...frames.mouth.map(eyes)), 'the whites of two eyes').toBeGreaterThanOrEqual(2);
  for (const f of Object.values(frames)) {
    expect(seen(f).most).toBeGreaterThan(20);
    expect(seen(f).after, 'shut as it was painted').toBeLessThan(3);
  }
});

test('each spool plays its own note, higher and higher along the fence, and stretches (AC1)', async ({ page }) => {
  const game = page.locator('#game');
  const heard: number[] = [];
  let at: TrailNode | null = null;
  for (const spool of SPOOLS) {
    const part = spool.parts[0]!;
    if (at !== spool.node) await wakeAt(page, (at = spool.node));
    const { move, frames } = await tapAndFilm(page, spool, part, { over: await boxAt(page, { x: part.cut!.x, y: part.cut!.y - part.cut!.height / 2 }, 40, 24) });
    expect(move.lift, `${spool.id}: px`).toBeGreaterThan(8);
    expect(seen(frames.over).most, `${spool.id} is seen to stretch`).toBeGreaterThan(15);
    expect(seen(frames.over).after, `${spool.id} is as it was painted`).toBeLessThan(3);
    const note = (await game.getAttribute('data-toy-notes'))!.split(' ').at(-1)!;
    expect(note).toContain(`${spool.id}/${part.id}:`);
    heard.push(Number(note.split(':')[1]));
  }
  expect(heard).toEqual([...heard].sort((a, b) => a - b));
  expect(new Set(heard).size, 'no two the same').toBe(SPOOLS.length);
});

test('smoke comes out of the oven that is touched, and of no other (AC1)', async ({ page }) => {
  await wakeAt(page, CLAY_OVENS.node);
  const over = Object.fromEntries(await Promise.all(CLAY_OVENS.parts.map(async (p) => [p.id, await boxAt(page, p.at, 30, 30, 2, -32)]))) as Record<string, Box>;
  for (const oven of CLAY_OVENS.parts) {
    const { frames } = await tapAndFilm(page, CLAY_OVENS, oven, over);
    for (const [id, f] of Object.entries(frames)) {
      if (id === oven.id) expect(seen(f).most, `${id} smokes (the back one before brown rock)`).toBeGreaterThan(14);
      else expect(seen(f).most, `${id} does not when ${oven.id} is touched`).toBeLessThan(8);
      expect(seen(f).after, `${id} is clear again`).toBeLessThan(3);
    }
  }
});

test('an oven is free again only when its last smoke is gone', async ({ page }) => {
  await wakeAt(page, CLAY_OVENS.node);
  const game = page.locator('#game');
  const oven = CLAY_OVENS.parts[1]!;
  const end = await film(page, { high: await boxAt(page, oven.at, 60, 60, 32, -96) });
  const at = await onScreen(page, oven.at);
  await holdDesign(page, at.x, at.y);
  await expect(game).toHaveAttribute('data-things-moving', `clay-ovens/${oven.id}`);
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#game')!.dataset.thingsMoving === 'none', null, { polling: 'raf', timeout: waitFor(10_000) });
  const { high } = await end();
  expect(seen(high).most, 'the smoke was there').toBeGreaterThan(20);
  expect(seen(high).after, 'and is gone').toBeLessThan(3);
});

test('a cloth flaps and hangs still again; the pool splashes where it is touched (AC1)', async ({ page }) => {
  await wakeAt(page, CLOTH_LINE.node);
  for (const cloth of CLOTH_LINE.parts) {
    const { move, frames } = await tapAndFilm(page, CLOTH_LINE, cloth, { hem: await boxAt(page, { x: cloth.cut!.x, y: cloth.cut!.y + cloth.cut!.height / 2 }, cloth.cut!.width * 0.6, 30) });
    expect(move.lift, `${cloth.id}: px`).toBeGreaterThan(6);
    expect(seen(frames.hem).most, `${cloth.id} is seen to flap`).toBeGreaterThan(20);
    expect(seen(frames.hem).after, `${cloth.id} is as it was painted`).toBeLessThan(3);
  }
  await wakeAt(page, OASIS_POOL.node);
  for (const water of OASIS_POOL.parts) {
    const { move, frames } = await tapAndFilm(page, OASIS_POOL, water, { here: await boxAt(page, water.at, 60, 50, 0, -10) });
    expect(move.lift, `${water.id}: px`).toBeGreaterThan(30);
    expect(seen(frames.here).most, `${water.id} is seen to splash`).toBeGreaterThan(20);
    expect(seen(frames.here).after, `${water.id} is calm again`).toBeLessThan(3);
  }
});

test('the slanted side of a cloth stays over the painted one: no second edge beside it (AC1)', async ({ page }) => {
  await wakeAt(page, CLOTH_LINE.node);
  const cloth = CLOTH_LINE.parts[0]!;
  const cut = cloth.cut!;
  // A narrow box over the middle of its left side, which hangs still; the hem shows that the rest of it moves.
  const { frames } = await tapAndFilm(page, CLOTH_LINE, cloth, {
    side: await boxAt(page, { x: cut.x - cut.width * 0.37, y: cut.y }, cut.width * 0.1, cut.height * 0.3),
    hem: await boxAt(page, { x: cut.x, y: cut.y + cut.height / 2 }, cut.width * 0.6, 30),
  });
  expect(seen(frames.hem).most, 'it is seen to flap').toBeGreaterThan(20);
  expect(Math.max(...frames.side.map((l) => differ(l, frames.side[0]!))), 'its left side hangs still').toBeLessThan(12);
});

test('on the large tiles too a cloth moves over its own picture, not beside it (AC1)', async ({ page }) => {
  await page.clock.install();
  const cloth = CLOTH_LINE.parts[2]!;
  await wakeAt(page, CLOTH_LINE.node, false, './?tiles=large&swoop=0');
  await packArrives(page);
  await wakeAt(page, CLOTH_LINE.node, false, './?tiles=large&swoop=0');
  await expect.poll(() => sharpShown(page), { timeout: waitFor(30_000) }).toContain(tileId(tileAt(cloth.at).col, tileAt(cloth.at).row));
  const { cut } = cloth;
  const { frames } = await tapAndFilm(page, CLOTH_LINE, cloth, {
    hem: await boxAt(page, { x: cut!.x, y: cut!.y + cut!.height / 2 }, cut!.width * 0.6, 30),
    // Its stripes run down, so a cloth that only gets longer keeps its colours here.
    middle: await boxAt(page, cut!, 50, 20),
    beside: await boxAt(page, { x: cut!.x + cut!.width / 2, y: cut!.y + 20 }, 24, 50, 18),
  });
  expect(seen(frames.hem).most, 'it is seen to flap').toBeGreaterThan(20);
  expect(Math.max(...frames.middle.map((l) => differ(l, frames.middle[0]!))), 'its own picture, in its own size').toBeLessThan(6);
  expect(seen(frames.beside).most, 'nothing moves beside it').toBeLessThan(8);
});

test('a spool tapped fast starts again each time: never two of it, and none left over', async ({ page }) => {
  await page.addInitScript(() => ((window as unknown as Record<string, unknown>).__klaTapSweep = true));
  const spool = SPOOLS[1]!;
  await wakeAt(page, spool.node);
  type Named = { name: string };
  const count = (): Promise<number> =>
    page.evaluate((name) => {
      const game = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Named[] } } } } }).__klaGame;
      return game.scene.getScene('hub').children.list.filter((o) => o.name === name).length;
    }, `coast-${spool.id}`);
  const at = await onScreen(page, spool.parts[0]!.at);
  const counts: number[] = [];
  for (let i = 0; i < 6; i++) {
    await tapDesign(page, at.x, at.y);
    counts.push(await count());
  }
  expect(Math.max(...counts), 'spools moving at once').toBe(1);
  await expect.poll(count).toBe(0);
});

test('the guide standing before a cloth is the one who is pressed', async ({ page }) => {
  await recordSpeech(page);
  await wakeAt(page, 's53p9');
  const game = page.locator('#game');
  const [x, y] = (await game.getAttribute('data-guide-at'))!.split(',').map(Number);
  const cam = await onScreen(page, { x: 0, y: 0 });
  // Where his touch area and a cloth's outline overlap.
  const both: Pt[] = [];
  for (let dx = -40; dx <= 40; dx += 5)
    for (let dy = -130; dy <= -10; dy += 5) {
      const p = { x: (x! + dx) / HOME_MAP.scale, y: (y! + dy) / HOME_MAP.scale };
      if (insideOutline(p, CLOTH_LINE.outline!)) both.push({ x: cam.x + x! + dx, y: cam.y + y! + dy });
    }
  expect(both.length, 'he stands before a cloth').toBeGreaterThan(0);
  const at = both[Math.floor(both.length / 2)]!;
  const before = (await spoken(page)).length;
  await holdDesign(page, at.x, at.y);
  await expect.poll(async () => (await spoken(page)).length, { message: 'he says hello' }).toBeGreaterThan(before);
  expect(await game.getAttribute('data-things-tapped')).toBe('none');
});

test('a tap on the path beside each of them walks the guide and moves nothing (AC2)', async ({ page }) => {
  test.setTimeout(waitFor(400_000));
  const game = page.locator('#game');
  for (const thing of COAST_THINGS) {
    await wakeAt(page, thing.node);
    const at = toScreen(TRAIL_NODES[thing.node]);
    // The point of a path nearest to the thing that is in view, clear of the buttons and of where the guide stands.
    const spots: { p: Pt; far: number }[] = [];
    for (const [a, b] of TRAIL_EDGES) {
      const [p, q] = [TRAIL_NODES[a], TRAIL_NODES[b]];
      for (let t = 0; t <= 1; t += 0.1) {
        const pt = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
        const s = toScreen(pt);
        const mid = thing.parts[0]!.at;
        if (Math.hypot(s.x - at.x, s.y - at.y) > 130) spots.push({ p: pt, far: Math.hypot(pt.x - mid.x, pt.y - mid.y) });
      }
    }
    const cam = await onScreen(page, { x: 0, y: 0 });
    const shown = spots.filter(({ p }) => {
      const s = { x: cam.x + p.x * HOME_MAP.scale, y: cam.y + p.y * HOME_MAP.scale };
      return s.x > 60 && s.x < DESIGN.width - 60 && s.y > 140 && s.y < DESIGN.height - 130;
    });
    const beside = shown.sort((m, n) => m.far - n.far)[0];
    expect(beside, `a path in view near ${thing.id}`).toBeDefined();
    const guide = await game.getAttribute('data-guide-at');
    const tap = await onScreen(page, beside!.p);
    await holdDesign(page, tap.x, tap.y);
    await expect.poll(() => game.getAttribute('data-guide-at'), { message: `he walks past ${thing.id}` }).not.toBe(guide);
    expect(await game.getAttribute('data-things-tapped'), thing.id).toBe('none');
  }
});

test('a tap on the sand in the corner of a thing\'s box walks the guide: only what is painted answers (AC2)', async ({ page }) => {
  await wakeAt(page, CLAY_OVENS.node);
  const game = page.locator('#game');
  const sand = { x: 4910, y: -100 };
  const { area } = CLAY_OVENS;
  expect(Math.abs(sand.x - area.x) < area.width / 2 && Math.abs(sand.y - area.y) < area.height / 2, 'inside the box').toBe(true);
  const guide = await game.getAttribute('data-guide-at');
  const tap = await onScreen(page, sand);
  await holdDesign(page, tap.x, tap.y);
  await expect.poll(() => game.getAttribute('data-guide-at')).not.toBe(guide);
  expect(await game.getAttribute('data-things-tapped')).toBe('none');
});

for (const [how, calm] of [['with Calm', true], ['on a device that asks for less motion', false]] as const) {
  test(`${how} each answers without moving (AC3)`, async ({ page }) => {
    test.setTimeout(waitFor(400_000));
    if (!calm) await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const thing of COAST_THINGS) {
      await test.step(thing.id, async () => {
        const part = thing.parts[0]!;
        await wakeAt(page, thing.node, calm);
        const size = part.r * 2;
        const { move, frames } = await tapAndFilm(page, thing, part, {
          itself: await boxAt(page, thing === CLAY_OVENS ? { x: part.at.x, y: part.at.y - 24 } : thing.tap === 'note' ? part.cut! : part.at, part.cut?.width ?? size, part.cut?.height ?? size),
          away: await boxAt(page, part.at, 60, 40, -200, 30),
        });
        expect(move.angle, 'degrees').toBe(0);
        expect(move.lift, 'px').toBeLessThanOrEqual(3);
        expect(seen(frames.itself).most, 'it is seen to answer').toBeGreaterThan(8);
        expect(seen(frames.itself).after, 'it is as it was painted').toBeLessThan(3);
        // Over a cloth or a spool a light comes on (ow-20); without it they answer, but hardly so anyone sees it.
        if (thing === CLOTH_LINE || thing.tap === 'note') expect(Math.max(...frames.itself.map(light)) - light(frames.itself[0]!), 'a light over it').toBeGreaterThan(6);
        if (thing === LIGHTHOUSE_LAMP) expect(seen(frames.away).most, 'no beam goes round').toBeLessThan(5);
      });
    }
  });
}

test('it answers while the guide is speaking, and he goes on speaking (AC4)', async ({ page }) => {
  await recordSpeech(page, { hold: true });
  await wakeAt(page, CLOTH_LINE.node);
  const game = page.locator('#game');
  await endSpeech(page);
  const before = (await spoken(page)).length;
  const [x, y] = (await game.getAttribute('data-guide-at'))!.split(',').map(Number);
  const cam = { x: Number(await game.getAttribute('data-cam-x')), y: Number(await game.getAttribute('data-cam-y')) };
  await holdDesign(page, x! - cam.x, y! - cam.y - 20);
  await expect.poll(async () => (await spoken(page)).length, { message: 'he says hello' }).toBe(before + 1);
  const cloth = CLOTH_LINE.parts[1]!;
  const at = await onScreen(page, cloth.at);
  await holdDesign(page, at.x, at.y);
  expect((await movedBy(page, `cloth-line/${cloth.id}`)).lift).toBeGreaterThan(6);
  expect(await page.evaluate(() => (window as unknown as { __held: unknown[] }).__held.length), 'his hello was not cut off').toBe(1);
  expect((await spoken(page)).length, 'and nothing was said over it').toBe(before + 1);
});

test('two fingers at once: each cloth answers its own, one that slides off does nothing, and nothing stays stuck (AC4)', async ({ page }) => {
  await wakeAt(page, CLOTH_LINE.node);
  const game = page.locator('#game');
  const cdp = await page.context().newCDPSession(page);
  const canvas = (await page.locator('#game canvas').boundingBox())!;
  const finger = (p: Pt, id: number) => ({ x: canvas.x + (p.x / DESIGN.width) * canvas.width, y: canvas.y + (p.y / DESIGN.height) * canvas.height, id });
  const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: ReturnType<typeof finger>[]): Promise<void> => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await page.waitForTimeout(120);
  };
  /** DevTools' touchEnd names the fingers that lift. */
  const lift = (p: Pt, id: number): Promise<void> => send('touchEnd', [finger(p, id)]);
  const [wide, small, long] = await Promise.all(CLOTH_LINE.parts.map((p) => onScreen(page, p.at)));
  const moving = (...ids: string[]) => expect(game).toHaveAttribute('data-things-moving', ids.map((id) => `cloth-line/${id}`).sort().join(' ') || 'none', { timeout: waitFor(10_000) });

  await test.step('both lift', async () => {
    await send('touchStart', [finger(wide!, 1)]);
    await send('touchStart', [finger(wide!, 1), finger(long!, 2)]);
    await moving();
    await lift(long!, 2);
    await moving('cloth-long');
    await lift(wide!, 1);
    await expect(game).toHaveAttribute('data-things-tapped', 'cloth-line/cloth-long cloth-line/cloth-wide');
    await moving();
  });
  await test.step('one slides off', async () => {
    await send('touchStart', [finger(wide!, 1)]);
    await send('touchStart', [finger(wide!, 1), finger(small!, 2)]);
    const off = { x: small!.x, y: small!.y + 150 };
    await send('touchMove', [finger(wide!, 1), finger(off, 2)]);
    await lift(off, 2);
    await moving();
    await lift(wide!, 1);
    await moving('cloth-wide');
    await moving();
    await expect(game).toHaveAttribute('data-things-tapped', 'cloth-line/cloth-long cloth-line/cloth-wide');
  });
  await test.step('the next tap is an ordinary one', async () => {
    await holdDesign(page, small!.x, small!.y);
    await moving('cloth-small');
    await moving();
  });
});
