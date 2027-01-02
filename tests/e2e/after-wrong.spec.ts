import { expect, test, waitFor, type Page } from './test';
import { endSpeech, enterPlace, expectScene, openSign, recordSpeech, tapDesign } from './helpers';
import { drag, parse } from './trace';

/*
 * Two faults an independent review found in the listening and steady-motion work (2026-12-25), each
 * held here so it cannot come back:
 *
 * - the writing games listen for the pen on the whole scene, so the sheet that holds taps while the
 *   guide explains could not stop a stroke: it was drawn and judged over the explanation;
 * - a tile put on the wrong place glides home and then wiggles "no"; the wiggle was skipped, because
 *   the glide ends in the very frame its "then wiggle" timer fires and the steady helper will not
 *   start on a thing another move still owns.
 */

type Named = { name: string; x: number; y: number; list?: Named[] };

/**
 * The game's things by name, read from the game itself (only a test browser has it: TEST_GAME_GLOBAL).
 * Things held in a group that sits at 0, 0 (the train's cars) are found too.
 */
async function things(page: Page, prefix: string): Promise<Named[]> {
  return page.evaluate((p) => {
    const game = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Named[] } } } } }).__klaGame;
    const top = game.scene.getScene('activity').children.list;
    const all = top.flatMap((o) => [o, ...(Array.isArray(o.list) && o.x === 0 && o.y === 0 ? o.list : [])]);
    return all.filter((o) => typeof o.name === 'string' && o.name.startsWith(p)).map((o) => ({ name: o.name, x: o.x, y: o.y }));
  }, prefix);
}

/**
 * Where the thing called `name` is across, frame by frame, from before `act` until `ms` after it. The watch starts
 * first: on a slow machine a tap can return after the whole move it set off (360 ms) is over.
 */
async function watchX(page: Page, name: string, ms: number, act: () => Promise<void>): Promise<number[]> {
  await page.evaluate((name) => {
    const w = window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Named[] } } } }; __seenX: number[] | null };
    const thing = w.__klaGame.scene.getScene('activity').children.list.find((o) => o.name === name);
    const seen: number[] = [];
    w.__seenX = seen;
    const look = (): void => {
      if (w.__seenX !== seen) return;
      if (thing) seen.push(thing.x);
      requestAnimationFrame(look);
    };
    look();
  }, name);
  await act();
  await page.waitForTimeout(ms);
  return page.evaluate(() => {
    const w = window as unknown as { __seenX: number[] | null };
    const seen = w.__seenX ?? [];
    w.__seenX = null;
    return seen;
  });
}

async function withGame(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
}

test.describe('the pen waits too', () => {
  test.use({ pinListen: null });
  test.setTimeout(waitFor(180_000));

  test('a line drawn while the guide explains a writing game is not judged; the same line is, once it has been said', async ({ page }) => {
    await withGame(page);
    await recordSpeech(page, { hold: true });
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'writing');
    await expectScene(page, 'world:writing');
    const game = page.locator('#game');
    await openSign(page, { x: 560, y: 520 }, 'print-upper-lines');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-trace', /\d/, { timeout: waitFor(10_000) });
    const due = parse((await game.getAttribute('data-trace'))!);

    // The stroke drawn backwards is a mistake (a hint) when the game judges it. While the guide talks it is nothing.
    await drag(page, [...due].reverse());
    await expect(game).not.toHaveAttribute('data-hint', /say|show/);
    expect(Number((await game.getAttribute('data-held-taps')) ?? 0)).toBeGreaterThan(0);
    expect(await game.getAttribute('data-listen')).toBe('hold');

    // The explanation ends: the same line now counts.
    await expect(async () => {
      await endSpeech(page);
      expect(await game.getAttribute('data-listen')).toBe('open');
    }).toPass({ timeout: waitFor(40_000), intervals: [250] });
    await drag(page, [...due].reverse());
    await expect(game).toHaveAttribute('data-hint', /say|show/, { timeout: waitFor(10_000) });
  });
});

test.describe('a wrong drop still gets its "no"', () => {
  test.setTimeout(waitFor(180_000));

  test('shape sort: a block put in the wrong hole wiggles once it is home, and ends at home', async ({ page }) => {
    await withGame(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    // Straight into the game (the shape shop is two walks into Counting Cove).
    const opened = await page.evaluate(() => {
      const w = window as unknown as { __klaGames(): { worldId: string; activityId: string }[]; __klaOpenGame(world: string, id: string): boolean };
      const spot = w.__klaGames().find((g) => g.activityId === 'shape-sort');
      return spot ? w.__klaOpenGame(spot.worldId, spot.activityId) : false;
    });
    expect(opened).toBe(true);
    await expect(game).toHaveAttribute('data-activity', 'shape-sort:play', { timeout: waitFor(15_000) });
    await expect.poll(async () => (await things(page, 'block-')).length, { timeout: waitFor(15_000) }).toBeGreaterThan(0);

    // Find a wrong hole by trying: a block, then a hole. A right one just drops in.
    let wiggled: { home: number; seen: number[] } | null = null;
    for (let tries = 0; tries < 24 && !wiggled; tries++) {
      const blocks = await things(page, 'block-');
      const holes = await things(page, 'hole-');
      const block = blocks[Math.floor(tries / holes.length) % blocks.length];
      const hole = holes[tries % holes.length];
      await tapDesign(page, block.x, block.y);
      // A block that was picked up by a tap is over its own place, so only the wiggle moves it across.
      const seen = await watchX(page, block.name, 1300, () => tapDesign(page, hole.x, hole.y));
      if ((await game.getAttribute('data-hint')) === 'say' && seen.length > 0) wiggled = { home: block.x, seen };
      else await page.waitForTimeout(300);
    }
    expect(wiggled, 'no wrong hole was found to try').not.toBeNull();
    const { home, seen } = wiggled!;
    // It left home by a clear step (the wiggle is 12 px each way) and it is home again at the end.
    expect(Math.max(...seen.map((x) => Math.abs(x - home)))).toBeGreaterThanOrEqual(5);
    expect(Math.abs(seen[seen.length - 1] - home)).toBeLessThan(0.5);
  });
});
