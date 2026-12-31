import { expect, test, waitFor, type Page } from './test';
import { DESIGN, expectScene, tapDesign } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';
import { paintedPlace } from '../../src/core/lantern/places';
import { cardAt, SHOP_LAYOUT, TWO_TAP_MS } from '../../src/core/economy/shop';
import { itemsIn } from '../../src/core/economy/catalog';

/*
 * The Cozy Shop (PANT-2642, plan docs/plan/hearts-stars-shop-tandem-sled.md section 7 item 6):
 * opened from the Dress-up House atelier, bought in two taps (card, then jar), worn at once,
 * given back only in the same visit, and nothing changes when the jar is short.
 */

test.use({ pinLook: null });

const KEY = 'kla.progress';
const BERRY = 'scarf-berry';
const BERRY_COLOR = '0xc0446a';
const SKY = 'scarf-sky'; // two hearts

interface ShopMark {
  slot: string;
  picked: string | null;
  jarHearts: number;
  jarStars: number;
}

interface SavedChild {
  wallet?: { hearts: number; owned: string[] };
  outfits?: Record<string, { scarf: boolean; color?: { scarf?: string } }>;
}

const child = async (page: Page): Promise<SavedChild> =>
  page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? 'null') as { children: SavedChild[] }).children[0]!, KEY);

const shop = async (page: Page): Promise<ShopMark | 'closed' | null> => {
  const raw = await page.locator('#game').getAttribute('data-shop');
  if (!raw) return null;
  return raw === 'closed' ? 'closed' : (JSON.parse(raw) as ShopMark);
};

const cardOf = (id: string): { x: number; y: number } => {
  const item = itemsIn('scarf').findIndex((it) => it.id === id);
  if (item < 0) throw new Error(`${id} is not a scarf`);
  return cardAt(item);
};

const scarfTab = SHOP_LAYOUT.tabs.find((t) => t.slot === 'scarf')!;

/**
 * Taps given in design pixels, sent as mouse presses inside one browser task. The game reads
 * them on the same frame, so the time between them is 0 on the game clock however busy the
 * machine is (two touchscreen taps in a row can be more than 400 ms apart under load).
 */
async function tapsAtOnce(page: Page, pts: { x: number; y: number }[]): Promise<void> {
  await page.evaluate(
    ({ pts, design }) => {
      const canvas = document.querySelector('#game canvas') as HTMLCanvasElement;
      const box = canvas.getBoundingClientRect();
      for (const p of pts) {
        const at = { clientX: box.left + (p.x / design.width) * box.width, clientY: box.top + (p.y / design.height) * box.height, bubbles: true, cancelable: true, button: 0 };
        canvas.dispatchEvent(new MouseEvent('mousedown', { ...at, buttons: 1 }));
        window.dispatchEvent(new MouseEvent('mouseup', { ...at, buttons: 0 }));
      }
    },
    { pts, design: DESIGN },
  );
}

/** A fresh device with `hearts` in the jar, saved in the Dress-up House, then into the house. */
async function intoHouse(page: Page, hearts: number): Promise<void> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.evaluate(
    ({ k, hearts }) => {
      const saved = JSON.parse(localStorage.getItem(k) ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'house';
      saved.children[0].wallet = { hearts, bonusStars: 0, starsSpent: 0, owned: [] };
      localStorage.setItem(k, JSON.stringify(saved));
    },
    { k: KEY, hearts },
  );
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  await expect(page.locator('#game')).toHaveAttribute('data-place', 'dress-up-house');
}

/** Tap the atelier (the guide walks to it first) and wait for the shop, on the scarf shelf. */
async function openShop(page: Page): Promise<void> {
  const at = paintedPlace('house', 'main')!.props!.atelier!;
  await page.waitForTimeout(600);
  await expect(async () => {
    const now = await shop(page);
    if (now === null || now === 'closed') await tapDesign(page, at.x, at.y);
    await expect.poll(async () => typeof (await shop(page)) === 'object' && (await shop(page)) !== null, { timeout: 8_000 }).toBe(true);
  }).toPass({ timeout: waitFor(45_000) });
  const now = (await shop(page)) as ShopMark;
  if (now.slot !== 'scarf') await tapDesign(page, scarfTab.x, scarfTab.y);
  await expect.poll(async () => ((await shop(page)) as ShopMark).slot, { timeout: waitFor(5_000) }).toBe('scarf');
}

async function pick(page: Page, id: string): Promise<void> {
  const at = cardOf(id);
  await tapDesign(page, at.x, at.y);
  await expect.poll(async () => ((await shop(page)) as ShopMark).picked, { timeout: waitFor(5_000) }).toBe(id);
  await page.waitForTimeout(TWO_TAP_MS + 150);
}

async function payJar(page: Page): Promise<void> {
  await tapDesign(page, SHOP_LAYOUT.jar.x, SHOP_LAYOUT.jar.y);
}

async function closeShop(page: Page): Promise<void> {
  await tapDesign(page, SHOP_LAYOUT.close.x, SHOP_LAYOUT.close.y);
  await expect(page.locator('#game')).toHaveAttribute('data-shop', 'closed', { timeout: waitFor(5_000) });
}

test.describe('Cozy Shop (PANT-2642)', () => {
  test.setTimeout(waitFor(180_000));

  test('buys the berry scarf in two taps and the walker wears it at once', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await intoHouse(page, 3);
    await openShop(page);
    expect(await shop(page)).toMatchObject({ jarHearts: 3, picked: null });

    await pick(page, BERRY);
    // The first tap only picks: nothing is paid yet.
    expect((await child(page)).wallet?.owned).toEqual([]);
    await payJar(page);
    await expect.poll(async () => (await child(page)).wallet?.owned, { timeout: waitFor(5_000) }).toEqual([BERRY]);
    expect((await child(page)).wallet?.hearts).toBe(2);
    const outfits = Object.values((await child(page)).outfits ?? {});
    expect(outfits.some((w) => w.scarf && w.color?.scarf === BERRY_COLOR)).toBe(true);
    await expect.poll(async () => ((await shop(page)) as ShopMark).jarHearts, { timeout: waitFor(8_000) }).toBe(2);

    await closeShop(page);
    await expect(page.locator('#game')).toHaveAttribute('data-outfit', /scarf/, { timeout: waitFor(5_000) });
    await expect(page.locator('#game')).toHaveAttribute('data-hearts', '2');
    expect(errors).toEqual([]);
  });

  test('a jar tap within 400 ms of the pick is ignored; a later one pays', async ({ page }) => {
    await intoHouse(page, 3);
    await openShop(page);
    const card = cardOf(BERRY);
    await tapsAtOnce(page, [card, SHOP_LAYOUT.jar]);
    await expect.poll(async () => ((await shop(page)) as ShopMark).picked, { timeout: waitFor(5_000) }).toBe(BERRY);
    await page.waitForTimeout(TWO_TAP_MS + 300);
    expect((await child(page)).wallet).toMatchObject({ hearts: 3, owned: [] });

    // The same kind of tap, now well after the pick, pays: the guard is a time, not a lock.
    await tapsAtOnce(page, [SHOP_LAYOUT.jar]);
    await expect.poll(async () => (await child(page)).wallet?.owned, { timeout: waitFor(5_000) }).toEqual([BERRY]);
  });

  test('give back works in the same visit only: after reopening there is no back arrow', async ({ page }) => {
    await intoHouse(page, 3);
    await openShop(page);
    await pick(page, BERRY);
    await payJar(page);
    await expect.poll(async () => (await child(page)).wallet?.owned, { timeout: waitFor(5_000) }).toEqual([BERRY]);
    await expect.poll(async () => ((await shop(page)) as ShopMark).jarHearts, { timeout: waitFor(8_000) }).toBe(2);

    // Same visit: the back arrow refunds the whole price and takes the scarf off again.
    await tapDesign(page, SHOP_LAYOUT.back.x, SHOP_LAYOUT.back.y);
    await expect.poll(async () => (await child(page)).wallet, { timeout: waitFor(5_000) }).toMatchObject({ hearts: 3, owned: [] });
    const outfits = Object.values((await child(page)).outfits ?? {});
    expect(outfits.some((w) => w.color?.scarf === BERRY_COLOR)).toBe(false);

    // Buy again, close, reopen: picking the owned scarf shows no back arrow, so tapping there does nothing.
    await pick(page, BERRY);
    await payJar(page);
    await expect.poll(async () => (await child(page)).wallet?.owned, { timeout: waitFor(5_000) }).toEqual([BERRY]);
    await expect.poll(async () => ((await shop(page)) as ShopMark).jarHearts, { timeout: waitFor(8_000) }).toBe(2);
    await closeShop(page);
    await openShop(page);
    await pick(page, BERRY);
    await tapDesign(page, SHOP_LAYOUT.back.x, SHOP_LAYOUT.back.y);
    await page.waitForTimeout(800);
    expect((await child(page)).wallet).toMatchObject({ hearts: 2, owned: [BERRY] });
  });

  test('short: tapping the jar changes nothing and the saved wallet stays the same', async ({ page }) => {
    await intoHouse(page, 1);
    await openShop(page);
    const before = await child(page);
    await pick(page, SKY);
    await payJar(page);
    await page.waitForTimeout(1_000);
    await payJar(page);
    await page.waitForTimeout(1_000);
    const after = await child(page);
    expect(after.wallet).toEqual(before.wallet);
    expect(after.outfits).toEqual(before.outfits);
    expect(await shop(page)).toMatchObject({ picked: SKY, jarHearts: 1 });
  });
});

test('the loom opens free play after two goals and wears the print', async ({ page }) => {
  await intoHouse(page, 0);
  await page.setViewportSize({width: 1024, height: 768});
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).tap();
  await tap('Silk Road dye loom');
  await tap('Help');
  await expect(page.locator('.loom i')).toBeVisible();
  await tap('indigo blue');
  await tap('saffron yellow');
  await tap('fuzzy wool');
  await expect(page.getByRole('button', {name:'Guided orders'})).toBeVisible();
  for (const b of await page.locator('.loom button:visible').all()) {
    const box = (await b.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(88);
    expect(box.y + box.height).toBeLessThanOrEqual(768);
    expect(box.x + box.width).toBeLessThanOrEqual(1024);
  }
  await tap('Guided orders');
  for (const vat of '001001') await tap(vat === '0' ? 'indigo blue' : 'saffron yellow');
  await tap('Send order');
  await tap('Free play');
  await tap('tie dye');
  await tap('berry red');
  await tap('indigo blue');
  await tap('Wear fabric');
  await expect(page.locator('.loom')).toBeHidden();
  expect(Object.values((await child(page)).outfits ?? {})).toContainEqual(expect.objectContaining({ fabric: '415', hat: true }));
});
