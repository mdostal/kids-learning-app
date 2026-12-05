import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { PUZZLE_PICTURES } from '../../src/core/activities/calm/jigsawPictures';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { DESIGN, enterPlace, expectScene, recordSpeech, spoken, SPOTS, tapDesign } from './helpers';

/*
 * Story K16 (PANT-1670): the Maker Barn's three activities, the jigsaw in
 * Cloud Meadow, and the seasonal tree in Nubbin's corner of the hub. Each
 * plays to its star at the lowest level by tapping what the game marks in
 * data-target, and closing early gives no star.
 */

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

type Pt = { x: number; y: number };
interface Spot {
  world: 'maker' | 'calm';
  at: Pt;
  kind: string;
  sticker: string;
  intro: string;
  done: string;
}

/** Activity spots (src/core/worlds.ts: the maker world, and the calm world's jigsaw). */
const ACTIVITIES: Record<string, Spot> = {
  'build-house': { world: 'maker', at: { x: 560, y: 520 }, kind: 'build-house', sticker: 'block-house', intro: 'maker.block-house.intro', done: 'maker.block-house.done' },
  'my-room': { world: 'maker', at: { x: 800, y: 600 }, kind: 'my-room', sticker: 'my-room', intro: 'maker.my-room.intro', done: 'maker.my-room.done' },
  'pattern-quilt': { world: 'maker', at: { x: 1000, y: 680 }, kind: 'pattern-quilt', sticker: 'quilt', intro: 'maker.pattern-quilt.intro', done: 'maker.pattern-quilt.done' },
  jigsaw: { world: 'calm', at: { x: 290, y: 520 }, kind: 'jigsaw', sticker: 'puzzle-piece', intro: 'calm.jigsaw.intro', done: 'calm.jigsaw.done' },
};

/** Cloud Meadow's memory game: its sign, and where the guide stands for it (src/core/worlds.ts). */
const MEMORY = { at: { x: 1000, y: 540 }, standAt: { x: 900, y: 650 } };

async function open(page: Page, at: Pt, kind: string): Promise<void> {
  // Tap the spot until the panel opens (taps wait while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
}

/** Tap data-target until the panel closes. */
async function playToEnd(page: Page, kind: string): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < 120; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) break;
    const target = await game.getAttribute('data-target');
    if (target) {
      const [x, y] = target.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(400);
  }
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(35_000) });
}

async function closeEarly(page: Page): Promise<void> {
  await page.waitForTimeout(500);
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', 'none');
  await page.waitForTimeout(500);
  await expect(page.locator('#game')).toHaveAttribute('data-stars', '0');
}

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));

test.describe('Maker Barn and the jigsaw (K16)', () => {
  for (const [id, a] of Object.entries(ACTIVITIES)) {
    test(`${a.world}/${id}: plays to the star in Easy`, async ({ page }) => {
      test.setTimeout(waitFor(150_000));
      await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
      await recordSpeech(page);
      await page.goto('./');
      await expectScene(page, 'hub');
      await enterPlace(page, a.world);
      const game = page.locator('#game');
      await open(page, a.at, a.kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      // With no pictures of the child's own yet, the puzzle is one of the jigsaw's full sticker scenes.
      if (a.kind === 'jigsaw') await expect(game).toHaveAttribute('data-jigsaw-picture', new RegExp(`^(${PUZZLE_PICTURES.map((p) => p.id).join('|')})$`));
      await playToEnd(page, a.kind);
      await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
      await expectScene(page, `world:${a.world}`);
      const heard = await spoken(page);
      expect(heard).toContain(said(a.intro));
      expect(heard).toContain(said(a.done));
      // The skill record has the round.
      const me = (await saved(page)).children[0];
      expect(me.done).toContain(`${a.world}/${id}`);
      expect(me.skills[`${a.world}/${id}`].rounds.length).toBeGreaterThan(0);
    });

    test(`${a.world}/${id}: closing early gives no star`, async ({ page }) => {
      await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
      await page.goto('./');
      await expectScene(page, 'hub');
      await enterPlace(page, a.world);
      await open(page, a.at, a.kind);
      await closeEarly(page);
    });
  }

  test('a game just closed opens again from the middle of its sign: the guide waits beside it, not on it', async ({ page }) => {
    // Cloud Meadow's memory game. The guide used to wait on its sign, and a tap on the guide only says hello.
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'calm');
    const game = page.locator('#game');
    await open(page, MEMORY.at, 'memory');
    await closeEarly(page);
    // The guide walked to the game's standing spot and is still there.
    await expect(game).toHaveAttribute('data-guide-rest', `${MEMORY.standAt.x},${MEMORY.standAt.y}`);
    // One tap on the sign's middle, no retries: it reaches the sign itself, not by way of the guide.
    await tapDesign(page, MEMORY.at.x, MEMORY.at.y);
    await expect(game).toHaveAttribute('data-activity', 'memory:play', { timeout: waitFor(10_000) });
    expect(await game.getAttribute('data-tap-passed')).toBeNull();
  });

  test('a sign the guide has walked onto is still opened by a tap on it', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'calm');
    const game = page.locator('#game');
    // A tap on the ground just under the sign: the guide walks there and its head covers the sign's middle.
    const ground = { x: MEMORY.at.x, y: MEMORY.at.y + 120 };
    await expect(async () => {
      await tapDesign(page, ground.x, ground.y);
      await expect(game).toHaveAttribute('data-guide-rest', `${ground.x},${ground.y}`, { timeout: 4_000 });
    }).toPass({ timeout: waitFor(20_000) });
    await tapDesign(page, MEMORY.at.x, MEMORY.at.y);
    await expect(game).toHaveAttribute('data-tap-passed', '1:activity-memory');
    await expect(game).toHaveAttribute('data-activity', 'memory:play', { timeout: waitFor(10_000) });
    // The guide named the game; it did not say hello.
    const hello = ['hello.1', 'hello.2', 'hello.3'].map((id) => said(`guide.${id}`));
    expect((await spoken(page)).filter((h) => hello.includes(h))).toHaveLength(0);
  });

  test('my room is saved for the child and shows through Nubbin\'s window', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'maker');
    const a = ACTIVITIES['my-room'];
    await open(page, a.at, a.kind);
    await playToEnd(page, a.kind);
    const me = (await saved(page)).children[0];
    expect(me.room.length).toBeGreaterThanOrEqual(1);

    await goToCorner(page);
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-room', String(me.room.length));
    const [win] = (await game.getAttribute('data-corner'))!.split(' ').map((p) => p.split(',').map(Number));
    await tapInHub(page, win[0], win[1]);
    await expect.poll(async () => spoken(page), { timeout: waitFor(15_000) }).toContain(said('maker.my-room.window'));
  });
});

/** From anywhere: into Cloud Meadow (the last door on Learning Lane) and back out, so Nubbin stands by the corner. */
async function goToCorner(page: Page): Promise<void> {
  await enterPlace(page, 'calm');
  await expect(async () => {
    await tapDesign(page, SPOTS.homeDoor.x, SPOTS.homeDoor.y);
    await expectScene(page, 'hub');
  }).toPass({ timeout: waitFor(20_000) });
}

/** Tap a spot given in hub coordinates, walking Nubbin until it is on screen. */
async function tapInHub(page: Page, x: number, y: number): Promise<void> {
  const game = page.locator('#game');
  const settled = async (): Promise<number> => {
    let last = NaN;
    for (let k = 0; k < 30; k++) {
      const now = Number((await game.getAttribute('data-scroll')) ?? 0);
      if (now === last) return now;
      last = now;
      await page.waitForTimeout(250);
    }
    return last;
  };
  for (let i = 0; i < 12; i++) {
    const sx = x - (await settled());
    if (sx > 120 && sx < DESIGN.width - 120) {
      await tapDesign(page, sx, y);
      return;
    }
    await tapDesign(page, sx <= 120 ? 160 : DESIGN.width - 160, 790);
    await page.waitForTimeout(2500);
  }
  throw new Error(`could not bring ${x},${y} on screen`);
}

async function openSeasonTree(page: Page): Promise<void> {
  const game = page.locator('#game');
  const [, tree] = (await game.getAttribute('data-corner'))!.split(' ').map((p) => p.split(',').map(Number));
  await expect(async () => {
    await tapInHub(page, tree[0], tree[1]);
    await expect(game).toHaveAttribute('data-activity', 'season-tree:play', { timeout: waitFor(6_000) });
  }).toPass({ timeout: waitFor(40_000) });
}

test.describe("Nubbin's corner: the seasonal tree (BD-10)", () => {
  test('in June the tree is summer; decorating it earns the summer badge in the hub', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-season-tree', 'summer');
    await goToCorner(page);
    await openSeasonTree(page);
    await expect(game).toHaveAttribute('data-mode', 'easy');
    await playToEnd(page, 'season-tree');
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-season-badge', 'summer', { timeout: waitFor(8_000) });
    await expect(game).toHaveAttribute('data-stars', '1');
    const me = (await saved(page)).children[0];
    expect(me.done).toContain('hub/season-tree-summer');
    expect(me.skills['hub/season-tree'].rounds.length).toBeGreaterThan(0);
    const heard = await spoken(page);
    expect(heard).toContain(said('maker.season-tree.intro.summer'));
    expect(heard).toContain(said('maker.season-tree.done'));
  });

  test('closing the tree early gives no badge', async ({ page }) => {
    test.setTimeout(waitFor(90_000));
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    await goToCorner(page);
    await openSeasonTree(page);
    await closeEarly(page);
    await expectScene(page, 'hub');
  });

  test('in December the corner tree is winter and Winter Lane keeps the Christmas door', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-season', 'winter');
    await expect(game).toHaveAttribute('data-season-tree', 'winter');
    // The corner sits past the end of Learning Lane, far from Winter Lane's doors.
    const [, tree] = (await game.getAttribute('data-corner'))!.split(' ').map((p) => p.split(',').map(Number));
    expect(tree[0]).toBeGreaterThan(2 * DESIGN.width);
  });

  test("a grown-up's season pick wins over the date", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('kla.season', 'autumn'));
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(page.locator('#game')).toHaveAttribute('data-season-tree', 'autumn');
  });
});
