import { nearestNode, toScreen, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { blockCells, worldBounds } from '../../src/core/lantern/worldMap';
import { ACTIVITY_BAR, MAP_ARROW, MAP_SHEET } from '../../src/core/layout';
import { enterPlace, expectScene, holdDesign, openMap, recordSpeech } from './helpers';
import { expectGuideAtOrBeside, mapSettled } from './lantern-helpers';
import { expect, test, waitFor } from './test';

/*
 * Taps on a screen with two pixels to a point, as most tablets have (src/scenes/hiDpi.ts). A pointer's own x and y are
 * canvas pixels there, twice the design's: read as design px they are the wrong place, and at one pixel to a point,
 * where the other specs run, nothing shows it. The map sent the guide somewhere else, and the X did not close a game.
 */
test.setTimeout(waitFor(120_000));

/** The painting on the picture map's first stop and back, as src/core/lantern/mapPins.ts (which a spec cannot import: it reads the palette's json). */
const LAND = worldBounds(blockCells({ cols: [-2, 1], rows: [-1, 2] }));
const W = MAP_SHEET.world;
const paintingToMap = (p: Pt): Pt => ({ x: W.x + ((p.x - LAND.x) / LAND.width) * W.width, y: W.y + ((p.y - LAND.y) / LAND.height) * W.height });
const mapToPainting = (p: Pt): Pt => ({ x: ((p.x - W.x) / W.width) * LAND.width + LAND.x, y: ((p.y - W.y) / W.height) * LAND.height + LAND.y });

test.describe('the painted map, two pixels to a point', () => {
  test.use({ pinLook: null });

  test('a tap on open ground of the picture map sends the guide there, and a tap beside the sheet puts the map away', async ({ page }) => {
    const game = page.locator('#game');
    await page.goto('./?dpr=2&swoop=0');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-dpr', '2');
    await mapSettled(page);

    await openMap(page);
    const pins = ((await game.getAttribute('data-map-pins')) ?? '').split(' ').map((p) => p.split(':')[1]!.split(',').map(Number));
    const arrow = MAP_ARROW.box.right;
    pins.push([(arrow.left + arrow.right) / 2, (arrow.top + arrow.bottom) / 2]);
    const clear = (p: Pt): number => Math.min(...pins.map(([x, y]) => Math.hypot(p.x - x!, p.y - y!)));
    // The junction of the trails that is farthest from every pin, and well away from where a doubled tap would land.
    const best = Object.values(TRAIL_NODES)
      .map((n) => paintingToMap(n))
      .filter((p) => p.x > W.x + 40 && p.x < W.x + W.width - 200 && p.y > W.y + 40 && p.y < W.y + W.height - 60)
      .sort((a, b) => clear(b) - clear(a))[0]!;
    expect(clear(best), 'px of open ground round the tap').toBeGreaterThan(40);
    const want = toScreen(TRAIL_NODES[nearestNode(mapToPainting(best))]);
    await holdDesign(page, best.x, best.y);
    await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(10_000) });
    await expectGuideAtOrBeside(page, want, waitFor(15_000));

    await mapSettled(page);
    await openMap(page);
    const S = MAP_SHEET.sheet;
    await holdDesign(page, S.left / 2, (S.top + S.bottom) / 2);
    await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(10_000) });
  });
});

test.describe('a game opened for the first time, two pixels to a point', () => {
  test.use({ pinTutorials: null, pinListen: null });

  test('the X closes it while the guide still explains', async ({ page }) => {
    const game = page.locator('#game');
    await recordSpeech(page, { hold: true });
    await page.addInitScript(() => ((window as unknown as { __klaTapSweep: boolean }).__klaTapSweep = true));
    await page.goto('./?dpr=2');
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-dpr', '2');
    await enterPlace(page, 'letters');
    await page.evaluate(() => {
      type Sound = { setMuted(off: boolean): void; unlock(): void };
      const w = window as unknown as { __klaGame: { registry: { get(k: 'services'): { sound: Sound } } }; __klaGames(): { kind: string; worldId: string; activityId: string }[]; __klaOpenGame(world: string, activity: string): boolean };
      const { sound } = w.__klaGame.registry.get('services');
      sound.setMuted(false);
      sound.unlock();
      const g = w.__klaGames().find((x) => x.kind === 'find-letter')!;
      w.__klaOpenGame(g.worldId, g.activityId);
    });
    await expect(game).toHaveAttribute('data-tutorial', 'auto', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-tutorial-play', 'waits');
    await holdDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(5_000) });
  });
});
