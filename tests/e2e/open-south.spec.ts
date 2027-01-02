import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { mb, precacheUrls } from '../../scripts/budget.mjs';
import { toScreen, TRAIL_NODES, spotFor, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { tileAt } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { expectScene, openMap, tapDesign, tapMapPlace, welcomed, type SignId } from './helpers';
import { answerCard, expectGuideAtOrBeside, mapSettled } from './lantern-helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * The south opens (ow-04): what needs a browser. The rules about the block, the trails and the signs are in
 * tests/unit/openSouth.test.ts; the doors of the schoolhouse and the farm shop in sign-rooms.spec.ts.
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(180_000));

/** A child whose guide was left at this junction. */
async function leftAt(page: Page, node: TrailNode): Promise<void> {
  await page.addInitScript((json) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
  }, JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: node }] }));
}

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  // Where they are painted (painting px). With motion on, every thing on the map is tapped in lantern.spec.ts (C8).
  // How far each may go (degrees, px, lines that spread or puffs let go): with motion on the bell swings 11 degrees with two rings, a duck hops 13 px and tilts 9.
  for (const [name, at, most] of [
    ['school bell', { x: -945, y: 1650 }, { angle: 3, lift: 0, lines: 0 }],
    ['duck', { x: 1445, y: 1870 }, { angle: 0, lift: 3, lines: 1 }],
    // A fir shivers 4 degrees and sheds nine puffs of snow with motion on; the chimney lets go four puffs, the last rising 149 px (t-149).
    ['snowy fir', { x: 165, y: 705 }, { angle: 1.5, lift: 0, lines: 4 }],
    ['chimney', { x: 818, y: 134 }, { angle: 0, lift: 110, lines: 2 }],
    // ow-15. With motion on a haystack shivers 3 degrees and the well throws twelve drops; still, the haystack sheds a little straw and a ring of light comes and goes on the water.
    ['haystack', { x: 902, y: 1710 }, { angle: 1.5, lift: 0, lines: 4 }],
    ['well', { x: -172, y: 2034 }, { angle: 0, lift: 0, lines: 1 }],
  ] as [string, Pt, { angle: number; lift: number; lines: number }][]) {
    test(`the ${name} answers a touch with a small movement, and then nothing keeps moving`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const thing = WORLD_THINGS.find((t) => Math.abs(at.x - t.area.x) <= t.area.width / 2 && Math.abs(at.y - t.area.y) <= t.area.height / 2);
      expect(thing, `the ${name} is one of the things that answer a tap`).toBeDefined();
      await leftAt(page, thing!.node);
      await page.goto('./');
      await expectScene(page, 'home');
      const game = page.locator('#game');
      await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[thing!.node]));
      await mapSettled(page);
      await expect(game).toHaveAttribute('data-things-tapped', 'none');
      const s = toScreen(at);
      await tapDesign(page, s.x - Number(await game.getAttribute('data-cam-x')), s.y - Number(await game.getAttribute('data-cam-y')));
      await expect(game).toHaveAttribute('data-things-tapped', new RegExp(`^${thing!.id}/`));
      const moving = () =>
        page.evaluate(() => {
          try {
            return (window as unknown as { __klaTweens(): { targets: string[] }[] }).__klaTweens().map((t) => t.targets.join('+'));
          } catch {
            return ['a chain of tweens']; // the probe cannot read a chain while it runs (it has no targets of its own)
          }
        });
      // How far it really got, as drawn (src/scenes/lantern/southThings.ts): it moved, and only a little.
      await expect(game).toHaveAttribute('data-thing-moved', new RegExp(`^${thing!.id}/`), { timeout: waitFor(10_000) });
      const [angle, lift, lines] = (await game.getAttribute('data-thing-moved'))!.split(':')[1]!.split(',').map((v) => Number.parseFloat(v)) as [number, number, number];
      // All the well does on a still device is that one ring of light, which stays where it is.
      expect(name === 'well' ? lines : angle + lift, 'it answers').toBeGreaterThan(0);
      expect(angle, 'degrees').toBeLessThanOrEqual(most.angle);
      expect(lift, 'px').toBeLessThanOrEqual(most.lift);
      expect(lines, 'rings, ripples or puffs').toBe(most.lines);
      await expect.poll(moving, { timeout: waitFor(10_000) }).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});

test.describe('a fresh install', () => {
  test('holds the open tiles, small, no other tile and no sharp one, and is at most 51 MB and 590 files (ow-07 AC1; 48.5 MB and 570 before the islands, ow-22)', () => {
    // The build the test server is serving (playwright.config.ts builds `dist`).
    const urls = precacheUrls(readFileSync('dist/sw.js', 'utf8'));
    const tiles = (dir: string) => urls.filter((u) => u.includes(`/worlds/${dir}/`)).map((u) => /([^/]+)\.webp$/.exec(u)?.[1]).sort();
    const open = [-1, 0, 1, 2].flatMap((row) => [-2, -1, 0, 1, 2, 3, 4, 5, 6].map((col) => `c${col}r${row}`));
    expect(tiles('tiles2x')).toEqual([]); // they arrive in the background (packs.spec.ts)
    expect(tiles('tiles')).toEqual(open.filter((id) => id !== 'c0r0').sort()); // the village's small tile is its own picture
    const bytes = urls.reduce((n, u) => n + (existsSync(join('dist', u)) ? statSync(join('dist', u)).size : NaN), 0);
    expect(bytes, mb(bytes)).toBeLessThanOrEqual(51 * 1024 * 1024);
    expect(urls.length, 'files').toBeLessThanOrEqual(590);
  });

  test('works offline on the new land: the guide wakes by the pond with the tiles there, and goes into the farm shop', async ({ page, context }) => {
    const pond = (Object.keys(TRAIL_NODES) as TrailNode[]).find((id) => tileAt(TRAIL_NODES[id]).col === 1 && tileAt(TRAIL_NODES[id]).row === 2);
    expect(pond, 'a junction on the pond\'s tile').toBeDefined();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await leftAt(page, pond!);
    await page.goto('./?tiles=large');
    await expectScene(page, 'home');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    await page.goto('./?tiles=large');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-world-tile', 'c1r2');
    await expectGuideAtOrBeside(page, toScreen(TRAIL_NODES[pond!]));
    // The village is two tiles off: since ow-22 it is not loaded for a child who wakes here.
    await expect(game).toHaveAttribute('data-world-tiles', 'c0r1 c0r2 c1r1 c1r2 c2r1 c2r2', { timeout: waitFor(15_000) });

    const shop = spotFor('numbers', 'shape-shop')!.id as SignId;
    await openMap(page);
    await tapMapPlace(page, shop);
    await expect(game).toHaveAttribute('data-card', shop, { timeout: waitFor(40_000) });
    const held = ((await game.getAttribute('data-world-tiles')) ?? '').split(' ');
    expect(held.length, held.join(' ')).toBeLessThanOrEqual(16);
    await answerCard(page, 'go');
    await expect(game).toHaveAttribute('data-place', 'shape-shop', { timeout: waitFor(30_000) });
    await welcomed(page);
    expect(errors).toEqual([]);
    await context.setOffline(false);
  });
});
