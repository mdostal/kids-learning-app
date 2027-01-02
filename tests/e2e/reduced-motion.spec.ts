import { expect, test, type Page, waitFor } from './test';
import { expectScene } from './helpers';

/*
 * ui-redo slice 5, AC3: with the device's reduced-motion setting, or the
 * grown-ups' Calm switch, nothing keeps moving once the interface settles.
 * Things may still arrive (a sheet slides up, a sticker lands), but no glow,
 * bob or sway loops, and every tween ends. `window.__klaTweens()` lists the
 * tweens running in every scene (set only for the browser tests).
 */

interface Running {
  scene: string;
  targets: string[];
  forever: boolean;
  props: string[];
}

const tweens = (page: Page): Promise<Running[]> => page.evaluate(() => (window as unknown as { __klaTweens(): Running[] }).__klaTweens());

/** Wait until no tween is running anywhere; on a timeout, the message lists what was still moving. */
async function settles(page: Page, where: string): Promise<void> {
  await expect
    .poll(async () => (await tweens(page)).map((t) => `${t.scene}:${t.targets.join('+')}:${t.props.join('+')}${t.forever ? ':forever' : ''}`), {
      message: `something keeps moving on ${where}`,
      timeout: waitFor(10_000),
    })
    .toEqual([]);
}

/** CSS animations that never end (the path sheet's glows) and are running now. */
const endlessCss = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity)
      .map((a) => ((a.effect as KeyframeEffect | null)?.target as Element | null)?.className?.toString() ?? 'animation'),
  );

const shown = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label') ?? ''));

async function press(page: Page, name: string): Promise<void> {
  await expect.poll(() => shown(page), { timeout: waitFor(10_000) }).toContain(name);
  await page.evaluate((l) => [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].find((b) => !b.hidden && b.getAttribute('aria-label') === l)!.focus(), name);
  await page.keyboard.press('Enter');
}

/** Home, the walker tray, the book (both kinds of page), the map and a place card, and today's path: each settles. */
async function walkThrough(page: Page): Promise<void> {
  const game = page.locator('#game');
  await settles(page, 'home');

  await press(page, 'Who walks');
  await expect(game).toHaveAttribute('data-walker-tray', /^open/, { timeout: waitFor(5_000) });
  await settles(page, 'the walker tray');
  await press(page, 'Who walks');
  await expect(game).toHaveAttribute('data-walker-tray', /^closed/, { timeout: waitFor(5_000) });

  await press(page, 'Sticker book');
  await expect(game).toHaveAttribute('data-play-ready', 'yes', { timeout: waitFor(10_000) });
  await settles(page, "the book's play page");
  // My stickers has the next sticker to win, which glows when motion is on.
  await press(page, 'My stickers');
  await expect(game).toHaveAttribute('data-book-page', 'stickers', { timeout: waitFor(5_000) });
  await settles(page, 'the place pages');
  await press(page, 'Back to play');
  await expect(game).toHaveAttribute('data-book', 'closed', { timeout: waitFor(10_000) });

  await press(page, 'Map');
  await expect(game).toHaveAttribute('data-map-sheet', 'open', { timeout: waitFor(10_000) });
  await settles(page, 'the map');
  // Which place is today's goes by the date, and its pin says so.
  await press(page, (await shown(page)).find((name) => /^Letter Garden(, today's place)?$/.test(name)) ?? 'Letter Garden');
  await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
  await settles(page, 'a place card');
  await press(page, 'Back to play');
  await expect(game).toHaveAttribute('data-map-card-sheet', 'closed', { timeout: waitFor(10_000) });
  await press(page, 'Back to play');
  await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(10_000) });
  await settles(page, 'home again');

  await press(page, "Today's path");
  await expect(game).toHaveAttribute('data-trail', 'open', { timeout: waitFor(10_000) });
  await expect.poll(() => endlessCss(page), { timeout: waitFor(5_000) }).toEqual([]);
  await settles(page, "today's path");
}

test.describe('nothing keeps moving with reduced motion or Calm (ui-redo slice 5)', () => {
  test.use({ pinLook: null });
  test.setTimeout(waitFor(150_000));

  test.describe('the device asks for reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('home, the book, the map and the path all settle', async ({ page }) => {
      await page.goto('./?look=lantern');
      await expectScene(page, 'home');
      await walkThrough(page);
    });
  });

  test("the grown-ups' Calm switch does the same with motion allowed", async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // With motion allowed and Calm off, the home map does have loops running: the check below means something.
    await expect.poll(async () => (await tweens(page)).some((t) => t.forever), { timeout: waitFor(10_000) }).toBe(true);
    // Calm on, saved the way the grown-ups' page saves it, then start again.
    await page.evaluate(() => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], calm: true }] }));
    });
    await page.reload();
    await expectScene(page, 'home');
    await expect(page.locator('html')).toHaveAttribute('data-calm', '1');
    await walkThrough(page);
  });
});
