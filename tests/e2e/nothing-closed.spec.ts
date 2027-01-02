import { expect, test, waitFor, type Page } from './test';
import { answerCard, gameOnScreen, mapSettled, walkTrail } from './lantern-helpers';
import { answerGameCard, enterPlace, expectScene, openMap, openSign, tapDesign, tapMapPlace, welcomed, type PlaceId, type SignId } from './helpers';
import { gameNode, HOME_PLAYS, HOME_SPOTS, playedAtHome } from '../../src/core/lantern/homeMap';
import { ACTIVITY_BAR } from '../../src/core/layout';

/** Every place a child can open from the picture map (src/core/places.ts). */
const PLACES: readonly PlaceId[] = ['kwanzaa', 'christmas', 'hanukkah', 'letters', 'writing', 'numbers', 'woods', 'shore', 'maker', 'calm'];

const SOON = /coming soon/i;

async function noSoon(page: Page, where: string): Promise<void> {
  const said = await page.evaluate(() => (window as unknown as { __spoken?: string[] }).__spoken ?? []);
  expect(said.some((s) => SOON.test(s)), where).toBe(false);
}

async function closeActivity(page: Page, where: string): Promise<void> {
  const game = page.locator('#game');
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await expect(game, where).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
  const scene = (await game.getAttribute('data-scene')) ?? '';
  expect(scene === 'home' || scene === 'hub' || scene.startsWith('world:'), `${where} closed to ${scene}`).toBe(true);
  await noSoon(page, where);
}

/** Open every game the zone marks, close it, and land back on a playable screen. */
async function playZone(page: Page): Promise<void> {
  const game = page.locator('#game');
  await welcomed(page);
  const spots = ((await game.getAttribute('data-spots')) ?? '').split(' ').filter(Boolean);
  expect(spots.length, 'a zone with no games is a dead end').toBeGreaterThan(0);
  for (const spot of spots) {
    const [id, kind, at] = spot.split('@');
    const [x, y] = (at ?? '').split(',').map(Number);
    expect(kind && kind !== 'none' && !Number.isNaN(x) && !Number.isNaN(y), spot).toBeTruthy();
    await openSign(page, { x: x!, y: y! }, kind!);
    await closeActivity(page, id ?? spot);
  }
}

/** One room back through its archway. */
async function roomBack(page: Page, scene: string): Promise<void> {
  const game = page.locator('#game');
  const [x, y] = ((await game.getAttribute('data-zone-back')) ?? '').split(',').map(Number);
  const from = await game.getAttribute('data-scene');
  await expect(async () => {
    if ((await game.getAttribute('data-scene')) === from && (await game.getAttribute('data-leaving')) !== 'yes') await tapDesign(page, x!, y!);
    await expect(game).toHaveAttribute('data-scene', scene, { timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
}

/** Follow the way-back signs to the first zone, then the door home (four signs back from the fifth zone, then the door). */
async function goHome(page: Page): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < 5; i++) {
    const home = (await game.getAttribute('data-way-home')) ?? 'none';
    if (home !== 'none') {
      const [x, y] = home.split(',').map(Number);
      await tapDesign(page, x!, y!);
      return;
    }
    const back = (await game.getAttribute('data-zone-back')) ?? 'none';
    expect(back, 'no way home and no way back').not.toBe('none');
    const [x, y] = back.split(',').map(Number);
    const from = await game.getAttribute('data-scene');
    await expect(async () => {
      const now = await game.getAttribute('data-scene');
      if (now === from && (await game.getAttribute('data-leaving')) !== 'yes') await tapDesign(page, x!, y!);
      await expect(game).not.toHaveAttribute('data-scene', from ?? '', { timeout: 3_000 });
    }).toPass({ timeout: waitFor(20_000) });
  }
  throw new Error('never found the door home');
}

/** Walk every zone of the world the child is in (at most MAX_ZONES in src/core/worlds.ts: five since the Reading Cabin, PANT-2636). */
async function walkWorld(page: Page): Promise<void> {
  const game = page.locator('#game');
  for (let zone = 0; zone < 5; zone++) {
    await playZone(page);
    const next = (await game.getAttribute('data-zone-next')) ?? 'none';
    if (next === 'none') return;
    const [x, y] = next.split(',').map(Number);
    const from = await game.getAttribute('data-scene');
    await expect(async () => {
      const now = await game.getAttribute('data-scene');
      if (now === from && (await game.getAttribute('data-leaving')) !== 'yes') await tapDesign(page, x!, y!);
      await expect(game).not.toHaveAttribute('data-scene', from ?? '', { timeout: 3_000 });
    }).toPass({ timeout: waitFor(20_000) });
  }
  throw new Error('a world has more zones than the walk allows');
}

async function hearLines(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __spoken: string[] };
    w.__spoken = [];
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        speak(u: SpeechSynthesisUtterance) {
          w.__spoken.push(u.text);
          setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 50);
        },
        cancel() {},
      },
      configurable: true,
    });
  });
}

test.describe.configure({ mode: 'parallel' });

test.describe('nothing is closed (classic)', () => {
  test.beforeEach(async ({ page }) => {
    await hearLines(page);
  });

  for (const id of PLACES) {
    test(`${id}: every zone's games start, and close lands somewhere playable`, async ({ page }) => {
      test.setTimeout(waitFor(240_000));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('./?look=classic');
      await expectScene(page, 'hub');
      await enterPlace(page, id);
      await walkWorld(page);
      await goHome(page);
      await expectScene(page, 'hub');
      expect(errors).toEqual([]);
    });
  }
});

test.describe('nothing is closed (lantern)', () => {
  test.use({ pinLook: null });

  test.beforeEach(async ({ page }) => {
    await hearLines(page);
  });

  test('every sign on the home map opens, and a painted room or a map game is not a dead end', async ({ page }) => {
    test.setTimeout(waitFor(600_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');

    const signs = HOME_SPOTS.filter((s) => s.placeId);
    expect(new Set(signs.map((s) => s.placeId))).toEqual(new Set(PLACES));
    for (const sign of signs) {
      const id = sign.id as SignId;
      await openMap(page);
      await tapMapPlace(page, id);
      await expect(game).toHaveAttribute('data-map', '0');
      if (playedAtHome(id)) {
        await expectScene(page, 'home');
        await expect(game).toHaveAttribute('data-card', 'none');
        await mapSettled(page);
        const games = ((await game.getAttribute('data-home-games')) ?? '').split(' ').filter((g) => g.startsWith(`${id}/`));
        expect(games.length, id).toBeGreaterThan(0);
        for (const [index, entry] of games.entries()) {
          // Each game leaves the camera at its own stand. Return to the junction
          // so the next sign is visible even across the full width of the beach.
          if (index > 0) {
            await openMap(page);
            await tapMapPlace(page, id);
            await expect(game).toHaveAttribute('data-map', '0');
          }
          const key = entry.split(':')[0]!;
          await mapSettled(page);
          // A game that stands at its own stop up the beach (the founder's 12-19 layout) is a short walk on.
          const play = HOME_PLAYS.find((p) => p.placeId === id)!;
          const stop = gameNode(play, play.games.find((g) => `${id}/${g.activityId}` === key)!);
          if (!(await gameOnScreen(page, key))) await walkTrail(page, stop, async () => (await gameOnScreen(page, key)) !== null);
          await mapSettled(page);
          const at = await gameOnScreen(page, key);
          expect(at, `${key} is off screen after the map walk`).not.toBeNull();
          // Arriving on a game's own stop opens its card already; a second tap would close it.
          if ((await game.getAttribute('data-game-card')) !== key) await tapDesign(page, at!.x, at!.y);
          await expect(game, key).toHaveAttribute('data-game-card', key, { timeout: waitFor(30_000) });
          await answerGameCard(page, 'go');
          await expect(game).toHaveAttribute('data-activity', /:play$/, { timeout: waitFor(30_000) });
          await closeActivity(page, key);
          await expect(game).toHaveAttribute('data-home-game', 'none');
          await expectScene(page, 'home');
        }
        continue;
      }
      await expect(game).toHaveAttribute('data-card', id, { timeout: waitFor(40_000) });
      await answerCard(page, 'go');
      await expectScene(page, `world:${sign.placeId}${sign.zoneId === 'main' ? '' : `:${sign.zoneId}`}`);
      const painted = (await game.getAttribute('data-place')) ?? 'none';
      if (painted !== 'none') await walkWorld(page);
      // These signs open the last room of their two; the other is through the small arch (ow-06). The Word Tree's is at the beach (ow-18), the Shape Shop's at the pier (ow-22).
      const behind = ({ mail: 'world:writing:loop-lane' } as Record<string, string>)[id as string];
      if (behind) {
        await roomBack(page, behind);
        await playZone(page);
      }
      await goHome(page);
      await expect(game).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });
      await noSoon(page, id);
    }
    expect(errors).toEqual([]);
  });
});
