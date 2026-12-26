import { expect, test, waitFor, type Page } from './test';
import { endSpeech, enterPlace, expectScene, openSign, recordSpeech, spoken, SPOTS, tapDesign } from './helpers';
import { ACTIVITY_BAR } from '../../src/core/layout';

/*
 * Listening first (founder, 2026-12-25; src/core/listen.ts). A child found that tapping as fast as she
 * could cut the guide off and lit the answer up before the question had been said. So a game's taps
 * wait while the guide explains it and while the sound to find is said; a wrong tap makes the next
 * tap wait while the hint is said; the answer is shown on the third wrong try, not before; and a
 * slide game says every sound and then the word before its pictures take a tap.
 *
 * Every other spec pins the wait off (tests/e2e/test.ts `pinListen`); this one leaves it on. Speech is
 * held until the test ends it (`recordSpeech(page, { hold: true })`), so "still being said" is exact.
 */
test.use({ pinListen: null });

type Named = { name: string; x: number; y: number };

/** The game's things by name, read from the game itself (only a test browser has it: TEST_GAME_GLOBAL). */
async function things(page: Page, prefix: string): Promise<Named[]> {
  return page.evaluate((p) => {
    const game = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Named[] } } } } }).__klaGame;
    return game.scene
      .getScene('activity')
      .children.list.filter((o) => typeof o.name === 'string' && o.name.startsWith(p))
      .map((o) => ({ name: o.name, x: o.x, y: o.y }));
  }, prefix);
}

/** End what is being said, line after line, until the game takes taps again. */
async function letItFinish(page: Page): Promise<void> {
  const game = page.locator('#game');
  await expect(async () => {
    await endSpeech(page);
    expect(await game.getAttribute('data-listen')).toBe('open');
  }).toPass({ timeout: waitFor(40_000), intervals: [250] });
}

async function start(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
  await recordSpeech(page, { hold: true });
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'letters');
}

const num = async (page: Page, key: string): Promise<number> => Number((await page.locator('#game').getAttribute(`data-${key}`)) ?? 0);

test.describe('listening first', () => {
  test.setTimeout(waitFor(180_000));

  test('taps wait while the guide explains a game, and count once the sound has been said', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await expect(game).toHaveAttribute('data-listen', 'hold');

    // The right flower, tapped while the guide is still talking: nothing is counted, and the tap is answered.
    const [x, y] = ((await game.getAttribute('data-target')) ?? '').split(',').map(Number);
    await tapDesign(page, x!, y!);
    await tapDesign(page, x!, y!);
    await expect(game).toHaveAttribute('data-held-taps', '2');
    await expect(game).toHaveAttribute('data-points', '0');
    await expect(game).toHaveAttribute('data-hint', 'none');
    await expect(game).toHaveAttribute('data-tap-nudge', /^listen:\d+$/);
    // The bar still works while the game waits: the guide says it again.
    const before = (await spoken(page)).length;
    await tapDesign(page, ACTIVITY_BAR.guide.x, ACTIVITY_BAR.guide.y);
    await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(10_000) }).toBeGreaterThan(before);
    await expect(game).toHaveAttribute('data-held-taps', '2');

    await letItFinish(page);
    await tapDesign(page, x!, y!);
    await expect(game).toHaveAttribute('data-points', '1', { timeout: waitFor(10_000) });
    expect(errors).toEqual([]);
  });

  test('a wrong tap makes the next tap wait, and the answer lights up on the third wrong try, not before', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await letItFinish(page);
    const answer = await game.getAttribute('data-letter');
    const wrong = (await things(page, 'flower-')).find((f) => f.name !== `flower-${answer}`)!;
    expect(wrong, 'a flower that is not the answer').toBeTruthy();

    // First wrong try: the hint is said, the answer is not shown, and a second tap right behind it waits.
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const held = await num(page, 'held-taps');
    await tapDesign(page, wrong.x, wrong.y);
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-held-taps', String(held + 2));
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).not.toHaveAttribute('data-guide-ring', /\d/);

    // Second wrong try, once the hint has been said: still only said.
    await letItFinish(page);
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).not.toHaveAttribute('data-guide-ring', /\d/);

    // Third wrong try: now the answer is shown.
    await letItFinish(page);
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-hint', 'show', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-points', '0');
  });

  test('closing a game while the guide is still explaining it is clean', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-listen', 'none');
    expect(errors).toEqual([]);
  });

  test('a slide game says every sound, then the word, before its pictures take a tap', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    const spots = ((await game.getAttribute('data-spots')) ?? '').split(' ');
    const sled = spots.find((s) => s.startsWith('slide-sled@'));
    expect(sled, 'the Reading Cabin has the Slide Sled').toBeTruthy();
    const [sx, sy] = sled!.split('@')[2]!.split(',').map(Number);
    await openSign(page, { x: sx!, y: sy! }, 'slide-sled');
    await letItFinish(page);
    const word = (await game.getAttribute('data-word'))!;

    // Slide the whole track in one go, as fast as a finger can: from the first tile (the target) to past the last.
    const track = (await things(page, 'slide-track'))[0]!;
    const [tx] = ((await game.getAttribute('data-target')) ?? '').split(',').map(Number);
    const end = track.x + (track.x - tx!) + 40;
    const box = (await page.locator('#game canvas').boundingBox())!;
    const at = (x: number, y: number): [number, number] => [box.x + (x / 1180) * box.width, box.y + (y / 820) * box.height];
    const saidBefore = (await spoken(page)).length;
    await page.mouse.move(...at(tx!, track.y));
    await page.mouse.down();
    for (let x = tx!; x <= end; x += 30) await page.mouse.move(...at(x, track.y));
    await page.mouse.up();
    expect(await num(page, 'slid')).toBeGreaterThanOrEqual(3);

    // The pictures wait: the answer's picture is the target now, and a tap on it is not counted yet.
    await expect(game).toHaveAttribute('data-listen', 'hold', { timeout: waitFor(10_000) });
    const [px, py] = ((await game.getAttribute('data-target')) ?? '').split(',').map(Number);
    await tapDesign(page, px!, py!);
    await expect(game).toHaveAttribute('data-points', '0');

    // What is said from here: each sound of the word in turn, then the word itself, last.
    await letItFinish(page);
    const said = (await spoken(page)).slice(saidBefore);
    expect(said.length, `sounds and the word were said after the slide: ${said.join(' | ')}`).toBeGreaterThanOrEqual(3);
    expect(said[said.length - 1]!.toLowerCase()).toContain(word.toLowerCase());

    await tapDesign(page, px!, py!);
    await expect(game).toHaveAttribute('data-points', '1', { timeout: waitFor(10_000) });

    // The next word: how to play was said when the game opened, and is not said again before each word.
    await expect(async () => {
      await endSpeech(page);
      expect(await game.getAttribute('data-word')).not.toBe(word);
    }).toPass({ timeout: waitFor(40_000), intervals: [250] });
    await page.waitForTimeout(waitFor(1500));
    await endSpeech(page);
    const after = (await spoken(page)).slice(saidBefore);
    expect(after.filter((t) => /sled/i.test(t)), `no instruction between the words: ${after.join(' | ')}`).toEqual([]);
  });

  test('the story book: tapping the tiles one by one says each sound in full, with no "slide" said over them', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    const spots = ((await game.getAttribute('data-spots')) ?? '').split(' ');
    const book = spots.find((s) => s.startsWith('read-reveal@'));
    expect(book, 'the Reading Cabin has the Story Book').toBeTruthy();
    const [bx, by] = book!.split('@')[2]!.split(',').map(Number);
    await openSign(page, { x: bx!, y: by! }, 'read-reveal');
    await letItFinish(page);
    const word = (await game.getAttribute('data-word'))!;

    // Tap every tile in turn, fast: each tap is a finger down and up again (a lift part way along).
    const track = (await things(page, 'slide-track'))[0]!;
    const [tx, ty] = ((await game.getAttribute('data-target')) ?? '').split(',').map(Number);
    const tiles = Math.round((2 * (track.x - tx!)) / 150) + 1;
    expect(tiles).toBeGreaterThanOrEqual(2);
    const saidBefore = (await spoken(page)).length;
    for (let i = 0; i < tiles; i++) await tapDesign(page, tx! + i * 150, ty!);

    // The picture paints in once the last tile is tapped; what is said is the sounds in turn, then the word.
    await expect(game).toHaveAttribute('data-painted', /.+/, { timeout: waitFor(10_000) });
    await expect(async () => {
      await endSpeech(page);
      expect((await spoken(page)).length - saidBefore).toBeGreaterThanOrEqual(tiles + 1);
    }).toPass({ timeout: waitFor(40_000), intervals: [250] });
    const said = (await spoken(page)).slice(saidBefore, saidBefore + tiles + 1);
    expect(said.filter((t) => /slide/i.test(t)), `nothing but the sounds and the word: ${said.join(' | ')}`).toEqual([]);
    expect(said[tiles]!.toLowerCase()).toContain(word.toLowerCase());
  });
});
