import { expect, test, waitFor, type Page } from './test';
import { enterPlace, expectScene, openSign, passGate, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot } from './helpers';
import { ACTIVITY_BAR, PATH_BOARD } from '../../src/core/layout';

/*
 * The reading path, slice 1 (epic reading-path, .pHive/epics/reading-path): the Sound Bench in the
 * Reading Cabin opens on the path board; the glowing stone plays its sounds; its stars are saved on
 * the device; the next stone glows on the next visit; the grown-ups' Learning tab says where the
 * child is. Slice 2: the Blend and Words stones (tricky words from u5) play from the same board,
 * and on Reading Only today's path opens on the reading path.
 */

const LADDER_KEY = 'kla.phonics';

type Ladder = {
  children: Record<string, { sittings: number; sounds: Record<string, { attempts: number }>; path?: Record<string, number>; pathClean?: Record<string, number> }>;
};
const ladder = async (page: Page): Promise<Ladder> => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"children":{}}'), LADDER_KEY);

/** The Sound Bench's sign in the Reading Cabin, from the zone's own list of spots (id@kind@x,y). */
async function benchSign(page: Page): Promise<{ x: number; y: number }> {
  const spots = ((await page.locator('#game').getAttribute('data-spots')) ?? '').split(' ');
  const bench = spots.find((s) => s.startsWith('sound-bench@'));
  expect(bench, 'the Reading Cabin has the Sound Bench').toBeTruthy();
  const [x, y] = bench!.split('@')[2]!.split(',').map(Number);
  return { x: x!, y: y! };
}

/** Picture card spots, copied from sledChoiceAt in src/scenes/activities/letters/layout.ts (which reads JSON Playwright can't import). */
const sledChoiceAt = (i: number, n: number): { x: number; y: number } => ({ x: 590 + (i - (n - 1) / 2) * 290, y: 620 });

/** A sound the ladder counts as known: 3 first-try hits over 2 sittings, the last one right. */
const MASTERED = { attempts: 3, firstTryHits: 3, streak: 3, consecutiveMisses: 0, sessionsSeen: 2, lastSitting: 2, lastHit: true };
const U1_TO_U5 = ['s', 'a', 't', 'p', 'i', 'n', 'm', 'd', 'g', 'o', 'c', 'k', 'ck', 'e', 'u', 'r', 'h', 'b', 'f', 'l', 'ff', 'll', 'ss'];

/** From anywhere: into the Reading Cabin and the Sound Bench (closing a bench that is open). */
async function openBench(page: Page): Promise<void> {
  const game = page.locator('#game');
  if ((await game.getAttribute('data-activity')) === 'sound-bench:play') {
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
  }
  if (!((await game.getAttribute('data-scene')) ?? '').startsWith('world:letters')) await enterPlace(page, 'letters');
  await openSign(page, await benchSign(page), 'sound-bench');
}

/** Change the saved ladder of the one child on the device (the bench must have been opened once). */
async function seedLadder(page: Page, patch: { sounds?: Record<string, object>; path?: Record<string, number>; sittings?: number }): Promise<void> {
  const game = page.locator('#game');
  await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
  await page.evaluate(
    ([k, p]) => {
      const d = JSON.parse(localStorage.getItem(k) ?? '{"v":1,"children":{}}');
      const id = Object.keys(d.children)[0]!;
      const rec = d.children[id];
      rec.sounds = { ...rec.sounds, ...(p.sounds ?? {}) };
      rec.path = { ...(rec.path ?? {}), ...(p.path ?? {}) };
      if (p.sittings !== undefined) rec.sittings = p.sittings;
      localStorage.setItem(k, JSON.stringify(d));
    },
    [LADDER_KEY, patch] as const,
  );
}

/** Tap what the game points to now. */
async function tapTarget(page: Page): Promise<void> {
  const [x, y] = ((await page.locator('#game').getAttribute('data-target')) ?? '').split(',').map(Number);
  await tapDesign(page, x!, y!);
}

test.describe('reading path', () => {
  test.setTimeout(waitFor(300_000));

  test('enter the cabin, play the glowing stone twice, earn its stars, and the grown-ups see where the child is', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');

    await enterPlace(page, 'letters');
    const sign = await benchSign(page);
    await openSign(page, sign, 'sound-bench');

    // The board: the first stone (s a) glows, and nothing was counted for opening the bench.
    await expect(game).toHaveAttribute('data-path', 'u1-sounds-s-a');
    await expect(game).toHaveAttribute('data-target', `${PATH_BOARD.stones[0].x},${PATH_BOARD.stones[0].y}`);
    await expect(game).toHaveAttribute('data-path-stars', /^u1-sounds-s-a:0 u1-sounds-t-p:0 /);
    await expect.poll(async () => (await spoken(page)).some((t) => /Your reading path!/.test(t)), { timeout: waitFor(10_000) }).toBe(true);
    expect(Object.values((await ladder(page)).children)[0]?.sittings ?? 0).toBe(0);

    // A stone further along is not wrong: the guide points back to the glowing one.
    await tapDesign(page, PATH_BOARD.stones[1].x, PATH_BOARD.stones[1].y);
    await expect.poll(async () => (await spoken(page)).some((t) => /We'll get there!/.test(t)), { timeout: waitFor(10_000) }).toBe(true);
    await expect(game).toHaveAttribute('data-activity', 'sound-bench:play');
    await expect(game).not.toHaveAttribute('data-path-step', /./);
    await expect(game).toHaveAttribute('data-tap-nudge', /^stone-u1-sounds-t-p:\d+$/);

    // Play the glowing stone to the end: 6 sounds found, then its star, then the game's own star.
    await tapDesign(page, PATH_BOARD.stones[0].x, PATH_BOARD.stones[0].y);
    await expect(game).toHaveAttribute('data-path-step', 'u1-sounds-s-a');
    await expect(game).toHaveAttribute('data-sound', /^(s|a)$/);
    await playToEnd(page, 'sound-bench', 200);
    // One sitting is one star, however well it went: the second star is for sounds she got right first
    // time in two different sittings (docs/decisions.md, games deep dive story 04), so no stone opens yet.
    expect((await spoken(page)).some((t) => /You got a star!/.test(t))).toBe(true);
    expect((await spoken(page)).some((t) => /Two stars!|Three stars!/.test(t))).toBe(false);
    expect((await spoken(page)).some((t) => /A new stone is open/.test(t))).toBe(false);

    // Saved on the device: one sitting, s and a met, one star on the first stone.
    const first = Object.values((await ladder(page)).children)[0]!;
    expect(first.sittings).toBe(1);
    expect(first.sounds.s!.attempts).toBeGreaterThanOrEqual(3);
    expect(first.sounds.a!.attempts).toBeGreaterThanOrEqual(3);
    expect(first.path!['u1-sounds-s-a']).toBe(1);

    // Back at the bench after a reload: the star is still there and the same stone glows for its next star.
    await page.reload();
    await expectScene(page, 'hub');
    await enterPlace(page, 'letters');
    await openSign(page, await benchSign(page), 'sound-bench');
    await expect(game).toHaveAttribute('data-path', 'u1-sounds-s-a');
    await expect(game).toHaveAttribute('data-path-stars', /^u1-sounds-s-a:1 u1-sounds-t-p:0 /);
    await expect(game).toHaveAttribute('data-target', `${PATH_BOARD.stones[0].x},${PATH_BOARD.stones[0].y}`);

    // The second sitting, every sound right first time again: now she has shown she knows them, the
    // stone fills up and the next one opens.
    await tapDesign(page, PATH_BOARD.stones[0].x, PATH_BOARD.stones[0].y);
    await expect(game).toHaveAttribute('data-path-step', 'u1-sounds-s-a');
    await playToEnd(page, 'sound-bench', 200);
    expect((await spoken(page)).some((t) => /Three stars!/.test(t))).toBe(true);
    expect((await spoken(page)).some((t) => /A new stone is open/.test(t))).toBe(true);
    const saved = Object.values((await ladder(page)).children)[0]!;
    expect(saved.sittings).toBe(2);
    expect(saved.path!['u1-sounds-s-a']).toBe(3);

    // Next visit: the next stone (t p) glows.
    await openSign(page, await benchSign(page), 'sound-bench');
    await expect(game).toHaveAttribute('data-path', 'u1-sounds-t-p');
    await expect(game).toHaveAttribute('data-path-stars', /^u1-sounds-s-a:3 u1-sounds-t-p:0 /);
    await expect(game).toHaveAttribute('data-target', `${PATH_BOARD.stones[1].x},${PATH_BOARD.stones[1].y}`);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });

    // The grown-ups' view, behind the gate, says where the child is on the path.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="learning"]').click();
    await expect(page.locator('#parent .p-reading-line')).toHaveText(
      'Reading path: Sounds, stone 2 of 57 (t p). Knows: s, a. 3 path stars.',
    );
  });

  test('a Blend stone: slide under the sounds, tap the picture, and its stars are saved', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await openBench(page);
    // The three u1 Sounds stones have two stars: the Blend stone is open and glows.
    await seedLadder(page, { path: { 'u1-sounds-s-a': 2, 'u1-sounds-t-p': 2, 'u1-sounds-i-n': 2 } });
    await openBench(page);
    await expect(game).toHaveAttribute('data-path', 'u1-blend');
    await expect(game).toHaveAttribute('data-path-stars', /u1-sounds-i-n:2 u1-blend:0 u1-words:0 /);
    await tapTarget(page);
    await expect(game).toHaveAttribute('data-path-step', 'u1-blend');
    await expect(game).toHaveAttribute('data-path-round', 'blend');
    await expect.poll(async () => (await spoken(page)).some((t) => /A blending stone!/.test(t)), { timeout: waitFor(10_000) }).toBe(true);

    // A picture tapped before the slide is not wrong: it answers (tap sound, bounce) and points at the slide.
    const choices = (await game.getAttribute('data-path-choices')) ?? '';
    if (choices) {
      const n = choices.split(' ').length;
      const pic = sledChoiceAt(0, n);
      await tapDesign(page, pic.x, pic.y);
      await expect(game).toHaveAttribute('data-tap-nudge', /^path-[a-z]+:\d+$/);
      await expect(game).toHaveAttribute('data-path-round', 'blend');
    }
    await playToEnd(page, 'sound-bench', 120);
    expect((await spoken(page)).some((t) => /Two stars!/.test(t))).toBe(true);
    expect((await spoken(page)).some((t) => /A new stone is open/.test(t))).toBe(true);
    const saved = Object.values((await ladder(page)).children)[0]!;
    expect(saved.sittings).toBe(1);
    expect(saved.path!['u1-blend']).toBe(2);
    expect(saved.pathClean!['u1-blend']).toBe(1);

    // Next visit: the Words stone glows.
    await openBench(page);
    await expect(game).toHaveAttribute('data-path', 'u1-words');
  });

  test('a Words stone: read each word and find the tricky words, two stars', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await openBench(page);
    // Units 1 to 5 known, their Blend and Words stones done up to u5's Blend: u5's Words stone (the first tricky words) glows.
    const sounds = Object.fromEntries(U1_TO_U5.map((id) => [id, MASTERED]));
    const path: Record<string, number> = { 'u5-blend': 2 };
    for (const u of ['u1', 'u2', 'u3', 'u4']) Object.assign(path, { [`${u}-blend`]: 2, [`${u}-words`]: 2 });
    await seedLadder(page, { sounds, path, sittings: 2 });
    await openBench(page);
    await expect(game).toHaveAttribute('data-path', 'u5-words');
    await tapTarget(page);
    await expect(game).toHaveAttribute('data-path-step', 'u5-words');
    // It opens on a word to read: the word above its pictures, tapped right.
    await expect(game).toHaveAttribute('data-path-round', 'read');
    await expect.poll(async () => (await spoken(page)).some((t) => /A words stone!/.test(t)), { timeout: waitFor(10_000) }).toBe(true);
    await playToEnd(page, 'sound-bench', 120);
    const said = await spoken(page);
    expect(said.some((t) => /A tricky word!/.test(t))).toBe(true);
    expect(said.some((t) => /^Tap the word/.test(t))).toBe(true);
    expect(said.some((t) => /Two stars!/.test(t))).toBe(true);
    const saved = Object.values((await ladder(page)).children)[0]!;
    expect(saved.sittings).toBe(3);
    expect(saved.path!['u5-words']).toBe(2);
  });

  test("on Reading Only, today's path opens on the reading path", async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-tab="learning"]').click();
    await page.locator('#parent .p-toggle', { hasText: 'Reading Only' }).click();
    await expect(page.locator('#parent .p-toggle', { hasText: 'Reading Only' })).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#parent .p-close').first().click();
    await expect(game).toHaveAttribute('data-parent', 'closed');
    await expect(game).toHaveAttribute('data-path-lantern', /^\d+\/\d+$/);
    // A tap that lands just as the grown-ups' sheet goes can be lost on a busy machine: tap again
    // until the path opens, never once it is open (a second tap would land on the path's sheet).
    await expect(async () => {
      if ((await game.getAttribute('data-trail')) !== 'open') await tapSpot(page, SPOTS.pathLantern);
      await expect(game).toHaveAttribute('data-trail', 'open', { timeout: waitFor(2_000) });
    }).toPass({ timeout: waitFor(15_000) });
    const keys = (await game.getAttribute('data-trail-stops'))!.split(' ');
    expect(keys[0]).toBe('letters/sound-bench');
    expect(new Set(keys).size).toBe(keys.length);
    // Opening the path still starts nothing.
    expect((await game.getAttribute('data-activity')) ?? 'none').not.toMatch(/:play$/);
  });
});
