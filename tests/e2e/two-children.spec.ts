import { expect, test, waitFor } from './test';
import type { Page } from '@playwright/test';
import { whoRow } from '../../src/core/whoLayout';
import { expectScene, holdDesign, tapWho } from './helpers';

/** Two or more children on one tablet, in the painted look (backlog t-128, t-129). The picker's other tests use the classic look. */
test.describe('two children, painted look', () => {
  test.use({ pinLook: null });

  const family = (page: Page, second: Record<string, unknown> = {}): Promise<unknown> =>
    page.addInitScript((more) => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }, { id: 'c2', badge: 'owl', done: [], ...more }] }));
    }, second);
  const current = (page: Page): Promise<string> => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).current);

  /** Every change of what a child sees at the start, with its time: the loading screen, the picker, the opening flight. */
  const watchOpening = (page: Page): Promise<unknown> =>
    page.addInitScript(() => {
      const log: { at: number; who: string; flight: string; boot: string }[] = [];
      (window as unknown as { __opening: unknown }).__opening = log;
      const look = (): void => {
        const game = document.getElementById('game');
        const screen = document.getElementById('boot');
        const now = { who: game?.dataset.who ?? '', flight: game?.dataset.flyIn ?? '', boot: !screen || screen.classList.contains('boot-gone') ? 'gone' : 'up' };
        const last = log[log.length - 1];
        if (game && (!last || last.who !== now.who || last.flight !== now.flight || last.boot !== now.boot)) log.push({ at: performance.now(), ...now });
        requestAnimationFrame(look);
      };
      look();
    });
  const openingLog = (page: Page): Promise<{ at: number; who: string; flight: string; boot: string }[]> => page.evaluate(() => (window as unknown as { __opening: never }).__opening);

  test('two children on the tablet: the picker follows the boot screen in the painted look, and the game runs on', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await family(page);
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1');
    await expect(page.locator('#boot')).toHaveCount(0);
    // The game stopped here before: the picker drew a picture the home map had just replaced.
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
    await tapWho(page, 2, 1);
    await expect(game).toHaveAttribute('data-who', '0');
    expect(await current(page)).toBe('c2');
    expect(errors).toEqual([]);
  });

  for (const quality of ['lite', 'rich']) {
    test(`the opening flight waits for the child who is picked, then plays (${quality})`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await family(page);
      await watchOpening(page);
      await page.goto(`./?swoop=1&quality=${quality}`);
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(20_000) });
      await expect(page.locator('#boot')).toHaveCount(0);
      await page.waitForTimeout(600);
      expect(await game.getAttribute('data-fly-in'), 'no flight under the picker').toBeNull();
      await tapWho(page, 2, 0);
      await expect(game).toHaveAttribute('data-fly-in', 'done', { timeout: waitFor(20_000) });
      await expect(game).toHaveAttribute('data-who', '0');
      const log = await openingLog(page);
      const flight = log.findIndex((l) => l.flight !== '');
      expect(log[flight].who, 'the picker stays until the flight is there').toBe('1');
      // The loading screen used to stay over the picker until its own 1.5 s limit, while the guide was asking.
      const asked = log.find((l) => l.who === '1')!.at;
      const seen = log.find((l) => l.who === '1' && l.boot === 'gone')!.at;
      expect(seen - asked).toBeLessThan(1200);
      expect(errors).toEqual([]);
    });
  }

  test('a finger that stays on the badge: the picker keeps it until it lifts, so the lift lands on nothing', async ({ page }) => {
    await family(page);
    await page.goto('./');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(20_000) });
    await expect(page.locator('#boot')).toHaveCount(0);
    const { x, y } = whoRow(2).at[1];
    await holdDesign(page, x, y, async () => {
      await expect.poll(() => current(page)).toBe('c2');
      await page.waitForTimeout(waitFor(1500));
      expect(await game.getAttribute('data-who')).toBe('1');
    });
    await expect(game).toHaveAttribute('data-who', '0');
    await page.waitForTimeout(300);
    await expect(game).toHaveAttribute('data-card', 'none');
    await expectScene(page, 'home');
  });

  test('Calm on any child, and a picture that did not come: the picker still opens and still picks', async ({ page }) => {
    await family(page, { calm: true });
    await page.route('**/assets/lantern/who/*', (r) => r.abort());
    await page.goto('./');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(40_000) });
    await expect(page.locator('#boot')).toHaveCount(0);
    await tapWho(page, 2, 1);
    await expect(game).toHaveAttribute('data-who', '0');
    expect(await current(page)).toBe('c2');
  });
});
