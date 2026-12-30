import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot, walkToZone, openSign } from './helpers';

/*
 * Counting Cove (stories K5 and K12, plan 5.3): thirteen counting and number
 * sense activities in three zones (Tide Pools, Hop Dock, Number Pier). Each plays to its star at the lowest level by tapping what the game marks
 * in data-target, and closing early gives no star.
 */

/** Activity spots (src/core/worlds.ts, numbers world). */
const TIDE_POOLS = {
  'count-tap': { x: 190, y: 690 },
  'match-amount': { x: 560, y: 520 },
  'ten-frame': { x: 800, y: 540 },
  'more-or-less': { x: 930, y: 700 },
  'quick-look': { x: 680, y: 700 },
} as const;
const HOP_DOCK = {
  'hop-in': { x: 470, y: 640 },
  'fly-away': { x: 820, y: 620 },
  'make-ten': { x: 990, y: 600 },
} as const;
const NUMBER_PIER = {
  'number-line': { x: 290, y: 560 },
  'missing-number': { x: 600, y: 580 },
  'hungry-fish': { x: 900, y: 560 },
  'order-numbers': { x: 430, y: 730 },
  'skip-count': { x: 790, y: 730 },
} as const;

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

const walkToDock = (page: Page): Promise<void> => walkToZone(page, 'world:numbers:hop-dock');

async function walkToPier(page: Page): Promise<void> {
  await walkToDock(page);
  await walkToZone(page, 'world:numbers:number-pier');
}

async function playAll(page: Page, spots: Record<string, { x: number; y: number }>, stars: number): Promise<number> {
  const game = page.locator('#game');
  for (const [kind, at] of Object.entries(spots)) {
    await open(page, at, kind);
    await expect(game).toHaveAttribute('data-mode', 'easy');
    // More or less shows what it asks on a card too: the wanted pile of dots, gold under a hand.
    if (kind === 'more-or-less') await expect(game).toHaveAttribute('data-ask-card', /^(more|fewer)$/);
    await playToEnd(page, kind, 200);
    if (kind === 'more-or-less') await expect(game).toHaveAttribute('data-ask-card', 'none');
    stars++;
    await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: waitFor(8_000) });
  }
  return stars;
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  await openSign(page, at, kind);
}

test.describe('Counting Cove', () => {
  test('Tide Pools and Hop Dock: all eight activities play to their star in Easy; each gives a sticker', async ({ page }) => {
    test.setTimeout(waitFor(540_000)); // eight whole games in one test; the shared build box is often heavily loaded
    await enterCove(page);
    const game = page.locator('#game');
    const stars = await playAll(page, TIDE_POOLS, 0);
    await walkToDock(page);
    await playAll(page, HOP_DOCK, stars);
    const heard = await spoken(page);
    for (const id of ['worlds.numbers.arrive', 'cove.count-tap.done', 'cove.match-amount.done', 'cove.ten-frame.done', 'cove.more-or-less.done', 'cove.quick-look.done', 'cove.zone.hop-dock', 'cove.hop-in.story', 'cove.hop-in.done', 'cove.fly-away.story', 'cove.fly-away.done', 'cove.make-ten.done'])
      expect(heard, id).toContain(said(id));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(8);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '8');
  });

  test('Number Pier: all five number sense activities play to their star in Easy; each gives a sticker', async ({ page }) => {
    test.setTimeout(waitFor(480_000));
    await enterCove(page);
    const game = page.locator('#game');
    await walkToPier(page);
    await playAll(page, NUMBER_PIER, 0);
    const heard = await spoken(page);
    for (const id of ['cove.zone.number-pier', 'cove.number-line.done', 'cove.missing-number.done', 'cove.hungry-fish.done', 'cove.order-numbers.done', 'cove.skip-count.done'])
      expect(heard, id).toContain(said(id));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(5);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '5');
  });

  test('hungry fish: the smaller card gets the hint, the bigger one a point', async ({ page }) => {
    await enterCove(page);
    await walkToPier(page);
    const game = page.locator('#game');
    await open(page, NUMBER_PIER['hungry-fish'], 'hungry-fish');
    const [tx, ty] = (await game.getAttribute('data-target'))!.split(',').map(Number);
    // The two cards mirror each other about the middle of the screen.
    await page.waitForTimeout(400);
    await tapDesign(page, 1180 - tx, ty);
    await expect(game).toHaveAttribute('data-hint', 'say');
    expect(await spoken(page)).toContain(said('cove.hungry-fish.again'));
    // The ring that points at the answer waits for the third wrong try (WRONGS_BEFORE_SHOW).
    await expect(game).not.toHaveAttribute('data-guide-ring', /\d/);
    await page.waitForTimeout(400);
    await tapDesign(page, 1180 - tx, ty);
    await expect(game).not.toHaveAttribute('data-guide-ring', /\d/);
    await page.waitForTimeout(400);
    await tapDesign(page, 1180 - tx, ty);
    await expect(game).toHaveAttribute('data-guide-ring', tx + ',' + ty);
    await tapDesign(page, tx, ty);
    await expect(game).toHaveAttribute('data-points', '1');
    await expect(game).toHaveAttribute('data-guide-ring', '');
  });

  test('count and tap: a crab counts once, and Nubbin says each number', async ({ page }) => {
    await enterCove(page);
    const game = page.locator('#game');
    await open(page, TIDE_POOLS['count-tap'], 'count-tap');
    await expect(game).toHaveAttribute('data-count', '0');
    // The "how many?" note asks with an empty box, and counts up with the taps.
    await expect(game).toHaveAttribute('data-count-note', '?');
    const crab = (await game.getAttribute('data-target'))!.split(',').map(Number);
    await page.waitForTimeout(400);
    await tapDesign(page, crab[0], crab[1]);
    await expect(game).toHaveAttribute('data-count', '1');
    await expect(game).toHaveAttribute('data-count-note', '1');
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
    await expect(game).toHaveAttribute('data-count-note', '?');
    await expect(game).toHaveAttribute('data-target', /\d+,\d+/, { timeout: waitFor(20_000) });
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
    // The right number lands in the "how many?" note, and the next round asks again.
    await expect(game).toHaveAttribute('data-count-note', `${start + change}:found`);
    await expect(game).toHaveAttribute('data-count-note', '?', { timeout: waitFor(20_000) });
  });

  for (const [kind, at] of [...Object.entries(TIDE_POOLS), ...Object.entries(HOP_DOCK), ...Object.entries(NUMBER_PIER)]) {
    test(`${kind}: closing early gives no star`, async ({ page }) => {
      await enterCove(page);
      if (kind in HOP_DOCK) await walkToDock(page);
      if (kind in NUMBER_PIER) await walkToPier(page);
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
