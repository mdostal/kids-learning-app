import { expect, test, waitFor, type Page } from './test';
import { expectScene, holdDesign, openMap, recordSpeech, spoken, tapDesign, tapMapPlace, tapSpot, mapSpot } from './helpers';
import { answerCard } from './lantern-helpers';
import { finger, type Point } from '../../tools/table/core/finger';
import { lookLayout } from '../../src/ui/train/look';

/*
 * The Meadow Overlook train table on its new screen (train table redo, story tt-05): the layout as
 * the browser draws it at the three tablet sizes and on the small form, real fingers on the squares,
 * the rack and the bar, the way in from the sign and from the map, both lessons from start to
 * finish, the ride, the captions, the keys, and what the screen is made of.
 *
 * What needs no browser is in tests/unit/trainUi.test.ts (every rule of the screen on a bare page)
 * and tests/unit/trainSave.test.ts (the save, both ways with the released game). The table check's
 * finger part (tests/e2e/table-finger.spec.ts) presses everything with real touches as well.
 */
test.use({ viewport: { width: 1180, height: 820 } });

const ROOT = 'dialog.train';
const NAME = 'Meadow Overlook Train Table';
/** The three tablet sizes, and the square the story asks for at each. */
const SIZES = [
  { width: 1180, height: 820, square: 120 },
  { width: 1024, height: 768, square: 100 },
  { width: 960, height: 600, square: 92 },
] as const;
const LESSON_1 = ['straight', 'curve', 'bridge', 'tunnel'] as const;

type Child = Record<string, unknown>;
type Hooks = { __klaOpenStudio?: (id: string) => boolean };

/** The child who plays, set once before the game loads (a second load keeps what she did). */
async function child(page: Page, settings: Child): Promise<void> {
  await page.addInitScript((settings) => {
    if (sessionStorage.getItem('train-spec')) return;
    sessionStorage.setItem('train-spec', '1');
    localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], ...settings }] }));
  }, settings);
}

/** Open the table over the place showing, by the very steps its sign takes (src/main.ts __klaOpenStudio). */
async function byHook(page: Page) {
  await expect.poll(() => page.evaluate(() => (window as unknown as Hooks).__klaOpenStudio?.('train') ?? false), { timeout: waitFor(30_000) }).toBe(true);
  const table = page.locator(ROOT + '[open][data-mode]');
  await table.waitFor({ timeout: waitFor(15_000) });
  return table;
}

async function openTable(page: Page, settings: Child = {}) {
  await child(page, settings);
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  return byHook(page);
}

/** Walk to Cloud Meadow, where the table's sign stands at the top left. */
async function toTheSign(page: Page) {
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
}

const data = (page: Page, name: string) => page.locator(ROOT).getAttribute('data-' + name);
const bar = (page: Page, id: string) => page.locator(`${ROOT} .train-bar button[data-bar="${id}"]`);
const rack = (page: Page, id: string) => page.locator(`${ROOT} .train-rack button[data-item="${id}"]`);
const card = (page: Page, id: string) => page.locator(`${ROOT} .train-cards .card[data-card="${id}"]`);
const cell = (page: Page, at: number) => page.locator(`${ROOT} button.cell`).nth(at);
/** The squares that hold a piece, as "at kind". */
const laid = (page: Page) => page.locator(`${ROOT} button.cell`).evaluateAll((cells) => cells.flatMap((c, at) => (c.getAttribute('data-kind') ? [`${at} ${c.getAttribute('data-kind')}`] : [])));
/** The pieces as the save has them. */
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? '{}').children?.[0]?.train as { done: number; table: { at: number; kind: string; rot: number; to?: number }[] } | undefined);
const line = (ats: number[]) => ats.map((at) => `${at} straight`);

/** A point of a square: its middle, or a point `fx`, `fy` of the way across and down it. */
async function on(page: Page, at: number, fx = 0.5, fy = 0.5): Promise<Point> {
  const b = (await cell(page, at).boundingBox())!;
  return { x: b.x + b.width * fx, y: b.y + b.height * fy };
}
async function middle(page: Page, selector: string): Promise<Point> {
  const b = (await page.locator(selector).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** A real finger: down at the first point, along the others in small steps, and up. `during` runs while it is still down. */
async function trace(page: Page, points: Point[], during?: () => Promise<void>, stepPx = 10): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at.x, y: at.y }] : [] });
  await send('touchStart', points[0]);
  try {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / stepPx));
      for (let k = 1; k <= steps; k++) {
        await page.waitForTimeout(8);
        await send('touchMove', { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
      }
    }
    await during?.();
  } finally {
    await send('touchEnd');
    await cdp.detach();
  }
}

/**
 * Keep every class the table's things are given, and every move the page is asked to make, from the
 * moment the page loads. An answer shows for well under a second, and on a busy machine a check that
 * looks afterwards finds it gone; this way nothing is missed.
 */
async function watch(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __classes: string[]; __moves: string[] };
    w.__classes = [];
    w.__moves = [];
    const name = (el: Element) => el.getAttribute('aria-label') ?? el.className;
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as Element;
        if (!el.closest?.('dialog.train')) continue;
        for (const c of el.classList) w.__classes.push(`${name(el)}: ${c}`);
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      if (this.closest('dialog.train')) w.__moves.push(name(this));
      return animate.apply(this, args);
    };
  });
}
const classes = (page: Page) => page.evaluate(() => (window as unknown as { __classes: string[] }).__classes);
const moves = (page: Page) => page.evaluate(() => (window as unknown as { __moves: string[] }).__moves);
/** A thing whose name matches was given the class, at some time since the page loaded. */
const wasGiven = (page: Page, thing: RegExp, name: string) => expect.poll(async () => (await classes(page)).some((c) => thing.test(c) && c.endsWith(': ' + name)), { message: `${thing} was given ${name}` }).toBe(true);

/**
 * How many different pictures the table's canvas shows over `ms`, looked at every frame. A thing that
 * moves shows many; a ring that shows and goes shows three (before, with the ring, after).
 */
const pictures = (page: Page, ms: number) =>
  page.evaluate(
    async ([root, ms]) => {
      const canvas = document.querySelector(`${root} .track canvas`) as HTMLCanvasElement;
      // A half-size copy tells two pictures apart and is quick to read.
      const copy = document.createElement('canvas');
      copy.width = Math.round(canvas.width / 2);
      copy.height = Math.round(canvas.height / 2);
      const g = copy.getContext('2d')!;
      const seen = new Set<string>();
      const end = performance.now() + (ms as number);
      while (performance.now() < end) {
        g.clearRect(0, 0, copy.width, copy.height);
        g.drawImage(canvas, 0, 0, copy.width, copy.height);
        seen.add(copy.toDataURL());
        await new Promise((next) => requestAnimationFrame(next));
      }
      return seen.size;
    },
    [ROOT, ms] as const,
  );
/** Do `press` while the canvas is watched, and say how many different pictures it showed. */
async function picturesWhile(page: Page, press: () => Promise<unknown>, ms = 1200): Promise<number> {
  // The answer to the press before this one has gone first: it is not part of what this press shows.
  await expect(page.locator(`${ROOT} [class*="fx-"], ${ROOT} .sweeping`)).toHaveCount(0, { timeout: waitFor(5000) });
  await page.waitForTimeout(100);
  const watching = pictures(page, ms);
  await page.waitForTimeout(100);
  await press();
  return watching;
}

/** Every pressable thing that shows, with where it is. */
const pressables = (page: Page) =>
  page.locator(`${ROOT} button`).evaluateAll((buttons) =>
    buttons
      .filter((b) => !b.closest('[hidden]') && (b as HTMLElement).offsetParent !== null)
      .map((b) => {
        const r = b.getBoundingClientRect();
        return { name: b.getAttribute('aria-label') ?? '', group: b.classList.contains('cell') ? 'square' : b.closest('.train-bar') ? 'bar' : b.closest('.train-rack') ? 'rack' : 'card', x: r.x, y: r.y, w: r.width, h: r.height };
      }),
  );

test.describe('the layout, measured in the browser', () => {
  for (const hand of ['right', 'left'] as const) {
    test(`squares, bar and rack at 1180 by 820, 1024 by 768 and 960 by 600, for a ${hand}-handed child`, async ({ page }, info) => {
      test.slow();
      const table = await openTable(page, { hand, signWords: true, train: { done: 2, table: [] } });
      for (const size of SIZES) {
        const at = `${size.width} by ${size.height}`;
        await page.setViewportSize({ width: size.width, height: size.height });
        await expect.poll(() => data(page, 'square'), { message: at }).toBe(String(size.square));
        expect(await data(page, 'form')).toBe('tablet');
        const all = await pressables(page);
        const of = (group: string) => all.filter((b) => b.group === group);

        // The squares: 40 of them, each the size the table says.
        expect(of('square'), at).toHaveLength(40);
        for (const b of of('square')) expect([b.w, b.h], `${at}: ${b.name}`).toEqual([size.square, size.square]);
        // The bar: buttons of 88 by 88, and GO 120 by 88, in one row. The same for both hands.
        expect(of('bar').map((b) => b.name), at).toEqual(['Back', 'Say again', 'Cards', 'Friends', 'Whistle', 'Undo', 'New table', 'GO']);
        for (const b of of('bar')) expect([b.w, b.h], `${at}: ${b.name}`).toEqual(b.name === 'GO' ? [120, 88] : [88, 88]);
        expect(new Set(of('bar').map((b) => b.y)).size, at).toBe(1);
        const xs = of('bar').map((b) => b.x);
        expect(xs, at).toEqual([...xs].sort((a, b) => a - b));
        expect(xs[0], at).toBe(12);
        expect(xs[7] + 120, at).toBe(size.width - 12);
        // The words are inside their 88: under the picture, not under the button.
        const words = await page.locator(`${ROOT} .train-bar button`).evaluateAll((buttons) =>
          buttons.map((b) => {
            const [r, w] = [b.getBoundingClientRect(), b.querySelector('.word')!.getBoundingClientRect()];
            return { name: b.getAttribute('aria-label'), text: b.querySelector('.word')!.textContent, inside: w.width > 0 && w.left >= r.left && w.right <= r.right && w.top >= r.top && w.bottom <= r.bottom };
          }),
        );
        for (const w of words) expect(w, at).toEqual({ name: w.name, text: w.name, inside: true });
        // The rack: two columns of four items of 88, on the side of the hand she set.
        expect(of('rack').map((b) => b.name), at).toEqual(['Track', 'Switch', 'Bridge', 'Tunnel', 'Chime', 'Cottage', 'Turn', 'Rubber']);
        for (const b of of('rack')) expect([b.w, b.h], `${at}: ${b.name}`).toEqual([88, 88]);
        expect(new Set(of('rack').map((b) => b.x)).size, at).toBe(2);
        expect(new Set(of('rack').map((b) => b.y)).size, at).toBe(4);
        const [mat, items] = [of('square'), of('rack')];
        if (hand === 'right') expect(Math.min(...items.map((b) => b.x)), at).toBeGreaterThanOrEqual(Math.max(...mat.map((b) => b.x + b.w)));
        else expect(Math.max(...items.map((b) => b.x + b.w)), at).toBeLessThanOrEqual(Math.min(...mat.map((b) => b.x)));

        // No two pressable things overlap, all are inside the window, and none is in the bottom 12 px (nor in a bottom corner).
        for (const [i, a] of all.entries()) {
          expect(a.x >= 12 && a.y >= 12 && a.x + a.w <= size.width - 12, `${at}: ${a.name} is inside the window's margin`).toBe(true);
          expect(a.y + a.h, `${at}: ${a.name} keeps out of the bottom 12 px`).toBeLessThanOrEqual(size.height - 12);
          for (const b of all.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${at}: ${a.name} and ${b.name} overlap`).toBe(true);
        }
        // Each one is reached at its middle: nothing lies over it.
        const covered = await page.locator(`${ROOT} button`).evaluateAll((buttons) =>
          buttons.filter((b) => !b.closest('[hidden]')).flatMap((b) => {
            const r = b.getBoundingClientRect();
            return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === b ? [] : [b.getAttribute('aria-label')];
          }),
        );
        expect(covered, at).toEqual([]);
        // The dialog fills the window as the browser sizes it (100dvh) and keeps 12 px, or the device's safe area, round it.
        const frame = await table.evaluate((d) => {
          const [r, s] = [d.getBoundingClientRect(), getComputedStyle(d)];
          return { x: r.x, y: r.y, w: r.width, h: r.height, pad: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft] };
        });
        expect(frame, at).toEqual({ x: 0, y: 0, w: size.width, h: size.height, pad: ['12px', '12px', '12px', '12px'] });
        info.annotations.push({ type: 'size', description: `${at}, ${hand} hand: squares ${size.square}, bar 88 (GO 120 by 88), rack 2 by 4 of 88` });
      }
      // The dialog's height is the browser's own (100dvh), and its margin is 12 px or the device's safe-area inset.
      const rule = await page.evaluate(() => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).find((r) => (r as CSSStyleRule).selectorText === '.train')?.cssText ?? '');
      expect(rule).toContain('100dvh');
      for (const side of ['top', 'right', 'bottom', 'left']) expect(rule).toContain(`max(12px, env(safe-area-inset-${side}))`);

      // A lesson at the same three sizes: its bar closes up to five buttons, its rack holds its pieces.
      await bar(page, 'cards').tap();
      await card(page, 'lesson-1').tap();
      await expect(page.locator(ROOT)).toHaveAttribute('data-mode', 'lesson');
      for (const size of SIZES) {
        const at = `lesson, ${size.width} by ${size.height}`;
        await page.setViewportSize({ width: size.width, height: size.height });
        const square = lookLayout(size.width, size.height, { hand, cols: 6, rows: 4, lesson: LESSON_1 }).square;
        expect(square, at).toBeGreaterThanOrEqual(size.square);
        await expect.poll(() => data(page, 'square'), { message: at }).toBe(String(square));
        for (const b of (await pressables(page)).filter((b) => b.group === 'square')) expect([b.w, b.h], at).toEqual([square, square]);
        const all = await pressables(page);
        expect(all.filter((b) => b.group === 'bar').map((b) => b.name), at).toEqual(['Back', 'Say again', 'Cards', 'Whistle', 'GO']);
        expect(all.filter((b) => b.group === 'rack').map((b) => b.name), at).toEqual(['Straight', 'Curve', 'Bridge', 'Tunnel']);
        expect(all.filter((b) => b.group === 'square'), at).toHaveLength(24);
        for (const [i, a] of all.entries()) {
          expect(a.y + a.h, `${at}: ${a.name}`).toBeLessThanOrEqual(size.height - 12);
          for (const b of all.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${at}: ${a.name} and ${b.name} overlap`).toBe(true);
        }
      }
    });
  }

  test('a real tap at the middle of each of the forty squares lays a piece there, at each size', async ({ page }) => {
    test.slow();
    await openTable(page, { train: { done: 2, table: [] } });
    for (const size of SIZES) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await expect.poll(() => data(page, 'square')).toBe(String(size.square));
      for (let at = 0; at < 40; at++) {
        const p = await on(page, at);
        await page.touchscreen.tap(p.x, p.y);
      }
      await expect.poll(async () => (await laid(page)).length, { message: `${size.width} by ${size.height}` }).toBe(40);
      await bar(page, 'new').tap();
      await expect.poll(() => laid(page)).toEqual([]);
    }
  });

  test('the small form at 844 by 390: squares of 60 and all forty reached (a report: no size is failed)', async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 844, height: 390 });
    await openTable(page, { train: { done: 2, table: [] } });
    await expect.poll(() => data(page, 'form')).toBe('small');
    expect(await data(page, 'square')).toBe('60');
    const all = await pressables(page);
    const sizes = (group: string) => [...new Set(all.filter((b) => b.group === group).map((b) => `${b.w} by ${b.h}`))].join(', ');
    info.annotations.push({ type: 'small form', description: `844 by 390: squares ${sizes('square')}; bar ${sizes('bar')}; rack ${sizes('rack')}` });
    console.log(`train table, small form at 844 by 390: squares ${sizes('square')}; bar ${sizes('bar')}; rack ${sizes('rack')}`);
    // Reached: each square is the thing under its own middle, and a real tap there lays on it.
    for (let at = 0; at < 40; at++) {
      const p = await on(page, at);
      expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? '', p), `square ${at}`).toBe(await cell(page, at).getAttribute('aria-label'));
      await page.touchscreen.tap(p.x, p.y);
    }
    await expect.poll(async () => (await laid(page)).length).toBe(40);
    // Everything is inside the window.
    for (const b of all) expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= 844 && b.y + b.h <= 390, b.name).toBe(true);
    // The card tray and both lessons draw at this size too (their hills and stops are small here), and Back closes it.
    for (const lesson of ['lesson-1', 'lesson-2']) {
      await bar(page, 'cards').tap();
      await expect(page.locator(`${ROOT} .train-cards .card`)).toHaveCount(3);
      for (const c of await page.locator(`${ROOT} .train-cards .card`).all()) {
        const box = (await c.boundingBox())!;
        expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= 844 && box.y + box.height <= 390, lesson).toBe(true);
      }
      await card(page, lesson).tap();
      await expect(page.locator(ROOT)).toHaveAttribute('data-level', lesson === 'lesson-1' ? '1' : '2');
      expect(await data(page, 'square')).toBe('68');
    }
    await bar(page, 'back').tap();
    await expect(page.locator(ROOT)).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe('fingers on the squares', () => {
  test('a square acts when the finger lands: a press held 800 ms lays exactly one piece, before the lift', async ({ page }) => {
    await openTable(page, { train: { done: 2, table: [] } });
    const at = await on(page, 10);
    await trace(page, [at], async () => {
      // Still down, and already laid.
      await expect.poll(() => laid(page)).toEqual(['10 straight']);
      await page.waitForTimeout(800);
      expect(await laid(page)).toEqual(['10 straight']);
    });
    await page.waitForTimeout(400);
    expect(await laid(page)).toEqual(['10 straight']);
    expect((await saved(page))?.table).toEqual([{ at: 10, kind: 'straight', rot: 0 }]);
    expect(await data(page, 'undo')).toBe('1');
  });

  test('two fingers that land together each lay a piece; a finger that rests does nothing more', async ({ page }) => {
    await openTable(page, { train: { done: 2, table: [] } });
    const f = await finger(page);
    await f.together(await on(page, 2), await on(page, 29), 150);
    await expect.poll(() => laid(page)).toEqual(['2 straight', '29 straight']);
    expect(await data(page, 'undo')).toBe('2');
    // One finger rests for three seconds, trembling as a hand does: the one piece it laid on landing, and nothing more.
    await f.resting(await on(page, 36), 3000);
    await expect.poll(() => laid(page)).toEqual(['2 straight', '29 straight', '36 straight']);
    expect(await data(page, 'undo')).toBe('3');
    // While one finger rests on a square a second taps another: both are answered, the resting one first.
    await f.second(await on(page, 5), await on(page, 38), { restMs: 600 });
    await expect.poll(() => laid(page)).toEqual(['2 straight', '5 straight', '29 straight', '36 straight', '38 straight']);
    expect((await saved(page))?.table.map((p) => p.at)).toEqual([2, 5, 29, 36, 38]);
    expect(await data(page, 'undo')).toBe('5');
    await f.done();
  });

  test('a press that slips 20 px is a press, and a slide lays joined track on each empty square it enters', async ({ page }) => {
    await openTable(page, { train: { done: 2, table: [{ at: 12, kind: 'cottage', rot: 0 }] } });
    const f = await finger(page);
    const a = await on(page, 24);
    await f.slide(a, { x: a.x + 20, y: a.y + 6 });
    await expect.poll(() => laid(page)).toEqual(['12 cottage', '24 straight']);
    expect(await data(page, 'undo')).toBe('1');
    // Along row 2, through the cottage: the cottage stays, and every empty square gets track.
    await trace(page, [await on(page, 8), await on(page, 15)]);
    await expect.poll(() => laid(page)).toEqual([...line([8, 9, 10, 11]), '12 cottage', ...line([13, 14, 15]), '24 straight']);
    // One slide is one Undo step.
    expect(await data(page, 'undo')).toBe('2');
    await bar(page, 'undo').tap();
    await expect.poll(() => laid(page)).toEqual(['12 cottage', '24 straight']);
    // Landing on the end of a line and sliding on carries the line on, round a corner.
    await trace(page, [await on(page, 24), await on(page, 27), await on(page, 35)]);
    await expect.poll(() => laid(page)).toEqual(['12 cottage', '24 straight', '25 straight', '26 straight', '27 curve', '35 straight']);
    // The Rubber slid over them lifts each piece it passes, in one Undo step.
    await rack(page, 'rubber').tap();
    await trace(page, [await on(page, 24), await on(page, 27)]);
    await expect.poll(() => laid(page)).toEqual(['12 cottage', '35 straight']);
    await bar(page, 'undo').tap();
    await expect.poll(async () => (await laid(page)).length).toBe(6);
    await f.done();
  });

  // The two cases the story left open, on the real screen (squares of 120).
  test('a long line that sags 40 px off its row stays on its row', async ({ page }) => {
    await openTable(page, { train: { done: 2, table: [] } });
    // She lands low in the first square and is 40 px lower by the last: 16 px inside the row below.
    const from = await on(page, 8, 0.5, 0.8);
    const to = await on(page, 15, 0.5, 0.8);
    await trace(page, [from, { x: to.x, y: to.y + 40 }]);
    await expect.poll(() => laid(page)).toEqual(line([8, 9, 10, 11, 12, 13, 14, 15]));
  });

  test('a rounded corner that clips less than a quarter of the corner square lays the corner all the same', async ({ page }) => {
    await openTable(page, { train: { done: 2, table: [] } });
    // Along row 1 and down column 4, cutting the corner: the finger is never a quarter of a square inside square 3.
    await trace(page, [await on(page, 0), await on(page, 2, 0.6, 0.5), await on(page, 3, 0.1, 0.9), await on(page, 11, 0.5, 0.4), await on(page, 27)]);
    await expect.poll(() => laid(page)).toEqual(['0 straight', '1 straight', '2 straight', '3 curve', '11 straight', '19 straight', '27 straight']);
  });
});

test.describe('the rack and the bar under real fingers', () => {
  test('a tap picks; a dragged piece is laid only when let go inside a square; the tools are not dragged', async ({ page }) => {
    await watch(page);
    await openTable(page, { train: { done: 2, table: [{ at: 30, kind: 'tunnel', rot: 0 }] } });
    await expect(rack(page, 'track')).toHaveAttribute('aria-pressed', 'true');
    await rack(page, 'chime').tap();
    await expect(rack(page, 'chime')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(`${ROOT} .train-rack button[aria-pressed="true"]`)).toHaveCount(1);
    // Dragged onto a square: laid there, and her hand stays as it was.
    await trace(page, [await middle(page, `${ROOT} .train-rack button[data-item="bridge"]`), await on(page, 12)], undefined, 24);
    await expect.poll(() => laid(page)).toEqual(['12 bridge', '30 tunnel']);
    expect(await data(page, 'tool')).toBe('chime');
    // Let go on the bar, and in the gap between the table and the rack: nothing is laid.
    await trace(page, [await middle(page, `${ROOT} .train-rack button[data-item="tunnel"]`), await middle(page, `${ROOT} .train-bar button[data-bar="whistle"]`)], undefined, 24);
    const edge = await on(page, 7, 1, 0.5);
    await trace(page, [await middle(page, `${ROOT} .train-rack button[data-item="tunnel"]`), { x: edge.x + 4, y: edge.y }], undefined, 24);
    await page.waitForTimeout(300);
    expect(await laid(page)).toEqual(['12 bridge', '30 tunnel']);
    // The item goes back to its place.
    expect(await rack(page, 'tunnel').evaluate((b) => (b as HTMLElement).style.translate)).toBe('');
    // A tool dragged over a piece does nothing to it, and is not taken in hand.
    await trace(page, [await middle(page, `${ROOT} .train-rack button[data-item="turn"]`), await on(page, 30)], undefined, 24);
    await page.waitForTimeout(300);
    expect(await cell(page, 30).getAttribute('data-rot')).toBe('0');
    expect(await data(page, 'tool')).toBe('chime');
    expect(await laid(page)).toEqual(['12 bridge', '30 tunnel']);

    // Turn on an empty square: the tool's picture blinks at her finger and the Track item hops.
    await rack(page, 'turn').tap();
    await trace(page, [await on(page, 5)], async () => {
      // While her finger is still down.
      await wasGiven(page, /^row 1, column 6: empty/, 'fx-blink-turn');
      await wasGiven(page, /^Track/, 'hop');
    });
    expect(await laid(page)).toEqual(['12 bridge', '30 tunnel']);
    // The same for the Rubber, and each answer goes again by itself.
    await rack(page, 'rubber').tap();
    await cell(page, 6).tap();
    await wasGiven(page, /^row 1, column 7: empty/, 'fx-blink-rubber');
    await expect(page.locator(`${ROOT} [class*="fx-"], ${ROOT} .hop`)).toHaveCount(0, { timeout: waitFor(5000) });
    expect(await laid(page)).toEqual(['12 bridge', '30 tunnel']);
  });

  test('a bar button acts on a press and lift on that button; sliding off it cancels; Back closes with nothing pressed underneath', async ({ page }) => {
    const game = page.locator('#game');
    await openTable(page, { train: { done: 2, table: [] } });
    const friends = await middle(page, `${ROOT} .train-bar button[data-bar="friends"]`);
    // Down on Friends: nothing yet. Up on it: one friend aboard.
    await trace(page, [friends], async () => {
      await page.waitForTimeout(300);
      expect(await data(page, 'riders')).toBe('0');
    });
    await expect.poll(() => data(page, 'riders')).toBe('1');
    // A press that slips 20 px is still that press.
    await trace(page, [friends, { x: friends.x + 20, y: friends.y }]);
    await expect.poll(() => data(page, 'riders')).toBe('2');
    // Sliding off the button cancels: not Friends, and not the button the finger ended on.
    await trace(page, [friends, await middle(page, `${ROOT} .train-bar button[data-bar="cards"]`)]);
    await trace(page, [friends, await on(page, 3)]);
    await page.waitForTimeout(300);
    expect(await data(page, 'riders')).toBe('2');
    expect(await data(page, 'tray')).toBe('');
    expect(await laid(page)).toEqual([]);

    // Back, with a finger that stays down a while: the table closes when it lifts, and the place underneath is not pressed.
    await trace(page, [await middle(page, `${ROOT} .train-bar button[data-bar="back"]`)], () => page.waitForTimeout(500));
    await expect(page.locator(ROOT)).toBeHidden();
    await expect(game).toHaveAttribute('data-studio', 'none');
    await page.waitForTimeout(1200);
    await expectScene(page, 'home');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(game).not.toHaveAttribute('data-map', '1');
  });

  test('a finger resting on New table or Undo while another opens a lesson does not change her railway when it lifts', async ({ page }) => {
    const table = [2, 3, 4, 5, 6].map((at) => ({ at, kind: 'straight', rot: 0 }));
    await openTable(page, { train: { done: 2, table } });
    // A step for Undo to take back.
    await cell(page, 7).tap();
    await expect.poll(async () => (await saved(page))?.table.length).toBe(6);
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchEnd', touchPoints: (Point & { id: number })[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    for (const id of ['new', 'undo']) {
      const resting = { ...(await middle(page, `${ROOT} .train-bar button[data-bar="${id}"]`)), id: 0 };
      await send('touchStart', [resting]);
      for (const next of [`${ROOT} .train-bar button[data-bar="cards"]`, `${ROOT} .train-cards .card[data-card="lesson-1"]`]) {
        const at = { ...(await middle(page, next)), id: 1 };
        await send('touchStart', [resting, at]);
        await page.waitForTimeout(80);
        await send('touchEnd', [at]);
        await page.waitForTimeout(300);
      }
      await expect.poll(() => data(page, 'mode')).toBe('lesson');
      await expect(bar(page, id)).toBeHidden();
      await send('touchEnd', []);
      await page.waitForTimeout(300);
      expect(await data(page, 'mode')).toBe('lesson');
      expect((await saved(page))?.table.length, `after the lift from ${id}`).toBe(6);
      await bar(page, 'cards').tap();
      await card(page, 'railway').tap();
      await expect.poll(async () => (await laid(page)).length).toBe(6);
    }
    await cdp.detach();
  });

  test('two fingers on two cards open one: the lift from a card already gone does nothing', async ({ page }) => {
    await openTable(page, { train: { done: 2, table: [] } });
    await bar(page, 'cards').tap();
    const f = await finger(page);
    await f.second(await middle(page, `${ROOT} .card[data-card="lesson-1"]`), await middle(page, `${ROOT} .card[data-card="lesson-2"]`));
    await f.done();
    await expect.poll(() => data(page, 'mode')).toBe('lesson');
    await page.waitForTimeout(300);
    expect(await data(page, 'level')).toBe('2');
  });

  test('the press that opens the table is not a press on the table: from its sign, and from its tile on the map', async ({ page }) => {
    test.slow();
    const game = page.locator('#game');
    const untouched = async () => {
      const table = page.getByRole('dialog', { name: NAME });
      await expect(table).toBeVisible({ timeout: waitFor(15_000) });
      await expect(game).toHaveAttribute('data-studio', 'train');
      // The lift came down on the new screen, where a square or a button now lies under the finger.
      await page.waitForTimeout(1200);
      await expect(table).toBeVisible();
      expect(await laid(page)).toEqual([]);
      expect([await data(page, 'mode'), await data(page, 'undo'), await data(page, 'riders'), await data(page, 'tray'), await data(page, 'tool'), await data(page, 'train')]).toEqual(['free', '0', '0', '', 'track', 'standing']);
      expect(await saved(page)).toBeUndefined();
    };
    await page.goto('./?look=lantern');
    await toTheSign(page);
    // The sign, pressed as a finger presses it: down, held 800 ms, lifted.
    await holdDesign(page, 200, 230, 800);
    await untouched();
    await bar(page, 'back').tap();
    await expect(page.locator(ROOT)).toBeHidden();
    await expectScene(page, 'world:calm');

    // The tile on Cloud Meadow's card on the map.
    await openMap(page);
    await tapSpot(page, mapSpot('calm'));
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    const entry = ((await game.getAttribute('data-map-studios')) ?? '').split(' ').find((s) => s.startsWith('train@'));
    const [x, y] = entry!.split('@')[1]!.split(',').map(Number);
    await holdDesign(page, x!, y!, 800);
    await untouched();
  });

  test('after fingers have played on the table, the meadow under it still answers a finger', async ({ page }) => {
    test.slow();
    // The game counts three fingers at most. A touch on the table that it heard land and never heard lift
    // it would count as down for good, and after three it would answer no finger at all.
    await page.goto('./?look=lantern');
    await toTheSign(page);
    await holdDesign(page, 200, 230, 150);
    const table = page.locator(ROOT + '[open][data-mode]');
    await table.waitFor({ timeout: waitFor(15_000) });
    // The first of them lands where the meadow's way home lies under the table.
    await tapDesign(page, 180, 455);
    for (const at of [4, 5, 6, 7, 15]) await cell(page, at).tap();
    await rack(page, 'bridge').tap();
    await bar(page, 'friends').tap();
    await bar(page, 'whistle').tap();
    const pieces = await laid(page);
    expect(pieces.length).toBeGreaterThanOrEqual(5);
    await bar(page, 'back').tap();
    await expect(page.locator(ROOT)).toBeHidden();
    // She is still in the meadow, and stays: no finger is left down on the way home.
    await page.waitForTimeout(2500);
    await expectScene(page, 'world:calm');
    await expect(page.locator('#game')).toHaveAttribute('data-studio', 'none');
    // Her finger on the sign again: the meadow hears it and the table opens, as she left it.
    await holdDesign(page, 200, 230, 150);
    await table.waitFor({ timeout: waitFor(15_000) });
    expect(await laid(page)).toEqual(pieces);
    // And once more round, on the bar alone.
    for (const id of ['friends', 'whistle', 'friends', 'whistle']) await bar(page, id).tap();
    await bar(page, 'back').tap();
    await expect(page.locator(ROOT)).toBeHidden();
    await holdDesign(page, 200, 230, 150);
    await table.waitFor({ timeout: waitFor(15_000) });
  });
});

test('the first visit, both lessons from their first step to their last, and her railway kept', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  // She walks in by the sign: the game says nothing until a finger has touched it, as a browser asks.
  await page.goto('./?look=lantern');
  await toTheSign(page);
  await holdDesign(page, 200, 230, 150);
  const table = page.locator(ROOT + '[open][data-mode]');
  await table.waitFor({ timeout: waitFor(15_000) });
  const heard = (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000), message: words }).toContain(words);
  const times = async (words: string) => (await spoken(page)).filter((s) => s.includes(words)).length;

  // A first visit opens on her railway: an empty mat, the engine on its home mark, a dot on Cards.
  await heard('Build your own railway');
  expect(await data(page, 'mode')).toBe('free');
  expect(await laid(page)).toEqual([]);
  await expect(cell(page, 16)).toHaveAttribute('aria-label', 'row 3, column 1: the engine, on its home mark');
  const dot = bar(page, 'cards').locator('.dot');
  await expect(dot).toBeVisible();

  // The tray: My railway, Lesson 1, Lesson 2. Lesson 2 does not open until Lesson 1 is done.
  await bar(page, 'cards').tap();
  await expect(dot).toBeHidden();
  await expect(table.locator('.train-cards .card')).toHaveCount(3);
  for (const [id, name] of [['railway', 'My railway'], ['lesson-1', 'Lesson 1'], ['lesson-2', 'Lesson 2']]) await expect(card(page, id)).toHaveAttribute('aria-label', name);
  // (A touch at its middle: a test's tap would wait for the locked card to be switched on.)
  await expect(card(page, 'lesson-2')).toHaveAttribute('aria-disabled', 'true');
  const locked = await middle(page, `${ROOT} .train-cards .card[data-card="lesson-2"]`);
  await page.touchscreen.tap(locked.x, locked.y);
  await page.waitForTimeout(400);
  await expect(table.locator('.train-cards')).toBeVisible();
  expect(await data(page, 'mode')).toBe('free');
  await card(page, 'lesson-1').tap();
  await expect(table.locator('.train-cards')).toBeHidden();
  await expect(page.locator(ROOT)).toHaveAttribute('data-mode', 'lesson');

  // Lesson 1. The engine is at the first stop, nothing is in her hand, the gap and its piece glow.
  await heard('Slide a straight piece into it');
  expect(await data(page, 'train-at')).toBe('1');
  expect(await data(page, 'tool')).toBe('');
  await expect(cell(page, 2)).toHaveClass(/asked/);
  await expect(rack(page, 'straight')).toHaveClass(/asked/);
  // A press that is not on the gap lays nothing, and the cue is not said again for it.
  const cues = await times('Slide a straight piece');
  await cell(page, 20).tap();
  await cell(page, 0).tap();
  await page.waitForTimeout(500);
  expect(await data(page, 'step')).toBe('0');
  expect(await times('Slide a straight piece')).toBe(cues);
  // The wrong piece: not laid, her hand is emptied, the cue is said again.
  await rack(page, 'curve').tap();
  await cell(page, 2).tap();
  await expect.poll(() => times('Slide a straight piece')).toBe(cues + 1);
  expect(await cell(page, 2).getAttribute('data-kind')).toBe('');
  expect(await data(page, 'tool')).toBe('');
  // Say again shows the right piece going to its gap, and lays nothing.
  await bar(page, 'say').tap();
  await expect.poll(() => rack(page, 'straight').evaluate((b) => b.getAnimations().some((a) => a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some((k) => 'translate' in k)))).toBe(true);
  expect(await data(page, 'step')).toBe('0');
  // Step by step: straight, curve, bridge (dragged from the rack), tunnel (the gap alone).
  await rack(page, 'straight').tap();
  await cell(page, 2).tap();
  await heard('Put a curve in the corner');
  await rack(page, 'curve').tap();
  await cell(page, 5).tap();
  await heard('Lay the bridge');
  await trace(page, [await middle(page, `${ROOT} .train-rack button[data-item="bridge"]`), await on(page, 15)], undefined, 24);
  await heard('Lay the tunnel');
  await cell(page, 6).tap();
  await heard('The loop is closed');
  // The finished loop is ridden, and then Lesson 2 opens by itself.
  await expect(page.locator(ROOT)).toHaveAttribute('data-level', '2', { timeout: waitFor(30_000) });
  await heard('from the Bakery to the Reading Cabin');
  expect(await data(page, 'train-at')).toBe('6');
  expect((await saved(page))?.done).toBe(1);
  await expect(table.locator('.train-rack button')).toHaveCount(2);
  await rack(page, 'straight').tap();
  await cell(page, 7).tap();
  await rack(page, 'straight').tap();
  await cell(page, 8).tap();
  await heard('Tap the switch');
  await expect(cell(page, 10)).toHaveClass(/asked/);
  await cell(page, 10).tap();
  await heard('turns to Shell Shore');
  await rack(page, 'curve').tap();
  await cell(page, 4).tap();
  await heard('Every stop, and no dead ends');
  // Then her railway again, with Track in her hand.
  await expect(page.locator(ROOT)).toHaveAttribute('data-mode', 'free', { timeout: waitFor(30_000) });
  expect((await saved(page))?.done).toBe(2);
  await expect(rack(page, 'track')).toHaveAttribute('aria-pressed', 'true');

  // She builds. Laying, turning, flipping and lifting are sounds: none of their old lines is said.
  for (const at of [8, 9, 10]) await cell(page, at).tap();
  await rack(page, 'switch').tap();
  await cell(page, 25).tap();
  await rack(page, 'track').tap();
  await cell(page, 25).tap();
  await rack(page, 'rubber').tap();
  await cell(page, 10).tap();
  await bar(page, 'new').tap();
  await bar(page, 'undo').tap();
  await expect.poll(() => laid(page)).toEqual(['8 straight', '9 straight', '25 switch']);
  const said = (await spoken(page)).join(' ');
  for (const old of ['Click clack', 'Lifted off the table', 'A clean table', 'Lay some track first', 'Tap the glowing piece']) expect(said).not.toContain(old);

  // Kept: the same railway after the page is loaded again, in the save's own form.
  const before = await saved(page);
  expect(before).toEqual({ done: 2, table: [{ at: 8, kind: 'straight', rot: 0 }, { at: 9, kind: 'straight', rot: 0 }, { at: 25, kind: 'switch', rot: 0, to: 1 }] });
  await page.reload();
  await byHook(page);
  expect(await laid(page)).toEqual(['8 straight', '9 straight', '25 switch']);
  expect(await saved(page)).toEqual(before);
  // Both lessons are done: no dot on Cards, and Lesson 2's card opens.
  await expect(bar(page, 'cards').locator('.dot')).toBeHidden();
  await bar(page, 'cards').tap();
  await card(page, 'lesson-2').tap();
  await expect(page.locator(ROOT)).toHaveAttribute('data-level', '2');
});

test.describe('the train', () => {
  const RING = [{ at: 0, kind: 'curve', rot: 1 }, { at: 1, kind: 'curve', rot: 2 }, { at: 9, kind: 'curve', rot: 3 }, { at: 8, kind: 'curve', rot: 0 }];
  const LINE = [16, 17, 18, 19, 20].map((at) => ({ at, kind: at === 19 ? 'bridge' : 'straight', rot: 0 }));

  test('GO runs it along the track as a plain slide, and it stands where the ride ends; GO again stops it', async ({ page }) => {
    await watch(page);
    await openTable(page, { train: { done: 2, table: LINE } });
    expect(await data(page, 'train-at')).toBe('16');
    await bar(page, 'go').tap();
    await expect(page.locator(ROOT)).toHaveAttribute('data-train', 'running');
    expect(await data(page, 'ride-path')).toBe('16 17 18 19 20');
    await expect(page.locator(ROOT)).toHaveAttribute('data-train', 'standing', { timeout: waitFor(10_000) });
    expect(await data(page, 'train-at')).toBe('20');
    await expect(cell(page, 20)).toHaveAttribute('aria-label', 'row 3, column 5: the engine, on track, left to right');
    // A press on the engine is a press on GO; GO pressed while it runs stops it.
    await cell(page, 20).tap();
    await expect(page.locator(ROOT)).toHaveAttribute('data-train', 'running');
    await bar(page, 'go').tap();
    await expect(page.locator(ROOT)).toHaveAttribute('data-train', 'standing');
    expect(await laid(page)).toHaveLength(5);
    // New table sends the engine home.
    await bar(page, 'new').tap();
    await expect(page.locator(ROOT)).toHaveAttribute('data-train-at', '16');
    // With no track GO says no, and nothing runs.
    await bar(page, 'go').tap();
    await wasGiven(page, /^GO/, 'no');
    await wasGiven(page, /^Track/, 'hop');
    expect(await data(page, 'train')).toBe('standing');
    expect(await data(page, 'train-at')).toBe('16');
  });

  test('the riding train leaves the picture behind it as it was, and is itself in the picture', async ({ page }) => {
    // While the train rides, only the part of the canvas round it is painted again (src/ui/train/table.ts).
    const row = [8, 9, 10, 11, 12, 13, 14, 15].map((at) => ({ at, kind: 'straight', rot: 0 }));
    await openTable(page, { train: { done: 2, table: [...row, { at: 2, kind: 'cottage', rot: 0 }, { at: 18, kind: 'tunnel', rot: 0 }, { at: 21, kind: 'chime', rot: 0 }] } });
    /**
     * The canvas over squares `from` to `to` of one row (with what stands up into the row above): kept under `keep`, or set
     * beside what was kept under `than`. `far` counts the pixels an eye could tell apart (a channel more than 24 of 255 off),
     * `any` those that differ at all.
     */
    const look = (from: number, to: number, how: { keep?: string; than?: string }) =>
      page.evaluate(
        ([root, from, to, keep, than]) => {
          const dialog = document.querySelector(root as string) as HTMLElement;
          const canvas = dialog.querySelector('.track canvas') as HTMLCanvasElement;
          const cells = [...dialog.querySelectorAll('button.cell')];
          const [a, b, c] = [cells[from as number].getBoundingClientRect(), cells[to as number].getBoundingClientRect(), canvas.getBoundingClientRect()];
          const k = canvas.width / c.width;
          const px = canvas.getContext('2d')!.getImageData((a.left - c.left) * k, (a.top - a.height / 2 - c.top) * k, (b.right - a.left) * k, a.height * 1.5 * k).data;
          const kept = ((window as unknown as { __kept?: Record<string, Uint8ClampedArray> }).__kept ??= {});
          if (keep) kept[keep as string] = px;
          const was = kept[(than ?? keep) as string];
          let [far, any] = [0, 0];
          for (let i = 0; i < px.length; i += 4) {
            const off = Math.max(Math.abs(px[i] - was[i]), Math.abs(px[i + 1] - was[i + 1]), Math.abs(px[i + 2] - was[i + 2]), Math.abs(px[i + 3] - was[i + 3]));
            if (off > 24) far++;
            if (off) any++;
          }
          return { far, any, train: dialog.dataset.train };
        },
        [ROOT, from, to, how.keep ?? null, how.than ?? null] as const,
      );
    await expect(page.locator(`${ROOT} [class*="fx-"]`)).toHaveCount(0);
    await page.waitForTimeout(300);
    await look(9, 10, { keep: 'behind' });
    await look(12, 14, { keep: 'ahead' });
    await bar(page, 'go').tap();
    await expect(page.locator(ROOT)).toHaveAttribute('data-train', 'running');
    // Five and a half squares on (2.5 s of a 3.6 s ride): the engine is on the sixth square, its wagon on the fifth.
    await page.waitForTimeout(2475);
    const [behind, ahead] = [await look(9, 10, { than: 'behind' }), await look(12, 14, { than: 'ahead' })];
    expect(ahead.train, 'the ride is still on (a slow machine: the check below would say nothing)').toBe('running');
    // Where the train has been is as it was before the ride: nothing of it is left behind. (A soft shadow painted in part
    // can come out a few levels of 255 off where it was painted whole; no eye tells that, and the next whole paint evens it.)
    expect(behind.far, `pixels left changed behind the train (${behind.any} differ at all)`).toBe(0);
    // And where it is, it is drawn.
    expect(ahead.far).toBeGreaterThan(300);
    // When it has stopped the table is painted whole: the squares behind are as they were, to the pixel.
    await expect(page.locator(ROOT)).toHaveAttribute('data-train', 'standing', { timeout: waitFor(10_000) });
    await expect(page.locator(`${ROOT} [class*="fx-"]`)).toHaveCount(0);
    await expect.poll(async () => (await look(9, 10, { than: 'behind' })).any).toBe(0);
    expect(await data(page, 'train-at')).toBe('15');
  });

  test('Calm Mode: the train jumps, wobbles are rings that show and go, and nothing on the screen moves', async ({ page }) => {
    await watch(page);
    await openTable(page, { calm: true, train: { done: 2, table: [...RING, { at: 30, kind: 'tunnel', rot: 0 }] } });
    await expect(page.locator(ROOT)).toHaveClass(/calm/);
    // A wobble, a refusal, a hop, a press on the bar, an Undo, a sweep: each is a class (a ring drawn still), never a move.
    // The canvas itself is watched too: a wobble is the picture before, the picture with a ring, and the picture after.
    expect(await picturesWhile(page, () => cell(page, 30).tap()), 'a wobble in Calm Mode').toBeLessThanOrEqual(3);
    await wasGiven(page, /^row 4, column 7: tunnel/, 'fx-wobble');
    // A turned piece is there turned, with no spin on the way.
    await rack(page, 'turn').tap();
    expect(await picturesWhile(page, () => cell(page, 30).tap()), 'a turn in Calm Mode').toBeLessThanOrEqual(2);
    expect(await cell(page, 30).getAttribute('data-rot')).toBe('1');
    await rack(page, 'turn').tap();
    await cell(page, 5).tap();
    await wasGiven(page, /^Track/, 'hop');
    await bar(page, 'friends').tap();
    await wasGiven(page, /^Friends/, 'pressed');
    await rack(page, 'track').tap();
    await cell(page, 20).tap();
    await bar(page, 'undo').tap();
    // GO: no slide. The train is where the ride ends at once, and a ring shows where.
    expect(await picturesWhile(page, () => bar(page, 'go').tap()), 'a ride in Calm Mode').toBeLessThanOrEqual(3);
    await expect(page.locator(ROOT)).toHaveAttribute('data-ride', 'stopped');
    // Once round the ring, back to where it began.
    const path = ((await data(page, 'ride-path')) ?? '').split(' ');
    expect([...new Set(path)].sort()).toEqual(['0', '1', '8', '9']);
    expect(path[path.length - 1]).toBe(path[0]);
    expect(await data(page, 'train-at')).toBe(path[0]);
    expect(await data(page, 'train')).toBe('standing');
    await bar(page, 'cards').tap();
    await card(page, 'railway').tap();
    // New table: the pieces are gone, with no slide off the mat.
    expect(await picturesWhile(page, () => bar(page, 'new').tap()), 'a sweep in Calm Mode').toBeLessThanOrEqual(2);
    await expect.poll(() => laid(page)).toEqual([]);
    expect((await classes(page)).filter((c) => c.endsWith(': sweeping'))).toEqual([]);
    // Each answer goes again by itself, and in all of it the page was asked to move nothing.
    await expect(page.locator(`${ROOT} [class*="fx-"], ${ROOT} .hop, ${ROOT} .pressed, ${ROOT} .no`)).toHaveCount(0, { timeout: waitFor(5000) });
    expect(await moves(page)).toEqual([]);
    expect(await page.evaluate((root) => document.querySelector(root)!.getAnimations({ subtree: true }).length, ROOT)).toBe(0);
  });

  test('with Calm Mode off the same presses do move (the check above is not empty)', async ({ page }) => {
    await watch(page);
    await openTable(page, { train: { done: 2, table: [...RING, { at: 30, kind: 'tunnel', rot: 0 }] } });
    // The wobble moves the piece, the turn spins it, the train slides, and the swept pieces slide off the mat.
    expect(await picturesWhile(page, () => cell(page, 30).tap()), 'a wobble').toBeGreaterThan(3);
    await rack(page, 'turn').tap();
    expect(await picturesWhile(page, () => cell(page, 30).tap()), 'a turn').toBeGreaterThan(2);
    expect(await picturesWhile(page, () => bar(page, 'go').tap(), 2500), 'a ride').toBeGreaterThan(3);
    await bar(page, 'friends').tap();
    await expect.poll(async () => (await moves(page)).length).toBeGreaterThan(0);
    await expect(page.locator(ROOT)).toHaveAttribute('data-train', 'standing', { timeout: waitFor(10_000) });
    expect(await picturesWhile(page, () => bar(page, 'new').tap()), 'a sweep').toBeGreaterThan(2);
    await wasGiven(page, /^Table/, 'sweeping');
    await expect(page.locator(`${ROOT} .track`)).not.toHaveClass(/sweeping/, { timeout: waitFor(5000) });
  });
});

test('captions are inside the dialog: under the table where there is room, over the mat\'s bottom edge where there is not', async ({ page }) => {
  await recordSpeech(page, { hold: true });
  await openTable(page, { captions: true, train: { done: 2, table: [] } });
  const strip = page.locator(`${ROOT} .train-caption`);
  await expect(strip).toBeVisible();
  await expect(strip).toContainText('Build your own railway');
  const boxes = async () => {
    const [s, last] = [(await strip.boundingBox())!, (await cell(page, 39).boundingBox())!];
    return { top: s.y, bottom: s.y + s.height, mat: last.y + last.height };
  };
  // At 1180 by 820 there is room: the strip is under the table.
  let b = await boxes();
  expect(b.top).toBeGreaterThanOrEqual(b.mat);
  expect(b.bottom).toBeLessThanOrEqual(820);
  // At 960 by 600 there is not: it lies over the mat's bottom edge, inside the window.
  await page.setViewportSize({ width: 960, height: 600 });
  await expect.poll(() => data(page, 'square')).toBe('92');
  await bar(page, 'say').tap();
  await expect(strip).toBeVisible();
  b = await boxes();
  expect(b.top).toBeLessThan(b.mat);
  expect(b.bottom).toBeLessThanOrEqual(600);
  // Presses pass through it: a tap on the strip, over the bottom row, lays on the square underneath.
  const under = await on(page, 36, 0.5, 0.9);
  expect(under.y).toBeGreaterThan(b.top);
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? '', under)).toBe('row 5, column 5: empty');
  await page.touchscreen.tap(under.x, under.y);
  await expect.poll(() => laid(page)).toEqual(['36 straight']);
  // A screen reader is not told the strip: the line itself is being spoken.
  await expect(strip).toHaveAttribute('aria-hidden', 'true');
});

test('captions stay away when the child has them off', async ({ page }) => {
  await recordSpeech(page, { hold: true });
  await openTable(page, { train: { done: 2, table: [] } });
  await page.waitForTimeout(500);
  await expect(page.locator(`${ROOT} .train-caption`)).toBeHidden();
});

test('keys: the table is one tab stop, the arrows move among its squares, Enter and Space press', async ({ page }) => {
  await openTable(page, { train: { done: 2, table: [{ at: 25, kind: 'switch', rot: 0, to: 0 }] } });
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
  // Tab from the bar's last button comes to one square, and one more Tab leaves the table for the rack.
  await bar(page, 'go').focus();
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('row 1, column 1: empty');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('Track');
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('row 1, column 1: empty');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('row 2, column 2: empty');
  await page.keyboard.press('Enter');
  await expect.poll(() => laid(page)).toEqual(['9 straight', '25 switch']);
  expect(await focused()).toBe('row 2, column 2: track, left to right');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toMatch(/^row 4, column 2: switch, from left, set to /);
  const was = await focused();
  await page.keyboard.press('Space');
  await expect.poll(focused).not.toBe(was);
  expect(await cell(page, 25).getAttribute('data-to')).toBe('1');
  // The rack and the bar are real buttons with names: a key picks, and a key closes.
  await rack(page, 'rubber').focus();
  await page.keyboard.press('Enter');
  await expect(rack(page, 'rubber')).toHaveAttribute('aria-pressed', 'true');
  await bar(page, 'back').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(ROOT)).toBeHidden();
});

test('the picture is drawn by code on one canvas: no picture file, no emoji, and nothing fetched while she plays', async ({ page }) => {
  await openTable(page, { signWords: true, train: { done: 2, table: [{ at: 8, kind: 'straight', rot: 0 }, { at: 9, kind: 'straight', rot: 0 }, { at: 10, kind: 'bridge', rot: 0 }, { at: 30, kind: 'cottage', rot: 0 }] } });
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const made = await page.locator(ROOT).evaluate((d) => ({
    pictures: d.querySelectorAll('img, picture, svg, video, object').length,
    canvases: d.querySelectorAll('.track canvas').length,
    files: /url\(|\.png|\.webp|\.svg|\.jpe?g/.test(d.outerHTML) || [...d.querySelectorAll('*')].some((el) => getComputedStyle(el).backgroundImage.includes('url(')),
    emoji: /\p{Extended_Pictographic}/u.test(d.textContent ?? ''),
  }));
  expect(made).toEqual({ pictures: 0, canvases: 1, files: false, emoji: false });
  // The canvas holds a picture: many colours, and a laid square is not drawn like an empty one.
  const drawn = await page.locator(`${ROOT} .track canvas`).evaluate((c) => {
    const canvas = c as HTMLCanvasElement;
    const g = canvas.getContext('2d')!;
    const { data: px, width } = g.getImageData(0, 0, canvas.width, canvas.height);
    const colours = new Set<number>();
    for (let i = 0; i < px.length; i += 4 * 97) colours.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    return { colours: colours.size, width };
  });
  expect(drawn.colours).toBeGreaterThan(50);
  expect(drawn.width).toBeGreaterThan(900);
  // She plays: presses, a ride, the cards. Nothing is asked of the network.
  await cell(page, 20).tap();
  await bar(page, 'friends').tap();
  await bar(page, 'go').tap();
  await bar(page, 'whistle').tap();
  await bar(page, 'cards').tap();
  await card(page, 'lesson-1').tap();
  await cell(page, 2).tap();
  await page.waitForTimeout(1500);
  // Nothing leaves the device: whatever the page asked for, it asked of its own address.
  const home = new URL(page.url()).origin;
  expect(requests.filter((url) => !url.startsWith(home + '/') && !url.startsWith('data:') && !url.startsWith('blob:'))).toEqual([]);
  console.log(`train table: ${requests.length} request(s) while she played${requests.length ? ': ' + requests.join(', ') : ''}`);
});
