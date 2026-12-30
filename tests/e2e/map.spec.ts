import { expect, test, type Page, waitFor } from './test';
import { boxMiddle, mapPinBottom, PLACE_CARD, placeCardLayout } from '../../src/core/layout';
import { expectScene, mapSpot, openMap, recordSpeech, signWordsOn, spoken, SPOTS, tapDesign, tapSpot, type SignId } from './helpers';

/**
 * The picture map and its place card (ui-redo slice 3): one way into the games
 * (the place pins), names on plates and stars as a count, a card with big game
 * tiles and separate hear-the-name buttons, and the chevron in thumb reach.
 * Every tap comes from the pins the map says it has, and src/core/layout.ts (placeCardLayout, BOOK.close).
 */

async function seed(page: Page, done: string[]): Promise<void> {
  await page.addInitScript((json) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
  }, JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done }] }));
}

test.describe('picture map (ui-redo slice 3)', () => {
  test.setTimeout(waitFor(120_000));

  test('pins only: no fractions, stars as a count chip, and a pin raises the place card', async ({ page }) => {
    await seed(page, ['letters/find-letter', 'letters/letter-pairs', 'christmas/decorate']);
    await recordSpeech(page);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    // Stars given show as a count on the pins that have them, never "n/28"; a place with none shows no chip.
    await expect(game).toHaveAttribute('data-map-chips', /letters=2/);
    await expect(game).toHaveAttribute('data-map-chips', /christmas=1/);
    await expect(game).not.toHaveAttribute('data-map-chips', /\//);
    await expect(game).not.toHaveAttribute('data-map-chips', /numbers=/);

    // A pin raises the card; the place's name is said ("Letters! This way to the Letter Garden...").
    await tapSpot(page, await mapSpot(page, 'letters'));
    await expect(game).toHaveAttribute('data-map-card', 'letters');
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    await expect.poll(() => spoken(page)).toContainEqual(expect.stringContaining('Letter Garden'));
    const zones = ((await game.getAttribute('data-map-rooms')) ?? '').split(':');
    expect(zones).toEqual(['letters', 'sprout-patch']); // the room behind the Letters sign; the Reading Cabin has its own pin
    // Only whole pins show over the card: any pin or plate the card would cut is hidden while it is open.
    const shown = (await game.getAttribute('data-map-pins-shown'))!;
    for (const id of shown === 'none' ? [] : shown.split(' ')) {
      if (id !== 'guide') expect(mapPinBottom(await mapSpot(page, id as SignId)), id).toBeLessThanOrEqual(PLACE_CARD.top);
    }

    // The rooms are picture tabs: the second one opens its own games.
    const tiles = ((await game.getAttribute('data-map-tiles')) ?? '').split(' ');
    const L = placeCardLayout('right', 4, tiles.length);
    await tapDesign(page, boxMiddle(L.rooms[1]!).x, boxMiddle(L.rooms[1]!).y);
    await expect(game).toHaveAttribute('data-map-rooms', 'letters:block-bridge');
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open');
    await expect(game).not.toHaveAttribute('data-map-tiles', tiles.join(' '));

    // A tile's hear button says the game's name and shows it while it speaks; it doesn't open the game.
    const before = (await spoken(page)).length;
    const hear = boxMiddle(placeCardLayout('right', 4, (await game.getAttribute('data-map-tiles'))!.split(' ').length).tiles[0]!.hear);
    await tapDesign(page, hear.x, hear.y);
    await expect(game).toHaveAttribute('data-map-heard', /^letters\//);
    await expect(game).toHaveAttribute('data-map-caption', /^(?!none$)\S/); // the name, not the resting 'none'
    const name = (await game.getAttribute('data-map-caption'))!;
    await expect.poll(async () => (await spoken(page)).slice(before)).toContain(`${name}.`);
    await expect(game).toHaveAttribute('data-map', '1');
    await expect(game).toHaveAttribute('data-scene', 'home'); // hearing a name doesn't open the game

    // The chevron puts the card away first, then the map.
    await tapSpot(page, SPOTS.mapClose);
    await expect(game).toHaveAttribute('data-map-card', 'none');
    await expect(game).toHaveAttribute('data-map', '1');
    await expect(game).toHaveAttribute('data-map-pins-shown', /\bletters\b.*\bwoods\b|\bwoods\b.*\bletters\b/); // back when the card goes
    // A tap on the map above an open card puts the card away too.
    await tapSpot(page, await mapSpot(page, 'letters'));
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    await tapDesign(page, 590, PLACE_CARD.top - 60);
    await expect(game).toHaveAttribute('data-map-card', 'none');
    await tapSpot(page, SPOTS.mapClose);
    await expect(game).toHaveAttribute('data-map', '0');
  });

  test('a game tile plays its game, straight from the card', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await openMap(page);
    await tapSpot(page, await mapSpot(page, 'christmas'));
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    const tiles = ((await game.getAttribute('data-map-tiles')) ?? '').split(' ');
    const rooms = Number((await game.getAttribute('data-map-room-count')) ?? 1);
    const play = boxMiddle(placeCardLayout('right', rooms, tiles.length).tiles[0]!.play);
    await tapDesign(page, play.x, play.y);
    await expect(game).toHaveAttribute('data-map', '0');
    await expect(game).toHaveAttribute('data-activity', /:play$/, { timeout: waitFor(30_000) });
  });

  test('the map button again puts the map away; the home labels hide while the book or the map is open', async ({ page }) => {
    await signWordsOn(page); // the word labels are off by default (sign-words.spec.ts); this test is about hiding them
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    await expect(game).toHaveAttribute('data-labels-shown', '0');
    await tapSpot(page, SPOTS.map);
    await expect(game).toHaveAttribute('data-map', '0');
    await expect(game).toHaveAttribute('data-labels-shown', '1');
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-labels-shown', '0');
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');
    await expect(game).toHaveAttribute('data-labels-shown', '1');
  });

  test("today's path has its own lantern on the home map: its stones show the day so far, and it opens the path", async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-path-lantern', /^0\/[345]$/);
    await tapSpot(page, SPOTS.pathLantern);
    await expect(game).toHaveAttribute('data-trail', 'open');
    await expect(page.getByRole('dialog', { name: "Today's path" })).toBeVisible();
  });
});
