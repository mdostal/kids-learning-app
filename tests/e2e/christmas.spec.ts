import { expect, test, type Page, waitFor } from './test';
import { expectScene, recordSpeech, spoken, SPOTS, tapDesign, tapSpot, enterPlace, openSign } from './helpers';

/** Design-pixel spots in the Christmas world (src/core/worlds.ts, src/core/layout.ts ACTIVITY_BAR). */
const XMAS = {
  tree: { x: 220, y: 690 },
  count: { x: 540, y: 660 },
  presents: { x: 720, y: 540 },
  maze: { x: 900, y: 650 },
  coloring: { x: 1040, y: 560 },
  easy: { x: 230, y: 178 },
  hard: { x: 330, y: 178 },
  close: { x: 1075, y: 178 },
} as const;

const KINDS = { tree: 'decorate', count: 'count', presents: 'presents', maze: 'maze', coloring: 'coloring' } as const;

async function enterChristmas(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'christmas');
  await expectScene(page, 'world:christmas');
}

async function open(page: Page, spot: keyof typeof KINDS): Promise<void> {
  await openSign(page, XMAS[spot], KINDS[spot]);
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
    await page.waitForTimeout(350);
  }
  // The panel closes by itself after the done line and the world gives the star.
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(15_000) });
}

test.describe('Christmas world', () => {
  test('counting: a note above the tree asks "how many?", and the right card fills its box', async ({ page }) => {
    await enterChristmas(page);
    const game = page.locator('#game');
    await open(page, 'count');
    await expect(game).toHaveAttribute('data-count-note', '?');
    // The cards on screen ("number:x,y"); the right one sits where the target is.
    const cards = ((await game.getAttribute('data-count-cards')) ?? '').split(' ').map((c) => {
      const [k, at] = c.split(':');
      const [x, y] = at!.split(',').map(Number);
      return { k: Number(k), x: x!, y: y! };
    });
    const [tx, ty] = (await game.getAttribute('data-target'))!.split(',').map(Number);
    const right = cards.find((c) => c.x === tx && c.y === ty)!;
    const wrong = cards.find((c) => c.k !== right.k)!;
    expect(right).toBeDefined();

    // Wrong taps bring "let's count together": the box counts 1, 2, 3... up to the answer, then asks again.
    const seen = new Set<string>();
    for (let tap = 0; tap < 3 && !seen.has(String(right.k)); tap++) {
      await tapDesign(page, wrong.x, wrong.y);
      for (let i = 0; i < 60 && !seen.has(String(right.k)); i++) {
        seen.add((await game.getAttribute('data-count-note')) ?? '');
        await page.waitForTimeout(250);
      }
    }
    for (let n = 1; n <= right.k; n++) expect([...seen]).toContain(String(n));
    await expect(game).toHaveAttribute('data-count-note', '?', { timeout: waitFor(10_000) });

    // The right card puts its own number in the box.
    await tapDesign(page, right.x, right.y);
    await expect(game).toHaveAttribute('data-count-note', `${right.k}:found`);
    // The next tree asks again.
    await expect(game).toHaveAttribute('data-count-note', '?', { timeout: waitFor(5_000) });
  });

  test('all five activities can be played in Easy; each gives one star and its sticker', async ({ page }) => {
    test.setTimeout(waitFor(150_000));
    await enterChristmas(page);
    const game = page.locator('#game');
    let stars = 0;
    for (const spot of Object.keys(KINDS) as (keyof typeof KINDS)[]) {
      await open(page, spot);
      await expect(game).toHaveAttribute('data-mode', 'easy');
      await playToEnd(page, KINDS[spot]);
      stars++;
      await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: waitFor(8_000) });
    }
    const said = await spoken(page);
    // Spoken instructions for each activity, and the star line ("every star" waits for the finds in the next zone, tests/e2e/finds.spec.ts).
    for (const words of ['decorate the tree', 'How many ornaments', 'same paper', 'Help the sled', 'Coloring time', 'A new Christmas sticker'])
      expect(said.some((s) => s.includes(words)), words).toBe(true);
    expect(said.some((s) => s.includes('every Christmas star'))).toBe(false);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(5);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '5');
  });

  test('a wrong answer gets a spoken hint, and on the third wrong try the answer glows; no star is lost', async ({ page }) => {
    await enterChristmas(page);
    const game = page.locator('#game');
    await open(page, 'tree');
    const target = (await game.getAttribute('data-target'))!;
    // The tray in Easy holds three ornaments; tap one that isn't the wanted color.
    const wrong = [720, 860, 1000].find((x) => !target.startsWith(`${x},`))!;
    await tapDesign(page, wrong, 420);
    await expect(game).toHaveAttribute('data-hint', 'say');
    expect((await spoken(page)).some((s) => s.startsWith('Hmm, look again'))).toBe(true);
    // The second wrong try is still only told; the answer is shown on the third (WRONGS_BEFORE_SHOW).
    await page.waitForTimeout(400);
    await tapDesign(page, wrong, 420);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await page.waitForTimeout(400);
    await tapDesign(page, wrong, 420);
    await expect(game).toHaveAttribute('data-hint', 'show');
    await expect(game).toHaveAttribute('data-activity', 'decorate:play');
    // The right one clears the hint.
    const [x, y] = target.split(',').map(Number);
    await tapDesign(page, x, y);
    await expect(game).toHaveAttribute('data-hint', 'none');
    await expect(game).toHaveAttribute('data-stars', '0');
  });

  test('the child can switch to Hard at the activity, and close it early without a star', async ({ page }) => {
    await enterChristmas(page);
    const game = page.locator('#game');
    await open(page, 'maze');
    await tapDesign(page, XMAS.hard.x, XMAS.hard.y);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await expect(game).toHaveAttribute('data-activity', 'maze:play');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].mode).toBe('hard');

    // Tapping a fir tree (not next to the sled) is a gentle hint, never a failure.
    await tapDesign(page, 590, 515);
    await expect(game).toHaveAttribute('data-hint', 'say');

    await tapDesign(page, XMAS.close.x, XMAS.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expectScene(page, 'world:christmas');
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-stars', '0');
    // The world plays on: the next activity opens in the mode that was picked.
    await open(page, 'count');
    await expect(game).toHaveAttribute('data-mode', 'hard');
  });
});
