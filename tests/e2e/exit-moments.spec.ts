import { expect, test, waitFor } from './test';
import { expectScene, tapDesign } from './helpers';
import { EXIT_MOMENTS, type ExitMomentId } from '../../src/core/lantern/exitMoments';
import { behindSign, HOME_SPOTS, type SignBox } from '../../src/core/lantern/homeMap';
import { tapSign } from './lantern-helpers';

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

/** Where the guide stands and every signpost on the map (screen px), read from the game. */
async function guideAndSigns(page: import('@playwright/test').Page): Promise<{ guide: { x: number; y: number }; signs: (SignBox & { id: string })[] }> {
  return page.evaluate(() => {
    type Obj = { name: string; x: number; y: number; displayWidth: number; displayHeight: number };
    const g = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Obj[]; getByName(n: string): Obj } } } } }).__klaGame;
    const scene = g.scene.getScene('hub');
    const guide = scene.children.getByName('guide');
    const signs = scene.children.list
      .filter((o) => o.name.startsWith('sign-'))
      .map((o) => ({ id: o.name.slice(5), x: o.x, y: o.y, half: o.displayWidth / 2, height: o.displayHeight }));
    return { guide: { x: guide.x, y: guide.y }, signs };
  });
}

/** Wait until the guide stands still (it may step aside as it comes out). */
async function guideStill(page: import('@playwright/test').Page): Promise<void> {
  const game = page.locator('#game');
  let last = '';
  for (let same = 0; same < 4; ) {
    await page.waitForTimeout(200);
    const now = (await game.getAttribute('data-guide-at')) ?? '';
    same = now === last ? same + 1 : 0;
    last = now;
  }
}

// Verify 12-20 (c2-sign-letters-ERROR.png): back out of the Writing cabin the guide stood right behind the Writing signpost.
test('back out of any place, and on its way into one, the guide stands in full view of the signposts', async ({ page }) => {
  test.setTimeout(test.info().timeout * 4);
  await page.addInitScript(() => ((window as unknown as Record<string, unknown>).__klaTapSweep = true));
  const game = page.locator('#game');
  for (const spot of HOME_SPOTS) {
    await page.goto(`./?look=lantern&quality=rich&swoop=0&exitFrom=${spot.id}`);
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-guide-at', /\d/, { timeout: waitFor(10_000) });
    await guideStill(page);
    const { guide, signs } = await guideAndSigns(page);
    expect(signs.filter((s) => behindSign(guide, s)).map((s) => s.id), `out of ${spot.id}, hidden behind`).toEqual([]);
  }
  // Walked to the Writing sign (tapped), the guide waits for the answer beside it, not behind it.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
    saved.children[0].homeAt = 's35p5';
    localStorage.setItem('kla.progress', JSON.stringify(saved));
  });
  await page.goto('./?look=lantern&quality=rich&swoop=0');
  await expectScene(page, 'home');
  await guideStill(page);
  await tapSign(page, 'writing');
  await guideStill(page);
  const { guide, signs } = await guideAndSigns(page);
  expect(signs.filter((s) => behindSign(guide, s)).map((s) => s.id), 'at the Writing card, hidden behind').toEqual([]);
});
