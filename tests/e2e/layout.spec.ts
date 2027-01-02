import type { Page } from '@playwright/test';
import { expect, test, waitFor } from './test';
import { BOOK, FINDS_SHELF, GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { enterPlace, expectScene, openMap, openSign, SPOTS, tapDesign, tapSpot, toMyStickers, walkToZone } from './helpers';
import { installTapProbe } from '../../tools/taps/probe.mjs';
import { installLayoutProbe, type LayoutFinding, type LayoutMeasure } from '../../tools/layout/probe.mjs';

/**
 * Layout faults the layout sweep found (tools/layout/sweep.mjs, docs/dev.md "Layout sweep"; founder, t-016:
 * "ensure things are centered correctly"). Each test opens the screen that had the fault and checks it is gone,
 * with the sweep's own probe where it can say so, and the spot itself where the probe cannot.
 */

/** Install the tap probe (it puts the game on `window.__klaGame`) and the layout probe, before the app starts. */
async function probes(page: Page): Promise<void> {
  await page.addInitScript(installTapProbe, {});
  await page.addInitScript(installLayoutProbe);
}

/** What the layout probe finds on the screen now (faults only: not the home map's art, not info). */
async function faults(page: Page, kinds: readonly string[]): Promise<LayoutFinding[]> {
  const m = await page.evaluate(() => (window as unknown as { __layoutProbe: { measure(): LayoutMeasure } }).__layoutProbe.measure());
  return m.findings.filter((f) => !f.info && !f.home && kinds.includes(f.kind));
}

/** A page element's box lies inside the window (within a px). */
async function expectInWindow(page: Page, selector: string): Promise<void> {
  const size = page.viewportSize()!;
  const boxes = await page.locator(selector).evaluateAll((els) =>
    els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }),
  );
  expect(boxes.length, `${selector} shows`).toBeGreaterThan(0);
  for (const b of boxes) {
    expect(b.left, `${selector} left`).toBeGreaterThanOrEqual(-1);
    expect(b.top, `${selector} top`).toBeGreaterThanOrEqual(-1);
    expect(b.right, `${selector} right`).toBeLessThanOrEqual(size.width + 1);
    expect(b.bottom, `${selector} bottom`).toBeLessThanOrEqual(size.height + 1);
  }
}

test.describe('layout faults the layout sweep found (t-016)', () => {
  test.use({ pinLook: null });
  test.setTimeout(waitFor(90_000));

  test("the finds basket's shelves: each row of finds is centred on its plank", async ({ page }) => {
    await probes(page);
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await toMyStickers(page);
    await tapDesign(page, BOOK.findsTab.x, BOOK.findsTab.y);
    await expect(game).toHaveAttribute('data-book-page', 'finds', { timeout: waitFor(5_000) });
    // Each shelf's finds (spots still to fill, on a fresh visit), by row: their middles, first and last.
    const rows = await page.evaluate(() => {
      const g = (window as unknown as { __klaGame: Phaser.Game }).__klaGame;
      const scene = g.scene.getScene('book');
      const out: Record<string, number[]> = {};
      const walk = (list: Phaser.GameObjects.GameObject[]) => {
        for (const o of list) {
          const c = o as Phaser.GameObjects.Container;
          if (c.list) walk(c.list);
          if (!/^find-slot-|^find-/.test(o.name) || !('getBounds' in o)) continue;
          const b = (o as Phaser.GameObjects.Image).getBounds();
          (out[Math.round(b.centerY)] ??= []).push(b.centerX);
        }
      };
      walk(scene.children.list);
      return Object.values(out).map((xs) => xs.sort((a, b) => a - b));
    });
    expect(rows.length).toBeGreaterThanOrEqual(3);
    const plankMiddle = BOOK.finds.left + FINDS_SHELF.plank.left + FINDS_SHELF.plank.width / 2;
    for (const xs of rows) {
      // Was: 15 px right of the plank's middle (the first find 45 px in from the plank's left end, the last 15 px from its right).
      expect(Math.abs((xs[0] + xs[xs.length - 1]) / 2 - plankMiddle)).toBeLessThanOrEqual(1);
    }
    expect(await faults(page, ['off-centre', 'row-off-centre', 'uneven-gaps', 'text-overflow', 'off-screen'])).toEqual([]);
  });

  test.describe('a game\'s first tutorial', () => {
    // The tutorial card is the same in both looks; the classic look reaches a game in fewer steps.
    // These are about the card itself, so the first-time card is on (tests/e2e/test.ts turns it off elsewhere).
    test.use({ pinLook: 'classic', pinTutorials: null });

    test("its title sits on the card's middle, and the words on its buttons fit inside them", async ({ page }) => {
      await probes(page);
      await page.goto('./');
      await expectScene(page, 'hub');
      await enterPlace(page, 'letters');
      await expectScene(page, 'world:letters');
      await openSign(page, { x: 800, y: 540 }, 'letter-sounds');
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-tutorial', 'auto', { timeout: waitFor(20_000) });
      await page.waitForTimeout(600);
      const title = await page.evaluate(() => {
        const g = (window as unknown as { __klaGame: Phaser.Game }).__klaGame;
        const find = (list: Phaser.GameObjects.GameObject[]): Phaser.GameObjects.Text | null => {
          for (const o of list) {
            if (o.name === 'tutorial-title') return o as Phaser.GameObjects.Text;
            const c = o as Phaser.GameObjects.Container;
            const inner = c.list ? find(c.list) : null;
            if (inner) return inner;
          }
          return null;
        };
        const t = find(g.scene.getScene('activity').children.list);
        return t ? { x: t.getBounds().centerX, text: t.text } : null;
      });
      // Was: 12 px right of the card's middle.
      expect(title).not.toBeNull();
      expect(Math.abs(title!.x - GAME_WIDTH / 2)).toBeLessThanOrEqual(1);
      // Was: "Watch a quick sample — tap anywhere to play!" reached 20 px past each end of its 330 px pill. That hint is
      // gone (a tap no longer closes the card by going through it); the words on the two buttons must fit theirs.
      const bad = (await faults(page, ['off-centre', 'text-overflow', 'text-clipped'])).filter((f) => f.about.some((a) => a.includes('Again') || a.includes("Let's play") || a.includes(title!.text)));
      expect(bad).toEqual([]);
    });

    test("rhyme time's sample: the picture and the words are centred together on their pill", async ({ page }) => {
      await probes(page);
      await page.goto('./');
      await expectScene(page, 'hub');
      await enterPlace(page, 'letters');
      await expectScene(page, 'world:letters');
      await walkToZone(page, 'world:letters:block-bridge');
      await walkToZone(page, 'world:letters:picture-pond');
      await openSign(page, { x: 380, y: 700 }, 'rhyme-time');
      await expect(page.locator('#game')).toHaveAttribute('data-tutorial', 'auto', { timeout: waitFor(20_000) });
      await page.waitForTimeout(600);
      // Was: the cat at a fixed -125 and the words at +20 left the pair 8 px left of the pill's middle.
      const bad = (await faults(page, ['off-centre', 'text-overflow', 'text-overlap'])).filter((f) => f.about.some((a) => a.includes('Rhymes with')));
      expect(bad).toEqual([]);
    });
  });

  test.describe('the Christmas coloring page', () => {
    test.use({ pinLook: 'classic' });

    test('the paper sits below the button bar, and every part of the picture still colors where it shows', async ({ page }) => {
      await probes(page);
      await page.goto('./');
      await expectScene(page, 'hub');
      await enterPlace(page, 'christmas');
      await expectScene(page, 'world:christmas');
      await openSign(page, { x: 1040, y: 560 }, 'coloring');
      const game = page.locator('#game');
      // If the game's tutorial is over the page, close it with its "Let's play!" (its dim hides what is under it from the probe).
      await page.waitForTimeout(600);
      if (((await game.getAttribute('data-tutorial')) ?? 'none') !== 'none') await tapDesign(page, 795, 712);
      await expect(game).toHaveAttribute('data-tutorial', 'none', { timeout: waitFor(10_000) });
      await page.waitForTimeout(600);
      // Was: the paper (top 190) covered the Play mode button (down to 222), so a tap there could color the star instead.
      const overlaps = (await faults(page, ['hit-overlap', 'under-chrome'])).filter((f) => f.about.some((a) => a.includes('picture')));
      expect(overlaps).toEqual([]);
      // The picture is drawn smaller to fit: the game's target (the next blank part, on screen) still colors it.
      for (let i = 0; i < 40 && (await game.getAttribute('data-activity')) === 'coloring:play'; i++) {
        const target = await game.getAttribute('data-target');
        if (target) {
          const [x, y] = target.split(',').map(Number);
          await tapDesign(page, x!, y!);
        }
        await page.waitForTimeout(350);
      }
      await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(15_000) });
    });
  });

  test.describe('a wide desktop window (1920 x 1080)', () => {
    test.use({ viewport: { width: 1920, height: 1080 } });

    test('no stray tap target is left off the top of the picture map by the guide\'s picture', async ({ page }) => {
      await probes(page);
      // Past the first openings, which show that the land moves: the other side's pins are on their way then (ow-16).
      await page.addInitScript(() => localStorage.setItem('kla.mapHint', '3'));
      await page.goto('./');
      await expectScene(page, 'home');
      await openMap(page);
      await page.waitForTimeout(800);
      // Was: drawing the guide's portrait (and the walker badge) made a character, drew it into a picture and threw it
      // away, but its 190 x 260 hit zone stayed in the scene at -95..95, -250..10: off the screen, a tap target no one sees.
      const stray = await page.evaluate(
        ({ w, h }) => {
          const g = (window as unknown as { __klaGame: Phaser.Game }).__klaGame;
          const out: string[] = [];
          for (const scene of g.scene.getScenes(true)) {
            // The home map scrolls; anything there is placed in the world, not on the screen.
            if (scene.sys.settings.key === 'hub') continue;
            for (const o of scene.children.list) {
              if (o.type !== 'Zone' || !o.input?.enabled) continue;
              const b = (o as Phaser.GameObjects.Zone).getBounds();
              const inside = Math.max(0, Math.min(b.right, w) - Math.max(b.left, 0)) * Math.max(0, Math.min(b.bottom, h) - Math.max(b.top, 0));
              if (inside < (b.width * b.height) / 2) out.push(`${scene.sys.settings.key}:${o.name || 'Zone'} ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`);
            }
          }
          return out;
        },
        { w: GAME_WIDTH, h: GAME_HEIGHT },
      );
      expect(stray).toEqual([]);
      expect(await faults(page, ['off-screen'])).toEqual([]);
    });
  });

  test.describe('a phone on its side (844 x 390)', () => {
    test.use({ viewport: { width: 844, height: 390 } });

    test("today's path fits the window: its stops, play and back buttons are all on screen", async ({ page }) => {
      await probes(page);
      await page.goto('./');
      await expectScene(page, 'home');
      await tapSpot(page, SPOTS.pathLantern);
      await expect(page.getByRole('dialog', { name: "Today's path" })).toBeVisible({ timeout: waitFor(10_000) });
      await page.waitForTimeout(800);
      // Was: the card was taller than a 390 px window, so play and the back chevron were off its bottom.
      for (const sel of ['#learning-trail .lt-card', '#learning-trail .lt-stops', '#learning-trail .lt-stop', '#learning-trail .lt-play-btn', '#learning-trail .lt-chevron']) await expectInWindow(page, sel);
      expect(await faults(page, ['dom-off-screen', 'dom-off-centre', 'dom-overflow', 'dom-h-scroll', 'dom-small'])).toEqual([]);
    });

    test("the grown-ups' gate fits the window, and so does its sum's number pad", async ({ page }) => {
      await probes(page);
      await page.goto('./');
      await expectScene(page, 'home');
      const game = page.locator('#game');
      await tapSpot(page, SPOTS.grownUp);
      await expect(game).toHaveAttribute('data-parent', 'gate', { timeout: waitFor(10_000) });
      await page.waitForTimeout(600);
      // Was: the card ran past the bottom of the window and its chevron hung off it.
      for (const sel of ['#parent .p-card', '#parent .p-hold', '#parent .p-chevron']) await expectInWindow(page, sel);
      expect(await faults(page, ['dom-off-screen', 'dom-off-centre', 'dom-overflow', 'dom-h-scroll', 'dom-small'])).toEqual([]);
      // Hold for the sum: its number pad fits too, every key big enough for a finger.
      const box = (await page.locator('#parent .p-hold').boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect(page.locator('#parent .p-sum')).toBeVisible({ timeout: waitFor(8_000) });
      await page.mouse.up();
      await page.waitForTimeout(400);
      for (const sel of ['#parent .p-card', '#parent .p-num-key', '#parent .p-chevron']) await expectInWindow(page, sel);
      expect(await faults(page, ['dom-off-screen', 'dom-overflow', 'dom-small'])).toEqual([]);
    });
  });
});
