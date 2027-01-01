import { expect, test, waitFor, type Page } from './test';
import { expectScene, holdDesign, openMap, passGate, SPOTS, tapDesign, tapSpot, welcomed, mapSpot } from './helpers';
import { boxMiddle, placeCardLayout } from '../../src/core/layout';

/*
 * Triage t-110: "Where the hell is the ChooChoo train? Somehow she got to it. Now I can't find it
 * anywhere on the map or anything else" (founder, 12-26). The train table had one way in, a sign in
 * Cloud Meadow. It is now in the grown-ups' Jump list (search "train" or "choo") and on Cloud
 * Meadow's card on the map, as a tile with the sign's own picture. Either way the place opens it by
 * the sign's own steps, so closing it is the same: back in Cloud Meadow, the top bar answering.
 */
test.use({ viewport: { width: 1024, height: 768 } });

const TRAIN = 'Meadow Overlook Train Table';

/** A studio's tile on the open place card (`data-map-studios`: `id@x,y`, design pixels). */
async function studioTile(page: Page, id: string): Promise<{ x: number; y: number }> {
  const all = (await page.locator('#game').getAttribute('data-map-studios')) ?? '';
  const entry = all.split(' ').find((s) => s.startsWith(`${id}@`));
  if (!entry) throw new Error(`no studio "${id}" on the place card (${all})`);
  const [x, y] = entry.split('@')[1]!.split(',').map(Number);
  return { x: x!, y: y! };
}

/** Close the studio with its own Back button, and check the place is as the sign leaves it. */
async function closeBackToPlace(page: Page, dialog: string, scene: string, place: string): Promise<void> {
  const game = page.locator('#game');
  const studio = page.getByRole('dialog', { name: dialog });
  await studio.getByRole('button', { name: 'Back', exact: true }).tap();
  await expect(studio).toBeHidden();
  await expect(game).toHaveAttribute('data-studio', 'none');
  await expectScene(page, scene);
  await expect(game).toHaveAttribute('data-place', place);
  // The place goes on: its welcome has had its turn (said after a sign's studio; not said at all on an arrival that opens one)...
  await welcomed(page);
  // ...and the top bar answers again: the map button opens the map.
  await tapSpot(page, SPOTS.map);
  await expect(game).toHaveAttribute('data-map', '1');
  await expect(game).toHaveAttribute('data-map-sheet', 'open', { timeout: waitFor(10_000) });
  await tapSpot(page, SPOTS.mapClose);
  await expect(game).toHaveAttribute('data-map', '0');
}

test('a grown-up finds the train table in the Jump list by "train", and it closes back to Cloud Meadow', async ({ page }) => {
  test.slow();
  await page.goto('./?look=lantern');
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent [data-tab="jump"]').click();

  // "choo" finds it too, and nothing else.
  const search = page.locator('#parent .p-jump-search');
  await search.fill('choo');
  await expect(page.locator('#parent .p-jump-studio:visible')).toHaveText(['Train Table']);
  await expect(page.locator('#parent .p-jump-act:visible')).toHaveCount(0);
  await search.fill('train');
  const train = page.locator('#parent .p-jump-studio[data-studio="train"]');
  await expect(train).toBeVisible();
  await expect(train).toHaveText('Train Table');
  await train.click();

  await expect(game).toHaveAttribute('data-parent', 'closed');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  await expect(page.getByRole('dialog', { name: TRAIN })).toBeVisible({ timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-studio', 'train');
  await closeBackToPlace(page, TRAIN, 'world:calm', 'cloud-meadow-sky');

  // The sign in the meadow still opens it, as before.
  await tapDesign(page, 200, 230);
  await expect(page.getByRole('dialog', { name: TRAIN })).toBeVisible({ timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-studio', 'train');
  await closeBackToPlace(page, TRAIN, 'world:calm', 'cloud-meadow-sky');

  // Another studio, in another room of the place the child is already in: the same list, the same steps.
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent [data-tab="jump"]').click();
  await page.locator('#parent .p-jump-search').fill('band');
  await page.locator('#parent .p-jump-studio[data-studio="band"]').click();
  await expectScene(page, 'world:calm:music-pond');
  await expect(page.getByRole('dialog', { name: 'Chime Bridge Pavilion' })).toBeVisible({ timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-studio', 'band');
  await closeBackToPlace(page, 'Chime Bridge Pavilion', 'world:calm:music-pond', 'music-pond');
});

test("a child finds the train on Cloud Meadow's card on the map: a held press goes there and opens it", async ({ page }) => {
  test.slow();
  await page.goto('./?look=lantern');
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await expect(game).toHaveAttribute('data-map-studios', 'none');
  await tapSpot(page, await mapSpot(page, 'calm'));
  await expect(game).toHaveAttribute('data-map-card', 'calm');
  await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
  // One studio in this room: the train, on the room's picture, clear of the go button.
  await expect(game).toHaveAttribute('data-map-studios', /^train@\d+,\d+$/);
  const tile = await studioTile(page, 'train');
  const [gx, gy] = ((await game.getAttribute('data-map-peek-go')) ?? '').split(',').map(Number);
  expect(Math.hypot(tile.x - gx!, tile.y - gy!), 'the train tile is clear of the go button').toBeGreaterThan(120);

  // A finger stays down: nothing happens until it lifts, and the lift does not land on the table.
  await holdDesign(page, tile.x, tile.y, 500);
  await expect(game).toHaveAttribute('data-map', '0');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  const table = page.getByRole('dialog', { name: TRAIN });
  await expect(table).toBeVisible({ timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-studio', 'train');
  // It stays open: it is the lesson's first screen, nothing on it was pressed.
  await page.waitForTimeout(1200);
  await expect(table).toBeVisible();
  await expect(game).toHaveAttribute('data-studio', 'train');
  await expect(table.getByRole('button', { name: 'grass 3 1', exact: true })).toBeVisible();

  await closeBackToPlace(page, TRAIN, 'world:calm', 'cloud-meadow-sky');

  // From inside the place, the card's other room shows its own studio: the band, on the Music Pond's tab.
  await openMap(page);
  await tapSpot(page, await mapSpot(page, 'calm'));
  await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
  await expect(game).toHaveAttribute('data-map-rooms', 'calm:main');
  // The room tabs come from the layout the card is drawn with; the Music Pond's is one of the others.
  const rooms = Number((await game.getAttribute('data-map-room-count')) ?? 1);
  const games = ((await game.getAttribute('data-map-tiles')) ?? '').split(' ').length;
  expect(rooms).toBeGreaterThan(1);
  for (let i = 1; i < rooms; i++) {
    const open = (await game.getAttribute('data-map-rooms')) ?? '';
    if (open === 'calm:music-pond') break;
    const tab = boxMiddle(placeCardLayout('right', rooms, games).rooms[i]!);
    await tapDesign(page, tab.x, tab.y);
    await expect(game).not.toHaveAttribute('data-map-rooms', open);
  }
  await expect(game).toHaveAttribute('data-map-rooms', 'calm:music-pond');
  await expect(game).toHaveAttribute('data-map-studios', /^band@\d+,\d+ stargazer@\d+,\d+$/);
  const band = await studioTile(page, 'band');
  await holdDesign(page, band.x, band.y, 500);
  await expectScene(page, 'world:calm:music-pond');
  await expect(page.getByRole('dialog', { name: 'Chime Bridge Pavilion' })).toBeVisible({ timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-studio', 'band');
  await closeBackToPlace(page, 'Chime Bridge Pavilion', 'world:calm:music-pond', 'music-pond');
});

test('a second tap on the train tile is not acted on behind the table, and a jump made after a change still opens it', async ({ page }) => {
  test.slow();
  await page.goto('./?look=lantern');
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapSpot(page, await mapSpot(page, 'calm'));
  await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
  const tile = await studioTile(page, 'train');
  // A small child taps again and again. The tile lies over the room's way home: a tap that got through
  // to the room while it waited to open the table started the walk home, finished when the table closed.
  await tapDesign(page, tile.x, tile.y);
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(120);
    if (await page.getByRole('dialog', { name: TRAIN }).isVisible()) break;
    await tapDesign(page, tile.x, tile.y);
  }
  const table = page.getByRole('dialog', { name: TRAIN });
  await expect(table).toBeVisible({ timeout: waitFor(15_000) });
  // The table speaks first: the room's welcome is not said on this arrival.
  await expect(game).toHaveAttribute('data-welcome', 'none');
  await table.getByRole('button', { name: 'Back', exact: true }).tap();
  await expect(table).toBeHidden();
  await page.waitForTimeout(2500);
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  await expect(game).toHaveAttribute('data-studio', 'none');

  // A grown-up changes a setting, then jumps: the place is redrawn for the change and the table still opens.
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent .p-more-settings > summary').click();
  await page.locator('#parent .p-toggle[data-calm="on"]').click();
  await page.locator('#parent [data-tab="jump"]').click();
  await page.locator('#parent .p-jump-search').fill('train');
  await page.locator('#parent .p-jump-studio[data-studio="train"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-calm', '1');
  await expect(table).toBeVisible({ timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-studio', 'train');
  await expectScene(page, 'world:calm');
});

test('a tap in the very frame the table opens does not reach the room under it', async ({ page }) => {
  await page.goto('./?look=lantern');
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapSpot(page, await mapSpot(page, 'calm'));
  await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
  const tile = await studioTile(page, 'train');
  // The game's own pause waits for its next step, and it hears taps on the whole page. A tap sent the moment the
  // table is on the page comes before that step, as a busy tablet lets a real one do. The tile lies over the way home.
  await page.evaluate(({ tile, name }) => {
    const box = document.querySelector('#game canvas')!.getBoundingClientRect();
    const at = { clientX: box.x + (tile.x / 1180) * box.width, clientY: box.y + (tile.y / 820) * box.height };
    const seen = new MutationObserver(() => {
      const table = document.querySelector(`dialog[aria-label="${name}"]`);
      if (!table) return;
      seen.disconnect();
      const touch = new Touch({ identifier: 77, target: table, ...at, pageX: at.clientX, pageY: at.clientY });
      table.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] }));
      table.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [touch] }));
      document.documentElement.dataset.tappedOpening = '1';
    });
    seen.observe(document.body, { childList: true, subtree: true });
  }, { tile, name: TRAIN });
  await tapDesign(page, tile.x, tile.y);
  const table = page.getByRole('dialog', { name: TRAIN });
  await expect(table).toBeVisible({ timeout: waitFor(15_000) });
  await expect(page.locator('html')).toHaveAttribute('data-tapped-opening', '1');
  await table.getByRole('button', { name: 'Back', exact: true }).tap();
  await expect(table).toBeHidden();
  await page.waitForTimeout(2500);
  await expectScene(page, 'world:calm');
  // The room hears taps again: its train sign still opens the table.
  await tapDesign(page, 200, 230);
  await expect(table).toBeVisible({ timeout: waitFor(15_000) });
});
