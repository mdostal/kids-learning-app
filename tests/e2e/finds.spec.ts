import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { CollectGame } from '../../src/core/activities/finds/collect';
import { dailyRng } from '../../src/core/activities/finds/daily';
import { geltHunt } from '../../src/core/activities/finds/holiday';
import { ACTIVITY_BAR, GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { expectScene, recordSpeech, SPOTS, spoken, tapDesign, tapSpot, enterPlace, openSign, toMyStickers } from './helpers';
import { BOOK } from '../../src/core/layout';

/*
 * The holiday finds (story K1): each world's second zone and its two
 * walk-and-collect activities (src/core/worlds.ts, src/scenes/activities/FindsViews.ts).
 */

/** A spoken line by its full id ("hanukkah.gelt-hunt.hint"); the files key lines without the world prefix. */
const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

type Pt = { x: number; y: number };
/** The arrow signs at the bottom corners of a zone (src/core/layout.ts ZONE_SIGN). */
const SIGN = { next: { x: 1110, y: 795 }, back: { x: 70, y: 795 } } as const;
/**
 * Both zone-2 spots sit at the same places in every world; `first` is the first zone's activities and
 * `decorate` the decorating activities of story K2 (src/core/worlds.ts).
 */
const FIRST: Pt = { x: 470, y: 640 };
const SECOND: Pt = { x: 820, y: 620 };

const WORLDS = {
  christmas: { zone: 'gingerbread-lane', first: ['tree', 'count', 'presents', 'maze', 'coloring'], decorate: ['trim-the-tree', 'gingerbread-house', 'snow-friend', 'sticker-scene'], spots: { 'ornament-hunt': FIRST, 'wreath-walk': SECOND } },
  hanukkah: { zone: 'window-street', first: ['menorah', 'dreidel', 'latkes', 'coloring'], decorate: ['window'], spots: { 'gelt-hunt': FIRST, 'dreidel-letters': SECOND } },
  kwanzaa: { zone: 'harvest-yard', first: ['kinara', 'harvest', 'pattern', 'coloring'], decorate: ['table'], spots: { 'harvest-walk': FIRST, 'corn-for-each': SECOND } },
} as const;
type WorldId = keyof typeof WORLDS;

/** From the hub, through the world's door and along the path to its second zone. */
async function enterZone(page: Page, world: WorldId): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, world);
  await expectScene(page, `world:${world}`);
  await tapDesign(page, SIGN.next.x, SIGN.next.y);
  await expectScene(page, `world:${world}:${WORLDS[world].zone}`);
}

async function open(page: Page, at: Pt, kind: string): Promise<void> {
  await openSign(page, at, kind);
}

/** Play an open activity to the end by tapping what the game marks in data-target (an item, or the basket for a held one). */
async function playToEnd(page: Page, kind: string): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < 90; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) break;
    const target = await game.getAttribute('data-target');
    if (target) {
      const [x, y] = target.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(450);
  }
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(15_000) });
}

test.describe('Holiday finds', () => {
  for (const world of Object.keys(WORLDS) as WorldId[]) {
    test(`${world}: both finds play to their star in Easy, and the last star is "every star"`, async ({ page }) => {
      test.setTimeout(waitFor(150_000));
      // Every other activity is already done, so the finds give the world's last two stars.
      const firstZone = [...WORLDS[world].first, ...WORLDS[world].decorate].map((id) => `${world}/${id}`);
      await page.addInitScript((done) => {
        if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 1, mode: 'easy', done }));
      }, firstZone);
      await enterZone(page, world);
      const game = page.locator('#game');
      let stars = firstZone.length;
      await expect(game).toHaveAttribute('data-stars', String(stars));
      for (const [kind, at] of Object.entries(WORLDS[world].spots)) {
        await open(page, at, kind);
        await expect(game).toHaveAttribute('data-mode', 'easy');
        await playToEnd(page, kind);
        stars++;
        await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: waitFor(8_000) });
        // Back in the zone it was opened from.
        await expectScene(page, `world:${world}:${WORLDS[world].zone}`);
      }
      const heard = await spoken(page);
      for (const kind of Object.keys(WORLDS[world].spots)) {
        expect(heard, `${kind} intro`).toContain(said(`${world}.${kind}.intro`));
        expect(heard, `${kind} done`).toContain(said(`${world}.${kind}.done`));
      }
      expect(heard, 'star line after the first find').toContain(said(`${world}.star`));
      await expect.poll(async () => spoken(page), { timeout: waitFor(8_000) }).toContain(said(`${world}.all`));
    });
  }

  test('a tap on the star as it appears does not skip the done line', async ({ page }) => {
    test.setTimeout(waitFor(90_000));
    // A tap meant for the last item can land on the star the moment it shows (PANT-2401).
    await enterZone(page, 'kwanzaa');
    const game = page.locator('#game');
    await open(page, FIRST, 'harvest-walk');
    for (let i = 0; i < 90; i++) {
      if ((await game.getAttribute('data-activity')) !== 'harvest-walk:play') break;
      const target = await game.getAttribute('data-target');
      if (target) {
        const [x, y] = target.split(',').map(Number);
        await tapDesign(page, x, y);
      }
      await page.waitForTimeout(450);
    }
    await expect(game).toHaveAttribute('data-activity', 'harvest-walk:done');
    await tapDesign(page, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 40);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(15_000) });
    expect(await spoken(page)).toContain(said('kwanzaa.harvest-walk.done'));
  });

  test('the zone signs walk to the next zone and back', async ({ page }) => {
    await enterZone(page, 'christmas');
    await expect.poll(async () => spoken(page), { timeout: waitFor(5_000) }).toContain(said('christmas.zone.gingerbread-lane'));
    await tapDesign(page, SIGN.back.x, SIGN.back.y);
    await expectScene(page, 'world:christmas');
  });

  test('the same day lays the field out the same way, and a dreidel is not gelt', async ({ page }) => {
    await enterZone(page, 'hanukkah');
    const game = page.locator('#game');
    await open(page, FIRST, 'gelt-hunt');
    // Today's layout, worked out the way the game does it: the coins come first, then the dreidel.
    const today = new CollectGame('easy', geltHunt(0), dailyRng('hanukkah/gelt-hunt'));
    const dreidel = today.finds.find((f) => f.kind === 'dreidel')!;
    const coin = today.next();
    expect(coin && 'find' in coin).toBe(true);
    await expect(game).toHaveAttribute('data-target', new RegExp(`^${'find' in coin! ? `${coin.find.at.x},${coin.find.at.y}` : ''}`));
    await tapDesign(page, dreidel.at.x, dreidel.at.y);
    await expect(game).toHaveAttribute('data-hint', 'say', { timeout: waitFor(5_000) });
    expect(await spoken(page)).toContain(said('hanukkah.gelt-hunt.hint'));
    await page.waitForTimeout(600);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-stars', '0');
  });

  test('Hard: the harvest is sorted into three baskets, and the corn family hides after a look', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    await enterZone(page, 'kwanzaa');
    const game = page.locator('#game');
    for (const kind of ['harvest-walk', 'corn-for-each'] as const) {
      await open(page, WORLDS.kwanzaa.spots[kind], kind);
      await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
      await expect(game).toHaveAttribute('data-mode', 'hard');
      await expect(game).toHaveAttribute('data-activity', `${kind}:play`);
      // The how-to line comes second in the intro; wait for it before playing (a tap stops the speech).
      const howTo = kind === 'corn-for-each' ? 'kwanzaa.corn-for-each.remember' : 'kwanzaa.harvest-walk.sort';
      await expect.poll(async () => (await spoken(page)).includes(said(howTo)), { timeout: waitFor(10_000) }).toBe(true);
      await playToEnd(page, kind);
    }
    await expect(game).toHaveAttribute('data-stars', '2', { timeout: waitFor(8_000) });
  });

  test('Hard: ornaments by number and pinecones in pairs', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    const game = page.locator('#game');
    await enterZone(page, 'christmas');
    for (const kind of ['ornament-hunt', 'wreath-walk'] as const) {
      await open(page, WORLDS.christmas.spots[kind], kind);
      await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
      await expect(game).toHaveAttribute('data-mode', 'hard');
      // The pairs ask comes after the intro; a tap stops the speech, so wait for it before playing.
      if (kind === 'wreath-walk') {
        await expect.poll(async () => (await spoken(page)).includes(said('christmas.wreath-walk.ask.pairs')), { timeout: waitFor(10_000) }).toBe(true);
      }
      await playToEnd(page, kind);
    }
    await expect(game).toHaveAttribute('data-stars', '2', { timeout: waitFor(8_000) });
    const heard = await spoken(page);
    expect(heard).toContain(said('christmas.wreath-walk.ask.pairs'));
    expect(heard).toContain(said('numbers.10'));
  });
});

/** The sticker book's page tabs (src/scenes/StickerBookScene.ts: page left 90, top 110). */
/** The book's tabs: the first place's (the stickers side) and the finds basket, last on the strip. */
const BOOK_TAB = { stickers: BOOK.tabAt(0), finds: BOOK.findsTab } as const;
const savedFinds = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('kla.progress') ?? '{}') as { children?: { finds: string[] }[] }).children?.[0]?.finds ?? []);

test.describe('My finds shelf', () => {
  test('a coin picked up in the gelt hunt goes on the shelf, stays after a reload, and a dreidel never does', async ({ page }) => {
    await enterZone(page, 'hanukkah');
    const game = page.locator('#game');
    await open(page, FIRST, 'gelt-hunt');
    // The dreidel is not gelt: tapping it adds nothing.
    const today = new CollectGame('easy', geltHunt(0), dailyRng('hanukkah/gelt-hunt'));
    const dreidel = today.finds.find((f) => f.kind === 'dreidel')!;
    await tapDesign(page, dreidel.at.x, dreidel.at.y);
    await expect(game).toHaveAttribute('data-hint', 'say', { timeout: waitFor(5_000) });
    // One coin, then stop before the star.
    const [x, y] = (await game.getAttribute('data-target'))!.split(',').map(Number);
    await tapDesign(page, x, y);
    await expect.poll(() => savedFinds(page), { timeout: waitFor(10_000) }).toEqual(['gelt']);
    await page.waitForTimeout(600);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');

    await page.reload();
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open');
    // It opens on the play pages (sticker-playscape); "my stickers" leads to the place pages and the basket.
    await expect(game).toHaveAttribute('data-book-page', 'play');
    await toMyStickers(page);
    await tapDesign(page, BOOK_TAB.finds.x, BOOK_TAB.finds.y);
    await expect(game).toHaveAttribute('data-book-page', 'finds');
    await expect(game).toHaveAttribute('data-finds', '1');
    await expect.poll(async () => spoken(page), { timeout: waitFor(5_000) }).toContain(said('guide.finds.open'));
    await tapDesign(page, BOOK_TAB.stickers.x, BOOK_TAB.stickers.y);
    await expect(game).toHaveAttribute('data-book-page', 'stickers');
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');
    expect(await savedFinds(page)).toEqual(['gelt']);
  });

  test('a fresh shelf is empty and says so', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    // Tap the tab only once the book is open. Under load the book has been seen to open and then close
    // again before the tab tap counted (also in everywhere.spec.ts); if so, open it again and retry.
    await expect(async () => {
      if ((await game.getAttribute('data-book')) !== 'open') {
        await tapSpot(page, SPOTS.book);
        await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
      }
      await toMyStickers(page);
      await tapDesign(page, BOOK_TAB.finds.x, BOOK_TAB.finds.y);
      await expect(game).toHaveAttribute('data-book-page', 'finds', { timeout: waitFor(5_000) });
    }).toPass({ timeout: waitFor(60_000) });
    await expect(game).toHaveAttribute('data-finds', '0');
    await expect.poll(async () => spoken(page), { timeout: waitFor(5_000) }).toContain(said('guide.finds.empty'));
  });
});
