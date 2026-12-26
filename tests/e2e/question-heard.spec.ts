import { expect, test, waitFor, type Page } from './test';
import { endSpeech, enterPlace, expectScene, holdDesign, openSign, recordSpeech, spoken, SPOTS, tapDesign } from './helpers';
import { ACTIVITY_BAR } from '../../src/core/layout';

/*
 * The question is heard (games deep dive, story 05; founder, 2026-12-25: "the first time through, the
 * instructions need to be fully listened to ... once you've heard the instructions, we can interrupt
 * it"). What a child meets:
 *
 *   - the first time she opens a game its opening is heard to the end, and the how-to card's "Let's
 *     play!" waits for it; "heard" is saved when the voice reaches the end, not when she leaves;
 *   - after that a tap may cut the explanation short: it is not judged, and the short question is
 *     still heard before a tap counts;
 *   - every round's question is said and heard, in the games that asked nothing after the opening too;
 *   - a hasty wrong tap, or the same wrong answer again, waits 2 seconds longer (twice at most) with
 *     "Slow down. Listen first.", and never more than 8 seconds from tap to tap;
 *   - with the sound off nothing is said and taps wait one second after a round is drawn; a question
 *     that is only a sound shows the speaker picture and the sitting is not recorded;
 *   - Play holds the question the same way.
 *
 * Like listen.spec.ts this leaves the wait on, and speech is held until the test ends it.
 */
test.use({ pinListen: null });

/** The how-to card's "Let's play!" (TUTORIAL_CARD.controls) and a spot beside the card, on the game's bar. */
const LETS_PLAY = { x: 795, y: 712 };
const BESIDE = { x: 330, y: 178 };

type Named = { name: string; x: number; y: number };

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

type Hooks = {
  __klaGame: { registry: { get(k: string): { sound: { setMuted(m: boolean): void; setLocked(l: boolean): void; unlock(): void }; progress: { setLevel(w: string, a: string, k: string, l: number): void } } } };
  __klaGames(): { worldId: string; activityId: string; kind: string }[];
  __klaOpenGame(w: string, a: string): boolean;
};

/** Open any game by the sweeps' own hook (src/main.ts), at a level, with the sound on or off. */
async function openGame(page: Page, kind: string, o: { level?: number; sound?: boolean } = {}): Promise<void> {
  const ok = await page.evaluate(
    ([k, level, on]) => {
      const w = window as unknown as Hooks;
      const svc = w.__klaGame.registry.get('services');
      svc.sound.setMuted(!on);
      if (on) svc.sound.unlock();
      const g = w.__klaGames().find((x) => x.kind === k);
      if (!g) return false;
      svc.progress.setLevel(g.worldId, g.activityId, g.kind, level as number);
      return w.__klaOpenGame(g.worldId, g.activityId);
    },
    [kind, o.level ?? 0, o.sound ?? true] as const,
  );
  expect(ok, `the game "${kind}" opens`).toBe(true);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(20_000) });
}

async function closeGame(page: Page): Promise<void> {
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
}

const attr = (page: Page, key: string): Promise<string | null> => page.locator('#game').getAttribute(`data-${key}`);
const num = async (page: Page, key: string): Promise<number> => Number((await attr(page, key)) ?? 0);
const target = async (page: Page): Promise<{ x: number; y: number }> => {
  const [x, y] = ((await attr(page, 'target')) ?? '').split(',').map(Number);
  expect(Number.isFinite(x) && Number.isFinite(y), 'the game marks its answer').toBe(true);
  return { x: x!, y: y! };
};

test.describe('the question is heard', () => {
  test.setTimeout(waitFor(240_000));

  test.describe('with the how-to card', () => {
    test.use({ pinTutorials: null });

    test('a first hearing: "Let\'s play!" and a tap beside the card wait for the voice, the X still leaves, and heard is saved only at the end', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await start(page);
      const game = page.locator('#game');
      await openSign(page, SPOTS.star1, 'find-letter');
      await expect(game).toHaveAttribute('data-first-hearing', 'yes');
      await expect(game).toHaveAttribute('data-tutorial', 'auto');
      await expect(game).toHaveAttribute('data-listen', 'hold');

      // A finger on "Let's play!" (pressed, then lifted) and a tap beside the card: both are answered, and the card stays.
      await holdDesign(page, LETS_PLAY.x, LETS_PLAY.y, 200);
      await expect(game).toHaveAttribute('data-tutorial-waits', '1');
      await tapDesign(page, BESIDE.x, BESIDE.y);
      await expect(game).toHaveAttribute('data-tutorial-waits', '2');
      await expect(game).toHaveAttribute('data-tutorial', 'auto');
      await expect(game).toHaveAttribute('data-activity', 'find-letter:play');
      await expect(game).toHaveAttribute('data-heard', '');

      // The X leaves the game all the same. The hearing was cut off by leaving: it is said in full next time.
      await holdDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y, 200);
      await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
      await openSign(page, SPOTS.star1, 'find-letter');
      await expect(game).toHaveAttribute('data-first-hearing', 'yes');
      await expect(game).toHaveAttribute('data-listen', 'hold');
      const answer = await target(page);
      await tapDesign(page, answer.x, answer.y);
      await expect(game).toHaveAttribute('data-held-taps', '1');
      await expect(game).toHaveAttribute('data-opening-cut', '0');

      // The voice reaches the end: now it is heard, and saved.
      await letItFinish(page);
      await expect(game).toHaveAttribute('data-hold-end', 'heard');
      await expect(game).toHaveAttribute('data-heard', 'find-letter');
      await closeGame(page);
      await openSign(page, SPOTS.star1, 'find-letter');
      await expect(game).toHaveAttribute('data-first-hearing', 'no');
      expect(errors).toEqual([]);
    });
  });

  test('an opening of several lines is held to the end of its last line, not its first', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    // "Letters are growing on the flowers! ..." ends; "Can you find the letter" begins, and then the letter.
    const intro = 'Letters are growing on the flowers! Tap the letter I ask for.';
    await expect.poll(async () => (await spoken(page)).lastIndexOf(intro), { timeout: waitFor(10_000) }).toBeGreaterThanOrEqual(0);
    const first = (await spoken(page)).lastIndexOf(intro);
    expect((await spoken(page)).length, 'the first line is the one being said').toBe(first + 1);
    await endSpeech(page);
    await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(10_000) }).toBe(first + 2);
    // Longer than the quiet moment that ends a wait: the second line is still being said, so taps still wait.
    await page.waitForTimeout(900);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-heard', '');
    const answer = await target(page);
    await tapDesign(page, answer.x, answer.y);
    await expect(game).toHaveAttribute('data-held-taps', '1');
    await expect(game).toHaveAttribute('data-points', '0');
    await letItFinish(page);
    expect((await spoken(page)).length).toBeGreaterThanOrEqual(first + 3);
    await expect(game).toHaveAttribute('data-heard', 'find-letter');
  });

  test('a later sitting: a tap cuts the explanation short, is not judged, and the short question is still heard', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await expect(game).toHaveAttribute('data-first-hearing', 'yes');
    await letItFinish(page);
    await expect(game).toHaveAttribute('data-heard', 'find-letter');
    await closeGame(page);

    await openSign(page, SPOTS.star1, 'find-letter');
    await expect(game).toHaveAttribute('data-first-hearing', 'no');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const letter = await attr(page, 'letter');
    const answer = await target(page);
    const before = (await spoken(page)).length;
    // The right flower, while the game is still explaining itself: the explanation stops, and nothing is judged.
    await tapDesign(page, answer.x, answer.y);
    await expect(game).toHaveAttribute('data-opening-cut', '1');
    await expect(game).toHaveAttribute('data-points', '0');
    await expect(game).toHaveAttribute('data-hint', 'none');
    // The short question is said, and held: "Can you find the letter", then the letter.
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-hold-kind', 'ask');
    await expect.poll(async () => (await spoken(page)).slice(before).join(' | '), { timeout: waitFor(10_000) }).toContain('Can you find the letter');
    // A tap while the question is being said waits like any other.
    await tapDesign(page, answer.x, answer.y);
    await expect(game).toHaveAttribute('data-held-taps', '1');
    await expect(game).toHaveAttribute('data-opening-cut', '1');
    await expect(game).toHaveAttribute('data-points', '0');
    await letItFinish(page);
    expect(await attr(page, 'letter')).toBe(letter);
    await tapDesign(page, answer.x, answer.y);
    await expect(game).toHaveAttribute('data-points', '1', { timeout: waitFor(10_000) });
  });

  test('every round is asked aloud and held, in a game that used to ask only once (hungry-fish, count)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    for (const [kind, words] of [
      ['hungry-fish', 'Which number is bigger?'],
      ['count', 'How many ornaments?'],
    ] as const) {
      await openGame(page, kind);
      await letItFinish(page);
      const before = (await spoken(page)).length;
      const first = await target(page);
      await tapDesign(page, first.x, first.y);
      // The next round: its question is said, and taps wait for it.
      await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(20_000) }).toContain(words);
      await expect(game).toHaveAttribute('data-listen', 'hold');
      await expect(game).toHaveAttribute('data-hold-kind', 'ask');
      const held = await num(page, 'held-taps');
      const points = await attr(page, 'points');
      const next = await target(page);
      await tapDesign(page, next.x, next.y);
      await expect(game).toHaveAttribute('data-held-taps', String(held + 1));
      expect(await attr(page, 'points')).toBe(points);
      await letItFinish(page);
      await closeGame(page);
    }
  });

  test('a hasty wrong tap, and the same wrong answer again, wait longer with "Slow down. Listen first.", and never more than 8 seconds', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await letItFinish(page);
    const answer = await attr(page, 'letter');
    const wrong = (await things(page, 'flower-')).find((f) => f.name !== `flower-${answer}`)!;
    expect(wrong, 'a flower that is not the answer').toBeTruthy();

    // A wrong tap right as taps open (within a second and a half): "Slow down. Listen first.", and 2 seconds more.
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-slow-down', '1');
    expect((await spoken(page)).at(-1)).toBe('Slow down. Listen first.');
    await expect(game).toHaveAttribute('data-hint', 'say');
    await letItFinish(page);
    // The voice was ended at once, so the wait is the 2 seconds and the moment after the hint.
    const firstWait = await num(page, 'hold-ms');
    expect(firstWait).toBeGreaterThanOrEqual(2000);
    expect(firstWait).toBeLessThanOrEqual(8000);

    // A careful child would wait; this one taps the same wrong flower again, after a pause: 4 seconds more.
    await page.waitForTimeout(1800);
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-slow-down', '2');
    // Nobody ends the voice this time: the wait still ends by itself, 8 seconds at most from the tap.
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(20_000) });
    const secondWait = await num(page, 'hold-ms');
    expect(secondWait).toBeGreaterThanOrEqual(4000);
    expect(secondWait).toBeLessThanOrEqual(8100);
    // A wrong try takes nothing away, and the game goes on.
    await expect(game).toHaveAttribute('data-points', '0');
    await expect(game).toHaveAttribute('data-activity', 'find-letter:play');
  });

  test('a careful wrong try on another answer waits only for its hint; a new question starts the growth again', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await letItFinish(page);
    const answer = await attr(page, 'letter');
    const wrongs = (await things(page, 'flower-')).filter((f) => f.name !== `flower-${answer}`);
    expect(wrongs.length, 'two flowers that are not the answer').toBeGreaterThanOrEqual(2);
    await page.waitForTimeout(1800);
    await tapDesign(page, wrongs[0]!.x, wrongs[0]!.y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-slow-down', '0');
    await letItFinish(page);
    expect(await num(page, 'hold-ms')).toBeLessThan(2000);
    await page.waitForTimeout(1800);
    await tapDesign(page, wrongs[1]!.x, wrongs[1]!.y);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-slow-down', '0');
  });

  test('with the sound off nothing is said and taps wait one second; a question that is only a sound shows the speaker and is not recorded', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    // A question the screen shows (two numbers, a fish): one second, no speaker, the sitting counts.
    await openGame(page, 'hungry-fish', { sound: false });
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const said = (await spoken(page)).length;
    const first = await target(page);
    await tapDesign(page, first.x, first.y);
    await expect(game).toHaveAttribute('data-held-taps', '1');
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-hold-end', 'quiet');
    const pause = await num(page, 'hold-ms');
    expect(pause).toBeGreaterThanOrEqual(1000);
    expect(pause).toBeLessThan(1500);
    await expect(game).toHaveAttribute('data-speaker', 'none');
    await expect(game).toHaveAttribute('data-recorded', 'yes');
    // The next round waits its second too.
    await tapDesign(page, first.x, first.y);
    await expect(game).toHaveAttribute('data-hold-kind', 'ask', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(10_000) });
    expect((await spoken(page)).length, 'nothing is said with the sound off').toBe(said);
    await closeGame(page);

    // A letter's sound cannot be shown: the speaker picture, and the sitting is not recorded. The game still plays.
    await openGame(page, 'letter-sounds', { sound: false });
    await expect(game).toHaveAttribute('data-speaker', 'shown');
    await expect(game).toHaveAttribute('data-recorded', 'no');
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(10_000) });
    const speaker = (await things(page, 'listen-speaker'))[0]!;
    expect(speaker, 'the speaker picture is on the panel').toBeTruthy();
    // A grown-up has locked the sound off: a finger on the speaker changes nothing, and nothing is said.
    await page.evaluate(() => (window as unknown as Hooks).__klaGame.registry.get('services').sound.setLocked(true));
    await holdDesign(page, speaker.x, speaker.y, 200);
    await expect(game).toHaveAttribute('data-mute-refused', '1');
    await expect(game).toHaveAttribute('data-muted', '1');
    await expect(game).toHaveAttribute('data-speaker', 'shown');
    expect((await spoken(page)).length, 'nothing is said while the sound is locked off').toBe(said);
    await page.evaluate(() => (window as unknown as Hooks).__klaGame.registry.get('services').sound.setLocked(false));
    // A finger on the speaker turns the sound on, and the question is asked.
    await holdDesign(page, speaker.x, speaker.y, 200);
    await expect(game).toHaveAttribute('data-speaker', 'none');
    await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(10_000) }).toBeGreaterThan(said);
    await expect(game).toHaveAttribute('data-listen', 'hold');
  });

  test('Play holds the question in the same way', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await letItFinish(page);
    await tapDesign(page, ACTIVITY_BAR.play.x, ACTIVITY_BAR.play.y);
    await expect(game).toHaveAttribute('data-mode', 'play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const answer = await target(page);
    await tapDesign(page, answer.x, answer.y);
    // This game has been heard, so the tap cuts the explanation; the letter is still asked and held.
    await expect(game).toHaveAttribute('data-opening-cut', '1');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-points', '0');
    await tapDesign(page, answer.x, answer.y);
    await expect(game).toHaveAttribute('data-held-taps', '1');
    await letItFinish(page);
    await expect(game).toHaveAttribute('data-hold-end', 'heard');
  });
});
