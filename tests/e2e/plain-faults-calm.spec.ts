import { expect, test, waitFor, type Page } from './test';
import { readFileSync } from 'node:fs';
import { expectScene, playToEnd, recordSpeech, tapDesign } from './helpers';

/*
 * Plain faults of the calm games and puzzles (games deep dive, story 03, 2026-12-26).
 *
 * 1. Four calm games read their level one row too low: levels 1 and 2 were the same and the hardest
 *    row was never played. Here each saved level is opened and the row on screen is read; the hardest
 *    row is then played to its end, because nobody had ever played it.
 * 2. In five games every piece wrote a round to the child's record, so one sitting could jump two
 *    levels. Here a whole sitting is played and the rounds it added are counted: one.
 */

type Skill = { level: number; rounds: string[] };
type Hooks = {
  __klaOpenGame(world: string, id: string): boolean;
  __klaGame: { scene: { getScene(k: string): { svc?: { progress: { setLevel(w: string, a: string, k: string, l: number): void } } } } };
};

const CALM_ROWS = JSON.parse(readFileSync('content/calm/levels.json', 'utf8')) as { coloring: { pages: string[] }[] };

/** Errors the page threw, by page: the top rows had never run, so a test ends by checking there were none. */
const thrown = new WeakMap<Page, string[]>();

async function start(page: Page): Promise<void> {
  const errors: string[] = [];
  thrown.set(page, errors);
  page.on('pageerror', (e) => errors.push(e.message));
  await recordSpeech(page);
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
  await page.goto('./');
  await expectScene(page, 'hub');
}

/** Open a game over the home map, at the child's saved level. */
async function open(page: Page, world: string, id: string, kind: string): Promise<void> {
  expect(await page.evaluate(([w, a]) => (window as unknown as Hooks).__klaOpenGame(w, a), [world, id])).toBe(true);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(15_000) });
}

/** Put the child's record of a game on a level (counted from 0) and open the game again there. */
async function openAt(page: Page, world: string, id: string, kind: string, level: number): Promise<void> {
  await open(page, world, id, kind);
  await page.evaluate(([w, a, k, l]) => (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc!.progress.setLevel(w as string, a as string, k as string, l as number), [world, id, kind, level]);
  await open(page, world, id, kind);
  await expect(page.locator('#game')).toHaveAttribute('data-level', String(level + 1), { timeout: waitFor(15_000) });
}

const skill = (page: Page, key: string): Promise<Skill | undefined> =>
  page.evaluate((k) => (JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children?.[0]?.skills?.[k] as Skill | undefined) ?? undefined, key);

test.describe('each saved level of a calm game opens its own row', () => {
  test.setTimeout(waitFor(420_000));

  test('memory: 6 cards, 12 cards, 16 cards; the 16 are played to the end', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    for (const [level, cards] of [6, 12, 16].entries()) {
      await openAt(page, 'calm', 'memory', 'memory', level);
      await expect(game, `level ${level + 1}`).toHaveAttribute('data-cards', String(cards));
    }
    await playToEnd(page, 'memory', 200);
    expect(thrown.get(page)).toEqual([]);
  });

  test('mazes: 5 by 3, 8 by 3, then a made maze of 15 by 7 that is played to the end', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    for (const [level, size] of ['5x3', '8x3', '15x7'].entries()) {
      await openAt(page, 'calm', 'mazes', 'calm-maze', level);
      await expect(game, `level ${level + 1}`).toHaveAttribute('data-maze', `0:${size}`);
    }
    await playToEnd(page, 'calm-maze', 400);
    expect(thrown.get(page)).toEqual([]);
  });

  test('dot to dot: 10 dots, 20 dots, then by twos and a to z, played to the end', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    for (const [level, dots] of [/:ones:10$/, /:ones:20$/, /:twos:10$/].entries()) {
      await openAt(page, 'calm', 'dot-to-dot', 'dot-to-dot', level);
      await expect(game, `level ${level + 1}`).toHaveAttribute('data-dots', dots);
    }
    // The second picture of the top row is the letters, a to z.
    const seen = new Set<string>();
    for (let i = 0; i < 200 && (await game.getAttribute('data-activity')) === 'dot-to-dot:play'; i++) {
      seen.add(((await game.getAttribute('data-dots')) ?? '').split(':').slice(1).join(':'));
      const target = await game.getAttribute('data-target');
      if (target) {
        const [x, y] = target.split(',').map(Number);
        await tapDesign(page, x, y);
      }
      await page.waitForTimeout(450);
    }
    expect([...seen].sort()).toEqual(['letters:26', 'twos:10']);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(35_000) });
    expect(thrown.get(page)).toEqual([]);
  });

  test('tap to color: each level opens a page of its own row; a top-row page is colored to the end', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    for (const [level, row] of CALM_ROWS.coloring.entries()) {
      await openAt(page, 'calm', 'coloring', 'calm-coloring', level);
      await expect(game, `level ${level + 1}`).toHaveAttribute('data-page', new RegExp(`^(${row.pages.join('|')})$`));
    }
    await playToEnd(page, 'calm-coloring', 200);
    expect(thrown.get(page)).toEqual([]);
  });
});

test.describe('one sitting of a puzzle game writes one round', () => {
  test.setTimeout(waitFor(420_000));

  const GAMES = [
    { world: 'calm', id: 'jigsaw', kind: 'jigsaw' },
    { world: 'calm', id: 'mazes', kind: 'calm-maze' },
    { world: 'calm', id: 'coloring', kind: 'calm-coloring' },
    { world: 'maker', id: 'pattern-quilt', kind: 'pattern-quilt' },
  ] as const;

  for (const g of GAMES) {
    test(`${g.kind}: a whole clean sitting adds one round, right first time, and leaves her on her level`, async ({ page }) => {
      await start(page);
      await open(page, g.world, g.id, g.kind);
      await playToEnd(page, g.kind, 300);
      const rec = await skill(page, `${g.world}/${g.id}`);
      expect(rec?.rounds).toEqual(['first']);
      expect(rec?.level).toBe(0);
    });
  }

  test('decorate the tree: Easy and Hard are each one round a tree', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await open(page, 'christmas', 'tree', 'decorate');
    await expect(game).toHaveAttribute('data-mode', 'easy');
    await playToEnd(page, 'decorate', 120);
    expect((await skill(page, 'christmas/tree'))?.rounds).toEqual(['first']);
    expect((await skill(page, 'christmas/tree'))?.level).toBe(0);

    await openAt(page, 'christmas', 'tree', 'decorate', 1);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await playToEnd(page, 'decorate', 120);
    expect((await skill(page, 'christmas/tree'))?.rounds).toEqual(['first', 'first']);
  });
});
