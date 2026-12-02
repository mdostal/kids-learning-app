import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';

/*
 * Holiday decorating (story K2, plan 5.5): the decorate engine and its six
 * activities (src/scenes/activities/maker). Each plays to its star at the
 * lowest level by tapping what the game marks in data-target, and closing
 * early gives no star.
 */

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

type Pt = { x: number; y: number };
const SIGN_NEXT: Pt = { x: 1110, y: 795 };
/** The toolbar and done button (src/scenes/activities/maker/DecorateEngine.ts TOOLS, DONE_AT). */
const TOOL = { undo: { x: 450, y: 178 }, camera: { x: 545, y: 178 }, pictures: { x: 640, y: 178 } } as const;
const DONE: Pt = { x: 1000, y: 738 };

interface Spot {
  world: 'christmas' | 'hanukkah' | 'kwanzaa';
  door: Pt;
  /** Zone screens to walk right through (1 = the second zone). */
  zones: number;
  zone: string;
  at: Pt;
  kind: string;
  intro: string;
  done: string;
}

const ACTIVITIES: Record<string, Spot> = {
  'trim-the-tree': { world: 'christmas', door: { x: 460, y: 480 }, zones: 1, zone: 'gingerbread-lane', at: { x: 250, y: 530 }, kind: 'trim-tree', intro: 'maker.tree.intro', done: 'maker.tree.done' },
  'gingerbread-house': { world: 'christmas', door: { x: 460, y: 480 }, zones: 1, zone: 'gingerbread-lane', at: { x: 1010, y: 530 }, kind: 'gingerbread', intro: 'maker.house.intro', done: 'maker.house.done' },
  'snow-friend': { world: 'christmas', door: { x: 460, y: 480 }, zones: 2, zone: 'snow-yard', at: { x: 470, y: 640 }, kind: 'snow-friend', intro: 'maker.snow.intro', done: 'maker.snow.done' },
  'sticker-scene': { world: 'christmas', door: { x: 460, y: 480 }, zones: 2, zone: 'snow-yard', at: { x: 820, y: 620 }, kind: 'sticker-scene', intro: 'maker.scene.intro', done: 'maker.scene.done' },
  window: { world: 'hanukkah', door: { x: 710, y: 520 }, zones: 1, zone: 'window-street', at: { x: 250, y: 530 }, kind: 'hanukkah-window', intro: 'maker.window.intro', done: 'maker.window.done' },
  table: { world: 'kwanzaa', door: { x: 200, y: 480 }, zones: 1, zone: 'harvest-yard', at: { x: 1010, y: 530 }, kind: 'kwanzaa-table', intro: 'maker.table.intro', done: 'maker.table.done' },
};

async function walkTo(page: Page, a: Spot): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await tapDesign(page, a.door.x, a.door.y);
  await expectScene(page, `world:${a.world}`);
  const game = page.locator('#game');
  for (let i = 0; i < a.zones; i++) {
    const before = await game.getAttribute('data-scene');
    // Tap the next sign until the walk starts (it waits while Nubbin is still walking in).
    await expect(async () => {
      await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
      await expect(game).not.toHaveAttribute('data-scene', before!, { timeout: 1_500 });
    }).toPass({ timeout: 15_000 });
  }
  await expectScene(page, `world:${a.world}:${a.zone}`);
}

async function open(page: Page, a: Spot): Promise<void> {
  // Tap the star until the panel opens (taps wait while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, a.at.x, a.at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${a.kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
}

/** Tap data-target until the panel closes (pieces from the tray, spots in the scene, then done). */
async function playToEnd(page: Page, kind: string): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < 80; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) break;
    const target = await game.getAttribute('data-target');
    if (target) {
      const [x, y] = target.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(350);
  }
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: 15_000 });
}

test.describe('Holiday decorating', () => {
  for (const [id, a] of Object.entries(ACTIVITIES)) {
    test(`${a.world}/${id}: decorates to the star in Easy`, async ({ page }) => {
      test.setTimeout(90_000);
      await walkTo(page, a);
      const game = page.locator('#game');
      await open(page, a);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await playToEnd(page, a.kind);
      await expect(game).toHaveAttribute('data-stars', '1', { timeout: 8_000 });
      await expectScene(page, `world:${a.world}:${a.zone}`);
      const heard = await spoken(page);
      expect(heard).toContain(said(a.intro));
      expect(heard).toContain(said(a.done));
      expect(heard).toContain(said('maker.ready'));
    });

    test(`${a.world}/${id}: closing early gives no star`, async ({ page }) => {
      await walkTo(page, a);
      const game = page.locator('#game');
      await open(page, a);
      await page.waitForTimeout(500);
      await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
      await expect(game).toHaveAttribute('data-activity', 'none');
      await page.waitForTimeout(500);
      await expect(game).toHaveAttribute('data-stars', '0');
    });
  }

  test('done waits for five pieces; undo, the camera and reopening a saved picture', async ({ page }) => {
    test.setTimeout(90_000);
    const a = ACTIVITIES['trim-the-tree'];
    await walkTo(page, a);
    const game = page.locator('#game');
    await open(page, a);
    await page.waitForTimeout(500);
    // Too early: done asks for more.
    await tapDesign(page, DONE.x, DONE.y);
    await expect.poll(async () => spoken(page)).toContain(said('maker.more'));
    // Place three pieces by following the target (tray, then spots).
    for (let placed = 0; placed < 3; ) {
      const [x, y] = (await game.getAttribute('data-target'))!.split(',').map(Number);
      await tapDesign(page, x, y);
      await page.waitForTimeout(250);
      placed = Number(await game.getAttribute('data-pieces'));
    }
    await tapDesign(page, TOOL.undo.x, TOOL.undo.y);
    await expect(game).toHaveAttribute('data-pieces', '2');
    await tapDesign(page, TOOL.camera.x, TOOL.camera.y);
    await expect(game).toHaveAttribute('data-picture', 'saved');
    await expect.poll(async () => spoken(page)).toContain(said('maker.saved'));
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expect(game).toHaveAttribute('data-stars', '0');

    // Open it again: the saved picture comes back with its two pieces.
    await page.waitForTimeout(500);
    await open(page, a);
    await expect(game).toHaveAttribute('data-pieces', '0');
    await tapDesign(page, TOOL.pictures.x, TOOL.pictures.y);
    await expect(game).toHaveAttribute('data-picture', 'reopened');
    await expect(game).toHaveAttribute('data-pieces', '2');
    await expect.poll(async () => spoken(page)).toContain(said('maker.reopen'));
  });
});
