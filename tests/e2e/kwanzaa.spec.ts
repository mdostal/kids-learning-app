import { expect, test, type Page, waitFor } from './test';
import { expectScene, recordSpeech, spoken, SPOTS, tapDesign, tapSpot, enterPlace, openSign } from './helpers';

/** Design-pixel spots in the Kwanzaa world (src/core/worlds.ts, src/core/layout.ts ACTIVITY_BAR). */
const KWANZAA = {
  kinara: { x: 240, y: 670 },
  harvest: { x: 520, y: 640 },
  pattern: { x: 780, y: 560 },
  coloring: { x: 1000, y: 650 },
  easy: { x: 230, y: 178 },
  hard: { x: 330, y: 178 },
  close: { x: 1075, y: 178 },
} as const;

const KINDS = { kinara: 'kinara', harvest: 'harvest', pattern: 'pattern', coloring: 'coloring' } as const;

/** How each harvest round's question starts (content/lines/kwanzaa.json harvest.ask.corn / .fruit). */
const HARVEST_ASKS = ['How many ears of corn', 'How many pieces of fruit'];

/** Candle i on the kinara (src/scenes/activities/KinaraView.ts). */
const candle = (i: number) => ({ x: 590 + (i - 3) * 105, y: 475 });
/** The three bead choices (src/scenes/activities/PatternView.ts). */
const BEAD_X = [390, 590, 790];

async function enterKwanzaa(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'kwanzaa');
  await expectScene(page, 'world:kwanzaa');
}

async function open(page: Page, spot: keyof typeof KINDS): Promise<void> {
  await openSign(page, KWANZAA[spot], KINDS[spot]);
}

/** Play an open activity to the end by tapping the right answer the game marks in data-target. */
async function playToEnd(page: Page, kind: string): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < 60; i++) {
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

/**
 * Play the harvest mat to the end, answering each round only once the guide has asked it.
 * A right answer's cheer cuts off the rest of the intro (where round 1 is asked), and later rounds
 * are asked 700 ms after they show (HarvestView), so tapping as soon as data-target moves ended the
 * game before the last question was said. Corn and fruit take turns from a random start, so
 * "ears of corn" went unsaid whenever corn went first (PANT-3329).
 */
async function playHarvest(page: Page): Promise<void> {
  const game = page.locator('#game');
  const asks = async () => (await spoken(page)).filter((s) => HARVEST_ASKS.some((a) => s.startsWith(a))).length;
  for (let round = 0; (await game.getAttribute('data-activity')) === 'harvest:play'; round++) {
    expect(round, 'harvest rounds').toBeLessThan(10);
    // A new round is on the mat (its note shows "?"), and its question has been said.
    await expect(game).toHaveAttribute('data-count-note', '?', { timeout: waitFor(8_000) });
    await expect.poll(asks, { timeout: waitFor(8_000) }).toBeGreaterThan(round);
    await expect(async () => {
      const [x, y] = (await game.getAttribute('data-target'))!.split(',').map(Number);
      await tapDesign(page, x, y);
      await expect(game).toHaveAttribute('data-count-note', /:found$/, { timeout: 1_500 });
    }).toPass({ timeout: waitFor(8_000) });
    // The last right answer ends the game; otherwise wait for the next round to come up.
    await expect(game).not.toHaveAttribute('data-count-note', /:found$/, { timeout: waitFor(8_000) });
  }
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(15_000) });
}

test.describe('Kwanzaa world', () => {
  test('all four activities can be played in Easy; each gives one star and its sticker', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    await enterKwanzaa(page);
    const game = page.locator('#game');
    let stars = 0;
    for (const spot of Object.keys(KINDS) as (keyof typeof KINDS)[]) {
      await open(page, spot);
      // A previous win can promote the next game. Explicitly choose Easy for this run.
      if ((await game.getAttribute('data-mode')) !== 'easy') await tapSpot(page, KWANZAA.easy);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      if (spot === 'harvest') await playHarvest(page);
      else await playToEnd(page, KINDS[spot]);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: waitFor(8_000) });
    }
    const said = await spoken(page);
    for (const words of ['Habari gani', 'light the kinara', 'Day one is Umoja', 'Day seven is Imani', 'ears of corn', 'bead pattern', 'Coloring time', 'A new Kwanzaa sticker'])
      expect(said.some((s) => s.includes(words)), words).toBe(true);
    expect(said.some((s) => s.includes('every Kwanzaa star'))).toBe(false);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(4);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '4');
  });

  test('a candle out of turn gets a spoken hint, and on the third wrong try the black candle glows; no star is lost', async ({ page }) => {
    await enterKwanzaa(page);
    const game = page.locator('#game');
    await open(page, 'kinara');
    await expect(game).toHaveAttribute('data-target', `${candle(3).x},${candle(3).y}`);
    await tapDesign(page, candle(0).x, candle(0).y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    expect((await spoken(page)).some((s) => s.includes('black candle in the middle goes first'))).toBe(true);
    // The second wrong try is still only told; the answer is shown on the third (WRONGS_BEFORE_SHOW).
    await page.waitForTimeout(400);
    await tapDesign(page, candle(6).x, candle(6).y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await page.waitForTimeout(400);
    await tapDesign(page, candle(1).x, candle(1).y);
    await expect(game).toHaveAttribute('data-hint', 'show');
    await expect(game).toHaveAttribute('data-activity', 'kinara:play');
    await tapDesign(page, candle(3).x, candle(3).y);
    await expect(game).toHaveAttribute('data-hint', 'none');
    expect((await spoken(page)).some((s) => s.startsWith('Day one is Umoja'))).toBe(true);
    await expect(game).toHaveAttribute('data-stars', '0');
  });

  test('the child can switch the bead pattern to Hard, and close it early without a star', async ({ page }) => {
    await enterKwanzaa(page);
    const game = page.locator('#game');
    await open(page, 'pattern');
    await tapDesign(page, KWANZAA.hard.x, KWANZAA.hard.y);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await expect(game).toHaveAttribute('data-activity', 'pattern:play');
    const target = (await game.getAttribute('data-target'))!;
    const wrong = BEAD_X.find((x) => !target.startsWith(`${x},`))!;
    await tapDesign(page, wrong, 640);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await tapDesign(page, KWANZAA.close.x, KWANZAA.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expectScene(page, 'world:kwanzaa');
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-stars', '0');
  });
});
