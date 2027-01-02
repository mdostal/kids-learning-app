import { Tones } from '../../src/core/sound';
import { expect, test, waitFor, type Page } from './test';
import { enterPlace, expectScene, notes, openSign, recordNotes, recordSpeech, spoken, tapDesign, walkToZone } from './helpers';

// These are about the "how to play" card itself, so a game's first-time card is on (tests/e2e/test.ts turns it off elsewhere).
test.use({ pinTutorials: null });

const HELP_BUTTON = { x: 916, y: 88 };
/** The game's own close button (ACTIVITY_BAR.close): beside the card, under its shield. */
const CLOSE_BUTTON = { x: 1075, y: 178 };
/** The middle button of the game's top bar (ACTIVITY_BAR.hard): beside the card too. */
const BAR_BUTTON = { x: 330, y: 178 };
/** The card's controls (TUTORIAL_CARD.controls in src/core/tutorials.ts; tests/unit/tutorials.test.ts holds them here). */
const PREV = { x: 311, y: 712 };
const NEXT = { x: 481, y: 712 };
const AGAIN = { x: 601, y: 712 };
const LETS_PLAY = { x: 795, y: 712 };
/** The middle of the card's stage: on the card, on no control. */
const CARD_BODY = { x: 590, y: 434 };

/** The accessible mirror buttons showing now (src/ui/a11yMirrors.ts), in focus order. */
const mirrors = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label') ?? ''));

/** What the card's sample shows now: its pictures (texture keys), the words under it, and where its guide stands. */
const sample = (page: Page): Promise<{ keys: string[]; caption: string; guide: { x: number; y: number } | null }> =>
  page.evaluate(() => {
    type Node = { name: string; x: number; y: number; text?: string; texture?: { key: string }; list?: Node[] };
    const scene = (window as unknown as { __klaGame: { scene: { getScene(key: string): { children: { list: Node[] } } } } }).__klaGame.scene.getScene('activity');
    const find = (list: Node[], name: string): Node | null => {
      for (const o of list) {
        if (o.name === name) return o;
        const inner = o.list ? find(o.list, name) : null;
        if (inner) return inner;
      }
      return null;
    };
    const keys: string[] = [];
    let guide: { x: number; y: number } | null = null;
    const walk = (list: Node[]): void => {
      for (const o of list) {
        if (o.texture?.key) keys.push(o.texture.key);
        if (o.texture?.key === 'guide') guide = { x: o.x, y: o.y };
        if (o.list) walk(o.list);
      }
    };
    walk(find(scene.children.list, 'tutorial-stage')?.list ?? []);
    return { keys, caption: find(scene.children.list, 'tutorial-caption')?.text ?? '', guide };
  });

test.describe('Universal game tutorials & phonics unlock', () => {
  test('first open shows the card once; its way out closes the card and never the game; "?" shows it again', async ({ page }) => {
    test.setTimeout(waitFor(240_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page);

    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'letters');
    await expectScene(page, 'world:letters');

    // 1. Open letter-sounds first: verify all 3 phonics levels are now unlocked!
    await openSign(page, { x: 800, y: 540 }, 'letter-sounds');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-activity', 'letter-sounds:play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-level-buttons', 'shown');
    await expect(game).toHaveAttribute('data-tutorial', 'auto');
    await expect(game).toHaveAttribute('data-tutorial-demo', 'tap-choice');

    // The founder's slip (2026-12-22): a tap on the game's X while the card is up. It closes the card, and the game stays.
    await tapDesign(page, CLOSE_BUTTON.x, CLOSE_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-activity', 'letter-sounds:play');
    // With the card gone, the X closes the game as it always did.
    await tapDesign(page, CLOSE_BUTTON.x, CLOSE_BUTTON.y);
    await expect(game).toHaveAttribute('data-activity', 'none');

    // Reopening letter-sounds remembers it was seen -> no card
    await openSign(page, { x: 800, y: 540 }, 'letter-sounds');
    await expect(game).toHaveAttribute('data-activity', 'letter-sounds:play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-tutorial', 'none');

    // Tapping "?" shows the card again and speaks what you do
    const beforeSpoken = (await spoken(page)).length;
    await tapDesign(page, HELP_BUTTON.x, HELP_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(beforeSpoken);

    // "Let's play!" closes the card and nothing else
    await tapDesign(page, LETS_PLAY.x, LETS_PLAY.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-activity', 'letter-sounds:play');
    await tapDesign(page, CLOSE_BUTTON.x, CLOSE_BUTTON.y);
    await expect(game).toHaveAttribute('data-activity', 'none');

    // 2. Block Bridge: a first-time card nobody touches plays through and closes by itself, and the game is there to play.
    await walkToZone(page, 'world:letters:block-bridge');
    await openSign(page, { x: 240, y: 730 }, 'letter-tiles');
    await expect(game).toHaveAttribute('data-activity', 'letter-tiles:play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-tutorial', 'auto');
    await expect(game).toHaveAttribute('data-tutorial-step', '3', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-tutorial', 'none', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-activity', 'letter-tiles:play');
    await tapDesign(page, CLOSE_BUTTON.x, CLOSE_BUTTON.y);
    await expect(game).toHaveAttribute('data-activity', 'none');

    // 3. Picture Pond: a tap beside the card closes it and does not reach the game's own button under the finger.
    await walkToZone(page, 'world:letters:picture-pond');
    await openSign(page, { x: 300, y: 520 }, 'picture-word');
    await expect(game).toHaveAttribute('data-activity', 'picture-word:play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-tutorial', 'auto');
    const before = { mode: await game.getAttribute('data-mode'), level: await game.getAttribute('data-level') };
    await page.waitForTimeout(250);
    await tapDesign(page, BAR_BUTTON.x, BAR_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await page.waitForTimeout(500);
    expect({ mode: await game.getAttribute('data-mode'), level: await game.getAttribute('data-level') }).toEqual(before);
    await expect(game).toHaveAttribute('data-activity', 'picture-word:play');

    // Replay via "?" works on picture-word too
    await tapDesign(page, HELP_BUTTON.x, HELP_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    await tapDesign(page, LETS_PLAY.x, LETS_PLAY.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');

    expect(errors).toEqual([]);
  });

  test('the card has the same controls the first time and from "?": step before, next step, again, let\'s play', async ({ page }) => {
    test.setTimeout(waitFor(240_000));
    await recordNotes(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'letters');
    await expectScene(page, 'world:letters');
    await openSign(page, { x: 800, y: 540 }, 'letter-sounds');
    const game = page.locator('#game');
    const step = (n: 1 | 2 | 3) => expect(game).toHaveAttribute('data-tutorial-step', String(n), { timeout: waitFor(10_000) });

    // The first time.
    await expect(game).toHaveAttribute('data-tutorial', 'auto', { timeout: waitFor(20_000) });
    await step(1);
    // A keyboard or a switch gets the card's controls and nothing behind them (no "Close the game").
    // On step 1 there is no step before.
    await expect.poll(() => mirrors(page), { timeout: waitFor(10_000) }).toEqual(['Next step', 'Show it again', "Let's play"]);

    await tapDesign(page, NEXT.x, NEXT.y);
    await step(2);
    await expect.poll(() => mirrors(page), { timeout: waitFor(10_000) }).toEqual(['Step before', 'Next step', 'Show it again', "Let's play"]);
    await tapDesign(page, NEXT.x, NEXT.y);
    await step(3);
    // There is no step after the third: the arrow does nothing.
    await tapDesign(page, NEXT.x, NEXT.y);
    await page.waitForTimeout(400);
    await step(3);
    await expect(game).toHaveAttribute('data-tutorial', 'auto');
    await tapDesign(page, PREV.x, PREV.y);
    await step(2);

    // Someone is reading: the card stays on that step (it plays it over), and no longer closes itself.
    await page.waitForTimeout(waitFor(8_000));
    await step(2);
    await expect(game).toHaveAttribute('data-tutorial', 'auto');

    // "Again" plays it from the start, through to the star.
    await tapDesign(page, AGAIN.x, AGAIN.y);
    await step(1);
    await expect(game).toHaveAttribute('data-tutorial-step', '3', { timeout: waitFor(30_000) });
    await page.waitForTimeout(waitFor(3_000));
    await expect(game).toHaveAttribute('data-tutorial', 'auto');

    // A tap on the card itself, on no control, closes nothing.
    const tocks = async (): Promise<number> => (await notes(page)).filter((f) => f === Tones.tap[0]!.freq).length;
    const before = await tocks();
    await tapDesign(page, CARD_BODY.x, CARD_BODY.y);
    await expect.poll(tocks, { message: 'the press is heard (ow-20)' }).toBe(before + 1);
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-tutorial', 'auto');

    // The one way on: "Let's play!" closes the card, and the game is still there.
    await tapDesign(page, LETS_PLAY.x, LETS_PLAY.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-activity', 'letter-sounds:play');
    // The game's own controls are back for a keyboard.
    await expect.poll(() => mirrors(page), { timeout: waitFor(10_000) }).toContain('Close the game');

    // From "?": the same card, the same controls.
    await tapDesign(page, HELP_BUTTON.x, HELP_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    await step(1);
    await tapDesign(page, NEXT.x, NEXT.y);
    await step(2);
    await tapDesign(page, PREV.x, PREV.y);
    await step(1);
    await tapDesign(page, AGAIN.x, AGAIN.y);
    await step(1);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    // By keyboard: "Let's play" closes it.
    await expect.poll(() => mirrors(page), { timeout: waitFor(10_000) }).toContain("Let's play");
    await page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].find((b) => !b.hidden && b.getAttribute('aria-label') === "Let's play")!.focus());
    await page.keyboard.press('Enter');
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await expect(game).toHaveAttribute('data-activity', 'letter-sounds:play');

    expect(errors).toEqual([]);
  });

  test("leaf sort's sample is the real game: the guide walks to the leaf, picks it up, and the basket is tapped", async ({ page }) => {
    test.setTimeout(waitFor(180_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Puts the game on window.__klaGame, to read what the card draws (TEST_GAME_GLOBAL in src/core/look.ts).
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__klaTapSweep = true;
    });
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'woods');
    await openSign(page, { x: 560, y: 600 }, 'leaf-sort');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-tutorial', 'auto', { timeout: waitFor(20_000) });
    // The walking sample, not the old drag of a word card onto a box.
    await expect(game).toHaveAttribute('data-tutorial-demo', 'walk');

    // Stay on step 1 (an arrow holds a step and plays it over).
    await tapDesign(page, NEXT.x, NEXT.y);
    await expect(game).toHaveAttribute('data-tutorial-step', '2', { timeout: waitFor(10_000) });
    await tapDesign(page, PREV.x, PREV.y);
    await expect(game).toHaveAttribute('data-tutorial-step', '1', { timeout: waitFor(10_000) });
    const first = await sample(page);
    expect(first.caption).toBe('Tap a leaf. Your guide walks over and picks it up.');
    // The game's own pictures: the guide, the hand that taps, and the two leaf baskets.
    expect(first.keys).toContain('guide');
    expect(first.keys).toContain('hand');
    expect(first.keys.filter((k) => k === 'leaf-basket')).toHaveLength(2);
    // The guide walks: over the step it is seen well away from where it starts.
    const xs: number[] = [];
    for (let i = 0; i < 16; i++) {
      const now = await sample(page);
      if (now.guide) xs.push(now.guide.x);
      await page.waitForTimeout(250);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(40);

    // Step 2: the basket.
    await tapDesign(page, NEXT.x, NEXT.y);
    await expect(game).toHaveAttribute('data-tutorial-step', '2', { timeout: waitFor(10_000) });
    expect((await sample(page)).caption).toBe('Now tap the basket with the same leaf shape.');
    await tapDesign(page, NEXT.x, NEXT.y);
    await expect(game).toHaveAttribute('data-tutorial-step', '3', { timeout: waitFor(10_000) });
    expect((await sample(page)).caption).toBe('Put every leaf in its basket to earn a star!');

    await tapDesign(page, LETS_PLAY.x, LETS_PLAY.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await expect(game).toHaveAttribute('data-activity', 'leaf-sort:play');
    expect(errors).toEqual([]);
  });
});
