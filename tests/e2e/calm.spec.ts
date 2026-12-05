import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { enterPlace, expectScene, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot } from './helpers';

/*
 * Cloud Meadow (story K17, plan 5.6): five calm activities on Crayon Hill.
 * Each plays to its star at the lowest level by tapping what the game marks
 * in data-target, and closing early gives no star.
 */

/** Activity spots (src/core/worlds.ts, calm world). */
const CRAYON_HILL = {
  'calm-coloring': { x: 190, y: 690 },
  'free-draw': { x: 520, y: 520 },
  'calm-maze': { x: 760, y: 540 },
  'dot-to-dot': { x: 930, y: 700 },
  memory: { x: 1000, y: 540 },
} as const;

/** Free draw's buttons (src/scenes/activities/calm/layout.ts). */
const CLEAR = { x: 620, y: 178 };
const CLEAR_YES = { x: 840, y: 520 };
const PAPER_MIDDLE = { x: 720, y: 512 };

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};

async function enterMeadow(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'calm');
  await expectScene(page, 'world:calm');
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  // Tap the star until the panel opens (taps wait while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
}

/** How many pictures are in My pictures (IndexedDB on this device). */
async function savedPictures(page: Page): Promise<{ activity: string }[]> {
  return page.evaluate(
    () =>
      new Promise<{ activity: string }[]>((resolve) => {
        const req = indexedDB.open('kla-pictures');
        req.onerror = () => resolve([]);
        req.onsuccess = () => {
          const db = req.result;
          const names = [...db.objectStoreNames];
          if (names.length === 0) return resolve([]);
          const all = db.transaction(names[0]).objectStore(names[0]).getAll();
          all.onsuccess = () => resolve(all.result as { activity: string }[]);
          all.onerror = () => resolve([]);
        };
      }),
  );
}

test.describe('Cloud Meadow', () => {
  test('all five activities play to their star in Easy; each gives a sticker', async ({ page }) => {
    test.setTimeout(waitFor(480_000)); // five whole games in one test; the shared build box is often heavily loaded
    await enterMeadow(page);
    const game = page.locator('#game');
    let stars = 0;
    for (const [kind, at] of Object.entries(CRAYON_HILL)) {
      await open(page, at, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await playToEnd(page, kind, 200);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: waitFor(8_000) });
    }
    const heard = await spoken(page);
    for (const id of ['worlds.calm.arrive', 'calm.coloring.done', 'calm.free-draw.done', 'calm.mazes.done', 'calm.dot-to-dot.done', 'calm.memory.done', 'maker.saved', 'numbers.1'])
      expect(heard, id).toContain(said(id));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(5);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '5');
  });

  test('tap to color: tapping the page before a crayon asks for one; a finished page is kept on this device', async ({ page }) => {
    await enterMeadow(page);
    const game = page.locator('#game');
    await open(page, CRAYON_HILL['calm-coloring'], 'calm-coloring');
    await page.waitForTimeout(400);
    await tapDesign(page, 750, 510);
    await expect.poll(async () => spoken(page)).toContain(said('calm.coloring.pick'));
    await expect(game).toHaveAttribute('data-points', '0');
    await playToEnd(page, 'calm-coloring', 200);
    await expect(game).toHaveAttribute('data-picture', 'saved');
    const pictures = await savedPictures(page);
    expect(pictures.map((p) => p.activity)).toContain('calm/coloring');
  });

  test('free draw: clear asks first, and a clean page has nothing to keep', async ({ page }) => {
    await enterMeadow(page);
    const game = page.locator('#game');
    await open(page, CRAYON_HILL['free-draw'], 'free-draw');
    await page.waitForTimeout(400);
    await tapDesign(page, PAPER_MIDDLE.x, PAPER_MIDDLE.y);
    await expect(game).toHaveAttribute('data-marks', '1');
    await tapDesign(page, CLEAR.x, CLEAR.y);
    await expect(game).toHaveAttribute('data-overlay', 'clear');
    await expect(game).toHaveAttribute('data-marks', '1');
    await tapDesign(page, CLEAR_YES.x, CLEAR_YES.y);
    await expect(game).toHaveAttribute('data-marks', '0');
    expect(await spoken(page)).toContain(said('calm.free-draw.cleared'));
  });

  for (const [kind, at] of Object.entries(CRAYON_HILL)) {
    test(`${kind}: closing early gives no star`, async ({ page }) => {
      await enterMeadow(page);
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
