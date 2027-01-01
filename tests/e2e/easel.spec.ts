import sharp from 'sharp';
import { findDoor, HOME_MAP, toScreen, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { tileAt, tileRect } from '../../src/core/lantern/worldMap';
import CALM_LEVELS from '../../content/calm/levels.json' with { type: 'json' };
import { MAX_PICTURES } from '../../src/core/pictures';
import { answerGameCard, DESIGN, expectScene, holdDesign, openMap, passGate, recordSpeech, spoken, SPOTS, tapMapPlace, tapSpot, tapWho } from './helpers';
import { expectGuideAtOrBeside, mapSettled } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The child's last drawing hangs on the painted easel (ow-11), as a child sees it. The names these tests count on
 * (`data-easel` above all) are written down at the top of tests/unit/easel.test.ts, with the rules of the slot.
 * Where the paper is painted is read from the painting itself.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const PAINTING = 'painting' as TrailNode;
const LOOK = 'Look, your picture!';
const DOOR = findDoor('calm', 'free-draw')!;
/** Free draw's paper and its check (src/scenes/activities/calm/layout.ts, which reads JSON this runner cannot load). */
const PAPER = { left: 330, top: 240, right: 1110, bottom: 785 };
const DONE_AT = { x: 900, y: 178 };
const PAPER_W = PAPER.right - PAPER.left;
const PAPER_H = PAPER.bottom - PAPER.top;

/** A place on the paper of free draw: 0 to 1 across and down. */
type At = readonly [number, number];
/** From edge to edge, and a dot in every corner. */
const WIDE: At[][] = [[[0.04, 0.5], [0.3, 0.5], [0.6, 0.5], [0.96, 0.5]], [[0.05, 0.07]], [[0.95, 0.07]], [[0.95, 0.93]], [[0.05, 0.93]]];
/** One dot, away from the line and the corners of WIDE. */
const SMALL: At[][] = [[[0.25, 0.75]]];

const errorsOf = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};

/** The children on the device, before the app starts; the first one is playing. */
async function children(page: Page, ids: string[], homeAt?: string): Promise<void> {
  const badges = ['fox', 'owl'];
  await page.addInitScript((json) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
  }, JSON.stringify({ v: 2, current: ids[0], children: ids.map((id, i) => ({ id, badge: badges[i], done: [], ...(homeAt ? { homeAt } : {}) })) }));
}

/** Start the app (or start it again) with the child in the orchard. */
async function start(page: Page): Promise<void> {
  await page.goto('./');
  await expectScene(page, 'home');
}

/** One child, standing by the Painting sign. */
async function inOrchard(page: Page): Promise<void> {
  await recordSpeech(page);
  await children(page, ['c1'], PAINTING);
  await start(page);
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[PAINTING]), waitFor(40_000));
  await mapSettled(page);
}

/** A map point (screen-map px) on the screen now. */
async function onScreen(page: Page, at: Pt): Promise<Pt> {
  const game = page.locator('#game');
  return { x: at.x - Number(await game.getAttribute('data-cam-x')), y: at.y - Number(await game.getAttribute('data-cam-y')) };
}

/** Free draw is open: draw these strokes with a finger, press the check, and wait until the game has closed. */
async function drawAndFinish(page: Page, strokes: At[][]): Promise<void> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-activity', 'free-draw:play', { timeout: waitFor(30_000) });
  await page.waitForTimeout(400); // the panel has come to rest
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = ([u, v]: At) => ({ x: box.x + ((PAPER.left + u * PAPER_W) / DESIGN.width) * box.width, y: box.y + ((PAPER.top + v * PAPER_H) / DESIGN.height) * box.height });
  const cdp = await page.context().newCDPSession(page);
  for (const [i, stroke] of strokes.entries()) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(stroke[0]!)] });
    await page.waitForTimeout(80);
    for (const p of stroke.slice(1)) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(p)] });
      await page.waitForTimeout(80);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(game).toHaveAttribute('data-marks', String(i + 1));
  }
  await cdp.detach();
  await expect(game).toHaveAttribute('data-target', `${DONE_AT.x},${DONE_AT.y}`);
  await holdDesign(page, DONE_AT.x, DONE_AT.y);
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(35_000) });
}

/** Press the easel itself, open free draw over the map, and draw. */
async function drawAtTheEasel(page: Page, strokes: At[][]): Promise<void> {
  await mapSettled(page);
  const at = await onScreen(page, toScreen(DOOR.thing));
  await holdDesign(page, at.x, at.y);
  await expect(page.locator('#game')).toHaveAttribute('data-game-card', 'calm/free-draw', { timeout: waitFor(30_000) });
  await answerGameCard(page, 'go');
  await drawAndFinish(page, strokes);
  await expect(page.locator('#game')).toHaveAttribute('data-scene', 'home');
}

interface Hung {
  id: string;
  /** Top left, top right, bottom right, bottom left of the whole drawing, in screen-map px. */
  corners: [Pt, Pt, Pt, Pt];
}

/** The drawing on the easel, once one hangs there (another one than `not`, when given). */
async function hung(page: Page, not?: string): Promise<Hung> {
  const game = page.locator('#game');
  const read = async (): Promise<string> => (await game.getAttribute('data-easel')) ?? 'the map does not say';
  await expect
    .poll(async () => {
      const now = await read();
      return not !== undefined && now.startsWith(`${not}:`) ? 'still the picture before' : now;
    }, { message: 'data-easel: a drawing hangs on the easel', timeout: waitFor(15_000) })
    .toMatch(/^[^\s:]+:-?[\d.]+,-?[\d.]+( -?[\d.]+,-?[\d.]+){3}$/);
  const [id, at] = (await read()).split(':') as [string, string];
  const corners = at.split(' ').map((p) => p.split(',').map(Number)).map(([x, y]) => ({ x: x!, y: y! }));
  return { id, corners: corners as Hung['corners'] };
}

const blank = (page: Page, why: string) => expect(page.locator('#game'), `data-easel: ${why}`).toHaveAttribute('data-easel', 'none', { timeout: waitFor(15_000) });

/** Where a place of the drawing lies, given the corners of the whole. */
const across = ([a, b, c, d]: Hung['corners'], [u, v]: At): Pt => {
  const mix = (k: 'x' | 'y') => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v;
  return { x: mix('x'), y: mix('y') };
};

/** Whether the crayon (free draw starts with the blue one) shows at each of these screen points. */
async function inked(page: Page, points: Pt[]): Promise<boolean[]> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const { data, info } = await sharp(await page.screenshot({ scale: 'css' })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return points.map((p) => {
    const x = Math.round(box.x + (p.x / DESIGN.width) * box.width);
    const y = Math.round(box.y + (p.y / DESIGN.height) * box.height);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const i = ((y + dy) * info.width + x + dx) * info.channels;
        if (data[i + 2]! - data[i]! > 40) return true;
      }
    return false;
  });
}

/** The drawing is really there: ink where the child drew, bare paper where she did not. */
async function expectInk(page: Page, h: Hung, ink: At[], bare: At[]): Promise<void> {
  await mapSettled(page);
  await expect(async () => {
    const points: Pt[] = [];
    for (const p of [...ink, ...bare]) points.push(await onScreen(page, across(h.corners, p)));
    expect(await inked(page, points), `ink at ${JSON.stringify(ink)}, none at ${JSON.stringify(bare)}`).toEqual([...ink.map(() => true), ...bare.map(() => false)]);
  }).toPass({ timeout: waitFor(15_000) }); // the new star and its sticker may still fly by
}

/** The painted sheet, as the set of painting pixels of its color joined to its middle. */
async function paintedSheet(): Promise<{ has: (p: Pt) => boolean; area: number }> {
  const tile = tileAt(DOOR.thing);
  const from = tileRect(tile);
  const { data, info } = await sharp(`public/assets/lantern/worlds/tiles/c${tile.col}r${tile.row}.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const color = (i: number) => [data[i * info.channels]!, data[i * info.channels + 1]!, data[i * info.channels + 2]!] as const;
  const middle = Math.round(DOOR.thing.y - from.y) * info.width + Math.round(DOOR.thing.x - from.x);
  const paper = color(middle);
  const sheet = new Set([middle]);
  const next = [middle];
  while (next.length) {
    const i = next.pop()!;
    for (const j of [i - 1, i + 1, i - info.width, i + info.width]) {
      if (sheet.has(j) || j < 0 || j >= info.width * info.height) continue;
      if (Math.hypot(...color(j).map((c, k) => c - paper[k]!)) > 30) continue;
      sheet.add(j);
      next.push(j);
    }
  }
  return { area: sheet.size, has: (p) => sheet.has(Math.round(p.y - from.y) * info.width + Math.round(p.x - from.x)) };
}

/** Whole, not stretched, along the sheet, and on the paper everywhere. */
async function expectFits({ corners }: Hung): Promise<void> {
  const painted = corners.map((p) => ({ x: p.x / HOME_MAP.scale, y: p.y / HOME_MAP.scale })) as Hung['corners'];
  const [a, b, c, d] = painted;
  const side = (p: Pt, q: Pt) => Math.hypot(q.x - p.x, q.y - p.y);
  const [top, right, bottom, left] = [side(a, b), side(b, c), side(d, c), side(a, d)];
  const near = (value: number, want: number, share: number, what: string) => expect(Math.abs(value / want - 1), `${what}: ${value.toFixed(2)}, wanted ${want.toFixed(2)}`).toBeLessThan(share);
  near(top / left, PAPER_W / PAPER_H, 0.04, 'its shape is the shape of the paper she drew on');
  near(bottom / right, PAPER_W / PAPER_H, 0.04, 'its shape is the shape of the paper she drew on');
  const lean = ((b.x - a.x) * (d.x - a.x) + (b.y - a.y) * (d.y - a.y)) / (top * left);
  expect(Math.abs(lean), 'its corners are square (cosine)').toBeLessThan(0.1);
  expect((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x), 'not mirrored').toBeGreaterThan(0);
  expect(b.x, 'not upside down').toBeGreaterThan(a.x);

  const sheet = await paintedSheet();
  const off: string[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const edges: At[] = [[t, 0], [t, 1], [0, t], [1, t]];
    for (const at of edges) if (!sheet.has(across(painted, at))) off.push(at.join());
  }
  expect(off, 'places on its edge that are not on the painted paper').toEqual([]);
  expect((top * left) / sheet.area, 'its share of the paper: large enough to know it for her own').toBeGreaterThan(0.5);
}

const timesSaid = async (page: Page): Promise<number> => (await spoken(page)).filter((l) => l === LOOK).length;
const expectSaid = (page: Page, times: number) => expect.poll(() => timesSaid(page), { message: `"${LOOK}"`, timeout: waitFor(20_000) }).toBe(times);
/** Time enough for a line that should not come. */
const quiet = (page: Page) => page.waitForTimeout(4_000);

/** Change every row the app keeps of its pictures: other marks wherever a row has `marks`. */
async function otherMarks(page: Page, how: 'broken' | { marks: number; points: number }): Promise<number> {
  return page.evaluate(
    ({ how, w, h }) =>
      new Promise<number>((resolve, reject) => {
        const largest = () => {
          const { marks, points } = how as { marks: number; points: number };
          return Array.from({ length: marks }, (_, m) => {
            const line: number[] = [];
            const widths: number[] = [];
            for (let i = 0; i < points; i++) {
              const a = (i / points) * 40 + m;
              line.push(Math.round(w / 2 + Math.cos(a) * (w / 2) * ((m % 17) / 17)), Math.round(h / 2 + Math.sin(a * 1.3) * (h / 2) * ((m % 13) / 13)));
              widths.push(17 + ((i * 7) % 34)); // a pen pressed harder and softer
            }
            return { kind: 'stroke', tool: ['crayon', 'glitter', 'marker'][m % 3], color: ['blue', 'red', 'green'][m % 3], widths, points: line };
          });
        };
        let changed = 0;
        const change = (v: unknown): unknown => {
          if (Array.isArray(v)) return v.map(change);
          if (!v || typeof v !== 'object') return v;
          return Object.fromEntries(Object.entries(v).map(([k, x]) => (k === 'marks' ? (changed++, [k, how === 'broken' ? 'broken' : largest()]) : [k, change(x)])));
        };
        const open = indexedDB.open('kla-pictures');
        open.onerror = () => reject(new Error('kla-pictures does not open'));
        open.onsuccess = () => {
          const store = open.result.transaction('pictures', 'readwrite').objectStore('pictures');
          const all = store.getAll();
          all.onsuccess = () => all.result.forEach((row) => store.put(change(row)));
          store.transaction.oncomplete = () => (open.result.close(), resolve(changed));
          store.transaction.onerror = () => reject(new Error('kla-pictures refuses'));
        };
      }),
    { how, w: PAPER_W, h: PAPER_H },
  );
}

test.describe('the picture on the easel (AC3, AC4)', () => {
  test('no drawing yet: the sheet is blank and the guide says nothing about a picture', async ({ page }) => {
    await inOrchard(page);
    await blank(page, 'nothing was drawn');
    await quiet(page);
    expect(await timesSaid(page)).toBe(0);
  });

  test('a wide drawing, then a very small one: each hangs whole, unstretched and on the paper, and is announced once', async ({ page }) => {
    test.setTimeout(waitFor(360_000)); // two games
    const errors = errorsOf(page);
    await inOrchard(page);

    await drawAtTheEasel(page, WIDE);
    const wide = await hung(page);
    await expectFits(wide);
    await expectInk(page, wide, [[0.07, 0.5], [0.5, 0.5], [0.93, 0.5], [0.05, 0.07], [0.05, 0.93]], [[0.25, 0.25], [0.5, 0.75], [0.25, 0.75]]);
    await expectSaid(page, 1);
    await quiet(page);
    expect(await timesSaid(page), 'once').toBe(1);

    await drawAtTheEasel(page, SMALL);
    const small = await hung(page, wide.id);
    // The paper is shown, not the marks cut out: a dot stays a dot where she put it.
    expect(small.corners).toEqual(wide.corners);
    await expectInk(page, small, [[0.25, 0.75]], [[0.5, 0.5], [0.07, 0.5], [0.05, 0.93], [0.4, 0.75]]);
    await expectSaid(page, 2);
    await quiet(page);
    expect(await timesSaid(page), 'once for the new one').toBe(2);
    expect(errors).toEqual([]);
  });

  test('it still hangs there after a restart, and with no network, and is not announced again', async ({ page, context }) => {
    const errors = errorsOf(page);
    await inOrchard(page);
    await drawAtTheEasel(page, WIDE);
    const before = await hung(page);
    await expectSaid(page, 1);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    for (const how of ['restarted', 'restarted with no network'] as const) {
      await test.step(how, async () => {
        if (how !== 'restarted') {
          await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: waitFor(15_000) }).toBe(true);
          await context.setOffline(true);
        }
        await start(page);
        expect(await hung(page)).toEqual(before);
        await expectInk(page, before, [[0.07, 0.5], [0.5, 0.5]], [[0.5, 0.75]]);
        await quiet(page);
        expect(await timesSaid(page), `${LOOK} (${how})`).toBe(0);
      });
    }
    await context.setOffline(false);
    expect(errors).toEqual([]);
  });

  test('with the shelf of 30 full it hangs all the same, and the shelf keeps its 30', async ({ page }) => {
    await inOrchard(page);
    const onShelf = () =>
      page.evaluate(
        (n) =>
          new Promise<number>((resolve, reject) => {
            const open = indexedDB.open('kla-pictures', 1);
            open.onupgradeneeded = () => open.result.createObjectStore('pictures', { keyPath: 'id' });
            open.onerror = () => reject(new Error('kla-pictures does not open'));
            open.onsuccess = () => {
              const store = open.result.transaction('pictures', 'readwrite').objectStore('pictures');
              for (let i = 0; i < n; i++) store.put({ id: `old-${i}`, child: 'child-1', activity: 'christmas/trim-the-tree', scene: {}, pieces: [], createdAt: i });
              const all = store.getAll();
              store.transaction.oncomplete = () => (open.result.close(), resolve(all.result.filter((p) => p.child === 'child-1').length));
            };
          }),
        MAX_PICTURES,
      );
    await onShelf();
    await drawAtTheEasel(page, WIDE);
    await expect(page.locator('#game')).toHaveAttribute('data-picture', 'full');
    expect(await spoken(page), 'she is told that the shelf is full').toContain('My pictures is full. Ask a grown-up to make room for new ones.');
    await expect(page.locator('#game')).toHaveAttribute('data-stars', '1', { timeout: waitFor(20_000) });
    await expectInk(page, await hung(page), [[0.07, 0.5], [0.5, 0.5]], [[0.5, 0.75]]);
    await expectSaid(page, 1);
    expect(await onShelf()).toBe(MAX_PICTURES);
  });

  // Free draw is in Cloud Meadow's room only for a child a grown-up has locked in there (ow-14): for everyone else
  // it lives in the orchard. Her drawing from the room is on the easel once the lock is off and she walks there.
  test('drawn in Cloud Meadow by a child locked in there, it hangs in the orchard once she can go, and is announced when she sees it', async ({ page }) => {
    test.setTimeout(waitFor(360_000));
    const game = page.locator('#game');
    await recordSpeech(page);
    await children(page, ['c1']);
    await page.addInitScript(() => {
      if (!localStorage.getItem('test.lockOff')) localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'world', worldId: 'calm' }));
    });
    await page.goto('./');
    await expectScene(page, 'world:calm');
    await expect(game).toHaveAttribute('data-area-lock', 'world:calm');
    await expect(game).not.toHaveAttribute('data-welcome', 'pending', { timeout: waitFor(15_000) });
    const sign = (await game.getAttribute('data-spots'))!.split(' ').find((s) => s.startsWith('free-draw@'))!;
    const [x, y] = sign.split('@')[2]!.split(',').map(Number);
    await holdDesign(page, x!, y!);
    await answerGameCard(page, 'go');
    await drawAndFinish(page, WIDE);
    expect(await timesSaid(page), 'in the meadow there is no easel to look at').toBe(0);

    // The tablet is put away, and a grown-up takes the lock off before she has been to the orchard.
    await page.evaluate(() => {
      localStorage.setItem('test.lockOff', '1');
      localStorage.removeItem('kla.areaLock.v1');
    });
    await start(page);
    await quiet(page);
    expect(await timesSaid(page), 'by the Clouds sign, the easel is out of sight').toBe(0);
    await openMap(page);
    await tapMapPlace(page, 'painting');
    await expect(game).toHaveAttribute('data-map', '0');
    await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[PAINTING]), waitFor(40_000));
    await expectInk(page, await hung(page), [[0.07, 0.5], [0.5, 0.5]], [[0.5, 0.75]]);
    await expectSaid(page, 1);
  });
});

test('it is let go with the tile of the easel, and comes back with it, without a word', async ({ page }) => {
  await inOrchard(page);
  await drawAtTheEasel(page, WIDE);
  const before = await hung(page);
  await expectSaid(page, 1);
  const game = page.locator('#game');
  const { col, row } = tileAt(DOOR.thing);
  const tiles = async () => (await game.getAttribute('data-world-tiles'))!.split(' ');
  await openMap(page);
  await tapMapPlace(page, 'shore'); // the other end of the open land
  await expect.poll(tiles, { timeout: waitFor(40_000) }).not.toContain(`c${col}r${row}`);
  await blank(page, 'its tile was let go');
  await openMap(page);
  await tapMapPlace(page, 'painting');
  await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[PAINTING]), waitFor(40_000));
  expect(await hung(page)).toEqual(before);
  await expectInk(page, before, [[0.07, 0.5], [0.5, 0.5]], [[0.5, 0.75]]);
  await quiet(page);
  expect(await timesSaid(page), 'not announced again').toBe(1);
});

test('two children on one tablet: each sees only her own drawing (AC1)', async ({ page }) => {
  const game = page.locator('#game');
  /** Start the app and press a badge. */
  const play = async (who: 'c1' | 'c2'): Promise<void> => {
    await start(page);
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(10_000) });
    await page.waitForTimeout(500);
    await tapWho(page, 2, who === 'c1' ? 0 : 1);
    await expect(game).toHaveAttribute('data-who', '0');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).current)).toBe(who);
    await expectScene(page, 'home');
    await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[PAINTING]), waitFor(40_000));
  };
  await recordSpeech(page);
  await children(page, ['c1', 'c2'], PAINTING);
  await play('c1');
  await drawAtTheEasel(page, WIDE);
  const hers = await hung(page);
  await expectSaid(page, 1);

  await page.evaluate((at) => {
    // Back by the sign, so that the badge picker is all that differs.
    const saved = JSON.parse(localStorage.getItem('kla.progress')!);
    for (const c of saved.children) c.homeAt = at;
    localStorage.setItem('kla.progress', JSON.stringify(saved));
  }, PAINTING);
  await play('c2');
  await blank(page, 'the other child has not drawn');
  await quiet(page);
  await blank(page, 'the other child has not drawn');
  expect(await timesSaid(page)).toBe(0);
  await play('c1');
  expect((await hung(page)).id).toBe(hers.id);
});

test("removed in the grown-ups' area, it is gone from the map behind it at once, and after a restart (AC2)", async ({ page }) => {
  await inOrchard(page);
  await drawAtTheEasel(page, WIDE);
  const h = await hung(page);
  await expectSaid(page, 1);
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent [data-tab="device"]').click();
  await expect(page.locator('#parent .p-remove[data-picture]')).toHaveCount(1);
  expect((await hung(page)).id).toBe(h.id);
  await page.locator('#parent .p-remove[data-picture]').click();
  await expect(page.locator('#parent .p-remove[data-picture]')).toHaveCount(0);
  await blank(page, 'its picture was removed');
  await page.locator('#parent .p-close', { hasText: 'Back to play' }).click();
  await expect(page.locator('#parent')).toBeHidden();
  await expectInk(page, h, [], [[0.07, 0.5], [0.5, 0.5], [0.05, 0.93]]);
  await blank(page, 'its picture was removed');
  await start(page);
  await blank(page, 'its picture was removed');
});

test('a damaged drawing is a blank sheet, and the next one hangs (AC2)', async ({ page }) => {
  test.setTimeout(waitFor(360_000)); // two games
  const errors = errorsOf(page);
  await inOrchard(page);
  await drawAtTheEasel(page, WIDE);
  await hung(page);
  expect(await otherMarks(page, 'broken')).toBeGreaterThan(0);
  await start(page);
  await blank(page, 'what was kept is damaged');
  await drawAtTheEasel(page, SMALL);
  await expectInk(page, await hung(page), [[0.25, 0.75]], [[0.5, 0.5]]);
  expect(errors).toEqual([]);
});

for (const [name, refuse] of [
  ['will not open its picture store', 'open'],
  ['has no room left for a picture', 'put'],
] as const) {
  test(`a device that ${name}: the drawing still earns its star and the map goes on`, async ({ page }) => {
    const errors = errorsOf(page);
    await page.addInitScript((what) => {
      if (what === 'open') {
        const open = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (name: string, version?: number) {
          if (name === 'kla-pictures') throw new DOMException('refused', 'SecurityError');
          return version === undefined ? open.call(this, name) : open.call(this, name, version);
        };
      } else {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
          if (this.transaction.db.name === 'kla-pictures') throw new DOMException('no room', 'QuotaExceededError');
          return key === undefined ? put.call(this, value) : put.call(this, value, key);
        };
      }
    }, refuse);
    await inOrchard(page);
    await drawAtTheEasel(page, SMALL);
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(20_000) });
    const heard = await spoken(page);
    expect(heard, 'the end speaks of the drawing').toContain('What a great drawing! You made something new.');
    expect(heard, 'nothing was saved, so nothing says so').not.toContain('Click! Your picture is saved in My pictures.');
    // Shown for this visit or not at all: either is fine, but the map must know which.
    await expect(game, 'data-easel').toHaveAttribute('data-easel', /^(none|[^\s:]+:.+)$/);
    await start(page);
    await blank(page, 'nothing could be kept');
    expect(errors).toEqual([]);
  });
}

test('nothing about the drawing leaves the device (AC5)', async ({ page, baseURL }) => {
  await inOrchard(page);
  const sent: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (/^(blob|data):/.test(url)) return;
    // The app fetches its own files. Anything else, or anything with something in it, is a sending.
    if (r.method() !== 'GET' || r.postData() || !url.startsWith(baseURL!) || url.length > 300) sent.push(`${r.method()} ${url.slice(0, 200)}`);
  });
  page.on('websocket', (w) => sent.push(`socket ${w.url()}`));
  await drawAtTheEasel(page, WIDE);
  await hung(page);
  await expectSaid(page, 1);
  await start(page);
  await hung(page);
  expect(sent).toEqual([]);
});

/*
 * "At most 100 ms on a slow tablet, or in parts" (AC5), without a clock: the page counts the pieces of path it draws
 * between two frames. One crayon point is three of them (its line, its round end, its streak). Measured 2026-12-30 in
 * Chrome's software canvas, slowed 6 times, at the size of the easel: 38 microseconds a point, so 100 ms is about
 * 2,650 points or 8,000 pieces. The largest drawing has 240,000 points.
 */
const PIECES_IN_100_MS = 8_000;

test('the largest pen drawing goes up in parts, none longer than 100 ms, and is not drawn again while it hangs (AC5)', async ({ page }) => {
  await page.addInitScript(() => {
    const count = { now: 0, most: 0, total: 0, frames: 0 };
    (window as unknown as { __pieces: typeof count }).__pieces = count;
    for (const proto of [CanvasRenderingContext2D.prototype, OffscreenCanvasRenderingContext2D.prototype, Path2D.prototype] as unknown as Record<string, unknown>[])
      for (const name of ['lineTo', 'arc', 'arcTo', 'ellipse', 'bezierCurveTo', 'quadraticCurveTo', 'rect', 'fillRect']) {
        const real = proto[name];
        if (typeof real !== 'function') continue;
        proto[name] = function (this: unknown, ...args: unknown[]) {
          count.now++;
          return Reflect.apply(real, this, args);
        };
      }
    const frame = (): void => {
      count.most = Math.max(count.most, count.now);
      count.total += count.now;
      count.frames++;
      count.now = 0;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  type Count = { most: number; total: number; frames: number };
  const pieces = (): Promise<Count> => page.evaluate(() => ({ ...(window as unknown as { __pieces: Count }).__pieces }));
  /** The most in one frame since the app started until the drawing is up, and how many a frame while it hangs. */
  const measure = async (): Promise<{ most: number; atRest: number }> => {
    await start(page);
    await hung(page);
    await mapSettled(page);
    const up = await pieces();
    await page.waitForTimeout(2_000);
    const later = await pieces();
    expect(later.frames - up.frames, 'frames drawn meanwhile').toBeGreaterThan(5);
    return { most: later.most, atRest: (later.total - up.total) / (later.frames - up.frames) };
  };

  await inOrchard(page);
  await drawAtTheEasel(page, SMALL);
  await hung(page);
  await expectSaid(page, 1);
  const small = await measure();
  const { maxMarks, maxPoints } = CALM_LEVELS['free-draw'].at(-1)!;
  expect(maxMarks * maxPoints, 'the largest drawing the game lets a child make').toBeGreaterThanOrEqual(240_000);
  expect(await otherMarks(page, { marks: maxMarks, points: maxPoints })).toBeGreaterThan(0);
  const large = await measure();
  expect(large.most - small.most, `pieces in the fullest frame (a one-dot drawing: ${small.most})`).toBeLessThanOrEqual(PIECES_IN_100_MS);
  expect(large.atRest - small.atRest, `pieces a frame while it hangs (a one-dot drawing: ${small.atRest.toFixed(0)})`).toBeLessThan(200);
});
