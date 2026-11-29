import { expect, test, type Page } from '@playwright/test';
import { rename } from 'node:fs/promises';
import { HOLDERS } from '../../src/core/hanukkah/menorah';
import { LETTER_MOVE, type Letter, type Move } from '../../src/core/hanukkah/dreidel';
import { DREIDEL_PAGE, inside, regionAt } from '../../src/core/hanukkah/coloring';
import { APPLESAUCE, BOWL, cardFor, crayonAt, DREIDEL, holderTap, latkeAt, pagePoint, POTATO, SHAMASH_TAP, SPOON, type Pt } from '../../src/scenes/activities/layout';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { expectScene, SPOTS, tapDesign, tapSpot } from '../e2e/helpers';

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };
const DOOR: Pt = { x: 750, y: 520 };
const STARS = { menorah: { x: 590, y: 470 }, dreidel: { x: 420, y: 750 }, latkes: { x: 810, y: 520 }, coloring: { x: 1010, y: 660 } };
const KIND = { menorah: 'menorah', dreidel: 'dreidel', latkes: 'latkes', coloring: 'hanukkah-coloring' };
/** The panel's big end star (ActivityScene.finish). */
const END_STAR: Pt = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 + 40 };

const tap = (page: Page, p: Pt) => tapDesign(page, p.x, p.y);
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` });

async function open(page: Page, game: keyof typeof STARS): Promise<void> {
  await tap(page, STARS[game]);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${KIND[game]}:play`, { timeout: 10_000 });
  await page.waitForTimeout(700);
}

async function collect(page: Page, game: keyof typeof STARS, name?: string): Promise<void> {
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${KIND[game]}:done`, { timeout: 20_000 });
  await page.waitForTimeout(900); // the star grows in
  if (name) await shot(page, name);
  await tap(page, END_STAR);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', 'none', { timeout: 15_000 });
  await page.waitForTimeout(2600); // star flies to the counter, the surprise pops in, Nubbin dances
}

/** A point well inside a coloring region. */
function pointIn(id: string): Pt {
  const region = DREIDEL_PAGE.regions.find((r) => r.id === id)!;
  const xs = region.points.map((p) => p[0]);
  const ys = region.points.map((p) => p[1]);
  let best = { x: 0, y: 0, m: -1 };
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 4) {
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += 4) {
      if (!inside([x, y], region.points) || regionAt(DREIDEL_PAGE, [x, y])?.id !== id) continue;
      let m = 0;
      while (m < 30 && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([dx, dy]) => regionAt(DREIDEL_PAGE, [x + dx, y + dy])?.id === id)) m += 2;
      if (m > best.m) best = { x, y, m };
    }
  }
  return pagePoint(best.x, best.y);
}

test('capture the Hanukkah world and its four activities (Easy), at 1180x820', async ({ browser }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp`, size: SIZE } });
  // Headless Chromium has no voices; a stand-in "speaks" each line for 1.2 s so Nubbin talks and lines chain.
  await context.addInitScript(() => {
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 1200);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  });
  const page = await context.newPage();
  const g = page.locator('#game');
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(800);
  await shot(page, '10-hub-three-doors');

  await tap(page, DOOR);
  await expectScene(page, 'world:hanukkah');
  await page.waitForTimeout(2000);
  await shot(page, '11-hanukkah-world');

  // Menorah: three nights in Easy.
  await open(page, 'menorah');
  await shot(page, '12-menorah-start');
  for (const night of [1, 2, 3]) {
    await expect(g).toHaveAttribute('data-menorah', `${night}|shamash|${night}|0`, { timeout: 15_000 });
    await page.waitForTimeout(300);
    await tap(page, SHAMASH_TAP);
    await page.waitForTimeout(500);
    for (let i = 0; i < night; i++) {
      await tap(page, holderTap(HOLDERS - night + i));
      await page.waitForTimeout(450);
    }
    if (night === 2) await shot(page, '13-menorah-night-two');
  }
  await collect(page, 'menorah', '14-menorah-done-star');
  await shot(page, '15-world-menorah-surprise');

  // Dreidel: four spins.
  await open(page, 'dreidel');
  for (let spin = 0; spin < 4; spin++) {
    await expect(g).toHaveAttribute('data-dreidel', /^spin\|/, { timeout: 10_000 });
    await page.waitForTimeout(500);
    await tap(page, DREIDEL);
    await expect(g).toHaveAttribute('data-dreidel', /^move\|[a-z]+\|/, { timeout: 5_000 });
    await page.waitForTimeout(900);
    const [, letter, list] = (await g.getAttribute('data-dreidel'))!.split('|');
    const choices = list.split(',') as Move[];
    if (spin === 0) await shot(page, '16-dreidel-landed');
    await tap(page, cardFor(LETTER_MOVE[letter as Letter], choices));
    await page.waitForTimeout(800);
  }
  await collect(page, 'dreidel', '17-dreidel-done');

  // Latkes.
  await open(page, 'latkes');
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) {
    await tap(page, POTATO);
    await page.waitForTimeout(250);
  }
  await tap(page, BOWL);
  await page.waitForTimeout(600);
  for (let i = 0; i < 3; i++) {
    await tap(page, SPOON);
    await page.waitForTimeout(300);
  }
  await expect(g).toHaveAttribute('data-latkes', 'fry|golden,golden,golden', { timeout: 10_000 });
  await page.waitForTimeout(300);
  await shot(page, '18-latkes-golden');
  for (let i = 0; i < 3; i++) {
    await tap(page, latkeAt(i, 3));
    await page.waitForTimeout(300);
  }
  await expect(g).toHaveAttribute('data-latkes', /^topping\|/, { timeout: 10_000 });
  await page.waitForTimeout(600);
  await tap(page, APPLESAUCE);
  await collect(page, 'latkes', '19-latkes-done');

  // Coloring.
  await open(page, 'coloring');
  const crayons = ['sun', 'portal', 'coral', 'leaf', 'lilac', 'night'] as const;
  for (const [i, region] of DREIDEL_PAGE.regions.entries()) {
    await tap(page, crayonAt(crayons[i % crayons.length]));
    await page.waitForTimeout(200);
    await tap(page, pointIn(region.id));
    await page.waitForTimeout(350);
    if (i === Math.floor(DREIDEL_PAGE.regions.length / 2)) await shot(page, '20-coloring');
  }
  await collect(page, 'coloring', '21-coloring-done');
  await expect(g).toHaveAttribute('data-stars', '4');
  await shot(page, '22-hanukkah-all-stars');

  await tapSpot(page, SPOTS.book);
  await page.waitForTimeout(900);
  await shot(page, '23-sticker-book-hanukkah');
  await tapSpot(page, SPOTS.bookClose);
  await page.waitForTimeout(600);

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/hanukkah.webm`);
});
