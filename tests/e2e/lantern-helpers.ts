import { waitFor } from './test';
import { PATH_LANTERN } from '../../src/core/layout';
import { expect, type Page } from '@playwright/test';
import { answerGameCard, tapDesign } from './helpers';

/** A sign's centre on screen right now (the home map scrolls under the camera), or null when it is off screen. */
/** Today's path's lantern covers the bottom right corner of the home map: a sign under it is not tappable. */
function underLantern(x: number, y: number): boolean {
  const L = PATH_LANTERN;
  return Math.abs(x - L.x) < L.width / 2 + 8 && Math.abs(y - L.y) < L.height / 2 + 8;
}

export async function signOnScreen(page: Page, id: string): Promise<{ x: number; y: number } | null> {
  const game = page.locator('#game');
  const signs = (await game.getAttribute('data-signs')) ?? '';
  const entry = signs.split(' ').find((s) => s.startsWith(`${id}:`));
  if (!entry) throw new Error(`no sign "${id}" on the home map`);
  const [wx, wy] = entry.split(':')[1]!.split(',').map(Number);
  const x = wx! - Number(await game.getAttribute('data-cam-x'));
  const y = wy! - Number(await game.getAttribute('data-cam-y'));
  return x > 40 && x < 1140 && y > 130 && y < 790 && !underLantern(x, y) ? { x, y } : null;
}

/** Wait until the map has stopped sliding (the camera glides when a card opens or closes). */
export async function mapSettled(page: Page): Promise<void> {
  const game = page.locator('#game');
  // Three readings the same, not two: on a busy machine a frame can stall for longer than one wait,
  // and a tap made while the map is still sliding misses its sign.
  let last = '';
  let same = 0;
  for (let i = 0; i < 60; i++) {
    const now = `${await game.getAttribute('data-cam-x')},${await game.getAttribute('data-cam-y')}`;
    same = now === last ? same + 1 : 0;
    if (same >= 2) return;
    last = now;
    await page.waitForTimeout(150);
  }
}

/** Tap a sign that is on screen and wait for its card. */
export async function tapSign(page: Page, id: string): Promise<void> {
  await mapSettled(page);
  const at = await signOnScreen(page, id);
  if (!at) throw new Error(`sign "${id}" is off screen`);
  await tapDesign(page, at.x, at.y);
  await expect(page.locator('#game')).toHaveAttribute('data-card', id, { timeout: waitFor(30_000) });
}

/** Tap the card's go or stay button (the card sits left or right of the guide, so it says where they are). */
export async function answerCard(page: Page, answer: 'go' | 'stay'): Promise<void> {
  await page.waitForTimeout(250); // the card fades in
  const at = (await page.locator('#game').getAttribute(answer === 'go' ? 'data-card-go' : 'data-card-stay')) ?? '';
  const [x, y] = at.split(',').map(Number);
  if (x === undefined || y === undefined || Number.isNaN(x) || Number.isNaN(y)) throw new Error('the card is not open');
  await tapDesign(page, x, y);
  await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
}

/** A game sign standing on the home map (`data-home-games`, map pixels), as a point on screen now; null when off screen. */
export async function gameOnScreen(page: Page, id: string): Promise<{ x: number; y: number } | null> {
  const game = page.locator('#game');
  const entry = ((await game.getAttribute('data-home-games')) ?? '').split(' ').find((s) => s.startsWith(`${id}:`));
  if (!entry) throw new Error(`no game "${id}" on the home map`);
  const [wx, wy] = entry.split(':')[1]!.split(',').map(Number);
  const x = wx! - Number(await game.getAttribute('data-cam-x'));
  const y = wy! - Number(await game.getAttribute('data-cam-y'));
  return x > 40 && x < 1140 && y > 130 && y < 790 && !underLantern(x, y) ? { x, y } : null;
}

/** Tap a game sign on the home map and wait for its panel to open over the map. */
export async function openHomeGame(page: Page, id: string, kind: string): Promise<void> {
  await mapSettled(page);
  const at = await gameOnScreen(page, id);
  if (!at) throw new Error(`game "${id}" is off screen`);
  await tapDesign(page, at.x, at.y);
  // The guide walks over and the name card asks first.
  await answerGameCard(page, 'go');
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(30_000) });
}
