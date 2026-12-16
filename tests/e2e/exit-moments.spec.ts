import { expect, test, waitFor } from './test';
import { expectScene, tapDesign } from './helpers';
import { EXIT_MOMENTS, type ExitMomentId } from '../../src/core/lantern/exitMoments';

/*
 * PANT-2666: walking out of a building plays a short moment at its door, alongside the
 * "welcome back" line, and a tap on the map stops it at once. `?exitFrom=` opens the map as
 * if the child had just walked out (no walk in first); `?exitHold=` holds one frame still.
 * EXIT_SHOTS=1 saves each moment, half way through, to docs/media/.
 */
const MOMENTS: [ExitMomentId, string][] = [
  ['light-spill', 'christmas.main'],
  ['snow-flump', 'christmas.snow-yard'],
  ['outfit-shake', 'house.main'],
  ['flour-puff', 'christmas.gingerbread-lane'],
];

for (const [id, from] of MOMENTS) {
  test(`walking out of ${from} plays ${id} at the door`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const half = Math.round(EXIT_MOMENTS[id].durationMs / 2);
    await page.goto(`./?look=lantern&quality=rich&swoop=0&exitFrom=${from}&exitHold=${half}`);
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-exit-moment', `${id}:rich`, { timeout: waitFor(10_000) });
    await page.waitForTimeout(800); // the camera has settled on the guide
    if (process.env.EXIT_SHOTS) await page.screenshot({ path: `docs/media/exit-moment-${id}.png` });
    // A tap on the map stops it at once.
    await tapDesign(page, 590, 600);
    await expect(game).toHaveAttribute('data-exit-moment', 'cancelled');
    expect(errors).toEqual([]);
  });
}

test('the moment plays out on its own, well inside a second, and the arrival never replays', async ({ page }) => {
  await page.goto('./?look=lantern&quality=rich&exitFrom=christmas.snow-yard');
  await expectScene(page, 'home');
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-exit-moment', 'done', { timeout: waitFor(5_000) });
  await expect(game).not.toHaveAttribute('data-fly-in', /.+/);
});

test('reduced motion: the light spill and nothing else', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?look=lantern&quality=rich&swoop=0&exitFrom=christmas.snow-yard&exitHold=300');
  await expectScene(page, 'home');
  await expect(page.locator('#game')).toHaveAttribute('data-exit-moment', 'light-spill:reduced', { timeout: waitFor(10_000) });
});
