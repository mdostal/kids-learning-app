import { expect, test, type Page } from '@playwright/test';
import { expectScene, openActivity, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot, enterPlace } from './helpers';

/** Design-pixel spots in the Letter Garden (src/core/worlds.ts, src/core/layout.ts ACTIVITY_BAR). */
const GARDEN = {
  'find-letter': { x: 190, y: 690 },
  'spin-blocks': { x: 560, y: 520 },
  'letter-wheel': { x: 640, y: 720 },
  'picture-word': { x: 800, y: 540 },
  'missing-letter': { x: 930, y: 700 },
  'holiday-words': { x: 1060, y: 580 },
} as const;
type Kind = keyof typeof GARDEN;
const HARD = { x: 330, y: 178 };
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/** Letter spots on the wheel and the spin blocks (copied from src/scenes/activities/letters/layout.ts, which reads JSON Playwright can't import). */
function wheelAt(letter: string): { x: number; y: number } {
  const i = ALPHABET.indexOf(letter);
  const outer = i < 16;
  const n = outer ? 16 : 10;
  const j = outer ? i : i - 16;
  const r = outer ? 238 : 148;
  const a = -Math.PI / 2 + (j * 2 * Math.PI) / n;
  return { x: 800 + r * Math.cos(a), y: 512 + r * Math.sin(a) };
}
function blockAt(i: number, n: number): { x: number; y: number } {
  const size = Math.min(130, (1000 - (n - 1) * 20) / n);
  return { x: 590 + (i - (n - 1) / 2) * (size + 20), y: 655 };
}
const CLOSE = { x: 1075, y: 178 };

async function enterGarden(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'letters');
  await expectScene(page, 'world:letters');
}

const open = (page: Page, kind: Kind) => openActivity(page, GARDEN[kind], kind);
const attr = async (page: Page, key: string) => (await page.locator('#game').getAttribute(`data-${key}`)) ?? '';

/** Tap the data-target spot once. */
async function tapTarget(page: Page): Promise<void> {
  const [x, y] = (await attr(page, 'target')).split(',').map(Number);
  await tapDesign(page, x, y);
}

test.describe('Letter Garden', () => {
  test('all six activities can be played in Easy; each gives one star and its sticker', async ({ page }) => {
    test.setTimeout(480_000); // six whole games in one test; the shared build box is often heavily loaded
    await enterGarden(page);
    const game = page.locator('#game');
    let stars = 0;
    for (const kind of Object.keys(GARDEN) as Kind[]) {
      await open(page, kind);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await playToEnd(page, kind, 200);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: 8_000 });
    }
    const said = await spoken(page);
    for (const words of ['Letter Garden', 'Letters are growing', 'Spin each block', 'You spelled it'])
      expect(said.some((s) => s.toLowerCase().includes(words.toLowerCase())), words).toBe(true);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(6);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '6');
  });

  test('spin blocks: a block turns and locks on the right letter; a finished word gives the check and a point per letter', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'spin-blocks');
    const word = await attr(page, 'word');
    expect(word.length).toBeGreaterThanOrEqual(3);
    await expect(game).toHaveAttribute('data-ring', /^[2-4]$/); // Easy: a few letters per block
    await expect(game).toHaveAttribute('data-points', '0');
    for (let tap = 0; tap < 40; tap++) {
      if ((await attr(page, 'check')) === 'shown') break;
      const block = await attr(page, 'block');
      await tapTarget(page);
      await page.waitForTimeout(250);
      // Each lock moves the target to the next block and adds a point.
      if ((await attr(page, 'block')) !== block) expect(Number(await attr(page, 'points'))).toBeGreaterThan(0);
    }
    await expect(game).toHaveAttribute('data-check', 'shown');
    await expect(game).toHaveAttribute('data-points', String(word.length));
    // The word is said, spelled letter by letter, and said again.
    await expect.poll(async () => (await spoken(page)).filter((s) => s.toLowerCase().includes(word)).length, { timeout: 8_000 }).toBeGreaterThanOrEqual(2);
    await expect(game).toHaveAttribute('data-hint', 'none');
  });

  test('spin blocks: resting on a wrong letter gets the letter sound, then the letter glows on the sign', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'spin-blocks');
    // Lock blocks until one is at least two turns from its letter, then turn it once and leave it.
    for (let i = 0; i < 40; i++) {
      if (Number(await attr(page, 'steps')) >= 2) break;
      await tapTarget(page);
      await page.waitForTimeout(300);
      if ((await attr(page, 'check')) === 'shown') {
        await expect(game).toHaveAttribute('data-check', 'none', { timeout: 15_000 });
        await page.waitForTimeout(400);
      }
    }
    expect(Number(await attr(page, 'steps'))).toBeGreaterThanOrEqual(2);
    const before = await attr(page, 'points');
    await tapTarget(page);
    await expect(game).toHaveAttribute('data-hint', 'say', { timeout: 5_000 });
    await expect(game).toHaveAttribute('data-points', before);
    await expect(game).toHaveAttribute('data-hint', 'show', { timeout: 8_000 });
    expect((await spoken(page)).some((s) => /sign/i.test(s))).toBe(true);
  });

  test('Hard spin blocks carry the whole alphabet; Easy carry a few letters', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'spin-blocks');
    await expect(game).toHaveAttribute('data-ring', /^[2-4]$/);
    await tapDesign(page, HARD.x, HARD.y);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await expect(game).toHaveAttribute('data-activity', 'spin-blocks:play');
    await expect(game).toHaveAttribute('data-ring', '26');
  });

  test('letter wheel (Hard spelling): no letters shown; a wrong letter gives a hint and fills nothing; the right ones finish the word', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'letter-wheel');
    const word = await attr(page, 'word');
    const target = await attr(page, 'target');
    const right = [...ALPHABET].find((l) => {
      const at = wheelAt(l);
      return `${Math.round(at.x)},${Math.round(at.y)}` === target;
    })!;
    expect(right).toBe(word[0]);
    const wrong = right === 'z' ? 'y' : 'z';
    await tapDesign(page, wheelAt(wrong).x, wheelAt(wrong).y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-points', '0');
    await expect(game).toHaveAttribute('data-target', target); // still the first letter
    await page.waitForTimeout(400);
    for (let i = 0; i < word.length; i++) {
      await tapTarget(page);
      await page.waitForTimeout(400);
    }
    await expect(game).toHaveAttribute('data-check', 'shown');
    await expect(game).toHaveAttribute('data-points', String(word.length));
  });

  test('a block tap in Easy turns forward only; the child can close early without a star', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'spin-blocks');
    const n = (await attr(page, 'word')).length;
    // In Easy the target is always the lower half (forward), never the top.
    expect(await attr(page, 'target')).toBe(`${Math.round(blockAt(0, n).x)},${Math.round(blockAt(0, n).y + 30)}`);
    await tapDesign(page, CLOSE.x, CLOSE.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expectScene(page, 'world:letters');
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-stars', '0');
  });
});
