import { expect, test, waitFor } from './test';
import { expectScene, passGate, SPOTS, tapSpot } from './helpers';

/**
 * "Words on signs" (triage t-008: "the words are clutter atm"). The home map's
 * signs and game signs show pictures only until a grown-up turns the words on
 * for that child; the switch sits next to captions in the grown-ups' area, and
 * the map redraws with (or without) the words as soon as the grown-up goes back.
 */
test.describe('words on the home map signs', () => {
  test.setTimeout(waitFor(150_000));

  test('off by default; on in the grown-ups area shows them; off again hides them', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    // A fresh child: no words on the map, though the signs still know what they teach.
    await expect(game).toHaveAttribute('data-sign-words', 'off');
    await expect(game).toHaveAttribute('data-labels-shown', '0');
    await expect(game).toHaveAttribute('data-place-labels', /letters=Letters\|.*words=Words and spelling/);

    const setWords = async (to: 'on' | 'off'): Promise<void> => {
      await tapSpot(page, SPOTS.grownUp);
      await passGate(page);
      const other = to === 'on' ? 'off' : 'on';
      await expect(page.locator(`#parent [data-sign-words="${other}"]`)).toHaveAttribute('aria-pressed', 'true');
      await page.locator(`#parent [data-sign-words="${to}"]`).click();
      await expect(page.locator(`#parent [data-sign-words="${to}"]`)).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: 'Back to play' }).click();
      await expect(game).toHaveAttribute('data-parent', 'closed');
    };

    await setWords('on');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-sign-words', 'on', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-labels-shown', '1');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].signWords)).toBe(true);
    // Still hidden under the book, back after it.
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-labels-shown', '0');
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');
    await expect(game).toHaveAttribute('data-labels-shown', '1');

    // The first look's hub honours it too.
    await page.goto('./?look=classic');
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-sign-words', 'on');
    await expect(game).toHaveAttribute('data-labels-shown', '1');

    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-labels-shown', '1');
    await setWords('off');
    await expect(game).toHaveAttribute('data-sign-words', 'off', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-labels-shown', '0');
    expect(errors).toEqual([]);
  });
});
