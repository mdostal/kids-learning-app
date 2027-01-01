import { mkdirSync } from 'node:fs';
import { expectScene, holdDesign, mapSpot, openMap, tapMapPlace, welcomed } from './helpers';
import { expect, test, waitFor, type Page } from './test';

/*
 * Pictures to look at for "drawing lives in the orchard" (ow-14): Cloud Meadow's first room with the three signs
 * that stay, the same room for a child a grown-up has locked in (six signs), and the big map's cards for Cloud
 * Meadow and for Painting. Nothing is checked here but that each screen came up; tests/e2e/open-west.spec.ts
 * holds the rules. Run it when the room's signs or the cards change:
 *
 *   E2E_MEASURE=1 E2E_MEASURE_OUT=<folder> npx playwright test 'drawing-in-orchard'
 */
test.use({ pinLook: null });
test.setTimeout(waitFor(240_000));

const DIR = process.env.E2E_MEASURE_OUT ?? 'test-results/drawing-in-orchard';
const shot = async (page: Page, name: string): Promise<void> => {
  mkdirSync(DIR, { recursive: true });
  await page.screenshot({ path: `${DIR}/${name}.png` });
};

/** Into Cloud Meadow's first room by its pin, as a child goes. */
async function intoMeadow(page: Page): Promise<void> {
  const game = page.locator('#game');
  await page.goto('./');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(40_000) });
  const [x, y] = (await game.getAttribute('data-card-go'))!.split(',').map(Number);
  await holdDesign(page, x!, y!);
  await expectScene(page, 'world:calm');
  await welcomed(page);
}

test('the room: three signs', async ({ page }) => {
  await intoMeadow(page);
  await page.waitForTimeout(1500);
  await shot(page, 'room-three-signs');
});

test.describe('in Calm (nothing moves)', () => {
  test('the room: three signs, at rest', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], calm: true }] })));
    await intoMeadow(page);
    await page.waitForTimeout(1500);
    await shot(page, 'room-three-signs-calm');
  });
});

test('the room of a child locked to Cloud Meadow: six signs', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'world', worldId: 'calm' })));
  await page.goto('./');
  await expectScene(page, 'world:calm');
  await welcomed(page);
  await page.waitForTimeout(1500);
  await shot(page, 'room-locked-six-signs');
});

for (const pin of ['calm', 'painting'] as const) {
  test(`the big map: the card of ${pin}`, async ({ page }) => {
    const game = page.locator('#game');
    await page.goto('./');
    await expectScene(page, 'home');
    await openMap(page);
    const at = await mapSpot(page, pin);
    await holdDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-map-rooms', new RegExp(`^${pin}:`));
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    await page.waitForTimeout(1200);
    await shot(page, `map-card-${pin}`);
  });
}
