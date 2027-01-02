import { expect, type BrowserContext, type Page } from '@playwright/test';
import { answerCard } from './lantern-helpers';
import { openMap, tapMapPlace, type SignId } from './helpers';
import { CORE_BLOCK, inBlock } from '../../src/core/lantern/tileBlocks';
import { blockCells, OPEN_BLOCK, tileId } from '../../src/core/lantern/worldMap';
import { waitFor } from './test';

/*
 * The sharp map tiles that arrive in the background (ow-07). Open the page with `?tiles=large`: the test browser draws
 * without a GPU, and such a device draws no sharp tiles (and fetches none) unless the address asks for them.
 */

/** How many sharp tiles there are: one for each tile of the open block. */
export const SHARP_TILES = blockCells(OPEN_BLOCK).length;

/** The open tiles outside the install: the background pack `land` (ow-25). */
export const LAND_TILES = blockCells(OPEN_BLOCK).filter((c) => !inBlock(CORE_BLOCK, c.col, c.row)).map((c) => tileId(c.col, c.row)).sort();

/** The sharp tiles on this device, by name: in every cache, or in the one named. The cache is not made by looking. */
export const sharpSaved = (page: Page, only?: string): Promise<string[]> => tilesSaved(page, 'tiles2x', only);
/** The land pack's tiles on this device. */
export const landSaved = (page: Page): Promise<string[]> => tilesSaved(page, 'tiles', 'kla-v2-packs');

function tilesSaved(page: Page, folder: string, only?: string): Promise<string[]> {
  return page.evaluate(async ([folder, only]) => {
    const found: string[] = [];
    for (const name of await caches.keys()) {
      if (only && name !== only) continue;
      for (const { url } of await (await caches.open(name)).keys()) {
        const tile = new RegExp(`/worlds/${folder}/([^/?]+)\\.webp`).exec(url)?.[1];
        if (tile) found.push(tile);
      }
    }
    return found.sort();
  }, [folder, only] as const);
}

/** The sharp tiles the map shows now. */
export async function sharpShown(page: Page): Promise<string[]> {
  return ((await page.locator('#game').getAttribute('data-tiles-large')) ?? '').split(' ').filter(Boolean);
}

/** Every request for a sharp tile from now on, the page's and the service worker's. */
export const watchSharp = (context: BrowserContext): { url: string; worker: boolean }[] => watchTiles(context, '/worlds/tiles2x/');

/** The same for the tiles of a folder, by the part of the address named. */
export function watchTiles(context: BrowserContext, folder: string): { url: string; worker: boolean }[] {
  const asked: { url: string; worker: boolean }[] = [];
  context.on('request', (r) => {
    if (r.url().includes(folder)) asked.push({ url: r.url(), worker: r.serviceWorker() !== null });
  });
  return asked;
}

/** The game is saved on this device and its worker answers for the page. */
export async function installed(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: waitFor(60_000) }).toBe(true);
}

/** With the map up (and `page.clock.install()` done before the page was opened): the 10 s go by, and the whole pack arrives. */
export async function packArrives(page: Page): Promise<void> {
  await installed(page);
  await page.clock.fastForward(10_000);
  await expect.poll(async () => (await sharpSaved(page, 'kla-v2-packs')).length, { timeout: waitFor(40_000), message: 'sharp tiles saved with no tap' }).toBe(SHARP_TILES);
}

/** Over the picture map to a sign, and stay outside. */
export async function hopTo(page: Page, sign: SignId): Promise<void> {
  await openMap(page);
  await tapMapPlace(page, sign);
  await expect(page.locator('#game')).toHaveAttribute('data-card', sign, { timeout: waitFor(40_000) });
  await answerCard(page, 'stay');
}
