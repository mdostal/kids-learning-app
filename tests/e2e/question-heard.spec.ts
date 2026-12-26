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
 *   - Play holds the question the same way, and has no growing wait.
 *
 * And what the review of the story found (2026-12-26): a card's word heard to the end does not make
 * the next tap hasty; another flag on the same bucket is another answer; a finger resting through a
 * wait is not judged when it lifts; a bar button, the wait running out and the sound being off are
 * not a hearing; presents, pattern and shape-sort ask every round.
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

  test('every round is asked aloud and held, in a game that used to ask only once (hungry-fish, count, presents, pattern)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    for (const [kind, words] of [
      ['hungry-fish', 'Which number is bigger?'],
      ['count', 'How many ornaments?'],
      ['presents', 'Find the same present.'],
      ['pattern', 'Which bead fits?'],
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
    // Read before the voice ends: the hasty tap has to land within a second and a half of taps opening.
    const answer = await attr(page, 'letter');
    const wrong = (await things(page, 'flower-')).find((f) => f.name !== `flower-${answer}`)!;
    expect(wrong, 'a flower that is not the answer').toBeTruthy();
    await letItFinish(page);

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
    // 8 seconds on the panel's clock, and the frames it took to see the end.
    expect(secondWait).toBeLessThanOrEqual(8250);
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
    // Well past the second and a half, on the panel's own clock too (it runs slow on a loaded machine).
    await page.waitForTimeout(3000);
    await tapDesign(page, wrongs[0]!.x, wrongs[0]!.y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-slow-down', '0');
    // Nobody ends the voice: a wait that has not grown ends by itself within the 4 seconds of a hint.
    // A grown one would last 2 seconds more than that, however the test is timed.
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-hold-kind', 'wrong');
    expect(await num(page, 'hold-ms')).toBeLessThanOrEqual(4250);
    await page.waitForTimeout(3000);
    await tapDesign(page, wrongs[1]!.x, wrongs[1]!.y);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-slow-down', '0');
  });

  test('with the sound off nothing is said and taps wait one second; a question that is only a sound shows the speaker and is not recorded', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    // What each sitting tells the rest of the game when it closes (the learning model listens to this).
    await page.evaluate(() => {
      const w = window as unknown as { __klaGame: { events: { on(e: string, fn: (p: { recorded?: boolean }) => void): void } }; __closed: (boolean | undefined)[] };
      w.__closed = [];
      w.__klaGame.events.on('activity-closed', (p) => w.__closed.push(p.recorded));
    });
    const closed = (): Promise<(boolean | undefined)[]> => page.evaluate(() => (window as unknown as { __closed: (boolean | undefined)[] }).__closed);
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
    expect(await closed()).toEqual([true]);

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
    // The sitting stays "not recorded" to its end, and says so when it closes: nothing learns from it.
    await closeGame(page);
    expect(await closed()).toEqual([true, false]);
  });

  test('shape-sort asks each new set of blocks aloud, and a block waits for it', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'shape-sort');
    await letItFinish(page);
    const before = (await spoken(page)).length;
    const words = 'Find where each block goes.';
    // Sort the first set: a block, then its hole, until the next set is asked for.
    await expect(async () => {
      if ((await spoken(page)).slice(before).includes(words)) return;
      await endSpeech(page);
      if ((await attr(page, 'listen')) === 'open' && (await attr(page, 'target'))) {
        const at = await target(page);
        await tapDesign(page, at.x, at.y);
      }
      throw new Error('the next set of blocks has not been asked for yet');
    }).toPass({ timeout: waitFor(90_000), intervals: [400] });
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-hold-kind', 'ask');
    const held = await num(page, 'held-taps');
    const points = await attr(page, 'points');
    const next = await target(page);
    await tapDesign(page, next.x, next.y);
    await expect(game).toHaveAttribute('data-held-taps', String(held + 1));
    expect(await attr(page, 'points')).toBe(points);
    await letItFinish(page);
  });

  test("measure: the number buttons wait from the moment they are drawn, not from when their question starts", async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'measure', { level: 2 });
    expect(await attr(page, 'measure'), 'the level that lays blocks along a ribbon').toMatch(/^blocks:/);
    await letItFinish(page);
    // What the game says of its taps at the moment the count step comes up.
    await page.evaluate(() => {
      const el = document.getElementById('game')!;
      const w = window as unknown as { __atCount?: string };
      new MutationObserver(() => {
        if (el.dataset.step === 'count' && w.__atCount === undefined) w.__atCount = el.dataset.listen ?? '';
      }).observe(el, { attributes: true, attributeFilter: ['data-step'] });
    });
    const pile = (await things(page, 'block-pile'))[0]!;
    expect(pile, 'the pile of blocks').toBeTruthy();
    await expect(async () => {
      if ((await attr(page, 'step')) === 'count') return;
      await tapDesign(page, pile.x, pile.y);
      throw new Error('the ribbon is not covered yet');
    }).toPass({ timeout: waitFor(60_000), intervals: [500] });
    expect(await page.evaluate(() => (window as unknown as { __atCount?: string }).__atCount)).toBe('hold');
    // And the question follows: "How many blocks long?" is said and held.
    await expect(game).toHaveAttribute('data-hold-kind', 'ask', { timeout: waitFor(10_000) });
    await letItFinish(page);
  });

  test("a card's word heard to the end does not make the next tap hasty (picture-word)", async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'picture-word');
    const card = (await things(page, 'card-'))[0]!;
    const word = card.name.slice('card-'.length);
    const wrong = (await things(page, 'picture-')).find((p) => p.name !== `picture-${word}`)!;
    expect(wrong, 'a picture that is not the card\'s').toBeTruthy();
    await letItFinish(page);
    // She looks at the pictures for a while: the second and a half after the question are long over.
    await page.waitForTimeout(3000);
    // She picks a card and hears its word to the end: taps wait for it, and it is not a question.
    await tapDesign(page, card.x, card.y);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-hold-kind', 'other');
    await letItFinish(page);
    // Then the wrong picture, straight after the word: a wrong try like any other, with its hint and nothing more.
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-slow-down', '0');
    expect((await spoken(page)).includes('Slow down. Listen first.')).toBe(false);
  });

  test('another flag on the same bucket is another answer; the same flag on it again is the same one (match-amount)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'match-amount', { level: 3 });
    const amounts = ((await attr(page, 'buckets')) ?? '').split(',').map(Number);
    const bucket = (await things(page, 'bucket-zone-0'))[0]!;
    const flags = (await things(page, 'flag-')).filter((f) => f.name !== `flag-${amounts[0]}`);
    expect(bucket, 'the first bucket').toBeTruthy();
    expect(flags.length, 'two flags that do not go in the first bucket').toBeGreaterThanOrEqual(2);
    await letItFinish(page);
    // Each try comes after a pause, so none of them is hasty: only "the same answer again" can grow the wait.
    const tryFlag = async (flag: Named): Promise<void> => {
      await page.waitForTimeout(3000);
      await tapDesign(page, flag.x, flag.y);
      await tapDesign(page, bucket.x, bucket.y);
      await expect(game).toHaveAttribute('data-listen', 'hold');
      await expect(game).toHaveAttribute('data-hold-kind', 'wrong');
    };
    await tryFlag(flags[0]!);
    await expect(game).toHaveAttribute('data-slow-down', '0');
    await letItFinish(page);
    // Another flag, on that same bucket: the tap lands in the same place, and it is another answer.
    await tryFlag(flags[1]!);
    await expect(game).toHaveAttribute('data-slow-down', '0');
    await letItFinish(page);
    // That second flag on that bucket once more: the same wrong answer again.
    await tryFlag(flags[1]!);
    await expect(game).toHaveAttribute('data-slow-down', '1');
    expect((await spoken(page)).at(-1)).toBe('Slow down. Listen first.');
  });

  test('a finger resting through the wait is not judged when it lifts (order-numbers answers on the lift)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'order-numbers');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const right = await target(page);
    const wrong = (await things(page, 'ball-')).find((b) => Math.hypot(b.x - right.x, b.y - right.y) > 40)!;
    expect(wrong, 'a ball that is not the next one').toBeTruthy();
    // A finger goes down on a wrong ball while the game is still explaining itself, and stays there
    // until the voice has finished and taps are open again.
    await holdDesign(page, wrong.x, wrong.y, async () => {
      await expect(game).toHaveAttribute('data-held-taps', '1');
      await letItFinish(page);
    });
    // The lift belongs to the wait: no wrong try, no hint, no "slow down".
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-listen', 'open');
    await expect(game).toHaveAttribute('data-hint', 'none');
    await expect(game).toHaveAttribute('data-slow-down', '0');
    await expect(game).toHaveAttribute('data-points', '0');
    await expect(game).toHaveAttribute('data-held-taps', '1');
    // The finger is up, so the shield is down: the next press and lift on that ball is an answer.
    await holdDesign(page, wrong.x, wrong.y, 200);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-held-taps', '1');
  });

  test('a bar button that talks over the opening, the wait running out and the sound being off are not a hearing', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    const firstLine = 'Letters are growing on the flowers! Tap the letter I ask for.';
    const opened = async (): Promise<void> => {
      await expect(game).toHaveAttribute('data-first-hearing', 'yes');
      await expect(game).toHaveAttribute('data-listen', 'hold');
    };

    // The name plate says what to do in the game, in place of the opening.
    await openSign(page, SPOTS.star1, 'find-letter');
    await opened();
    await expect.poll(async () => (await spoken(page)).includes(firstLine), { timeout: waitFor(10_000) }).toBe(true);
    const plate = (await things(page, 'game-plate'))[0]!;
    await tapDesign(page, plate.x, plate.y);
    await letItFinish(page);
    await expect(game).toHaveAttribute('data-heard', '');
    await closeGame(page);

    // Nobody ends the voice: the wait runs out by itself, and that is not a hearing either.
    await openSign(page, SPOTS.star1, 'find-letter');
    await opened();
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(60_000) });
    await expect(game).toHaveAttribute('data-hold-end', 'cap');
    await expect(game).toHaveAttribute('data-heard', '');
    await closeGame(page);

    // With the sound off nothing is said, so nothing is heard.
    await openGame(page, 'find-letter', { sound: false });
    await opened();
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-hold-end', 'quiet');
    await expect(game).toHaveAttribute('data-heard', '');
    await closeGame(page);

    // So the next time, with the sound on, it is still a first hearing; heard to the end, it is saved.
    await openGame(page, 'find-letter');
    await opened();
    await letItFinish(page);
    await expect(game).toHaveAttribute('data-heard', 'find-letter');
  });

  test('the guide button, in a game that speaks for itself, says the question in place of the opening: not a hearing (hop-in)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    // The same game the other way round first (birds flying away): heard to the end, it is saved.
    await openGame(page, 'fly-away');
    await expect(game).toHaveAttribute('data-first-hearing', 'yes');
    await letItFinish(page);
    await expect(game).toHaveAttribute('data-heard', 'fly-away');
    await closeGame(page);

    await openGame(page, 'hop-in');
    await expect(game).toHaveAttribute('data-first-hearing', 'yes');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const before = (await spoken(page)).length;
    // The guide is tapped while the opening is being said: it says the question, and the opening is cut.
    await tapDesign(page, ACTIVITY_BAR.guide.x, ACTIVITY_BAR.guide.y);
    await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(10_000) }).toBeGreaterThan(before);
    await letItFinish(page);
    await expect(game).toHaveAttribute('data-heard', '');
    await closeGame(page);
    await openGame(page, 'hop-in');
    await expect(game).toHaveAttribute('data-first-hearing', 'yes');
  });

  test('Play has no growing wait: a hasty wrong tap, and the same one again, wait only for the hint', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openSign(page, SPOTS.star1, 'find-letter');
    await letItFinish(page);
    await tapDesign(page, ACTIVITY_BAR.play.x, ACTIVITY_BAR.play.y);
    await expect(game).toHaveAttribute('data-mode', 'play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const answer = await attr(page, 'letter');
    const wrong = (await things(page, 'flower-')).find((f) => f.name !== `flower-${answer}`)!;
    expect(wrong, 'a flower that is not the answer').toBeTruthy();
    await letItFinish(page);
    for (const tries of [1, 2]) {
      // Right as taps open, and the second time the same wrong flower again.
      await tapDesign(page, wrong.x, wrong.y);
      await expect(game).toHaveAttribute('data-hint', tries === 1 ? 'say' : /say|show/);
      await expect(game).toHaveAttribute('data-hold-kind', 'wrong');
      await expect(game).toHaveAttribute('data-slow-down', '0');
      // Nobody ends the voice: the wait is the hint's, 4 seconds at most.
      await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(20_000) });
      expect(await num(page, 'hold-ms')).toBeLessThanOrEqual(4250);
    }
    expect((await spoken(page)).includes('Slow down. Listen first.')).toBe(false);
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
