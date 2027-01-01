import { expect, test, waitFor } from './test';
import type { Page } from '@playwright/test';
import { whoRow } from '../../src/core/whoLayout';
import { expectScene, holdDesign, recordSpeech, spoken, SPOTS, tapWho } from './helpers';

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
      const log: { at: number; who: string; flight: string; shown: number; boot: string }[] = [];
      (window as unknown as { __opening: unknown }).__opening = log;
      const look = (): void => {
        const game = document.getElementById('game');
        const screen = document.getElementById('boot');
        const now = { who: game?.dataset.who ?? '', flight: game?.dataset.flyIn ?? '', shown: Number(document.querySelector<HTMLElement>('[data-flyin]')?.style.opacity ?? -1), boot: !screen || screen.classList.contains('boot-gone') ? 'gone' : 'up' };
        const last = log[log.length - 1];
        if (game && (!last || last.who !== now.who || last.flight !== now.flight || last.boot !== now.boot || last.shown !== now.shown)) log.push({ at: performance.now(), ...now });
        requestAnimationFrame(look);
      };
      look();
    });
  const openingLog = (page: Page): Promise<{ at: number; who: string; flight: string; shown: number; boot: string }[]> => page.evaluate(() => (window as unknown as { __opening: never }).__opening);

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

  // The guide once stood frozen on this screen and nobody noticed: it was asked to wave, and held in its first pose.
  // So the drawing is asked, not the request: `data-who-guide-wave` counts the different pictures of the guide that
  // were drawn while it waved (src/scenes/WhoScene.ts `markGuide`).
  test('the guide really waves while it asks who is playing', async ({ page }) => {
    await family(page);
    await page.goto('./');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(20_000) });
    await expect(page.locator('#boot')).toHaveCount(0);
    await expect(game, 'it is the painted guide, and it was asked to wave').toHaveAttribute('data-who-guide', 'wave', { timeout: waitFor(10_000) });
    await expect.poll(async () => Number((await game.getAttribute('data-who-guide-wave')) ?? 0), { message: 'different pictures of the guide drawn while it waved', timeout: waitFor(10_000) }).toBeGreaterThanOrEqual(3);
    // The wave ends, and it goes on standing there alive: the picker is still up.
    await expect(game).toHaveAttribute('data-who-guide', 'rest', { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-who', '1');
  });

  test('with Calm on any child here the guide is still, and says so', async ({ page }) => {
    await family(page, { calm: true });
    await page.goto('./');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(20_000) });
    await expect(page.locator('#boot')).toHaveCount(0);
    await expect(game).toHaveAttribute('data-who-guide', 'still', { timeout: waitFor(10_000) });
    await page.waitForTimeout(800);
    expect(await game.getAttribute('data-who-guide-wave'), 'no wave is drawn').toBeNull();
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
      expect(log[flight].who, 'the picker is up when the flight starts').toBe('1');
      // The clip (a film over the game) is on screen before the picker goes; the simple flight has no film.
      if (quality === 'rich' && log.some((l) => l.shown >= 0)) expect(log.find((l) => l.who === '0')!.shown, 'the picker stays until the clip shows').not.toBe(0);
      // The loading screen used to stay over the picker until its own 1.5 s limit, while the guide was asking.
      const asked = log.find((l) => l.who === '1')!.at;
      const seen = log.find((l) => l.who === '1' && l.boot === 'gone')!.at;
      expect(seen - asked).toBeLessThan(1200);
      expect(errors).toEqual([]);
    });
  }

  test('a finger that stays on the badge: the map plays on for another finger, and the lift lands on nothing', async ({ page }) => {
    await family(page);
    await page.goto('./');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(20_000) });
    await expect(page.locator('#boot')).toHaveCount(0);
    const { x, y } = whoRow(2).at[1];
    const box = (await page.locator('#game canvas').boundingBox())!;
    const at = (px: number, py: number, id: number) => ({ x: box.x + (px / 1180) * box.width, y: box.y + (py / 820) * box.height, id });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchEnd', touchPoints: ReturnType<typeof at>[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const thumb = at(x, y, 1);
    await touch('touchStart', [thumb]);
    await expect(game, 'the picker goes with the finger still down').toHaveAttribute('data-who', '0', { timeout: waitFor(10_000) });
    expect(await current(page)).toBe('c2');
    // The other hand opens the book.
    await touch('touchStart', [thumb, at(SPOTS.book.x, SPOTS.book.y, 2)]);
    await touch('touchEnd', [thumb]);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await touch('touchEnd', []);
    await page.waitForTimeout(300);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
  });

  test('the lift of the finger that picked does nothing on the map', async ({ page }) => {
    await family(page);
    await page.goto('./');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(20_000) });
    await expect(page.locator('#boot')).toHaveCount(0);
    const { x, y } = whoRow(2).at[1];
    let before: string | null = null;
    await holdDesign(page, x, y, async () => {
      await expect(game).toHaveAttribute('data-who', '0', { timeout: waitFor(10_000) });
      await page.waitForTimeout(400);
      before = await game.getAttribute('data-guide-at');
    });
    await page.waitForTimeout(700);
    await expect(game).toHaveAttribute('data-card', 'none');
    expect(await game.getAttribute('data-guide-at'), 'the guide walks nowhere').toBe(before);
  });

  test('a child who keeps tapping the badge still gets the whole flight', async ({ page }) => {
    await family(page);
    await page.goto('./?swoop=1&quality=rich');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(20_000) });
    await expect(page.locator('#boot')).toHaveCount(0);
    await page.evaluate(() => {
      const w = window as unknown as { __rate: number };
      w.__rate = 1;
      const rate = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate')!;
      Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', { ...rate, set(v: number) { w.__rate = v; rate.set!.call(this, v); } });
      // Taps on the clip while it cannot be seen yet, as fast as they come.
      const tap = (): void => {
        const clip = document.querySelector<HTMLElement>('[data-flyin]');
        if (clip && clip.style.opacity === '0' && !clip.style.transition) clip.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        requestAnimationFrame(tap);
      };
      tap();
    });
    await tapWho(page, 2, 0);
    await expect(game).toHaveAttribute('data-fly-in', 'done', { timeout: waitFor(20_000) });
    expect(await page.evaluate(() => (window as unknown as { __rate: number }).__rate), 'never hurried').toBe(1);
  });

  test('Calm on the child who is picked: no flight, a fade', async ({ page }) => {
    await family(page, { calm: true });
    await watchOpening(page);
    await page.goto('./?swoop=1&quality=lite');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(20_000) });
    await expect(page.locator('#boot')).toHaveCount(0);
    await tapWho(page, 2, 1);
    await expect(game).toHaveAttribute('data-fly-in', 'done', { timeout: waitFor(20_000) });
    expect((await openingLog(page)).map((l) => l.flight).filter((f, i, all) => f && f !== all[i - 1])).toEqual(['reduced', 'done']);
  });

  test('a badge tapped through the loading screen: the guide does not ask any more', async ({ page }) => {
    await recordSpeech(page);
    await family(page);
    // The tap comes while the loading screen still covers the picker, so late that the screen leaves before the pick (180 ms).
    await page.addInitScript(([bx, by]) => {
      let grows = 0;
      const look = (): void => {
        const canvas = document.querySelector<HTMLElement>('#game canvas');
        if (!grows && document.querySelector('#boot.boot-done')) grows = performance.now();
        if (!canvas || document.getElementById('game')?.dataset.who !== '1' || performance.now() - grows < 200) return void requestAnimationFrame(look);
        const r = canvas.getBoundingClientRect();
        const spot = { identifier: 1, target: canvas, clientX: r.left + (bx / 1180) * r.width, clientY: r.top + (by / 820) * r.height };
        const touch = new Touch({ ...spot, pageX: spot.clientX, pageY: spot.clientY });
        (window as unknown as { __covered: boolean }).__covered = !!document.querySelector('#boot:not(.boot-gone)');
        // What a real finger sends first; it is what lets the game speak.
        for (const type of ['pointerdown', 'pointerup']) canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: spot.clientX, clientY: spot.clientY }));
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [touch], targetTouches: [touch], changedTouches: [touch] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [touch] }));
      };
      look();
    }, [whoRow(2).at[1].x, whoRow(2).at[1].y] as const);
    await page.goto('./');
    await expect(page.locator('#game')).toHaveAttribute('data-who', '0', { timeout: waitFor(20_000) });
    expect(await page.evaluate(() => (window as unknown as { __covered: boolean }).__covered), 'the loading screen was still up').toBe(true);
    expect(await current(page)).toBe('c2');
    await page.waitForTimeout(500);
    const said = await spoken(page);
    expect(said.length, 'the game may speak').toBeGreaterThan(0);
    expect(said.filter((t) => /who is playing/i.test(t))).toEqual([]);
  });

  test('a picture that did not come: the picker still opens and still picks', async ({ page }) => {
    await family(page);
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
