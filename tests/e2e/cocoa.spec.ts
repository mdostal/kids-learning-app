import { expect, test, waitFor } from './test';
import { DESIGN, expectScene, openMap, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot } from './helpers';
import { toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { answerCard, mapSettled, signOnScreen } from './lantern-helpers';

/** The child's saved record, as the app keeps it. */
const me = (page: import('@playwright/test').Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0] as {
    homeAt?: string;
    delivery?: { rider: string; to: string };
    wallet?: { hearts: number; bonusStars: number; delivered?: string[] };
  });

test.describe('tandem sled cocoa delivery (PANT-2641)', () => {
  test('tapping the kettle starts a delivery that survives reload and a map round trip while direct signs still remind', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await page.evaluate(() => {
      // Keep the delivery off the Letters route. On Glim days the sled can deliver on the way there.
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'sledHill', metFriends: ['wick'] }] }));
    });
    await page.reload();
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await mapSettled(page);
    const kettle = (await game.getAttribute('data-cocoa-kettle'))!.split(',').map(Number);
    await tapDesign(page, kettle[0]! - Number(await game.getAttribute('data-cam-x')), kettle[1]! - Number(await game.getAttribute('data-cam-y')));
    await expect(game).toHaveAttribute('data-delivery', 'nubbin>wick');
    const delivery = await game.getAttribute('data-delivery');
    await page.reload();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-delivery', delivery!);

    const pending = (await me(page)).delivery;
    expect(pending).toBeDefined();
    await mapSettled(page);
    await openMap(page);
    await tapMapPlace(page, 'letters');
    await expect(game).toHaveAttribute('data-card', 'letters');
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters');
    expect((await me(page)).delivery).toEqual(pending);
    await page.waitForTimeout(600); // Let the world fade in before tapping Home.
    await tapSpot(page, SPOTS.homeDoor);
    await expectScene(page, 'home');
    await mapSettled(page);
    await expect(game).toHaveAttribute('data-delivery', delivery!);
    expect((await me(page)).delivery).toEqual(pending);

    const sign = await signOnScreen(page, 'letters');
    expect(sign).not.toBeNull();
    const before = (await spoken(page)).length;
    await tapSpot(page, sign!);
    await expect.poll(async () => (await spoken(page)).slice(before)).toContain("Let's bring the cocoa first!");
    await expect(game).toHaveAttribute('data-card', 'none');
    await expect(game).toHaveAttribute('data-delivery', delivery!);
  });

  test('a delivery carries on after a reload: the sled is towed past the cold friend, the cocoa pays three hearts and a first-time star', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // A delivery to Wick was under way when the app closed, with the guide at the south-west of the plaza.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'plazaSW';
      saved.children[0].delivery = { rider: 'nubbin', to: 'wick' };
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    });
    await page.reload();
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const at = toScreen(TRAIL_NODES.plazaSW);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(at.x)},${Math.round(at.y)}`, { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-delivery', 'nubbin>wick', { timeout: waitFor(5_000) });
    await mapSettled(page);

    // Walk down the trail toward the south-west bend, past Wick (465,745): the sled follows the path and passes close by.
    const past = toScreen({ x: 400, y: 745 });
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const p = { x: past.x - camX, y: past.y - camY };
    expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `trail past Wick on screen at ${p.x},${p.y}`).toBe(true);
    // Keep the older child's finger down while a sibling pops the cove drift
    // and taps open snow. Single-touch touchscreen.tap would lift both fingers.
    const drift = toScreen({ x: 320, y: 717 });
    await page.locator('#game canvas').evaluate((canvas, { p, drift, design }) => {
      const box = canvas.getBoundingClientRect();
      const finger = (identifier: number, x: number, y: number) => {
        const clientX = box.left + x * box.width / design.width;
        const clientY = box.top + y * box.height / design.height;
        // Phaser reads page coordinates for movement and client coordinates for hit testing.
        return new Touch({ identifier, target: canvas, clientX, clientY, pageX: clientX + window.scrollX, pageY: clientY + window.scrollY });
      };
      const send = (type: string, changed: Touch, touches: Touch[]) =>
        canvas.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, changedTouches: [changed], touches, targetTouches: touches }));
      const start = finger(1, p.x + 5, p.y);
      const lead = finger(1, p.x, p.y);
      send('touchstart', start, [start]);
      send('touchmove', lead, [lead]);
      for (let i = 0; i < 10; i++) {
        const other = i === 0 ? finger(2, drift.x, drift.y) : finger(2, 850, 350);
        send('touchstart', other, [lead, other]);
        send('touchend', other, [lead]);
      }
      send('touchend', lead, []);
    }, { p, drift: { x: drift.x - camX, y: drift.y - camY }, design: DESIGN });
    await expect(game).toHaveAttribute('data-sled-toys-popped', /drift-cove/);
    const bend = toScreen(TRAIL_NODES.southWestBend);
    await expect(game).toHaveAttribute('data-walk-target', `${Math.round(bend.x)},${Math.round(bend.y)}`);

    await expect(game).toHaveAttribute('data-delivery', 'none', { timeout: waitFor(20_000) });
    await expect.poll(async () => (await me(page)).delivery, { timeout: waitFor(5_000) }).toBeUndefined();
    const after = await me(page);
    expect(after.wallet?.hearts).toBe(3);
    expect(after.wallet?.bonusStars).toBe(1);
    expect(after.wallet?.delivered).toEqual(['wick']);
    expect(errors).toEqual([]);
  });
});
