import type { Page } from '@playwright/test';
import { expect, test, waitFor } from './test';
import { ACTIVITY_BAR, BOOK, boxMiddle, placeCardLayout } from '../../src/core/layout';
import { expectScene, mapSpot, openMap, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot, toMyStickers, welcomed } from './helpers';
import { answerCard } from './lantern-helpers';

/**
 * Taps that did nothing (founder, t-017: "many click actions don't seem to work"), found by the tap sweep
 * (tools/taps/sweep.mjs, docs/dev.md). Each test taps the thing that used to stay silent and checks that it
 * answers now. Spots come from src/core/layout.ts, so a layout change moves the taps with it.
 */

const nudged = (name: string) => new RegExp(`^${name}:\\d+$`);

/** Into Doodle Path's cabin the way a child goes in this look: its pin on the map, then "go in?" at its door. */
async function intoWriting(page: Page): Promise<void> {
  const game = page.locator('#game');
  await openMap(page);
  await tapMapPlace(page, 'writing');
  await expect(game).toHaveAttribute('data-card', 'writing', { timeout: waitFor(40_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:writing');
  await welcomed(page);
}

test.describe('taps that used to do nothing (t-017)', () => {
  test.use({ pinLook: null });
  test.setTimeout(waitFor(90_000));

  test('the book button on the open map opens the book, and the map button on the open book opens the map', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    // Was: the book button did nothing while the map was up.
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-map', '0');
    // Was: the map button did nothing while the book was up.
    await tapSpot(page, SPOTS.map);
    await expect(game).toHaveAttribute('data-map', '1');
    await expect(game).toHaveAttribute('data-map-sheet', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-book', 'closed', { timeout: waitFor(5_000) });
    // And the map button still puts the map away, back at home.
    await tapSpot(page, SPOTS.map);
    await expect(game).toHaveAttribute('data-map', '0');
    await expectScene(page, 'home');
  });

  test("the sticker book's tab of the page already open still answers, and so do its signs, star and empty spots", async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-play-ready', 'yes', { timeout: waitFor(10_000) });
    // The play pages are open: their tab on the strip, and the first page's tab in the column.
    await tapDesign(page, BOOK.playTab.x, BOOK.playTab.y);
    await expect(game).toHaveAttribute('data-tap-nudge', nudged('book-tab-play'));
    await expect(game).toHaveAttribute('data-book-page', 'play');
    const firstPage = BOOK.play.columnTab(1);
    await tapDesign(page, firstPage.x, firstPage.y);
    await expect(game).toHaveAttribute('data-tap-nudge', nudged('play-page-tab-0'));
    // My stickers opens on the first place's page: its tab on the strip.
    await toMyStickers(page);
    await expect(game).toHaveAttribute('data-book-place', /^(?!none$)\w+/);
    const place = await game.getAttribute('data-book-place');
    const first = BOOK.tabAt(0);
    await tapDesign(page, first.x, first.y);
    await expect(game).toHaveAttribute('data-tap-nudge', nudged(`book-tab-${place}`));
    await expect(game).toHaveAttribute('data-book-place', place ?? '');
    // The page's own sign and its star (both looked tappable and did nothing).
    await tapDesign(page, BOOK.left.left + 34, BOOK.pages.top + 36);
    await expect(game).toHaveAttribute('data-tap-nudge', nudged('book-place-sign'));
    await tapDesign(page, BOOK.right.right - 64, BOOK.pages.top + 30);
    await expect(game).toHaveAttribute('data-tap-nudge', nudged('book-place-stars'));
    await expect(game).toHaveAttribute('data-book-place', place ?? '');
    // The finds shelves: a shelf's sign and a spot still to fill (as StickerBookScene.drawShelf places them).
    await tapDesign(page, BOOK.findsTab.x, BOOK.findsTab.y);
    await expect(game).toHaveAttribute('data-book-page', 'finds', { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-book-kind', 'shelves');
    const shelf = BOOK.finds.top + 250;
    await tapDesign(page, BOOK.finds.left + 70, shelf - 50);
    await expect(game).toHaveAttribute('data-tap-nudge', /^book-shelf-sign-\w+:\d+$/);
    await tapDesign(page, BOOK.finds.left + 175, shelf - 52);
    await expect(game).toHaveAttribute('data-tap-nudge', /^find-slot-[\w-]+:\d+$/);
    await expect(game).toHaveAttribute('data-book-page', 'finds');
  });

  test("on the map, the tab of the room already showing on a place's card still answers, and so does its sign", async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    await tapSpot(page, await mapSpot(page, 'letters'));
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    const rooms = Number((await game.getAttribute('data-map-room-count')) ?? 1);
    expect(rooms).toBeGreaterThan(1);
    const tiles = ((await game.getAttribute('data-map-tiles')) ?? '').split(' ').filter(Boolean);
    const open = (await game.getAttribute('data-map-rooms')) ?? '';
    const L = placeCardLayout('right', rooms, tiles.length);
    const tab = boxMiddle(L.rooms[0]!);
    await tapDesign(page, tab.x, tab.y);
    await expect(game).toHaveAttribute('data-tap-nudge', /^map-room-letters-[\w-]+:\d+$/);
    await expect(game).toHaveAttribute('data-map-rooms', open);
    // The place's sign on the card (it looked tappable and did nothing): it says the place's name, as the pin did.
    const said = async () => (await spoken(page)).filter((t) => t.includes('Letter Garden')).length;
    await expect.poll(said).toBeGreaterThan(0);
    const before = await said();
    await tapDesign(page, L.panel.left + 10 + 42, L.panel.top + 8 + 52);
    await expect(game).toHaveAttribute('data-tap-nudge', nudged('map-card-sign-letters'));
    await expect.poll(said).toBeGreaterThan(before);
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open');
  });

  test("in a place, a game's name under its sign opens the game as the sign does, and in the game the button already picked answers", async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await intoWriting(page);
    // Was: a tap on the name only walked the guide there.
    const labels = ((await game.getAttribute('data-game-labels-at')) ?? '').split(' ').filter((l) => l.includes('@'));
    expect(labels.length).toBeGreaterThan(0);
    const [id, at] = labels[0]!.split('@');
    const [x, y] = at!.split(',').map(Number);
    await tapDesign(page, x!, y!);
    await expect(game).toHaveAttribute('data-game-card', `writing/${id}`, { timeout: waitFor(10_000) });
    await expectScene(page, 'world:writing');

    // In the game, the Easy button (picked already, as it is at the start) still answers (it was silent in every game).
    const [gx, gy] = ((await game.getAttribute('data-game-card-go')) ?? '').split(',').map(Number);
    await tapDesign(page, gx!, gy!);
    await expect(game).toHaveAttribute('data-level-buttons', 'shown', { timeout: waitFor(15_000) });
    await page.waitForTimeout(600);
    await tapDesign(page, ACTIVITY_BAR.easy.x, ACTIVITY_BAR.easy.y);
    await expect(game).toHaveAttribute('data-tap-nudge', nudged('mode-easy'));
  });

  test('in a place, a tap on the guide always answers', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await intoWriting(page);
    // Was: while a line played, a sway too small to see and no sound. Places do not scroll: the guide's spot is its spot on screen.
    const [x, y] = ((await game.getAttribute('data-guide-at')) ?? '').split(',').map(Number);
    await tapDesign(page, x!, y! - 60);
    await expect(game).toHaveAttribute('data-tap-nudge', nudged('guide'), { timeout: waitFor(5_000) });
    await expectScene(page, 'world:writing');
  });
});
