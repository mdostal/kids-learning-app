import { expect, test, waitFor, type Page } from './test';
import { enterPlace, expectScene, openSign } from './helpers';
import { PATH_BOARD } from '../../src/core/layout';
import type { MotionFault } from '../../src/core/motionWatch';

/*
 * Things come back to rest (founder, 2026-12-25: "the stone keeps increasing in size slowly as she
 * plays"). A bounce is a move there and back; a second tap in the middle of one must not start from
 * where the first had got to. The game watches its own moves in a test browser
 * (src/core/motionWatch.ts on `window.__klaMotion`); the motion sweep (`npm run motion:sweep`) hammers
 * every game and reads the same list. Here: the watch does catch a move that does not come back, and
 * the reading path's stone, tapped as fast as a child taps, ends the size it began.
 */

const faults = (page: Page): Promise<MotionFault[]> => page.evaluate(() => (window as unknown as { __klaMotion: { faults(): MotionFault[] } }).__klaMotion.faults());

async function start(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
  await page.goto('./');
  await expectScene(page, 'hub');
}

test.describe('things come back to rest', () => {
  test.setTimeout(waitFor(150_000));

  test('the watch catches a bounce made by hand that grows with every tap', async ({ page }) => {
    await start(page);
    expect(await faults(page)).toEqual([]);
    // The old fault, made on purpose: each bounce goes to 1.15 times the size the thing has at that moment and
    // back to it, and the second begins while the first is still out.
    await page.evaluate(() => {
      type Tw = { add(c: object): void };
      const game = (window as unknown as { __klaGame: { scene: { getScene(k: string): { add: { rectangle(x: number, y: number, w: number, h: number, c: number): { scaleX: number; scaleY: number; setName(n: string): unknown } }; tweens: Tw; time: { delayedCall(ms: number, fn: () => void): void } } } } }).__klaGame;
      const scene = game.scene.getScene('ui');
      const thing = scene.add.rectangle(-200, -200, 40, 40, 0xffffff);
      thing.setName('test-creeper');
      const bounce = (): void => scene.tweens.add({ targets: thing, scaleX: thing.scaleX * 1.15, scaleY: thing.scaleY * 1.15, duration: 200, yoyo: true });
      bounce();
      scene.time.delayedCall(120, bounce);
      scene.time.delayedCall(240, bounce);
    });
    await expect.poll(async () => (await faults(page)).map((f) => `${f.kind} ${f.value}`), { timeout: waitFor(15_000) }).toEqual(['drift scaleX', 'drift scaleY']);
    const [f] = await faults(page);
    expect(f!.thing).toContain('test-creeper');
    expect(f!.rest).toBe(1);
    expect(f!.now).toBeGreaterThan(1.01);
  });

  test("the reading path's stone, tapped fast many times, ends the size it began", async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await enterPlace(page, 'letters');
    const spots = ((await game.getAttribute('data-spots')) ?? '').split(' ');
    const bench = spots.find((s) => s.startsWith('sound-bench@'))!;
    const [x, y] = bench.split('@')[2]!.split(',').map(Number);
    await openSign(page, { x: x!, y: y! }, 'sound-bench');
    await page.evaluate(() => (window as unknown as { __klaMotion: { reset(): void } }).__klaMotion.reset());

    const box = (await page.locator('#game canvas').boundingBox())!;
    const at = (p: { x: number; y: number }) => ({ x: box.x + (p.x / 1180) * box.width, y: box.y + (p.y / 820) * box.height });
    // A stone further along the path only bobs (it is not open yet): the one a child hammers while she waits.
    const later = at(PATH_BOARD.stones[1]);
    for (let i = 0; i < 12; i++) await page.touchscreen.tap(later.x, later.y);
    // Then the glowing stone, into its game, and the card that says the sound again, just as fast.
    const first = at(PATH_BOARD.stones[0]);
    for (let i = 0; i < 6; i++) await page.touchscreen.tap(first.x, first.y);
    const mouth = at({ x: 230, y: 470 });
    for (let i = 0; i < 12; i++) await page.touchscreen.tap(mouth.x, mouth.y);

    // Every move has ended a moment later; nothing rests anywhere but where it began.
    await page.waitForTimeout(waitFor(2500));
    expect(await faults(page)).toEqual([]);
  });
});
