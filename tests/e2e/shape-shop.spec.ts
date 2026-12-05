import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, welcomed } from './helpers';

/*
 * The Shape Shop (story K13, plan 5.3): shapes, patterns, coins and measuring.
 * Six activities in Counting Cove's fourth zone, and heavier or lighter on Hop
 * Dock. Each plays to its star at the lowest level by tapping what the game
 * marks in data-target, and closing early gives no star.
 */

/** Activity spots (src/core/worlds.ts, numbers world). */
const SHAPE_SHOP = {
  'shape-hunt': { x: 260, y: 560 },
  'shape-sort': { x: 870, y: 560 },
  patterns: { x: 560, y: 620 },
  coins: { x: 330, y: 730 },
  'shop-change': { x: 650, y: 750 },
  measure: { x: 940, y: 710 },
} as const;
const BALANCE = { x: 640, y: 740 };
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

async function walkTo(page: Page, zone: string): Promise<void> {
  const game = page.locator('#game');
  const from = await game.getAttribute('data-scene');
  // Tap the next sign until the walk starts; only while still in the zone we started in.
  await expect(async () => {
    if ((await game.getAttribute('data-scene')) === from) await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
    await expect(game).toHaveAttribute('data-scene', `world:numbers:${zone}`, { timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
  await welcomed(page);
}

async function walkToShop(page: Page): Promise<void> {
  await walkTo(page, 'hop-dock');
  await walkTo(page, 'number-pier');
  await walkTo(page, 'shape-shop');
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  // Tap the star until the panel opens (taps wait while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
}

test.describe('Shape Shop', () => {
  test('all six Shape Shop activities play to their star in Easy; each gives a sticker', async ({ page }) => {
    test.setTimeout(waitFor(540_000)); // six whole games in one test on a shared, often loaded build box
    await enterCove(page);
    const game = page.locator('#game');
    await walkToShop(page);
    let stars = 0;
    for (const [kind, at] of Object.entries(SHAPE_SHOP)) {
      await open(page, at, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await playToEnd(page, kind, 240);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: waitFor(8_000) });
    }
    const heard = await spoken(page);
    for (const id of ['cove.zone.shape-shop', 'cove.shape-hunt.done', 'cove.shape-sort.done', 'cove.patterns.done', 'cove.coins.done', 'cove.shop-change.done', 'cove.measure.done'])
      expect(heard, id).toContain(said(id));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(6);
    await tapDesign(page, SPOTS.book.x, SPOTS.book.y);
    await expect(game).toHaveAttribute('data-stickers', '6');
  });

  test('measuring: a card under the name shows longer or shorter, and the guide says the question again', async ({ page }) => {
    test.setTimeout(waitFor(120_000));
    await enterCove(page);
    await walkToShop(page);
    const game = page.locator('#game');
    await open(page, SHAPE_SHOP.measure, 'measure');
    // The two ribbons look the same whichever is wanted, so a picture card says which.
    await expect(game).toHaveAttribute('data-ask-card', /^(longer|shorter)$/, { timeout: waitFor(10_000) });
    const question = said(`cove.measure.ask.${await game.getAttribute('data-ask-card')}`);
    const asks = async () => (await spoken(page)).filter((t) => t === question).length;
    await expect.poll(asks, { timeout: waitFor(15_000) }).toBe(1);
    await tapDesign(page, ACTIVITY_BAR.guide.x, ACTIVITY_BAR.guide.y);
    await expect.poll(asks, { timeout: waitFor(8_000) }).toBe(2);
  });

  test('heavier or lighter on Hop Dock plays to its star in Easy', async ({ page }) => {
    test.setTimeout(waitFor(240_000));
    await enterCove(page);
    const game = page.locator('#game');
    await walkTo(page, 'hop-dock');
    await open(page, BALANCE, 'balance');
    // Easy asks heavier or lighter with two things, and the card shows which pan is wanted.
    await expect(game).toHaveAttribute('data-ask-card', /^(heavier|lighter)$/);
    await playToEnd(page, 'balance', 120);
    await expect(game).toHaveAttribute('data-ask-card', 'none');
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
    expect(await spoken(page)).toContain(said('cove.balance.done'));
  });

  test('play coins: each coin adds up on the counter, and paying the price exactly is a point', async ({ page }) => {
    test.setTimeout(waitFor(120_000));
    await enterCove(page);
    await walkToShop(page);
    const game = page.locator('#game');
    await open(page, SHAPE_SHOP.coins, 'coins');
    await expect(game).toHaveAttribute('data-target', /\d+,\d+/, { timeout: waitFor(20_000) });
    const price = Number(await game.getAttribute('data-price'));
    const [tx, ty] = (await game.getAttribute('data-target'))!.split(',').map(Number);
    await page.waitForTimeout(400);
    // Easy has one coin kind (1): each tap pays one more.
    let k = 1;
    if (price >= 3) {
      // Two taps back to back pay two: the second lands on the tray coin, not on the first coin
      // still flying to the counter (which would take it back).
      await tapDesign(page, tx, ty);
      await tapDesign(page, tx, ty);
      await expect(game).toHaveAttribute('data-paid', '2');
      k = 3;
    }
    for (; k < price; k++) {
      await tapDesign(page, tx, ty);
      await expect(game).toHaveAttribute('data-paid', String(k));
    }
    await expect(game).toHaveAttribute('data-points', '0');
    await tapDesign(page, tx, ty);
    await expect(game).toHaveAttribute('data-points', '1', { timeout: waitFor(10_000) });
  });

  for (const [kind, at] of [...Object.entries(SHAPE_SHOP), ['balance', BALANCE] as const]) {
    test(`${kind}: closing early gives no star`, async ({ page }) => {
      test.setTimeout(waitFor(120_000));
      await enterCove(page);
      if (kind === 'balance') await walkTo(page, 'hop-dock');
      else await walkToShop(page);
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
