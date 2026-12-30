import { expect, test, waitFor, type Page } from './test';
import { expectScene, SPOTS, tapSpot } from './helpers';
import { TEST_GAME_GLOBAL } from '../../src/core/look';

/*
 * The grown-ups' gate and panel lie over the whole game. A press on them must stay with them: Phaser
 * also hears presses that land outside its canvas, so without a guard a press on the sum's keypad
 * acted on whatever map sign or door lay under the key (seen 12-23: the last digit of the sum sat over
 * the Hanukkah door, and the game was in Hanukkah when the grown-up came back).
 *
 * The sheet itself already stops finger presses (parentArea.ts stops touchstart), so it was mouse
 * presses that got through: a desktop browser. The finger tap below stays as a guard on that older rule.
 * The painted look is the strict half: the guide's place is read before and after (this failed before
 * the hold was added). The flat look marks no guide place, so there the check is that the guide is not
 * leaving and the hub is still the scene after the walk to any door would have ended.
 */

/** Where every thing a tap can act on sits on the page (viewport px), from the running scenes. */
async function tappable(page: Page): Promise<{ name: string; x: number; y: number }[]> {
  return page.evaluate(() => {
    type Cam = { scrollX: number; scrollY: number; zoom: number; width: number; height: number };
    type Obj = { name: string; x: number; y: number; input?: { enabled: boolean } | null; scrollFactorX?: number };
    type Scene = { children: { list: Obj[] }; cameras: { main: Cam }; sys: { settings: { key: string } } };
    const game = (window as unknown as { __klaGame: { scene: { getScenes(active: boolean): Scene[] }; scale: { width: number; height: number } } }).__klaGame;
    const box = document.querySelector('#game canvas')!.getBoundingClientRect();
    const out: { name: string; x: number; y: number }[] = [];
    for (const scene of game.scene.getScenes(true)) {
      if (scene.sys.settings.key === 'ui') continue;
      const cam = scene.cameras.main;
      for (const o of scene.children.list) {
        if (!o.input?.enabled) continue;
        // World point to camera point (the camera zooms about its middle), then to the page.
        const cx = (o.x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2;
        const cy = (o.y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2;
        if (cx < 40 || cy < 140 || cx > game.scale.width - 40 || cy > game.scale.height - 40) continue;
        out.push({ name: o.name || '(no name)', x: box.left + (cx / game.scale.width) * box.width, y: box.top + (cy / game.scale.height) * box.height });
      }
    }
    return out;
  });
}

for (const [look, scene] of [['classic', 'hub'], ['lantern', 'home']] as const) {
  test(`${look}: presses on the grown-ups' gate do not reach the game under it`, async ({ page }) => {
    test.slow();
    await page.addInitScript((name) => {
      (window as unknown as Record<string, unknown>)[name] = true;
    }, TEST_GAME_GLOBAL);
    await page.goto(`./?look=${look}`);
    const game = page.locator('#game');
    await expectScene(page, scene);
    await page.waitForTimeout(1500);
    const things = await tappable(page);
    expect(things.length, 'things a tap can act on, under the gate').toBeGreaterThan(2);
    const state = async () => ({ at: await game.getAttribute('data-guide-at'), card: await game.getAttribute('data-card'), leaving: await game.getAttribute('data-leaving') });
    const before = await state();

    await tapSpot(page, SPOTS.grownUp);
    await expect(game).toHaveAttribute('data-parent', 'gate', { timeout: waitFor(10_000) });
    // A mouse press and a finger tap on the sheet, right over each thing (not on the gate's own buttons).
    const onSheet = await page.evaluate((pts) => pts.filter((t) => {
      const el = document.elementFromPoint(t.x, t.y);
      return Boolean(el?.closest('#parent')) && !el?.closest('button');
    }), things);
    expect(onSheet.length, 'things under the sheet, clear of its buttons').toBeGreaterThan(1);
    for (const t of onSheet) {
      await page.mouse.click(t.x, t.y);
      await page.touchscreen.tap(t.x, t.y);
    }
    // Long enough for a walk across the whole screen and the fade into a place.
    await page.waitForTimeout(6000);
    await expect(game).toHaveAttribute('data-parent', 'gate');
    await expectScene(page, scene);
    expect(await state()).toEqual(before);
  });
}
