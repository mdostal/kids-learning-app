import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, tapDesign, tapMapPlace, welcomed, type SignId } from './helpers';
import { answerCard } from './lantern-helpers';
import { CLOSED_STUDIOS, studioOpen } from '../../src/core/lantern/studios';
import { TEST_GAME_GLOBAL } from '../../src/core/look';

/*
 * Eight studios are closed until their hands-on revamp (src/core/lantern/studios.ts, triage t-084):
 * their signs do not stand in the world, and a tap where a sign stood opens nothing. The four rooms
 * here are the ones the map leads straight into; the Garden Kitchen and the Post Office take the same
 * switch in WorldScene. Where the weather studio's sign stood is the Glasshouse now, so only its name is
 * looked for. When a studio opens again its row goes from this file and its own spec runs.
 */
test.use({ viewport: { width: 1024, height: 768 } });

/** [sign on the map, the world behind it, room, a sign that still stands there (or null), [studio, sign's name, where it stood (or null: something else stands there)]]. */
const ROOMS: [SignId, string, string, string | null, [string, string, { x: number; y: number } | null][]][] = [
  ['calm', 'calm', 'cloud-meadow-sky', 'train-table', [['kites', 'kite-workshop', { x: 900, y: 175 }], ['weather', 'weather-conductor', null]]],
  ['numbers', 'numbers', 'tide-pools-hut', 'sandcastle', [['jeweler', 'jeweler', { x: 590, y: 230 }]]],
  ['sounds', 'letters', 'reading-cabin', null, [['quilt', 'quilt-studio', { x: 775, y: 190 }], ['theater', 'theater', { x: 420, y: 165 }]]],
  ['woods', 'woods', 'leafy-trail', null, [['toymaker', 'toymaker', { x: 600, y: 165 }]]],
];

/** The names of everything drawn in the scenes that are running. */
async function drawnNames(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type Scene = { children: { list: { name: string }[] } };
    const game = (window as unknown as { __klaGame: { scene: { getScenes(active: boolean): Scene[] } } }).__klaGame;
    return game.scene.getScenes(true).flatMap((s) => s.children.list.map((o) => o.name).filter(Boolean));
  });
}

test('the list of closed studios is the eight button-panel studios', () => {
  expect([...CLOSED_STUDIOS].sort()).toEqual(['jeweler', 'kitchen', 'kites', 'mailroom', 'quilt', 'theater', 'toymaker', 'weather']);
  for (const open of ['band', 'greenhouse', 'train', 'lantern', 'clinic']) expect(studioOpen(open)).toBe(true);
});

for (const [sign, world, room, stands, signs] of ROOMS) {
  test(`${room}: no sign for ${signs.map(([s]) => s).join(' or ')}, and a tap where it stood opens nothing`, async ({ page }) => {
    test.slow();
    await page.addInitScript((name) => {
      (window as unknown as Record<string, unknown>)[name] = true;
    }, TEST_GAME_GLOBAL);
    await page.goto('./?look=lantern');
    const game = page.locator('#game');
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, sign);
    await expect(game).toHaveAttribute('data-card', sign, { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, `world:${world}`);
    await welcomed(page);
    await expect(game).toHaveAttribute('data-place', room);
    const names = await drawnNames(page);
    // The look-up itself works: the guide is drawn, and so is a sign that is still open.
    expect(names).toContain('guide');
    if (stands) expect(names).toContain(stands);
    for (const [studio, name, at] of signs) {
      expect(studioOpen(studio)).toBe(false);
      expect(names).not.toContain(name);
      if (!at) continue;
      await tapDesign(page, at.x, at.y);
      await page.waitForTimeout(1500);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await game.getAttribute('data-studio')).not.toBe(studio);
    }
    await expectScene(page, `world:${world}`);
  });
}
