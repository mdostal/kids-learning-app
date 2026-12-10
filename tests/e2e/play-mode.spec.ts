import { expect, test, waitFor } from './test';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, openSign, playToEnd, SPOTS, tapDesign, walkToZone } from './helpers';
import { writeToEnd } from './trace';

/**
 * Play (PANT-2148): one game from each engine family that this story touches,
 * opened in Play and finished. Easy and Hard are not changed.
 */
const FAMILIES = [
  { family: 'choice', place: 'letters' as const, at: SPOTS.star1, kind: 'find-letter', zone: null },
  { family: 'hunt', place: 'christmas' as const, at: { x: 470, y: 640 }, kind: 'ornament-hunt', zone: 'gingerbread-lane' },
  { family: 'make', place: 'maker' as const, at: { x: 800, y: 600 }, kind: 'my-room', zone: null },
  { family: 'music', place: 'calm' as const, at: { x: 470, y: 640 }, kind: 'xylophone', zone: 'music-pond' },
  { family: 'trace', place: 'writing' as const, at: { x: 272, y: 520 }, kind: 'trace-shapes', zone: null },
];

test.describe('Play mode', () => {
  test.setTimeout(waitFor(180_000));

  test('one game per touched family opens in Play and finishes', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 1, mode: 'play', done: [] }));
    });
    for (const game of FAMILIES) {
      await page.goto('./');
      await expect(page.locator('#game')).toHaveAttribute('data-scene', 'hub', { timeout: waitFor(60_000) });
      await enterPlace(page, game.place);
      await expectScene(page, `world:${game.place}`);
      if (game.zone) await walkToZone(page, `world:${game.place}:${game.zone}`);
      await openSign(page, game.at, game.kind);
      const host = page.locator('#game');
      await expect(host).toHaveAttribute('data-mode', 'play');
      await expect(host).toHaveAttribute('data-mode-buttons', 'shown');
      if (game.kind === 'trace-shapes') await writeToEnd(page, game.kind);
      else await playToEnd(page, game.kind);
      await expect(host).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
      await expect(host).toHaveAttribute('data-stars', /[1-9]/, { timeout: waitFor(8_000) });
      const saved = await page.evaluate((kind) => {
        const data = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') as { children: { mode: string; skills: Record<string, { level: number }> }[] };
        const child = data.children[0];
        const rec = Object.entries(child.skills).find(([k]) => k.endsWith(`/${kind}`));
        return { mode: child.mode, level: rec?.[1].level ?? 0 };
      }, game.kind);
      expect(saved.mode).toBe('play');
      expect(saved.level).toBe(0);
    }
    // Easy still jumps to the lowest level from the panel.
    await page.goto('./');
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'hub', { timeout: waitFor(60_000) });
    await enterPlace(page, 'letters');
    await openSign(page, SPOTS.star1, 'find-letter');
    await tapDesign(page, ACTIVITY_BAR.easy.x, ACTIVITY_BAR.easy.y);
    await expect(page.locator('#game')).toHaveAttribute('data-mode', 'easy', { timeout: waitFor(10_000) });
  });
});

