import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, tapDesign, tapMapPlace, type PlaceId } from './helpers';
import { answerCard, mapSettled, walkTrail } from './lantern-helpers';
import { HOME_PLAYS, SPOT_CRITTERS, spotCritterNode } from '../../src/core/lantern/homeMap';
import { MAP_TOYS } from '../../src/core/lantern/toyland';

/*
 * Critters for every place and Toy Land (founder, triage t-038, 2026-12-19): every place on the home map has a
 * shy critter to find, and the painted toys (wooden dogs, peg top, music box, yellow block, market awnings)
 * answer a tap with a sound and a small move, with no walk and no card.
 */

/** A `data-*` entry `id:x,y` (map screen px) as a point on screen now, or null when it is off screen. */
async function onScreen(page: Page, attr: string, id: string): Promise<{ x: number; y: number } | null> {
  const game = page.locator('#game');
  const entry = ((await game.getAttribute(attr)) ?? '').split(' ').find((e) => e.startsWith(`${id}:`));
  if (!entry) return null;
  const [wx, wy] = entry.split(':').pop()!.split(',').map(Number);
  const x = wx! - Number(await game.getAttribute('data-cam-x'));
  const y = wy! - Number(await game.getAttribute('data-cam-y'));
  return x > 60 && x < 1120 && y > 140 && y < 700 ? { x, y } : null;
}

/** Go to a place from the picture map and say "stay" on its card: the guide stands at the place's junction. */
async function visit(page: Page, id: PlaceId): Promise<void> {
  const game = page.locator('#game');
  await openMap(page);
  await tapMapPlace(page, id);
  await expect(game).toHaveAttribute('data-map', '0');
  await expect(game).toHaveAttribute('data-card', id, { timeout: waitFor(40_000) });
  await answerCard(page, 'stay');
  await mapSettled(page);
}

const finds = (page: Page): Promise<string[]> => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0]?.finds ?? []);

test.describe('critters for every place', () => {
  test('every place has a critter on the map; one found by the Christmas cabin and one by the toy blocks go in the parade and stay found', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const marks = ((await game.getAttribute('data-home-critter')) ?? '').split(' ').map((m) => m.split(':')[0]);
    for (const c of SPOT_CRITTERS) expect(marks, c.placeId).toContain(c.id);
    const playCritters = HOME_PLAYS.reduce((n, p) => n + p.critters.length, 0);
    expect(marks.length).toBe(SPOT_CRITTERS.length + playCritters);

    const found: string[] = [];
    for (const place of ['christmas', 'letters'] as const) {
      const critter = SPOT_CRITTERS.find((c) => c.placeId === place)!;
      const id = critter.id;
      await visit(page, place);
      // The founder put the Christmas mouse down by the south-west path (Dev Mode, 12-20), below the cabin's view:
      // the child walks on to the junction it is seen from (`spotCritterNode`).
      if (!(await onScreen(page, 'data-home-critter', id))) {
        await walkTrail(page, spotCritterNode(critter), async () => (await onScreen(page, 'data-home-critter', id)) !== null);
        await mapSettled(page);
      }
      const at = await onScreen(page, 'data-home-critter', id);
      expect(at, `${id} in view at ${place}`).not.toBeNull();
      await tapDesign(page, at!.x, at!.y);
      await expect(game).not.toHaveAttribute('data-home-critter', new RegExp(`${id}:`), { timeout: waitFor(30_000) });
      expect(await finds(page)).toContain(id);
      found.push(id);
    }
    // Found is found: they do not come back on the next visit.
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    for (const id of found) await expect(game).not.toHaveAttribute('data-home-critter', new RegExp(`${id}:`));
    // The Letter Garden's other one sits at the beach (ow-18), and is still to be found.
    await expect(game).toHaveAttribute('data-home-critter', /critter-letters-picture-pond:/);
    expect(errors).toEqual([]);
  });
});

test.describe('Toy Land', () => {
  async function tapToy(page: Page, id: string, count: number): Promise<void> {
    const game = page.locator('#game');
    const at = await onScreen(page, 'data-map-toys', id);
    expect(at, `${id} in view`).not.toBeNull();
    const guide = await game.getAttribute('data-guide-at');
    await tapDesign(page, at!.x, at!.y);
    await expect(game).toHaveAttribute('data-toy-tapped', `${id}:${count}`, { timeout: waitFor(5_000) });
    // A toy answers where it is: no card, and the guide stays put.
    await expect(game).toHaveAttribute('data-card', 'none');
    expect(await game.getAttribute('data-guide-at')).toBe(guide);
  }

  test('the wooden dogs, a stall awning, the yellow block and the peg top answer a tap, with no walk and no card', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const listed = ((await game.getAttribute('data-map-toys')) ?? '').split(' ').map((m) => m.split(':')[0]);
    expect(listed).toEqual(MAP_TOYS.map((t) => t.id));

    await visit(page, 'numbers');
    let n = 0;
    for (const id of ['dog-2', 'dog-5', 'awning-yellow']) await tapToy(page, id, ++n);
    // A second tap while it still moves answers with its sound (the marker counts it) and does not pile up.
    await tapToy(page, 'dog-2', ++n);
    await tapToy(page, 'dog-2', ++n);

    await visit(page, 'letters');
    await tapToy(page, 'block-yellow', ++n);
    await visit(page, 'writing');
    await tapToy(page, 'peg-top', n + 1);
    expect(errors).toEqual([]);
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('a toy still answers a tap (its sound and a glow, no move)', async ({ page }) => {
      await page.goto('./?look=lantern');
      await expectScene(page, 'home');
      await visit(page, 'numbers');
      await tapToy(page, 'dog-2', 1);
    });
  });
});
