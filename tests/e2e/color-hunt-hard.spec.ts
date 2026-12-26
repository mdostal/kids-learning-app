import { expect, test, waitFor, type Page } from './test';
import { expectScene, tapDesign } from './helpers';

/*
 * Color hunt's top level (two buckets, reached by the Hard button or by moving up) once laid out two
 * toys that belonged in no bucket. Picking one up made the game look for a bucket that was not there;
 * the error stopped Phaser's frame loop and the whole screen stood still until the app was reloaded
 * (found 2026-12-25, in the game since 2026-12-03). Every toy has a bucket now, and this plays the
 * level to its end, watching that the game keeps drawing.
 */

type Named = { name: string; x: number; y: number };
type Hooks = {
  __klaOpenGame(world: string, id: string): boolean;
  __klaGame: {
    loop: { frame: number };
    scene: { getScene(k: string): { svc?: { progress: { setLevel(w: string, a: string, k: string, l: number): void } }; children: { list: Named[] } } };
  };
};

const open = (page: Page): Promise<boolean> => page.evaluate(() => (window as unknown as Hooks).__klaOpenGame('shore', 'color-hunt'));
const frame = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as Hooks).__klaGame.loop.frame);
const named = (page: Page, prefix: string): Promise<Named[]> =>
  page.evaluate(
    (p) =>
      (window as unknown as Hooks).__klaGame.scene
        .getScene('activity')
        .children.list.filter((o) => typeof o.name === 'string' && o.name.startsWith(p))
        .map((o) => ({ name: o.name, x: o.x, y: o.y })),
    prefix,
  );

test.describe('color hunt with two buckets', () => {
  test.setTimeout(waitFor(240_000));

  test('every toy can be picked up and put in its bucket, and the game never stops drawing', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__klaTapSweep = true;
    });
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');

    // Open it once to reach the child's record, put the record on the top level, open it again.
    expect(await open(page)).toBe(true);
    await expect(game).toHaveAttribute('data-activity', 'color-hunt:play', { timeout: waitFor(15_000) });
    await page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc!.progress.setLevel('shore', 'color-hunt', 'color-hunt', 2));
    expect(await open(page)).toBe(true);
    await expect.poll(async () => (await named(page, 'bin-')).length, { timeout: waitFor(15_000) }).toBe(2);

    const toys = await named(page, 'find-');
    const buckets = await named(page, 'bin-');
    expect(toys.length).toBeGreaterThan(0);
    const bins = buckets.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`);

    for (const toy of toys) {
      const before = await frame(page);
      await tapDesign(page, toy.x, toy.y);
      // Picked up: the game is still drawing (it stopped here before the fix).
      await expect.poll(async () => (await frame(page)) - before, { timeout: waitFor(8_000) }).toBeGreaterThan(10);
      // Nubbin walks to the toy before he lifts it, and taps wait meanwhile (a long walk outlasts a fixed
      // pause, and the drop was then lost). Go on once the toy is in his hands: the game then marks the
      // toy's own bucket as the place to tap.
      await expect.poll(async () => bins.includes((await game.getAttribute('data-target')) ?? ''), { timeout: waitFor(10_000) }).toBe(true);
      // One bucket is the right one. A wrong one says so and the toy stays in hand, so try each.
      // Once the game is done its star is up and takes taps (a tap closes the game), so stop there.
      for (const bucket of buckets) {
        await page.waitForTimeout(700);
        if ((await game.getAttribute('data-activity')) !== 'color-hunt:play') break;
        await tapDesign(page, bucket.x, bucket.y);
        await page.waitForTimeout(700);
      }
      expect(errors, `after ${toy.name}`).toEqual([]);
    }

    await expect(game).toHaveAttribute('data-activity', 'color-hunt:done', { timeout: waitFor(30_000) });
    expect(errors).toEqual([]);
  });
});
