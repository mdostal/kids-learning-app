import { expect, test, waitFor } from './test';
import { expectScene, openMap, SPOTS, tapDesign, tapSpot } from './helpers';
import { WALKER_SWITCH, walkerTraySpot } from '../../src/core/layout';

/*
 * The top bar after the interface redo (ui-redo slice 1, .pHive/epics/ui-redo):
 * every button is tapped at its spot in src/core/layout.ts (SPOTS reads HUD),
 * so the layout and what the child can tap can't drift apart.
 */
test.use({ pinLook: null });

test.describe('the top bar', () => {
  test('a new child sees one jar; the book and map open from their spots; the speaker picture follows the saved choice on every screen', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');

    // One counter for a new child: the star jar on the book. The heart jar waits for a first heart.
    await expect(game).toHaveAttribute('data-star-jar', '0');
    await expect(game).toHaveAttribute('data-hearts-chip', 'hidden');

    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await tapSpot(page, SPOTS.mute); // the sound button stays on top of the book
    await expect(game).toHaveAttribute('data-muted', '1');
    await expect(game).toHaveAttribute('data-mute-icon', 'off');
    await tapSpot(page, SPOTS.bookClose);
    await expect(game).toHaveAttribute('data-book', 'closed');

    await openMap(page);
    await expect(game).toHaveAttribute('data-mute-icon', 'off');
    await tapSpot(page, SPOTS.mapClose);
    await expect(game).toHaveAttribute('data-map', '0');

    // The choice is saved, and the picture comes back with it.
    await page.reload();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-muted', '1');
    await expect(game).toHaveAttribute('data-mute-icon', 'off');
    await tapSpot(page, SPOTS.mute);
    await expect(game).toHaveAttribute('data-mute-icon', 'on');
    expect(errors).toEqual([]);
  });

  test('hearts show as a chip on the map once the child has any', async ({ page }) => {
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await page.evaluate((k) => {
      const saved = JSON.parse(localStorage.getItem(k) ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].wallet = { hearts: 3, bonusStars: 0, starsSpent: 0, owned: [] };
      localStorage.setItem(k, JSON.stringify(saved));
    }, 'kla.progress'); // PROGRESS_KEY in src/core/progress.ts
    await page.reload();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-hearts', '3');
    await expect(game).toHaveAttribute('data-hearts-chip', 'shown');
    // The chip only shows: a tap on it reaches the map under it.
    await openMap(page);
  });

  test('the guide tray opens upward from the medallion and a tap elsewhere puts it away', async ({ page }) => {
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-walker-tray', 'closed');
    await tapDesign(page, WALKER_SWITCH.main.x, WALKER_SWITCH.main.y);
    await expect(game).toHaveAttribute('data-walker-tray', /^open:\d+$/);
    // Tapping the medallion again closes it; so does a tap on open ground.
    await tapDesign(page, WALKER_SWITCH.main.x, WALKER_SWITCH.main.y);
    await expect(game).toHaveAttribute('data-walker-tray', 'closed');
    await tapDesign(page, WALKER_SWITCH.main.x, WALKER_SWITCH.main.y);
    await expect(game).toHaveAttribute('data-walker-tray', /^open:/);
    await tapDesign(page, 640, 520);
    await expect(game).toHaveAttribute('data-walker-tray', 'closed');
    // The first choice is the guide, who walks already: picking it keeps the guide.
    await tapDesign(page, WALKER_SWITCH.main.x, WALKER_SWITCH.main.y);
    await page.waitForTimeout(400);
    await tapDesign(page, walkerTraySpot(0).x, walkerTraySpot(0).y);
    await expect(game).toHaveAttribute('data-walker-tray', 'closed');
    await expect(game).toHaveAttribute('data-walker', 'lantern');
  });
});
