import { expect, test, waitFor, type Page } from './test';
import { expectScene, recordSpeech, spoken } from './helpers';
import type { Point } from '../../tools/table/core/finger';

/*
 * The ride on the Meadow Overlook train table, in a real browser with real touches (train table redo,
 * story tt-06): GO and stop, a press held on the engine, her line drawn on from under the engine,
 * laying, lifting and flipping in front of a moving train, the end of a line, a loop, GO's ring, the
 * picture at rest, Calm Mode, and nothing left over when the table closes.
 *
 * What needs no browser is in tests/unit/trainRideUi.test.ts: every sound, every timer, a finished
 * lesson's ride. The layout, the fingers and the lessons are in train.spec.ts.
 */
test.use({ viewport: { width: 1180, height: 820 } });

const ROOT = 'dialog.train';
type Laid = { at: number; kind: string; rot: number; to?: 0 | 1 };
const p = (at: number, kind = 'straight', rot = 0, to?: 0 | 1): Laid => ({ at, kind, rot, ...(to === undefined ? {} : { to }) });
const row = (...ats: number[]) => ats.map((at) => p(at));
/** Four curves that meet: a loop with nothing on it. */
const RING = [p(0, 'curve', 1), p(1, 'curve', 2), p(9, 'curve', 3), p(8, 'curve', 0)];

async function open(page: Page, table: Laid[], child: Record<string, unknown> = {}) {
  await page.addInitScript((c) => localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [c] })), { id: 'c1', badge: 'fox', done: [], train: { done: 2, table }, ...child });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __klaOpenStudio?: (id: string) => boolean }).__klaOpenStudio?.('train') ?? false), { timeout: waitFor(30_000) }).toBe(true);
  await page.locator(ROOT + '[open][data-mode]').waitFor({ timeout: waitFor(15_000) });
}
const data = (page: Page, name: string) => page.locator(ROOT).getAttribute('data-' + name);
const bar = (page: Page, id: string) => page.locator(`${ROOT} .train-bar button[data-bar="${id}"]`);
const rack = (page: Page, id: string) => page.locator(`${ROOT} .train-rack button[data-item="${id}"]`);
const cell = (page: Page, at: number) => page.locator(`${ROOT} button.cell`).nth(at);
const laid = (page: Page) => page.locator(`${ROOT} button.cell`).evaluateAll((cells) => cells.flatMap((c, at) => (c.getAttribute('data-kind') ? [at] : [])));
const running = (page: Page) => expect(page.locator(ROOT)).toHaveAttribute('data-train', 'running');
const standing = (page: Page, ms = 15_000) => expect(page.locator(ROOT)).toHaveAttribute('data-train', 'standing', { timeout: waitFor(ms) });
/** Wait until the moving engine is on this square. Looked at on every frame, for it is there for half a second. */
const engineOn = (page: Page, at: number) =>
  page.waitForFunction(([root, at]) => document.querySelector(root as string)?.getAttribute('data-train-on') === String(at), [ROOT, at] as const, { polling: 'raf', timeout: waitFor(15_000) });

/** Every square the moving engine has been on, in order, from now on. */
async function follow(page: Page): Promise<() => Promise<number[]>> {
  await page.evaluate((root) => {
    const dialog = document.querySelector(root)!;
    const w = window as unknown as { __on: number[] };
    w.__on = [];
    new MutationObserver(() => {
      const on = dialog.getAttribute('data-train-on');
      if (on && w.__on[w.__on.length - 1] !== Number(on)) w.__on.push(Number(on));
    }).observe(dialog, { attributes: true, attributeFilter: ['data-train-on'] });
  }, ROOT);
  return () => page.evaluate(() => (window as unknown as { __on: number[] }).__on);
}

async function on(page: Page, at: number): Promise<Point> {
  const b = (await cell(page, at).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/** A real finger: down on the first point, along the others, `held` ms there, and up. */
async function trace(page: Page, points: Point[], held = 0, during?: () => Promise<void>) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
  await send('touchStart', points[0]);
  try {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 10));
      for (let k = 1; k <= steps; k++) {
        await page.waitForTimeout(8);
        await send('touchMove', { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
      }
    }
    if (held) await page.waitForTimeout(held);
    await during?.();
  } finally {
    await send('touchEnd');
    await cdp.detach();
  }
}

/** The canvas as it is now, kept in the page under a name; and how many of its pixels an eye could tell from that picture later. */
const keep = (page: Page, name: string) =>
  page.evaluate(
    ([root, name]) => {
      const c = document.querySelector(`${root} .track canvas`) as HTMLCanvasElement;
      ((window as unknown as { __kept?: Record<string, ImageData> }).__kept ??= {})[name] = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    },
    [ROOT, name] as const,
  );
const unlike = (page: Page, name: string) =>
  page.evaluate(
    ([root, name]) => {
      const c = document.querySelector(`${root} .track canvas`) as HTMLCanvasElement;
      const [a, b] = [(window as unknown as { __kept: Record<string, ImageData> }).__kept[name].data, c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data];
      let n = 0;
      for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 8) n++;
      return n;
    },
    [ROOT, name] as const,
  );

test.describe('GO, stop, and the engine as a button', () => {
  test('GO sends it to the end of her line and back, and it parks; GO while it runs stops it on the next square', async ({ page }) => {
    await open(page, row(16, 17, 18, 19, 20));
    const from = Number(await data(page, 'train-at'));
    expect(await data(page, 'go')).toBe('start');
    const passed = await follow(page);
    await bar(page, 'go').tap();
    await running(page);
    expect(await data(page, 'go')).toBe('stop');
    await expect(cell(page, 20)).toHaveAttribute('data-mark', 'end', { timeout: waitFor(10_000) });
    await standing(page);
    // Both ends were met, one after the other, and every square between.
    const way = await passed();
    expect(way).toEqual([17, 18, 19, 20, 19, 18, 17, 16].slice(way.length === 8 ? 0 : from - 16));
    expect(await data(page, 'go')).toBe('start');

    // Again, and stopped by GO: it stands within two squares of where it was, on track.
    await bar(page, 'go').tap();
    await engineOn(page, 18);
    await bar(page, 'go').tap();
    await expect.poll(() => data(page, 'go')).toBe('start');
    await standing(page);
    expect([17, 18, 19, 20]).toContain(Number(await data(page, 'train-at')));
  });

  test('a press held 800 ms on the standing engine sends it when the finger lifts, whatever is in her hand; the moving engine is no button', async ({ page }) => {
    for (const tool of ['track', 'rubber', 'turn']) {
      await test.step(tool, async () => {
        await open(page, row(8, 9, 10, 11, 12, 13));
        await rack(page, tool).tap();
        const at = Number(await data(page, 'train-at'));
        const before = await laid(page);
        await trace(page, [await on(page, at)], 800);
        await running(page);
        expect(await laid(page)).toEqual(before);
        // It is moving now: a tap on the square it is on is a tap on that square, and it rides on.
        await engineOn(page, 11);
        await cell(page, 11).tap();
        await page.waitForTimeout(400);
        expect(await data(page, 'train')).toBe('running');
        expect(await laid(page)).toContain(11);
        expect(await data(page, 'go')).toBe('stop');
      });
    }
  });

  test('where a ride left the train, a finger that lands on the last square of her line and slides on lays track, and sends nothing', async ({ page }) => {
    await open(page, row(17, 18, 19));
    // Parked at the end of its ride: her finger lands on the end of the line and draws it on.
    await bar(page, 'go').tap();
    await running(page);
    await standing(page);
    const end = Number(await data(page, 'train-at')) >= 18 ? 19 : 17;
    const way = end === 19 ? [20, 21, 22] : [16];
    // At once, as she would: the train may still be hopping round.
    await trace(page, [await on(page, end), await on(page, way[way.length - 1])]);
    await expect.poll(() => laid(page)).toEqual([...way, 17, 18, 19].sort((a, b) => a - b));
    await page.waitForTimeout(800);
    expect(await data(page, 'train')).toBe('standing');
  });

  test('the same with the engine itself on that last square, held a while before she slides', async ({ page }) => {
    await open(page, row(17, 18, 19, 20, 21));
    await bar(page, 'go').tap();
    // Stopped by GO as it comes to the end: the engine stands on the last square.
    const last = Number(await page.waitForFunction((root) => {
      const on = document.querySelector(root)?.getAttribute('data-train-on');
      return on === '20' ? '21' : on === '18' ? '17' : null;
    }, ROOT, { polling: 'raf' }).then((h) => h.jsonValue()));
    await bar(page, 'go').tap();
    await standing(page);
    await page.waitForTimeout(700);
    const at = Number(await data(page, 'train-at'));
    test.info().annotations.push({ type: 'stood on', description: `${at}, the end is ${last}` });
    // On a slow machine the tap may come a square late; then the finger still starts on the engine's own square.
    const out = last === 21 ? 23 : 16;
    const from = await on(page, at);
    await trace(page, [from, from, await on(page, out)]);
    await expect.poll(() => laid(page)).toContain(out);
    await page.waitForTimeout(800);
    expect(await data(page, 'train')).toBe('standing');
  });
});

test.describe('building while it rides', () => {
  test('a piece laid ahead of it: the ride goes on over it', async ({ page }) => {
    await open(page, row(8, 9, 10, 11, 12));
    await bar(page, 'go').tap();
    await running(page);
    const passed = await follow(page);
    // Track beyond the end, wherever the train is by now.
    await cell(page, 13).tap();
    await cell(page, 14).tap();
    await expect.poll(async () => (await passed()).includes(14), { timeout: waitFor(15_000) }).toBe(true);
    await standing(page, 20_000);
    expect(await laid(page)).toEqual([8, 9, 10, 11, 12, 13, 14]);
  });

  test('a piece lifted ahead of it: the ride turns back at the gap', async ({ page }) => {
    await open(page, row(8, 9, 10, 11, 12, 13, 14, 15));
    await rack(page, 'rubber').tap();
    const passed = await follow(page);
    await bar(page, 'go').tap();
    await engineOn(page, 10);
    await cell(page, 14).tap();
    await expect(cell(page, 13)).toHaveAttribute('data-mark', 'end', { timeout: waitFor(10_000) });
    await standing(page, 20_000);
    expect(await laid(page)).toEqual([8, 9, 10, 11, 12, 13, 15]);
    const way = await passed();
    expect(way).toContain(13);
    expect(way).not.toContain(14);
    expect(way).not.toContain(15);
  });

  test('a switch flipped ahead of it: the ride takes the other branch', async ({ page }) => {
    // Along row 2, with a switch at 12 set straight on; its other branch goes to 20 or to 4.
    await open(page, [...row(8, 9, 10, 11), p(12, 'switch', 0, 0), ...row(13, 14), p(20, 'straight', 1), p(4, 'straight', 1)]);
    const passed = await follow(page);
    await bar(page, 'go').tap();
    await engineOn(page, 9);
    await cell(page, 12).tap();
    await expect(cell(page, 12)).toHaveAttribute('data-to', '1');
    await expect.poll(async () => (await passed()).some((at) => at === 20 || at === 4), { timeout: waitFor(15_000) }).toBe(true);
    const way = await passed();
    // From 9 it came to the switch, and the next square was the branch, not the way straight on.
    const branch = way.findIndex((at) => at === 20 || at === 4);
    expect(way.slice(branch - 4, branch)).toEqual([9, 10, 11, 12]);
    await standing(page, 20_000);
  });

  test('the square under the moving engine wobbles under the Rubber and stays', async ({ page }) => {
    await open(page, row(8, 9, 10, 11, 12, 13, 14, 15));
    await rack(page, 'rubber').tap();
    await page.evaluate((root) => {
      const w = window as unknown as { __fx: string[] };
      w.__fx = [];
      new MutationObserver((records) => {
        for (const r of records) w.__fx.push((r.target as Element).className);
      }).observe(document.querySelector(root)!, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }, ROOT);
    await bar(page, 'go').tap();
    await engineOn(page, 11);
    // The press goes where the engine is at that very moment.
    const at = await page.evaluate((root) => {
      const dialog = document.querySelector(root)!;
      const at = Number(dialog.getAttribute('data-train-on'));
      const cell = dialog.querySelectorAll('button.cell')[at];
      const r = cell.getBoundingClientRect();
      const how = { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
      cell.dispatchEvent(new PointerEvent('pointerdown', how));
      cell.dispatchEvent(new PointerEvent('pointerup', how));
      return at;
    }, ROOT);
    expect(await laid(page)).toContain(at);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __fx: string[] }).__fx.some((c) => c.includes('fx-wobble')))).toBe(true);
    expect(await data(page, 'train')).toBe('running');
    await standing(page, 20_000);
  });
});

test('a loop laps until GO stops it', async ({ page }) => {
  await open(page, RING);
  const passed = await follow(page);
  await bar(page, 'go').tap();
  await expect.poll(async () => (await passed()).length, { timeout: waitFor(20_000) }).toBeGreaterThan(9);
  expect(await data(page, 'train')).toBe('running');
  await expect(page.locator(`${ROOT} [data-mark="end"]`)).toHaveCount(0);
  await bar(page, 'go').tap();
  await standing(page, 5000);
});

test('left alone for 30 seconds it never starts by itself; GO shows its ring after five, and loses it when the train goes', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await open(page, row(8, 9, 10, 11));
  // Her first touch of the page: the meadow under the table says its hello then, as a browser asks.
  await rack(page, 'track').tap();
  const go = bar(page, 'go');
  expect(await data(page, 'ready')).not.toBe('1');
  await expect(go).toHaveClass(/ready/, { timeout: waitFor(8000) });
  const at = await data(page, 'train-at');
  const said = (await spoken(page)).length;
  for (let s = 0; s < 6; s++) {
    await page.waitForTimeout(5000);
    expect([await data(page, 'train'), await data(page, 'train-at')]).toEqual(['standing', at]);
  }
  await expect(go).toHaveClass(/ready/);
  // The ring is no part of the button's own size, and it takes no press.
  expect(await go.evaluate((b) => getComputedStyle(b, '::before').pointerEvents)).toBe('none');
  await go.tap();
  await running(page);
  await expect(go).not.toHaveClass(/ready/);
  await standing(page, 20_000);
  // Not a word was said, by the wait or by the ride.
  expect((await spoken(page)).slice(said)).toEqual([]);
});

test('GO with loose pieces turns them to meet, and the train runs on what they make; with one piece it says no without a word', async ({ page }) => {
  await open(page, [p(8), p(9, 'straight', 1), p(10, 'straight', 1)]);
  await bar(page, 'go').tap();
  await running(page);
  await standing(page, 20_000);
  expect([8, 9, 10]).toContain(Number(await data(page, 'train-at')));
  await rack(page, 'rubber').tap();
  for (const at of [8, 9]) await cell(page, at).tap();
  await expect.poll(() => laid(page)).toEqual([10]);
  await page.waitForTimeout(800);
  await bar(page, 'go').tap();
  await page.waitForTimeout(1000);
  expect(await data(page, 'train')).toBe('standing');
});

test('the picture: nothing is left behind the train, and two seconds after the last press everything is at its rest place', async ({ page }) => {
  await open(page, [...row(8, 9, 10, 11, 12, 13, 14, 15), p(2, 'cottage'), p(30, 'tunnel')]);
  await page.waitForTimeout(500);
  await keep(page, 'still');
  // Pressed as fast as a hand goes, on everything that wobbles, dips, hops and shakes.
  for (let n = 0; n < 6; n++) {
    await cell(page, 30).tap();
    await cell(page, 2).tap();
    await bar(page, 'whistle').tap();
    await rack(page, 'track').tap();
  }
  await page.waitForTimeout(2000);
  const off = await page.locator(`${ROOT}, ${ROOT} *`).evaluateAll((els) =>
    els.flatMap((el) => {
      const s = getComputedStyle(el);
      const away = (s.transform !== 'none' && s.transform !== 'matrix(1, 0, 0, 1, 0, 0)') || (s.translate !== 'none' && s.translate !== '0px') || el.getAnimations().length > 0;
      return away ? [`${el.getAttribute('aria-label') ?? el.className}: ${s.transform} ${s.translate}`] : [];
    }),
  );
  expect(off).toEqual([]);
  expect(await unlike(page, 'still'), 'the table looks as it did before the presses').toBe(0);

  // In the middle of a ride the squares it has left are as they were: no line, no smear. (It stood on 8 and 9 before.)
  await bar(page, 'go').tap();
  await engineOn(page, 14);
  const left = await page.evaluate(
    ([root]) => {
      const dialog = document.querySelector(root)!;
      const c = dialog.querySelector('.track canvas') as HTMLCanvasElement;
      const k = c.width / c.getBoundingClientRect().width;
      const [box, a, b] = [c, ...[10, 11].map((n) => dialog.querySelectorAll('button.cell')[n])].map((el) => el.getBoundingClientRect());
      const [x0, x1, y0, y1] = [(a.left - box.left) * k, (b.right - box.left) * k, (a.top - box.top - a.height) * k, (a.bottom - box.top + a.height) * k].map(Math.round);
      const was = (window as unknown as { __kept: Record<string, ImageData> }).__kept.still.data;
      const now = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * c.width + x) * 4;
        if (Math.max(Math.abs(was[i] - now[i]), Math.abs(was[i + 1] - now[i + 1]), Math.abs(was[i + 2] - now[i + 2])) > 8) n++;
      }
      return n;
    },
    [ROOT] as const,
  );
  // A line left by one frame would be hundreds of pixels; a lone pixel of a shadow's edge may round another way.
  expect(left, 'pixels left changed behind the train').toBeLessThan(40);
});

test('Calm Mode: from stop to stop by fades, one pass, a steady ring, and nothing on the page moves', async ({ page }) => {
  await open(page, [...row(8, 9, 10, 11, 12, 13), p(3, 'cottage')], { calm: true });
  await page.evaluate(() => {
    const w = window as unknown as { __moves: number };
    w.__moves = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      w.__moves++;
      return animate.apply(this, args);
    };
  });
  const go = bar(page, 'go');
  await expect(go).toHaveClass(/ready/, { timeout: waitFor(8000) });
  // Steady: the ring is there, whole, and has no animation.
  expect(await go.evaluate((b) => [getComputedStyle(b, '::before').animationName, getComputedStyle(b, '::before').opacity])).toEqual(['none', '1']);
  const passed = await follow(page);
  await go.tap();
  await running(page);
  await standing(page, 25_000);
  const way = await passed();
  // The ends are among the places it was shown at, and it was not shown at every square.
  expect(way).toEqual(expect.arrayContaining([13]));
  expect(new Set(way).size).toBeLessThan(6);
  expect(await page.evaluate(() => (window as unknown as { __moves: number }).__moves)).toBe(0);
  expect(await page.evaluate((root) => document.querySelector(root)!.getAnimations({ subtree: true }).length, ROOT)).toBe(0);
});

test('Back in the middle of a ride closes the table, with no error and nothing left running', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, RING);
  await bar(page, 'friends').tap();
  await bar(page, 'go').tap();
  await engineOn(page, 9);
  await bar(page, 'back').tap();
  await expect(page.locator(ROOT)).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
  await expect(page.locator('#game')).toHaveAttribute('data-studio', 'none');
});
