import { expect, test, waitFor } from './test';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { BOOK } from '../../src/core/layout';
import { DESIGN, expectScene, recordSpeech, spoken, SPOTS, tapDesign, tapSpot } from './helpers';

/*
 * The sticker book's play pages (.pHive/epics/sticker-playscape): it opens on a
 * painted page with a tray of the child's stickers; a sticker pulled up out of
 * the tray stays where it is dropped, after a reload too, and goes when it is
 * dragged back onto the tray. "My stickers" still shows the place pages.
 */
const P = BOOK.play;
/** What the game says for a line id in content/lines/stickers.json. */
const said = (id: string): string =>
  (JSON.parse(readFileSync('content/lines/stickers.json', 'utf8')).lines as Record<string, { text: string }>)[id.replace(/^stickers\./, '')]!.text;
const TRAY_Y = (P.tray.top + P.tray.bottom) / 2;
/** The middle of the tray's `i`th sticker (a right-handed child: the tray starts at the sheet's left). */
const trayCell = (i: number) => ({ x: P.tray.x.right.left + 12 + P.tray.cell * (i + 0.5), y: TRAY_Y });
const onPage = (fx: number, fy: number) => ({ x: P.page.left + fx * (P.page.right - P.page.left), y: P.page.top + fy * (P.page.bottom - P.page.top) });
const saved = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('kla.progress') ?? '{}') as { children?: { playPages?: { n: number; s: string; p: number; x: number; y: number; r: number }[] }[] }).children?.[0]?.playPages ?? []);

/** Press at `from`, move in steps to `to` and let go, in game design pixels (a mouse; the game takes touch the same way). */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (p: { x: number; y: number }) => [box.x + (p.x / DESIGN.width) * box.width, box.y + (p.y / DESIGN.height) * box.height] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  for (let k = 1; k <= 12; k++) await page.mouse.move(...at({ x: from.x + ((to.x - from.x) * k) / 12, y: from.y + ((to.y - from.y) * k) / 12 }));
  await page.mouse.up();
}

/** The same drag with a finger (Chrome's touch events), as on a tablet. */
async function touchDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (p: { x: number; y: number }) => ({ x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(from)] });
  for (let k = 1; k <= 12; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at({ x: from.x + ((to.x - from.x) * k) / 12, y: from.y + ((to.y - from.y) * k) / 12 })] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function openBook(page: Page): Promise<void> {
  const game = page.locator('#game');
  await tapSpot(page, SPOTS.book);
  await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
  await expect(game).toHaveAttribute('data-book-page', 'play');
  await expect(game).toHaveAttribute('data-play-ready', 'yes', { timeout: waitFor(10_000) });
}

test.describe('the sticker book\'s play pages', () => {
  test.setTimeout(waitFor(120_000));

  test('a new child pulls a starter sticker onto the page; it stays after a reload, and goes back into the tray', async ({ page }, info) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openBook(page);
    await expect.poll(() => spoken(page), { timeout: waitFor(5_000) }).toContain(said('stickers.play.open'));
    // The free starters are in the tray from the first visit, grouped by place.
    await expect(game).toHaveAttribute('data-play-owned', '6');
    await expect(game).toHaveAttribute('data-play-tray', /^cove-seahorse /);
    await expect(game).toHaveAttribute('data-play-count', '0');
    await page.screenshot({ path: info.outputPath('play-empty.png') });

    // Tapping a tray sticker says its name and places nothing.
    await tapDesign(page, trayCell(0).x, trayCell(0).y);
    await expect(game).toHaveAttribute('data-play-last', 'tap');
    await expect.poll(() => spoken(page), { timeout: waitFor(5_000) }).toContain(said('stickers.name.cove-seahorse'));
    await expect(game).toHaveAttribute('data-play-count', '0');

    // Pull it up onto the page: a copy stays where it is dropped, and the tray keeps its own.
    await drag(page, trayCell(0), onPage(0.3, 0.4));
    await expect(game).toHaveAttribute('data-play-count', '1', { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-play-placed', 'cove-seahorse');
    await expect(game).toHaveAttribute('data-play-owned', '6');
    // A second copy of the same sticker, with a finger this time.
    await touchDrag(page, trayCell(0), onPage(0.6, 0.5));
    await expect(game).toHaveAttribute('data-play-count', '2', { timeout: waitFor(5_000) });
    // A long, flat slant to the far side of the page starts like a tray swipe; once the finger
    // leaves the tray it is a pull, and the sticker comes with it (the tray goes back where it was).
    await drag(page, trayCell(1), onPage(0.85, 0.75));
    await expect(game).toHaveAttribute('data-play-count', '3', { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-play-tray-scroll', '0');
    const before = await saved(page);
    expect(before.map((pl) => pl.s)).toEqual(['cove-seahorse', 'cove-seahorse', 'calm-shooting-star']);
    expect(before[0]!.x).toBeCloseTo(0.3, 1);
    expect(before[0]!.y).toBeCloseTo(0.4, 1);
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('play-placed.png') });

    // Closed, reloaded and opened again: both are where they were left.
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');
    await page.reload();
    await expectScene(page, 'home');
    await openBook(page);
    await expect(game).toHaveAttribute('data-play-count', '3');
    expect(await saved(page)).toEqual(before);
    await page.screenshot({ path: info.outputPath('play-after-reload.png') });

    // Move the first one: it goes on top, at its new spot.
    await drag(page, onPage(before[0]!.x, before[0]!.y), onPage(0.8, 0.3));
    await expect(game).toHaveAttribute('data-play-last', 'moved', { timeout: waitFor(5_000) });
    const moved = await saved(page);
    const top = moved[moved.length - 1]!;
    expect(top.n).toBe(before[0]!.n);
    expect(top.x).toBeCloseTo(0.8, 1);

    // Dragged back onto the tray, it comes off the page.
    await drag(page, onPage(top.x, top.y), trayCell(2));
    await expect(game).toHaveAttribute('data-play-last', 'removed', { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-play-count', '2');
    expect(await saved(page)).toHaveLength(2);

    // The other pages are their own: the night page starts empty.
    await tapDesign(page, P.columnTab(3).x, P.columnTab(3).y);
    await expect(game).toHaveAttribute('data-play-page', '2');
    await expect(game).toHaveAttribute('data-play-count', '0');
    await tapDesign(page, P.columnTab(1).x, P.columnTab(1).y);
    await expect(game).toHaveAttribute('data-play-page', '0');
    await expect(game).toHaveAttribute('data-play-count', '2');
  });

  test('"my stickers" still shows the place pages, and the play tab comes back', async ({ page }, info) => {
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openBook(page);
    await tapDesign(page, BOOK.mineTab.x, BOOK.mineTab.y);
    await expect(game).toHaveAttribute('data-book-page', 'stickers');
    await expect(game).toHaveAttribute('data-book-place', 'letters', { timeout: waitFor(5_000) });
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('my-stickers.png') });
    // Another place's tab, then the finds basket, then back to the play pages.
    await tapDesign(page, BOOK.tabAt(9).x, BOOK.tabAt(9).y);
    await expect(game).toHaveAttribute('data-book-place', 'shore', { timeout: waitFor(5_000) });
    await tapDesign(page, BOOK.findsTab.x, BOOK.findsTab.y);
    await expect(game).toHaveAttribute('data-book-page', 'finds');
    await tapDesign(page, BOOK.playTab.x, BOOK.playTab.y);
    await expect(game).toHaveAttribute('data-book-page', 'play');
    await expect(game).toHaveAttribute('data-play-ready', 'yes', { timeout: waitFor(10_000) });
  });
});
