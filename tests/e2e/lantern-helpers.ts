import { waitFor } from './test';
import { PATH_LANTERN } from '../../src/core/layout';
import { expect, type Page } from '@playwright/test';
import { answerGameCard, tapDesign } from './helpers';
import { gameNode, HOME_PLAYS, toScreen, trailBetween, TRAIL_NODES, type TrailNode } from '../../src/core/lantern/homeMap';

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

/** The junction a home game's card belongs to (`place/activity`), or undefined. */
function cardStop(key: string): TrailNode | undefined {
  const [placeId, activityId] = key.split('/');
  const play = HOME_PLAYS.find((p) => p.placeId === placeId);
  const g = play?.games.find((x) => x.activityId === activityId);
  return play && g ? gameNode(play, g) : undefined;
}

/**
 * The guide rests at `at`, or just beside it: back on a saved junction that a sign board would hide it behind,
 * it stands to one side of the board (same height on the map, at most a board and a body away).
 */
export async function expectGuideAtOrBeside(page: Page, at: { x: number; y: number }, timeout = waitFor(15_000)): Promise<void> {
  await expect
    .poll(async () => {
      const [x, y] = ((await page.locator('#game').getAttribute('data-guide-at')) ?? '').split(',').map(Number);
      return Number.isFinite(x) && Math.abs(x! - at.x) <= 240 && Math.abs(y! - at.y) <= 1;
    }, { timeout })
    .toBe(true);
}

/** The trail junction the guide stands on now (`data-guide-at` is in screen-map px). */
async function guideNode(page: Page): Promise<TrailNode> {
  const [x, y] = ((await page.locator('#game').getAttribute('data-guide-at')) ?? '').split(',').map(Number);
  let best: TrailNode | undefined;
  let bestD = Infinity;
  for (const id of Object.keys(TRAIL_NODES) as TrailNode[]) {
    const s = toScreen(TRAIL_NODES[id]);
    const d = Math.hypot(s.x - x!, s.y - y!);
    if (d < bestD) [best, bestD] = [id, d];
  }
  return best!;
}

/**
 * Walk the guide along the trail to `to` by tapping junctions on screen: each tap is the farthest junction
 * of the walk that is in view and clear of signs, games and world things, so the walk follows the graph however
 * the Dev Map drew it. `until` ends the walk early (say, once a game sign is in view), and so does the card of
 * the game whose stop is `to` opening (the guide stepped onto that stop). Another game's card on the way is
 * answered "stay".
 */
export async function walkTrail(page: Page, to: TrailNode, until?: () => Promise<boolean>): Promise<void> {
  const game = page.locator('#game');
  for (let hop = 0; hop < 20; hop++) {
    await mapSettled(page);
    if (until && (await until())) return;
    // Arriving on a game's own stop opens its card: the walk ends there when it is the stop walked to. A hop that
    // ends on another game's stop on the way (the shell sort's, on the walk up to the treasure map) answers "stay"
    // to that card, as a child would, and walks on.
    const card = (await game.getAttribute('data-game-card')) ?? 'none';
    if (card !== 'none') {
      if (cardStop(card) === to) return;
      await answerGameCard(page, 'stay');
      continue;
    }
    const path = trailBetween(await guideNode(page), to);
    if (path.length <= 1) return;
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    // Signs, games, world things, toys and critters answer a tap themselves: never tap the trail right beside one.
    const things: { x: number; y: number }[] = [];
    // A treasure by the trail takes a tap near it too (they sit within 40 px of a trail).
    for (const attr of ['data-signs', 'data-home-games', 'data-world-things', 'data-map-toys', 'data-home-critter', 'data-home-treasure']) {
      for (const entry of ((await game.getAttribute(attr)) ?? '').split(' ').filter(Boolean)) {
        const [x, y] = (entry.split(':').pop() ?? '').split(',').map(Number);
        if (Number.isFinite(x) && Number.isFinite(y)) things.push({ x: x! - camX, y: y! - camY });
      }
    }
    const clear = (x: number, y: number) => x > 60 && x < 1120 && y > 150 && y < 770 && !underLantern(x, y) && things.every((t) => Math.hypot(t.x - x, t.y - y) > 60);
    let next: { x: number; y: number; at: { x: number; y: number } } | undefined;
    for (const id of path.slice(1)) {
      const at = toScreen(TRAIL_NODES[id]);
      const x = at.x - camX;
      const y = at.y - camY;
      if (clear(x, y)) next = { x, y, at };
    }
    if (!next) {
      // The next junction is past the edge of the screen along one long trail: tap the farthest point of that
      // trail still in view (the guide stops on the trail there and the camera follows), then go on.
      const [gx, gy] = ((await game.getAttribute('data-guide-at')) ?? '').split(',').map(Number);
      const n = toScreen(TRAIL_NODES[path[1]!]);
      let tap: { x: number; y: number } | undefined;
      for (let t = 1; t > 0.05 && !tap; t -= 0.05) {
        const x = gx! + (n.x - gx!) * t - camX;
        const y = gy! + (n.y - gy!) * t - camY;
        if (clear(x, y)) tap = { x, y };
      }
      if (!tap) throw new Error(`no part of the walk to ${to} is on screen (cam ${camX},${camY}; next ${path[1]})`);
      const before = await game.getAttribute('data-guide-at');
      await tapDesign(page, tap.x, tap.y);
      await expect(game).not.toHaveAttribute('data-guide-at', before ?? '', { timeout: waitFor(10_000) });
      let last = '';
      for (let same = 0; same < 3; ) {
        await page.waitForTimeout(200);
        const now = (await game.getAttribute('data-guide-at')) ?? '';
        same = now === last ? same + 1 : 0;
        last = now;
      }
      continue;
    }
    await tapDesign(page, next.x, next.y);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(next.at.x)},${Math.round(next.at.y)}`, { timeout: waitFor(30_000) });
  }
  throw new Error(`the guide did not reach ${to}`);
}
