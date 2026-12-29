import type { CDPSession } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { expect, test, waitFor, type Page } from './test';
import { DESIGN, expectScene, passGate, SPOTS } from './helpers';
import { parse, type Pt } from './trace';
import { TEST_GAME_GLOBAL } from '../../src/core/look';

/*
 * The game stays wide however the tablet is held (backlog t-125, docs/dev.md "The game stays wide").
 *
 * A touch tablet held upright, turned in mid-game, and a narrow desktop window. The browser here is a phone
 * browser (isMobile), which is what gives the page a screen that turns: upright is angle 0, wide is angle 90.
 * Fingers are real touches at places of the glass. STAY_WIDE_SHOTS=<folder> keeps a picture of every screen.
 */
const UPRIGHT = { width: 820, height: 1180 };
const WIDE = { width: 1180, height: 820 };
// `screen` too: the project's desktop screen is wide, and a narrow window on a wide screen is not turned.
test.use({ pinLook: null, viewport: UPRIGHT, screen: UPRIGHT, isMobile: true, hasTouch: true });

const SHOTS = process.env.STAY_WIDE_SHOTS;
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

type Game = { input: { pointers: { active: boolean; isDown: boolean }[] } };
type Hooks = { __klaGame: Game; __klaOpenGame(world: string, id: string): boolean; __klaOpenStudio(id: string): boolean };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((key) => {
    (window as unknown as Record<string, unknown>)[key] = true;
  }, TEST_GAME_GLOBAL);
});

const turnOf = (page: Page): Promise<string | null> => page.locator('html').getAttribute('data-turn');

/** Where a design-px point of the game is on the glass, whichever way the page is turned. */
async function glass(page: Page, p: Pt): Promise<Pt> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const [u, v] = [p.x / DESIGN.width, p.y / DESIGN.height];
  const turn = await turnOf(page);
  if (turn === '90') return { x: box.x + (1 - v) * box.width, y: box.y + u * box.height };
  if (turn === '270') return { x: box.x + v * box.width, y: box.y + (1 - u) * box.height };
  return { x: box.x + u * box.width, y: box.y + v * box.height };
}

const finger = async (page: Page): Promise<CDPSession> => page.context().newCDPSession(page);
const land = (cdp: CDPSession, at: Pt) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
const move = (cdp: CDPSession, at: Pt) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at] });
const lift = (cdp: CDPSession) => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

async function tapGame(page: Page, p: Pt): Promise<void> {
  const at = await glass(page, p);
  await page.touchscreen.tap(at.x, at.y);
}

/** Slide a finger along points of the game, a step every ~28 design px. */
async function slide(page: Page, cdp: CDPSession, pts: Pt[]): Promise<void> {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 28));
    for (let k = 1; k <= steps; k++) await move(cdp, await glass(page, { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps }));
  }
}

/** The whole canvas is on the glass, and on a turned page it stands along the long side. */
async function whole(page: Page, name: string): Promise<void> {
  const seen = await page.evaluate(() => {
    const r = document.querySelector('#game canvas')!.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight };
  });
  expect(seen.left, name).toBeGreaterThanOrEqual(-1);
  expect(seen.top, name).toBeGreaterThanOrEqual(-1);
  expect(seen.right, name).toBeLessThanOrEqual(seen.w + 1);
  expect(seen.bottom, name).toBeLessThanOrEqual(seen.h + 1);
  const [long, short] = [Math.max(seen.right - seen.left, seen.bottom - seen.top), Math.min(seen.right - seen.left, seen.bottom - seen.top)];
  expect(long / short, name).toBeCloseTo(DESIGN.width / DESIGN.height, 1);
  expect(seen.bottom - seen.top > seen.right - seen.left, name).toBe((await turnOf(page)) !== '0');
}

async function fingersDown(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as Hooks).__klaGame.input.pointers.slice(1).filter((p) => p.active || p.isDown).length);
}

async function openGame(page: Page, world: string, id: string): Promise<void> {
  expect(await page.evaluate(([w, a]) => (window as unknown as Hooks).__klaOpenGame(w, a), [world, id])).toBe(true);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${id}:play`, { timeout: waitFor(45_000) });
}

test('opened upright: the loading screen and the village fill the long side of the glass', async ({ page }) => {
  // Before the script and the stylesheet: both held back, so only the loading screen's own inline styles can turn it.
  let go = (): void => {};
  const held = new Promise<void>((r) => (go = r));
  await page.route(/assets\/index-.*\.(js|css)$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('./?look=lantern', { waitUntil: 'commit' });
  await expect(page.locator('#boot')).toBeVisible({ timeout: waitFor(20_000) });
  expect(await turnOf(page)).toBeNull();
  const boot = (await page.locator('#boot').boundingBox())!;
  expect(boot).toEqual({ x: 0, y: 0, ...UPRIGHT });
  const bar = (await page.locator('#boot .boot-bar').boundingBox())!;
  expect(bar.height, 'the bar lies along the long side').toBeGreaterThan(bar.width * 3);
  await shot(page, 'loading-upright');
  go();
  await expectScene(page, 'home');
  expect(await turnOf(page)).toBe('90');
  await whole(page, 'home');
  await shot(page, 'home-upright');
});

test('a tap, today\'s path and the grown-ups\' area answer on a turned page, and a text box faces the keyboard', async ({ page }) => {
  test.slow();
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapGame(page, SPOTS.pathLantern);
  const trail = page.locator('#learning-trail');
  await expect(trail).toBeVisible({ timeout: waitFor(10_000) });
  expect((await trail.boundingBox())!).toEqual({ x: 0, y: 0, ...UPRIGHT });
  await shot(page, 'path-upright');
  await trail.getByRole('button', { name: 'Back to play' }).tap();
  await expect(trail).toBeHidden();

  const gate = async (name: string): Promise<void> => {
    await tapGame(page, SPOTS.grownUp);
    await expect(page.locator('#game')).toHaveAttribute('data-parent', 'gate', { timeout: waitFor(8_000) });
    await shot(page, name);
    await passGate(page);
  };
  await gate('gate-upright');
  const parent = page.locator('#parent');
  await shot(page, 'grown-ups-upright');
  await page.locator('#parent [data-tab="jump"]').tap();
  const search = page.locator('#parent .p-jump-search');
  // Turned like the rest until someone types: the box is a tall strip on the glass.
  let box = (await search.boundingBox())!;
  expect(box.height).toBeGreaterThan(box.width);
  await search.tap();
  await expect(parent).toHaveAttribute('data-upright', '');
  box = (await search.boundingBox())!;
  expect(box.width).toBeGreaterThan(box.height);
  expect((await parent.boundingBox())!).toEqual({ x: 0, y: 0, ...UPRIGHT });
  await page.keyboard.type('letters');
  await shot(page, 'typing-upright');
  // A keyboard that makes the window shorter than wide does not turn anything.
  await page.evaluate(() => {
    Object.defineProperty(document.documentElement, 'clientHeight', { get: () => 600, configurable: true });
    window.dispatchEvent(new Event('resize'));
  });
  expect(await turnOf(page)).toBe('90');
  await page.evaluate(() => {
    delete (document.documentElement as unknown as Record<string, unknown>).clientHeight;
  });
  // The first tap after typing still lands on what was under the finger.
  await page.locator('#parent [data-tab="kids"]').tap();
  await expect(page.locator('#parent .p-name')).toBeVisible();
  await expect(parent).toHaveAttribute('data-upright', '');
  await page.getByRole('button', { name: 'Back to play' }).tap();
  await expect(parent).toBeHidden();
  // The next one opens turned again.
  await tapGame(page, SPOTS.grownUp);
  await expect(parent).toBeVisible();
  expect(await parent.getAttribute('data-upright')).toBeNull();
  expect(await fingersDown(page)).toBe(0);
});

test('tracing goes on through a turn, with the finger down', async ({ page }) => {
  test.slow();
  await page.setViewportSize(WIDE);
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  expect(await turnOf(page)).toBe('0');
  await openGame(page, 'writing', 'warm-up-lines');
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-trace', /\d/, { timeout: waitFor(20_000) });
  await shot(page, 'tracing-wide');
  const road = parse((await game.getAttribute('data-trace'))!);
  const [start, end] = [road[0], road[road.length - 1]];
  const part = (f: number): Pt => ({ x: start.x + (end.x - start.x) * f, y: start.y + (end.y - start.y) * f });
  const at = async (): Promise<number> => {
    const [now] = parse((await game.getAttribute('data-target'))!);
    return Math.hypot(now.x - start.x, now.y - start.y) / Math.hypot(end.x - start.x, end.y - start.y);
  };
  const cdp = await finger(page);
  await land(cdp, await glass(page, start));
  await slide(page, cdp, [start, part(0.35)]);
  await expect.poll(at, { timeout: waitFor(8_000) }).toBeGreaterThan(0.2);
  const before = await at();

  await page.setViewportSize(UPRIGHT);
  await expect(page.locator('html')).toHaveAttribute('data-turn', '90');
  await whole(page, 'tracing, turned');
  await expect(game).toHaveAttribute('data-activity', 'warm-up-lines:play');
  // The finger never left: it goes on from where it was, on the same line.
  await slide(page, cdp, [part(0.35), part(0.7)]);
  await expect.poll(at, { timeout: waitFor(8_000) }).toBeGreaterThan(before + 0.15);
  await shot(page, 'tracing-upright');
  const line = await game.getAttribute('data-trace');
  await slide(page, cdp, [part(0.7), part(1)]);
  await lift(cdp);
  await expect.poll(() => game.getAttribute('data-trace'), { timeout: waitFor(15_000) }).not.toBe(line);
  expect(await fingersDown(page)).toBe(0);

  await page.setViewportSize(WIDE);
  await expect(page.locator('html')).toHaveAttribute('data-turn', '0');
  await whole(page, 'tracing, wide again');
  await expect(game).toHaveAttribute('data-activity', 'warm-up-lines:play');
});

test('a studio: a carry from the rack lands on the turned page, also when the tablet turns in mid-carry', async ({ page }) => {
  test.slow();
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  const open = (id: string) => page.evaluate((s) => (window as unknown as Hooks).__klaOpenStudio(s), id);
  await expect.poll(() => open('train'), { timeout: waitFor(10_000) }).toBe(true);
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  const inside = async (name: string): Promise<void> => {
    const b = (await dialog.boundingBox())!;
    const v = page.viewportSize()!;
    expect(b.x, name).toBeGreaterThanOrEqual(0);
    expect(b.y, name).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, name).toBeLessThanOrEqual(v.width);
    expect(b.y + b.height, name).toBeLessThanOrEqual(v.height);
    expect(b.height > b.width, name).toBe(v.height > v.width);
  };
  await inside('studio upright');
  await shot(page, 'studio-upright');

  // A piece follows the finger in the page's own directions, before and after a turn.
  const piece = dialog.locator('.train-rack button').first();
  const middle = async (): Promise<Pt> => {
    const b = (await piece.boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const cdp = await finger(page);
  const from = await middle();
  await land(cdp, from);
  const to = { x: from.x + 150, y: from.y + 60 };
  await move(cdp, { x: from.x + 70, y: from.y + 30 });
  await move(cdp, to);
  await expect.poll(async () => Math.hypot((await middle()).x - to.x, (await middle()).y - to.y), { timeout: waitFor(5_000) }).toBeLessThan(3);
  await page.setViewportSize(WIDE);
  await expect(page.locator('html')).toHaveAttribute('data-turn', '0');
  await inside('studio wide');
  // The same spot of the glass, as the browser counts it now.
  const now = { x: to.y, y: WIDE.height - to.x };
  await move(cdp, { x: now.x + 10, y: now.y });
  await expect.poll(async () => Math.hypot((await middle()).x - now.x - 10, (await middle()).y - now.y), { timeout: waitFor(5_000) }).toBeLessThan(3);
  await lift(cdp);
  await expect(piece).not.toHaveAttribute('style', /translate: \d/);
  await shot(page, 'studio-wide');
  expect(await fingersDown(page)).toBe(0);
});

test('turning the other way round, and upright again, never leaves the picture on its head', async ({ page }) => {
  await page.setViewportSize(WIDE);
  // Wide the other way up (angle 270), as a tablet reports it.
  await page.addInitScript(() => {
    const now = { angle: 270 };
    (window as unknown as Record<string, unknown>).__held = now;
    Object.defineProperty(ScreenOrientation.prototype, 'angle', { get: () => now.angle });
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.evaluate(() => ((window as unknown as { __held: { angle: number } }).__held.angle = 0));
  await page.setViewportSize(UPRIGHT);
  await expect(page.locator('html')).toHaveAttribute('data-turn', '270');
  await whole(page, 'turned the other way');
  await tapGame(page, SPOTS.pathLantern);
  await expect(page.locator('#learning-trail')).toBeVisible({ timeout: waitFor(10_000) });
});

test.describe('an upright phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } });
  test('the village, today\'s path and the gate fit', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    expect(await turnOf(page)).toBe('90');
    await whole(page, 'phone');
    await shot(page, 'phone-home');
    const fits = async (sel: string): Promise<void> => {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b.x, sel).toBeGreaterThanOrEqual(-1);
      expect(b.x + b.width, sel).toBeLessThanOrEqual(391);
      expect(b.y, sel).toBeGreaterThanOrEqual(-1);
      expect(b.y + b.height, sel).toBeLessThanOrEqual(845);
    };
    await tapGame(page, SPOTS.pathLantern);
    await expect(page.locator('#learning-trail')).toBeVisible({ timeout: waitFor(10_000) });
    await fits('#learning-trail .lt-card');
    await shot(page, 'phone-path');
    await page.locator('#learning-trail').getByRole('button', { name: 'Back to play' }).tap();
    await tapGame(page, SPOTS.grownUp);
    await expect(page.locator('#parent')).toBeVisible();
    await fits('#parent .p-gate');
    await shot(page, 'phone-gate');
  });
});

test.describe('a narrow desktop window', () => {
  test.use({ viewport: { width: 600, height: 900 }, screen: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false });
  test('is not turned and not covered: the game fits the width and takes a click', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    expect(await turnOf(page)).toBe('0');
    await whole(page, 'narrow window');
    const box = (await page.locator('#game canvas').boundingBox())!;
    expect(box.width).toBeGreaterThan(590);
    await shot(page, 'narrow-window');
    const at = await glass(page, SPOTS.pathLantern);
    await page.mouse.click(at.x, at.y);
    await expect(page.locator('#learning-trail')).toBeVisible({ timeout: waitFor(10_000) });
  });
});
