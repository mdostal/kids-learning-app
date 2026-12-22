import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { DESIGN, enterPlace, expectScene, openActivity, playToEnd, recordSpeech, spoken, tapDesign, tapSpot, SPOTS, toMyStickers } from './helpers';
import { BOOK } from '../../src/core/layout';
/** The finds basket, last on the book's tab strip. */
const BOOK_FINDS = BOOK.findsTab;

/*
 * Finds everywhere (story K14): Whisper Woods and Shell Shore with their
 * activities (K14's five finds and K15's seven learning walks), the hub's daily
 * finds and the peek-a-boo critters in every zone (src/core/worlds.ts,
 * src/scenes/activities/WoodsShoreViews.ts, WalksViews.ts, HubScene, WorldScene).
 */

/** A spoken line by its full id ("woods.leaf-sort.intro"); the files key lines without the file prefix. */
const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

type Pt = { x: number; y: number };
/** The arrow sign at a zone's bottom right corner (src/core/layout.ts ZONE_SIGN). */
const SIGN_NEXT: Pt = { x: 1110, y: 795 };

const ACTIVITIES = [
  { world: 'woods', kind: 'leaf-sort', zone: null, at: { x: 560, y: 600 } },
  { world: 'woods', kind: 'firefly-numbers', zone: 'firefly-glen', at: { x: 600, y: 600 } },
  { world: 'shore', kind: 'shell-sort', zone: null, at: { x: 470, y: 640 } },
  { world: 'shore', kind: 'color-hunt', zone: null, at: { x: 820, y: 620 } },
  { world: 'shore', kind: 'tide-pool-count', zone: 'tide-rocks', at: { x: 600, y: 600 } },
  // The learning walks (story K15, src/scenes/activities/WalksViews.ts).
  { world: 'woods', kind: 'letter-leaves', zone: null, at: { x: 272, y: 560 } },
  { world: 'woods', kind: 'first-sound-hunt', zone: null, at: { x: 370, y: 720 } },
  { world: 'woods', kind: 'shape-walk', zone: null, at: { x: 820, y: 560 } },
  { world: 'woods', kind: 'season-sort', zone: null, at: { x: 960, y: 700 } },
  { world: 'woods', kind: 'scavenger-list', zone: 'firefly-glen', at: { x: 330, y: 620 } },
  { world: 'shore', kind: 'rhyme-basket', zone: null, at: { x: 272, y: 540 } },
  { world: 'shore', kind: 'treasure-map', zone: 'tide-rocks', at: { x: 880, y: 650 } },
] as const;
type Spot = (typeof ACTIVITIES)[number];

const saved = (page: Page) =>
  page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('kla.progress') ?? '{}') as { children?: { finds: string[]; done: string[] }[] };
    return o.children?.[0] ?? { finds: [], done: [] };
  });

/** From the hub, through the world's door (and along the path to the activity's zone). */
async function goTo(page: Page, spot: Spot): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, spot.world);
  if (spot.zone) {
    await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
    await expectScene(page, `world:${spot.world}:${spot.zone}`);
  }
}

const sceneOf = (spot: Spot) => (spot.zone ? `world:${spot.world}:${spot.zone}` : `world:${spot.world}`);

test.describe('Whisper Woods and Shell Shore', () => {
  for (const spot of ACTIVITIES) {
    test(`${spot.kind}: plays to its star in Easy, and its finds go on the shelf`, async ({ page }) => {
      test.setTimeout(waitFor(150_000));
      await goTo(page, spot);
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-stars', '0');
      await openActivity(page, spot.at, spot.kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await playToEnd(page, spot.kind, 150);
      await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
      await expectScene(page, sceneOf(spot));
      const heard = await spoken(page);
      expect(heard, 'intro').toContain(said(`${spot.world}.${spot.kind}.intro`));
      expect(heard, 'done').toContain(said(`${spot.world}.${spot.kind}.done`));
      const me = await saved(page);
      expect(me.done).toContain(`${spot.world}/${spot.kind}`);
      expect(me.finds.length, 'something went on the shelf').toBeGreaterThan(0);
    });

    test(`${spot.kind}: closed early, no star`, async ({ page }) => {
      await goTo(page, spot);
      const game = page.locator('#game');
      await openActivity(page, spot.at, spot.kind);
      await page.waitForTimeout(800);
      await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
      await expect(game).toHaveAttribute('data-activity', 'none');
      await page.waitForTimeout(600);
      await expect(game).toHaveAttribute('data-stars', '0');
      expect((await saved(page)).done).not.toContain(`${spot.world}/${spot.kind}`);
    });
  }

  // The learning walks' top level (Hard): it draws and plays to its star with no page error.
  for (const spot of ACTIVITIES.slice(ACTIVITIES.findIndex((a) => a.kind === 'letter-leaves'))) {
    test(`${spot.kind}: plays to its star in Hard (its top level)`, async ({ page }) => {
      test.setTimeout(waitFor(180_000));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await goTo(page, spot);
      const game = page.locator('#game');
      await openActivity(page, spot.at, spot.kind);
      await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
      await expect(game).toHaveAttribute('data-mode', 'hard');
      await expect(game).toHaveAttribute('data-activity', `${spot.kind}:play`);
      await playToEnd(page, spot.kind, 150);
      await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
      expect(errors).toEqual([]);
    });
  }

  test('rhyme basket: a tap on the guide says the whole ask again, not only the word', async ({ page }) => {
    const spot = ACTIVITIES.find((a) => a.kind === 'rhyme-basket')!;
    await goTo(page, spot);
    await openActivity(page, spot.at, spot.kind);
    // "Find things that rhyme with" is said once on the way in. The guide used to repeat only the word after it.
    const finds = async () => (await spoken(page)).filter((t) => t === said('shore.rhyme-basket.find')).length;
    await expect.poll(finds, { timeout: waitFor(15_000) }).toBe(1);
    await tapDesign(page, ACTIVITY_BAR.guide.x, ACTIVITY_BAR.guide.y);
    await expect.poll(finds, { timeout: waitFor(8_000) }).toBe(2);
  });
});

/**
 * Tap something in a wide place given in its own coordinates: when it is off the
 * screen, tap the ground at the screen's edge so Nubbin walks (and the camera follows) first.
 */
async function tapInPlace(page: Page, x: number, y: number): Promise<void> {
  const game = page.locator('#game');
  const settled = async (): Promise<number> => {
    // The camera eases after Nubbin; wait until it stands still.
    let last = NaN;
    for (let k = 0; k < 30; k++) {
      const now = Number((await game.getAttribute('data-scroll')) ?? 0);
      if (now === last) return now;
      last = now;
      await page.waitForTimeout(250);
    }
    return last;
  };
  for (let i = 0; i < 12; i++) {
    const scroll = await settled();
    const sx = x - scroll;
    if (sx > 120 && sx < DESIGN.width - 120) {
      await tapDesign(page, sx, y);
      return;
    }
    // Low on the ground, clear of a find rocking at the front of the grass.
    await tapDesign(page, sx <= 120 ? 160 : DESIGN.width - 160, 805);
    await page.waitForTimeout(2500);
  }
  throw new Error(`could not bring ${x},${y} on screen`);
}

/** The book's turn-the-page arrow on its right edge (src/scenes/StickerBookScene.ts addArrow). */
const BOOK_NEXT: Pt = BOOK.next;

test.describe('Daily finds in the hub', () => {
  test('a find the guide is standing on can still be picked up: the tap passes through the guide', async ({ page }) => {
    test.setTimeout(waitFor(240_000));
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    const [x, y] = (await game.getAttribute('data-daily-at'))!.split(' ')[0].split(',').map(Number);
    // Walk Nubbin onto the find: tap the ground just below it (clear of the find's own touch area).
    // He stops at the front edge of the walk area, right over the find.
    await expect(async () => {
      await tapInPlace(page, x, 805);
      await expect(game).toHaveAttribute('data-guide-rest', new RegExp(`^${x},`), { timeout: waitFor(20_000) });
    }).toPass({ timeout: waitFor(120_000) });
    expect(((await game.getAttribute('data-daily')) ?? '').split(' ')).toHaveLength(3);
    // The find's middle is now behind Nubbin. A tap there used to say hello and leave the find where it was.
    await tapInPlace(page, x, y);
    await expect(game).toHaveAttribute('data-tap-passed', /^1:daily-/, { timeout: waitFor(10_000) });
    await expect.poll(async () => ((await game.getAttribute('data-daily')) ?? '').split(' ').length, { timeout: waitFor(30_000) }).toBe(2);
    // One tap, passed on once, and Nubbin did not also say hello.
    await expect(game).toHaveAttribute('data-tap-passed', /^1:daily-/);
    const hello = Object.entries(JSON.parse(readFileSync('content/lines/guide.json', 'utf8')).lines as Record<string, { text: string }>)
      .filter(([key]) => key.startsWith('hello.'))
      .map(([, l]) => l.text);
    expect((await spoken(page)).filter((t) => hello.includes(t))).toEqual([]);
  });

  test('three things lie about the hub, the same after a reload; finding all three earns the magnifier', async ({ page }) => {
    test.setTimeout(waitFor(300_000));
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    const today = (await game.getAttribute('data-daily'))!;
    expect(today.split(' ')).toHaveLength(3);
    const where = (await game.getAttribute('data-daily-at'))!;
    // Same day, same child: the same three things in the same places.
    await page.reload();
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-daily', today);
    await expect(game).toHaveAttribute('data-daily-at', where);

    const left = async () => ((await game.getAttribute('data-daily')) ?? '').split(' ').filter((s) => s && s !== 'none').length;
    for (let n = 3; n > 0; n--) {
      // A find counts once Nubbin has walked over to it: up to a screen's width at 360 px a second of
      // game clock, which on a loaded box runs about a third of wall-clock speed. A tap can also miss when
      // the camera still drifts between two slow frames (tapInPlace reads it as settled), and that tap only
      // walks Nubbin to the ground. So wait long, and tap the find again (from where things now stand)
      // only if it still hasn't counted. A second tap on a find Nubbin is already walking to changes nothing.
      await expect(async () => {
        if ((await left()) === n - 1) return;
        const [x, y] = (await game.getAttribute('data-daily-at'))!.split(' ')[0].split(',').map(Number);
        await tapInPlace(page, x, y);
        await expect.poll(left, { timeout: waitFor(20_000) }).toBe(n - 1);
      }).toPass({ timeout: waitFor(75_000) });
    }
    await expect(game).toHaveAttribute('data-daily', 'none');
    const me = await saved(page);
    expect(me.finds.filter((f) => f.startsWith('daily-')).sort()).toEqual(today.split(' ').map((i) => `daily-${i}`).sort());
    expect(me.done).toContain('hub/daily-finds');
    await expect.poll(async () => spoken(page), { timeout: waitFor(8_000) }).toContain(said('finds.daily.star'));

    // The finds side of the book: the daily page shows them (the shelves come first).
    // Tap the tab only once the book is open (as finds.spec.ts does). Under load the book has been seen
    // to open and then close again before the tab tap counted; if so, open it again and retry.
    await expect(async () => {
      if ((await game.getAttribute('data-book')) !== 'open') {
        await tapSpot(page, SPOTS.book);
        await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
      }
      await toMyStickers(page);
      await tapDesign(page, BOOK_FINDS.x, BOOK_FINDS.y);
      await expect(game).toHaveAttribute('data-book-page', 'finds', { timeout: waitFor(5_000) });
    }).toPass({ timeout: waitFor(60_000) });
    await expect(game).toHaveAttribute('data-finds', '3');
    await expect(game).toHaveAttribute('data-book-sub', '0');
    for (const sub of ['1', '2']) {
      await tapDesign(page, BOOK_NEXT.x, BOOK_NEXT.y);
      await expect(game).toHaveAttribute('data-book-sub', sub);
    }
  });
});

/** Where the woods' first critter peeks out (data-critter-at, its zone's coordinates). */
async function critterAt(page: Page): Promise<Pt> {
  const [x, y] = (await page.locator('#game').getAttribute('data-critter-at'))!.split(',').map(Number);
  return { x, y };
}

test.describe('Peek-a-boo critters', () => {
  const WOODS = 'critter-woods-main';

  test('a critter peeks out in a zone; tapping it puts it in the parade', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'woods');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-critter', WOODS);
    const at = await critterAt(page);
    await tapDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-critter', 'none', { timeout: waitFor(10_000) });
    expect((await saved(page)).finds).toEqual([WOODS]);
    await expect.poll(async () => spoken(page), { timeout: waitFor(8_000) }).toContain(said('finds.peekaboo.found'));
  });

  test('the last critter still hiding earns the critter-parade sticker', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'woods');
    const game = page.locator('#game');
    // Every other critter found already.
    const others = (await game.getAttribute('data-critters'))!.split(' ').filter((id) => id !== WOODS);
    expect(others.length).toBeGreaterThan(10);
    await page.evaluate((finds) => localStorage.setItem('kla.progress', JSON.stringify({ v: 1, mode: 'easy', done: [], finds })), others);
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'woods');
    await expect(game).toHaveAttribute('data-critter', WOODS);
    const at = await critterAt(page);
    await tapDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-critter', 'none', { timeout: waitFor(10_000) });
    await expect.poll(async () => (await saved(page)).done, { timeout: waitFor(8_000) }).toContain('hub/peekaboo');
    await expect.poll(async () => spoken(page), { timeout: waitFor(8_000) }).toContain(said('finds.peekaboo.star'));
  });
});
