import { expect, test, type Browser, type Page } from '@playwright/test';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { expectScene, tapDesign } from '../e2e/helpers';

/* PR screenshots for holiday decorating (PANT-1659): the decorate engine and its six activities, at 1180x820. */

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
type Pt = { x: number; y: number };
const NEXT: Pt = { x: 1110, y: 795 };
const TOOL_CAMERA: Pt = { x: 545, y: 178 };

interface Act {
  name: string;
  world: 'christmas' | 'hanukkah' | 'kwanzaa';
  door: Pt;
  zones: number;
  zone: string;
  at: Pt;
  kind: string;
  /** Moves into Hard before the shot (the guided steps). */
  hardMoves: number;
  /** Moves into Easy for the decorating shot (short of done: one tray tap, then each spot tap places a piece). */
  moves: number;
}

const ACTS: Act[] = [
  { name: 'bd01-trim-the-tree', world: 'christmas', door: { x: 460, y: 480 }, zones: 1, zone: 'gingerbread-lane', at: { x: 250, y: 530 }, kind: 'trim-tree', moves: 4, hardMoves: 4 },
  { name: 'bd02-gingerbread-house', world: 'christmas', door: { x: 460, y: 480 }, zones: 1, zone: 'gingerbread-lane', at: { x: 1010, y: 530 }, kind: 'gingerbread', moves: 4, hardMoves: 2 },
  { name: 'bd03-hanukkah-window', world: 'hanukkah', door: { x: 710, y: 520 }, zones: 1, zone: 'window-street', at: { x: 250, y: 530 }, kind: 'hanukkah-window', moves: 5, hardMoves: 4 },
  { name: 'bd04-kwanzaa-table', world: 'kwanzaa', door: { x: 200, y: 480 }, zones: 1, zone: 'harvest-yard', at: { x: 1010, y: 530 }, kind: 'kwanzaa-table', moves: 4, hardMoves: 3 },
  { name: 'bd05-sticker-scene', world: 'christmas', door: { x: 460, y: 480 }, zones: 2, zone: 'snow-yard', at: { x: 820, y: 620 }, kind: 'sticker-scene', moves: 5, hardMoves: 1 },
  { name: 'bd08-snow-friend', world: 'christmas', door: { x: 460, y: 480 }, zones: 2, zone: 'snow-yard', at: { x: 470, y: 640 }, kind: 'snow-friend', moves: 7, hardMoves: 5 },
];

const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/decorate-${name}.png` });

async function device(browser: Browser, done: string[] = []): Promise<Page> {
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true });
  // Headless Chromium has no voices; a stand-in "speaks" each line for 1 s so lines chain.
  await context.addInitScript((d) => {
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 1000);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    if (d.length && !localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 1, mode: 'easy', done: d }));
  }, done);
  return context.newPage();
}

async function walkTo(page: Page, a: Act): Promise<void> {
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(600);
  await tapDesign(page, a.door.x, a.door.y);
  await expectScene(page, `world:${a.world}`);
  const game = page.locator('#game');
  for (let i = 0; i < a.zones; i++) {
    const before = await game.getAttribute('data-scene');
    await expect(async () => {
      await tapDesign(page, NEXT.x, NEXT.y);
      await expect(game).not.toHaveAttribute('data-scene', before!, { timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
  }
  await expectScene(page, `world:${a.world}:${a.zone}`);
  await page.waitForTimeout(1800);
}

async function open(page: Page, a: Act): Promise<void> {
  await tapDesign(page, a.at.x, a.at.y);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${a.kind}:play`, { timeout: 10_000 });
  await page.waitForTimeout(1200);
}

/** Tap what the game marks as the next move, `n` times (or until the panel leaves play). */
async function play(page: Page, kind: string, n: number): Promise<void> {
  const g = page.locator('#game');
  for (let i = 0; i < n && (await g.getAttribute('data-activity')) === `${kind}:play`; i++) {
    const t = await g.getAttribute('data-target');
    if (t) {
      const [x, y] = t.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(700);
  }
}

test('capture holiday decorating at 1180x820', async ({ browser }) => {
  test.setTimeout(560_000);
  for (const a of ACTS) {
    // Stickers earned elsewhere, so the sticker scene has some of its own to place.
    const page = await device(browser, a.kind === 'sticker-scene' ? ['christmas/tree', 'christmas/count', 'hanukkah/menorah', 'kwanzaa/kinara', 'christmas/gingerbread-house'] : []);
    await walkTo(page, a);
    if (a.zone === 'snow-yard' && a.kind === 'sticker-scene') await shot(page, 'snow-yard-zone');
    await open(page, a);
    await shot(page, `${a.name}-1-easy`);
    const g = page.locator('#game');
    await play(page, a.kind, a.moves);
    await page.waitForTimeout(600);
    await shot(page, `${a.name}-2-decorating`);
    if (a.name === 'bd01-trim-the-tree') {
      await tapDesign(page, TOOL_CAMERA.x, TOOL_CAMERA.y);
      await expect(g).toHaveAttribute('data-picture', 'saved');
      await page.waitForTimeout(500);
      await shot(page, 'engine-camera-saved');
    }
    await play(page, a.kind, 60);
    await expect(g).toHaveAttribute('data-activity', `${a.kind}:done`, { timeout: 20_000 });
    await page.waitForTimeout(900);
    await shot(page, `${a.name}-3-star`);
    await expect(g).toHaveAttribute('data-activity', 'none', { timeout: 15_000 });
    await page.waitForTimeout(2600);

    // Hard: the guided steps, a few moves in.
    await open(page, a);
    await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
    await expect(g).toHaveAttribute('data-mode', 'hard');
    await expect(g).toHaveAttribute('data-activity', `${a.kind}:play`);
    await page.waitForTimeout(1500);
    await play(page, a.kind, a.hardMoves);
    await page.waitForTimeout(900);
    await shot(page, `${a.name}-4-hard`);
    await page.context().close();
  }
});
