import { test, type Browser, type Page } from '@playwright/test';
import { expectScene, openMap, passGate, SPOTS, tapDesign, tapSpot } from '../e2e/helpers';
import { whoRow } from '../../src/core/whoLayout';

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };

const FAMILY = {
  v: 2,
  current: 'c1',
  children: [
    {
      id: 'c1',
      badge: 'fox',
      name: 'Ada',
      done: ['letters/find-letter', 'letters/missing-letter', 'christmas/tree', 'hanukkah/menorah'],
      skills: {
        'letters/find-letter': { level: 2, best: 2, rounds: ['first', 'first', 'first'], since: 0, day: '2026-12-02' },
        'letters/missing-letter': { level: 1, best: 1, rounds: ['first', 'hint'], since: 1, day: '2026-12-01' },
        'hanukkah/menorah': { level: 0, best: 0, rounds: ['first'], since: 1, day: '2026-11-30' },
      },
    },
    { id: 'c2', badge: 'owl', name: 'Sam', band: 'a', done: [] },
    { id: 'c3', badge: 'turtle', done: ['kwanzaa/kinara'] },
  ],
};

/**
 * Open the game in a fresh context. `date` fixes the device date (for the season); leave it out when the
 * capture needs tweens, because Phaser times its tweens with Date.now, which a fixed clock stops.
 */
async function open(browser: Browser, date: string | null, data?: unknown): Promise<Page> {
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true });
  await context.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
  });
  if (data) {
    await context.addInitScript((json) => {
      if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
    }, JSON.stringify(data));
  }
  const page = await context.newPage();
  if (date) await page.clock.setFixedTime(new Date(date));
  await page.goto('./');
  return page;
}

test('capture K4: two-lane hub, map, badge picker, children and the Progress page, at 1180x820', async ({ browser }) => {
  test.setTimeout(180_000);

  // Winter: Nubbin starts on Winter Lane, with snow and lights.
  let page = await open(browser, '2026-12-10T10:00:00');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/k4-01-hub-winter-lane.png` });
  await page.context().close();

  // The rest of the year: Learning Lane.
  page = await open(browser, '2027-06-15T10:00:00');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/k4-02-hub-learning-lane.png` });
  await page.context().close();

  // Three children: the picker at launch, then the map with Ada's stars.
  page = await open(browser, null, FAMILY);
  await page.locator('#game[data-who="1"]').waitFor({ timeout: 10_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/k4-03-who-is-playing.png` });
  await tapDesign(page, whoRow(3).at[0].x, whoRow(3).at[0].y); // Ada's fox
  await page.locator('#game[data-who="0"]').waitFor();
  await expectScene(page, 'hub');
  await page.waitForTimeout(600);
  await openMap(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/k4-04-map.png` });
  await tapSpot(page, SPOTS.mapClose);

  // Grown-ups: children and settings, then the Progress page.
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/k4-05-parent-children.png`, fullPage: true });
  await page.locator('#parent [data-view="progress"]').click();
  await page.locator('#game[data-parent="progress"]').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/k4-06-progress-page.png`, fullPage: true });
  await page.context().close();
});
