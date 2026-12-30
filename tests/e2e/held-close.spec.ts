import { ACTIVITY_BAR } from '../../src/core/layout';
import { DESIGN, expectScene, holdDesign, recordSpeech, tapDesign } from './helpers';
import { answerCard, mapSettled, tapSign } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * A finger that landed in one scene does not act by its lift in the scene that wakes under it
 * (src/core/liftOwner.ts; found by the held-press sweep, 2026-12-27).
 *
 * A game's close button acts when the finger lands. The map under it wakes at once, and the finger lifts
 * on the map 50 to 200 ms later. At the south of the plaza the Kwanzaa sign lies under the close button: the
 * guide walked off and the "go in?" card opened, for a sign the child never pressed. A test that taps with
 * `tapDesign` lifts inside the same frame and cannot see it, so everything here is held.
 */

type Thing = { x: number; y: number; radius?: number; type: string; setPosition(x: number, y: number): void };
type Hooks = {
  __klaOpenGame(world: string, id: string): boolean;
  __klaGame: {
    scene: {
      getScene(k: string): {
        children: { list: Thing[] };
        scene: { launch(k: string, data: object): void; pause(): void };
        finish(doneLine: string): void;
      };
    };
  };
};

const X = ACTIVITY_BAR.close;
/** Beside the game's close button and still on the Kwanzaa sign under it. */
const BESIDE_X = { x: X.x - 62, y: X.y };

const upTo = (ms: number) => ({ timeout: waitFor(ms) });

/** The home map with the guide where the child left it: at the south of the plaza, where the Kwanzaa sign lies under a game's close button, or at the dress-up house. */
async function start(page: Page, homeAt = 'plazaS'): Promise<void> {
  await page.addInitScript((at) => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
    localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: at }] }));
  }, homeAt);
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'home');
  await mapSettled(page);
}

/** A game over the home map where a visit starts, as a sign opens one. */
async function openOverMap(page: Page): Promise<void> {
  expect(await page.evaluate(() => (window as unknown as Hooks).__klaOpenGame('shore', 'color-hunt'))).toBe(true);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', 'color-hunt:play', upTo(20_000));
  await page.waitForTimeout(400);
}

const where = async (page: Page): Promise<string> => {
  const game = page.locator('#game');
  return `${await game.getAttribute('data-cam-x')},${await game.getAttribute('data-cam-y')}`;
};

/** Several fingers, each put down and lifted by itself. */
async function hand(page: Page) {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const down = new Map<number, { x: number; y: number; id: number }>();
  const at = (p: { x: number; y: number }, id: number) => ({ x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height, id });
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  return {
    async land(id: number, p: { x: number; y: number }) {
      down.set(id, at(p, id));
      await send('touchStart', [...down.values()]);
    },
    async move(id: number, p: { x: number; y: number }) {
      down.set(id, at(p, id));
      await send('touchMove', [...down.values()]);
    },
    async lift(id: number) {
      // The points of a `touchEnd` are the ones that lift.
      await send('touchEnd', [down.get(id)!]);
      down.delete(id);
    },
  };
}

test.describe('a lift belongs to the scene the finger landed in', () => {
  test.use({ pinLook: null });
  test.setTimeout(waitFor(120_000));

  test('the sign under the close button is there: a finger that lands on it after the game has closed is answered', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openOverMap(page);
    await tapDesign(page, X.x, X.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await holdDesign(page, X.x, X.y, 150);
    await expect(game).toHaveAttribute('data-card', 'kwanzaa', upTo(20_000));
  });

  for (const ms of [60, 150, 600]) {
    test(`the close button over a sign on the home map, held ${ms} ms: the game closes and the map does nothing`, async ({ page }) => {
      await start(page);
      const game = page.locator('#game');
      const before = await where(page);
      await openOverMap(page);
      await holdDesign(page, X.x, X.y, ms);
      await expect(game).toHaveAttribute('data-activity', 'none');
      await page.waitForTimeout(3_000); // long enough for the guide to walk there and the card to open
      await expect(game).not.toHaveAttribute('data-card', 'kwanzaa');
      expect(await where(page)).toBe(before);
      // And the next finger is answered.
      await holdDesign(page, X.x, X.y, 150);
      await expect(game).toHaveAttribute('data-card', 'kwanzaa', upTo(20_000));
    });
  }

  test('a game that ends by itself while a finger rests on it: the lift does nothing on the map', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    const before = await where(page);
    await openOverMap(page);
    await holdDesign(page, BESIDE_X.x, BESIDE_X.y, async () => {
      await page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').finish('maker.block-house.done'));
      await expect(game).toHaveAttribute('data-activity', 'none', upTo(30_000));
      await page.waitForTimeout(300);
    });
    await page.waitForTimeout(3_000);
    await expect(game).not.toHaveAttribute('data-card', 'kwanzaa');
    expect(await where(page)).toBe(before);
    // The same spot answers a new finger, so there was a sign there to press.
    await holdDesign(page, BESIDE_X.x, BESIDE_X.y, 150);
    await expect(game).toHaveAttribute('data-card', 'kwanzaa', upTo(20_000));
  });

  test('a finger that never lifts holds nothing back: another finger is answered', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openOverMap(page);
    const fingers = await hand(page);
    await fingers.land(1, X);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await page.waitForTimeout(200);
    await fingers.land(2, BESIDE_X);
    await page.waitForTimeout(150);
    await fingers.lift(2);
    await expect(game).toHaveAttribute('data-card', 'kwanzaa', upTo(20_000));
    await fingers.lift(1);
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-card', 'kwanzaa');
  });

  test('a finger held on open snow still walks the guide, also after a game took the map away under one', async ({ page }) => {
    await start(page);
    const snow = { x: 440, y: 380 };
    const further = { x: 420, y: 160 };
    const fingers = await hand(page);
    // A finger rests on the snow; a game opens over the map, and the finger lifts on the game.
    await fingers.land(1, snow);
    await openOverMap(page);
    await fingers.lift(1);
    await holdDesign(page, X.x, X.y, 150);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', 'none');
    // The walk it began ends by itself; a new finger that lands and slides leads the guide again.
    await page.waitForTimeout(2_500);
    const rest = await where(page);
    await page.waitForTimeout(700);
    expect(await where(page)).toBe(rest);
    await fingers.land(1, snow);
    await page.waitForTimeout(300);
    await fingers.move(1, further);
    await expect.poll(() => where(page), upTo(10_000)).not.toBe(rest);
    await fingers.lift(1);
  });

  test('the close button over a thing in a room, held: the game closes and the room does nothing', async ({ page }) => {
    await start(page, 'house');
    const game = page.locator('#game');
    await tapSign(page, 'house');
    await answerCard(page, 'go');
    await expectScene(page, 'world:house');
    await page.waitForTimeout(800);
    // The care kit opens on a lift. It hangs beside the spot where a game has its close button; here it hangs under it.
    await page.evaluate(
      ({ x, y }) => {
        const room = (window as unknown as Hooks).__klaGame.scene.getScene('world');
        const kit = room.children.list.find((o) => o.radius === 68)!;
        kit.setPosition(x, y);
        room.scene.launch('activity', { worldId: 'shore', activityId: 'color-hunt', kind: 'color-hunt', from: 'world', noCloud: true });
        room.scene.pause();
      },
      { x: X.x, y: X.y },
    );
    await expect(game).toHaveAttribute('data-activity', 'color-hunt:play', upTo(20_000));
    await page.waitForTimeout(400);
    await holdDesign(page, X.x, X.y, 150);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await page.waitForTimeout(1_200);
    await expect(page.locator('.clinic')).toHaveCount(0);
    await holdDesign(page, X.x, X.y, 150);
    await expect(page.locator('.clinic')).toBeVisible(upTo(10_000));
  });
});
