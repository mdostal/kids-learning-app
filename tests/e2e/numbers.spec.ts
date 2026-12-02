import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot } from './helpers';

/*
 * Counting Cove (story K5, plan 5.3): six counting activities in two zones.
 * Each plays to its star at the lowest level by tapping what the game marks
 * in data-target, and closing early gives no star.
 */

/** Activity spots (src/core/worlds.ts, numbers world). */
const TIDE_POOLS = {
  'count-tap': { x: 190, y: 690 },
  'match-amount': { x: 560, y: 520 },
  'ten-frame': { x: 800, y: 540 },
  'more-or-less': { x: 930, y: 700 },
} as const;
const HOP_DOCK = {
  'hop-in': { x: 470, y: 640 },
  'fly-away': { x: 820, y: 620 },
} as const;
const SIGN_NEXT = { x: 1110, y: 795 };

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

async function enterCove(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'numbers');
  await expectScene(page, 'world:numbers');
}

async function walkToDock(page: Page): Promise<void> {
  const game = page.locator('#game');
  // Tap the next sign until the walk starts (it waits while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
    await expect(game).toHaveAttribute('data-scene', 'world:numbers:hop-dock', { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  // Tap the star until the panel opens (taps wait while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
}

test.describe('Counting Cove', () => {
  test('all six activities play to their star in Easy, across both zones; each gives a sticker', async ({ page }) => {
    test.setTimeout(480_000); // six whole games in one test; the shared build box is often heavily loaded
    await enterCove(page);
    const game = page.locator('#game');
    let stars = 0;
    for (const [kind, at] of Object.entries(TIDE_POOLS)) {
      await open(page, at, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await playToEnd(page, kind, 200);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: 8_000 });
    }
    await walkToDock(page);
    for (const [kind, at] of Object.entries(HOP_DOCK)) {
      await open(page, at, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await playToEnd(page, kind, 200);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: 8_000 });
    }
    const heard = await spoken(page);
    for (const id of ['worlds.numbers.arrive', 'cove.count-tap.done', 'cove.match-amount.done', 'cove.ten-frame.done', 'cove.more-or-less.done', 'cove.zone.hop-dock', 'cove.hop-in.story', 'cove.hop-in.done', 'cove.fly-away.story', 'cove.fly-away.done'])
      expect(heard, id).toContain(said(id));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(6);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '6');
  });

  test('count and tap: a crab counts once, and Nubbin says each number', async ({ page }) => {
    await enterCove(page);
    const game = page.locator('#game');
    await open(page, TIDE_POOLS['count-tap'], 'count-tap');
    await expect(game).toHaveAttribute('data-count', '0');
    const crab = (await game.getAttribute('data-target'))!.split(',').map(Number);
    await page.waitForTimeout(400);
    await tapDesign(page, crab[0], crab[1]);
    await expect(game).toHaveAttribute('data-count', '1');
    await tapDesign(page, crab[0], crab[1]);
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-count', '1');
    expect(await spoken(page)).toContain(said('numbers.1'));
  });

  test('hop in: the story counts the hops, then a wrong number gets the hint and a right one moves on', async ({ page }) => {
    await enterCove(page);
    await walkToDock(page);
    const game = page.locator('#game');
    await open(page, HOP_DOCK['hop-in'], 'hop-in');
    await expect(game).toHaveAttribute('data-target', /\d+,\d+/, { timeout: 20_000 });
    const [, start, change] = (await game.getAttribute('data-story'))!.split(':').map(Number);
    await expect(game).toHaveAttribute('data-critters', String(start + change));
    // A wrong button: the choices sit in a row at y 702; tap one that is not the target.
    const [tx, ty] = (await game.getAttribute('data-target'))!.split(',').map(Number);
    const wrongX = tx > 590 ? tx - 194 : tx + 194;
    await tapDesign(page, wrongX, ty);
    await expect(game).toHaveAttribute('data-hint', 'say');
    expect(await spoken(page)).toContain(said('cove.hop-in.again'));
    await tapDesign(page, tx, ty);
    await expect(game).toHaveAttribute('data-points', '1');
  });

  for (const [kind, at] of [...Object.entries(TIDE_POOLS), ...Object.entries(HOP_DOCK)]) {
    test(`${kind}: closing early gives no star`, async ({ page }) => {
      await enterCove(page);
      if (kind in HOP_DOCK) await walkToDock(page);
      const game = page.locator('#game');
      await open(page, at, kind);
      await page.waitForTimeout(500);
      await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
      await expect(game).toHaveAttribute('data-activity', 'none');
      await page.waitForTimeout(500);
      await expect(game).toHaveAttribute('data-stars', '0');
    });
  }
});
