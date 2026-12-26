import { mkdirSync } from 'node:fs';
import { JIGSAW_BOARD, JIGSAW_LEVELS, JIGSAW_PEEK } from '../../src/core/activities/calm/jigsaw';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { DESIGN, expectScene, tapDesign } from '../e2e/helpers';
import { expect, test, waitFor, type Page } from '../e2e/test';

/*
 * Pictures of the jigsaw from the built game at 1180 x 820, for a look by eye (founder, 2026-12-26:
 * real puzzle pieces, and a way to see the finished picture). Run with
 *
 *   JIGSAW_SHOTS=<folder> npx playwright test --config playwright.media.config.ts tests/media/jigsaw.spec.ts
 *
 * It writes: each level at the start, a piece in the hand, a puzzle half done, the finished picture
 * up, the third miss's glow, a picked-up piece's ring, a puzzle from a saved My picture, and the
 * how-to card. Nothing is written into the repo unless JIGSAW_SHOTS points there.
 */

const OUT = process.env.JIGSAW_SHOTS ?? 'test-results/jigsaw-shots';

type Hooks = {
  __klaOpenGame(world: string, id: string): boolean;
  __klaGame: {
    scene: {
      getScene(k: string): {
        svc: {
          progress: { setLevel(w: string, a: string, k: string, l: number): void };
          pictures: { save(activity: string, scene: Record<string, string>, pieces: unknown[]): Promise<unknown> };
        };
        children: { list: { name: string; x: number; y: number; scaleX: number; input?: { enabled: boolean } }[] };
      };
    };
  };
};

async function open(page: Page): Promise<void> {
  const game = page.locator('#game');
  expect(await page.evaluate(() => (window as unknown as Hooks).__klaOpenGame('calm', 'jigsaw'))).toBe(true);
  await expect(game).toHaveAttribute('data-activity', 'jigsaw:play', { timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-jigsaw', /^(world|mine)$/, { timeout: waitFor(15_000) });
}

async function openAt(page: Page, level: number): Promise<void> {
  await open(page);
  await page.evaluate((l) => (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc.progress.setLevel('calm', 'jigsaw', 'jigsaw', l), level);
  await page.evaluate(() => (window as unknown as Hooks).__klaOpenGame('calm', 'jigsaw'));
  await expect(page.locator('#game')).toHaveAttribute('data-level', String(level + 1), { timeout: waitFor(15_000) });
  await expect(page.locator('#game')).toHaveAttribute('data-jigsaw', /^(world|mine)$/, { timeout: waitFor(15_000) });
  await page.waitForTimeout(1200);
}

/** The loose pieces, by id. */
const loose = (page: Page): Promise<{ id: number; x: number; y: number; scale: number }[]> =>
  page.evaluate(() =>
    (window as unknown as Hooks).__klaGame.scene
      .getScene('activity')
      .children.list.filter((o) => /^jigsaw-piece-\d+$/.test(o.name) && o.input?.enabled)
      .map((o) => ({ id: Number(o.name.slice('jigsaw-piece-'.length)), x: o.x, y: o.y, scale: o.scaleX }))
      .sort((a, b) => a.id - b.id),
  );

const home = (grid: number, id: number): { x: number; y: number } => {
  const cell = JIGSAW_BOARD.size / grid;
  return { x: JIGSAW_BOARD.x + ((id % grid) + 0.5) * cell, y: JIGSAW_BOARD.y + (Math.floor(id / grid) + 0.5) * cell };
};

/** Put a piece in by a tap on it and a tap on its place. */
async function place(page: Page, grid: number, id: number): Promise<void> {
  const piece = (await loose(page)).find((p) => p.id === id)!;
  await tapDesign(page, piece.x, piece.y);
  await tapDesign(page, home(grid, id).x, home(grid, id).y);
  await page.waitForTimeout(700);
}

test('pictures of the jigsaw at 1180 x 820', async ({ page }) => {
  test.setTimeout(waitFor(600_000));
  mkdirSync(OUT, { recursive: true });
  const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}.png` });
  const game = page.locator('#game');
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
  await page.goto('./');
  await expectScene(page, 'hub');

  // Each level as it opens.
  for (const level of JIGSAW_LEVELS.keys()) {
    await openAt(page, level);
    await shot(`0${level + 1}-level-${level + 1}-start`);
  }

  // Level 2: a piece in the hand over the board, then the puzzle half done.
  await openAt(page, 1);
  const first = (await loose(page))[4];
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (p: { x: number; y: number }) => ({ x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height });
  const cdp = await page.context().newCDPSession(page);
  const near = { x: home(3, 4).x + 46, y: home(3, 4).y - 38 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(first)] });
  for (let k = 1; k <= 10; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at({ x: first.x + ((near.x - first.x) * k) / 10, y: first.y + ((near.y - first.y) * k) / 10 })] });
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(300);
  await shot('04-piece-in-the-hand');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(700);
  for (const id of [0, 1, 3, 4, 8]) if ((await loose(page)).some((p) => p.id === id)) await place(page, 3, id);
  await page.waitForTimeout(600);
  await shot('05-mid-puzzle');

  // A piece picked up by a tap: its ring.
  const picked = (await loose(page))[0];
  await tapDesign(page, picked.x, picked.y);
  await page.waitForTimeout(400);
  await shot('06-picked-up-ring');
  await tapDesign(page, picked.x, picked.y);

  // The finished picture, up.
  await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
  await expect(game).toHaveAttribute('data-jigsaw-peek', 'open');
  await page.waitForTimeout(500);
  await shot('07-finished-picture-up');
  await tapDesign(page, 900, 500);
  await expect(game).toHaveAttribute('data-jigsaw-peek', 'closed');

  // The third miss: the piece's place glows in its shape.
  const lost = (await loose(page))[0];
  const other = (await loose(page))[1];
  for (let i = 0; i < 3; i++) {
    await tapDesign(page, lost.x, lost.y);
    await tapDesign(page, home(3, other.id).x, home(3, other.id).y);
    await page.waitForTimeout(450);
  }
  await expect(game).toHaveAttribute('data-hint', 'show');
  await shot('08-third-miss-glow');

  // One of her own saved pictures as the puzzle.
  await page.evaluate(async () => {
    const kinds = ['kite', 'bird', 'crab', 'shell', 'bucket', 'turtle'];
    const pieces = kinds.map((k, i) => ({ uid: i + 1, kind: `sticker-${k}`, x: 290 + (i % 3) * 180, y: 380 + Math.floor(i / 3) * 250, scale: 1.3, angle: i % 2 ? 8 : -6 }));
    await (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc.pictures.save('maker/sticker-scene', { backdrop: 'beach' }, pieces);
  });
  await expect(async () => {
    await openAt(page, 0);
    await expect(game).toHaveAttribute('data-jigsaw', 'mine', { timeout: 1_000 });
  }).toPass({ timeout: waitFor(180_000) });
  await page.waitForTimeout(800);
  await shot('09-my-picture');
  const mine = await loose(page);
  await place(page, 2, mine[0].id);
  await shot('10-my-picture-one-in');

  // The how-to card.
  await tapDesign(page, ACTIVITY_BAR.help.x, ACTIVITY_BAR.help.y);
  await expect(game).toHaveAttribute('data-tutorial', 'replay');
  await page.waitForTimeout(900);
  await shot('11-how-to-step-1');
  await expect(game).toHaveAttribute('data-tutorial-step', '2', { timeout: waitFor(30_000) });
  await page.waitForTimeout(1500);
  await shot('12-how-to-step-2');
});
