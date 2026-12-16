import { expect, test, waitFor } from './test';
import { expectScene, tapDesign } from './helpers';
import { toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { mapSettled } from './lantern-helpers';

/** The child's saved record, as the app keeps it. */
const me = (page: import('@playwright/test').Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0] as {
    homeAt?: string;
    delivery?: { rider: string; to: string };
    wallet?: { hearts: number; bonusStars: number; delivered?: string[] };
  });

test.describe('tandem sled cocoa delivery (PANT-2641)', () => {
  test('a delivery carries on after a reload: the sled is towed past the cold friend, the cocoa pays three hearts and a first-time star', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // A delivery to Wick was under way when the app closed, with the guide at the south-west of the plaza.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'plazaSW';
      saved.children[0].delivery = { rider: 'nubbin', to: 'wick' };
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    });
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const at = toScreen(TRAIL_NODES.plazaSW);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(at.x)},${Math.round(at.y)}`, { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-delivery', 'nubbin>wick', { timeout: waitFor(5_000) });
    await mapSettled(page);

    // Walk down the trail toward the south-west bend, past Wick (465,745): the sled follows the path and passes close by.
    const past = toScreen({ x: 400, y: 745 });
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const p = { x: past.x - camX, y: past.y - camY };
    expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `trail past Wick on screen at ${p.x},${p.y}`).toBe(true);
    await tapDesign(page, p.x, p.y);

    await expect(game).toHaveAttribute('data-delivery', 'none', { timeout: waitFor(20_000) });
    await expect.poll(async () => (await me(page)).delivery, { timeout: waitFor(5_000) }).toBeUndefined();
    const after = await me(page);
    expect(after.wallet?.hearts).toBe(3);
    expect(after.wallet?.bonusStars).toBe(1);
    expect(after.wallet?.delivered).toEqual(['wick']);
    expect(errors).toEqual([]);
  });
});
