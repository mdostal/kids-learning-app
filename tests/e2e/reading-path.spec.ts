import { expect, test, waitFor, type Page } from './test';
import { enterPlace, expectScene, openSign, passGate, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot } from './helpers';
import { ACTIVITY_BAR, PATH_BOARD } from '../../src/core/layout';

/*
 * The reading path, slice 1 (epic reading-path, .pHive/epics/reading-path): the Sound Bench in the
 * Reading Cabin opens on the path board; the glowing stone plays its sounds; its stars are saved on
 * the device; the next stone glows on the next visit; the grown-ups' Learning tab says where the
 * child is.
 */

const LADDER_KEY = 'kla.phonics';

type Ladder = { children: Record<string, { sittings: number; sounds: Record<string, { attempts: number }>; path?: Record<string, number> }> };
const ladder = async (page: Page): Promise<Ladder> => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"children":{}}'), LADDER_KEY);

/** The Sound Bench's sign in the Reading Cabin, from the zone's own list of spots (id@kind@x,y). */
async function benchSign(page: Page): Promise<{ x: number; y: number }> {
  const spots = ((await page.locator('#game').getAttribute('data-spots')) ?? '').split(' ');
  const bench = spots.find((s) => s.startsWith('sound-bench@'));
  expect(bench, 'the Reading Cabin has the Sound Bench').toBeTruthy();
  const [x, y] = bench!.split('@')[2]!.split(',').map(Number);
  return { x: x!, y: y! };
}

test.describe('reading path', () => {
  test.setTimeout(waitFor(240_000));

  test('enter the cabin, play the glowing stone, earn its stars, and the grown-ups see where the child is', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');

    await enterPlace(page, 'letters');
    const sign = await benchSign(page);
    await openSign(page, sign, 'sound-bench');

    // The board: the first stone (s a) glows, and nothing was counted for opening the bench.
    await expect(game).toHaveAttribute('data-path', 'u1-sounds-s-a');
    await expect(game).toHaveAttribute('data-target', `${PATH_BOARD.stones[0].x},${PATH_BOARD.stones[0].y}`);
    await expect(game).toHaveAttribute('data-path-stars', /^u1-sounds-s-a:0 u1-sounds-t-p:0 /);
    await expect.poll(async () => (await spoken(page)).some((t) => /Your reading path!/.test(t)), { timeout: waitFor(10_000) }).toBe(true);
    expect(Object.values((await ladder(page)).children)[0]?.sittings ?? 0).toBe(0);

    // A stone further along is not wrong: the guide points back to the glowing one.
    await tapDesign(page, PATH_BOARD.stones[1].x, PATH_BOARD.stones[1].y);
    await expect.poll(async () => (await spoken(page)).some((t) => /We'll get there!/.test(t)), { timeout: waitFor(10_000) }).toBe(true);
    await expect(game).toHaveAttribute('data-activity', 'sound-bench:play');
    await expect(game).not.toHaveAttribute('data-path-step', /./);

    // Play the glowing stone to the end: 6 sounds found, then the stars, then the game's own star.
    await tapDesign(page, PATH_BOARD.stones[0].x, PATH_BOARD.stones[0].y);
    await expect(game).toHaveAttribute('data-path-step', 'u1-sounds-s-a');
    await expect(game).toHaveAttribute('data-sound', /^(s|a)$/);
    await playToEnd(page, 'sound-bench', 200);
    expect((await spoken(page)).some((t) => /Two stars!/.test(t))).toBe(true);
    expect((await spoken(page)).some((t) => /A new stone is open/.test(t))).toBe(true);

    // Saved on the device: one sitting, s and a met, two stars on the first stone.
    const saved = Object.values((await ladder(page)).children)[0]!;
    expect(saved.sittings).toBe(1);
    expect(saved.sounds.s!.attempts).toBeGreaterThanOrEqual(3);
    expect(saved.sounds.a!.attempts).toBeGreaterThanOrEqual(3);
    expect(saved.path!['u1-sounds-s-a']).toBe(2);

    // Back at the bench after a reload: the stars are still there and the next stone (t p) glows.
    await page.reload();
    await expectScene(page, 'hub');
    await enterPlace(page, 'letters');
    await openSign(page, await benchSign(page), 'sound-bench');
    await expect(game).toHaveAttribute('data-path', 'u1-sounds-t-p');
    await expect(game).toHaveAttribute('data-path-stars', /^u1-sounds-s-a:2 u1-sounds-t-p:0 /);
    await expect(game).toHaveAttribute('data-target', `${PATH_BOARD.stones[1].x},${PATH_BOARD.stones[1].y}`);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });

    // The grown-ups' view, behind the gate, says where the child is on the path.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="learning"]').click();
    await expect(page.locator('#parent .p-reading-line')).toHaveText(
      'Reading path: Sounds, stone 2 of 57 (t p). Knows: no sounds yet. Learning: s, a. 2 path stars.',
    );
  });
});
