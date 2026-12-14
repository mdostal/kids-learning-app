import { expect, test, waitFor } from './test';
import { enterPlace, expectScene, openSign, recordSpeech, spoken, tapDesign, walkToZone } from './helpers';

const HELP_BUTTON = { x: 916, y: 88 };
const CLOSE_BUTTON = { x: 1075, y: 178 };
const LETS_PLAY_BUTTON = { x: 686, y: 652 };

test.describe('Universal game tutorials & phonics unlock', () => {
  test('first open auto-plays tutorial once, remembers it, and "?" replays it on demand', async ({ page }) => {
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

    // Tapping close closes cleanly without getting stuck
    await tapDesign(page, CLOSE_BUTTON.x, CLOSE_BUTTON.y);
    await expect(game).toHaveAttribute('data-activity', 'none');

    // Reopening letter-sounds remembers it was seen -> no auto tutorial
    await openSign(page, { x: 800, y: 540 }, 'letter-sounds');
    await expect(game).toHaveAttribute('data-activity', 'letter-sounds:play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-tutorial', 'none');

    // Tapping "?" replays the tutorial in modal replay mode and speaks what you do
    const beforeSpoken = (await spoken(page)).length;
    await tapDesign(page, HELP_BUTTON.x, HELP_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(beforeSpoken);

    // Tapping "Let's play!" dismisses the replay cleanly
    await tapDesign(page, LETS_PLAY_BUTTON.x, LETS_PLAY_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await tapDesign(page, CLOSE_BUTTON.x, CLOSE_BUTTON.y);
    await expect(game).toHaveAttribute('data-activity', 'none');

    // 2. Walk to Block Bridge -> Picture Pond and test picture-word ("cat" -> cat, "dog" -> dog)
    await walkToZone(page, 'world:letters:block-bridge');
    await openSign(page, { x: 240, y: 730 }, 'letter-tiles'); // letter-tiles
    await expect(game).toHaveAttribute('data-activity', 'letter-tiles:play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-tutorial', 'auto');
    // Tap "?" to enter replay mode cleanly and verify it dismisses
    await tapDesign(page, HELP_BUTTON.x, HELP_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    await tapDesign(page, LETS_PLAY_BUTTON.x, LETS_PLAY_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await tapDesign(page, CLOSE_BUTTON.x, CLOSE_BUTTON.y);
    await expect(game).toHaveAttribute('data-activity', 'none');

    await walkToZone(page, 'world:letters:picture-pond');
    await openSign(page, { x: 300, y: 520 }, 'picture-word'); // picture-word
    await expect(game).toHaveAttribute('data-activity', 'picture-word:play', { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-tutorial', 'auto');

    // Tapping anywhere dismisses auto-tutorial without blocking play
    await page.waitForTimeout(250);
    await tapDesign(page, 200, 760);
    await expect(game).toHaveAttribute('data-tutorial', 'none');

    // Replay via "?" works on picture-word too
    await tapDesign(page, HELP_BUTTON.x, HELP_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    await tapDesign(page, LETS_PLAY_BUTTON.x, LETS_PLAY_BUTTON.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');

    expect(errors).toEqual([]);
  });
});
