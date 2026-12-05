import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { HOLDERS } from '../../src/core/hanukkah/menorah';
import { LETTER_MOVE, type Letter, type Move } from '../../src/core/hanukkah/dreidel';
import { DREIDEL_PAGE, inside, regionAt, type ColoringPage } from '../../src/core/hanukkah/coloring';
import {
  APPLESAUCE,
  BOWL,
  cardFor,
  crayonAt,
  DREIDEL,
  holderTap,
  latkeAt,
  pagePoint,
  POTATO,
  SHAMASH_TAP,
  SPOON,
  type Pt,
} from '../../src/scenes/activities/layout';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { expectScene, recordSpeech, spoken, tapDesign, enterPlace } from './helpers';

const lines = JSON.parse(readFileSync('content/lines/hanukkah.json', 'utf8')).lines as Record<string, { text: string }>;
const say = (key: string) => lines[key].text;

/** The four activity stars in the Hanukkah world (src/core/worlds.ts). */
const STARS: Record<'menorah' | 'dreidel' | 'latkes' | 'coloring', Pt> = {
  menorah: { x: 590, y: 470 },
  dreidel: { x: 420, y: 750 },
  latkes: { x: 810, y: 520 },
  coloring: { x: 1010, y: 660 },
};
/** The activity kind each spot opens (data-activity is "<kind>:play", then "<kind>:done"). */
const KIND: Record<keyof typeof STARS, string> = { menorah: 'menorah', dreidel: 'dreidel', latkes: 'latkes', coloring: 'hanukkah-coloring' };

const tap = (page: Page, p: Pt) => tapDesign(page, p.x, p.y);
const attr = (page: Page, name: string) => page.locator('#game').getAttribute(`data-${name}`);

async function setMode(page: Page, mode: 'easy' | 'hard'): Promise<void> {
  await page.evaluate((m) => localStorage.setItem('kla.progress', JSON.stringify({ v: 1, mode: m, done: [] })), mode);
  await page.reload();
}

async function openActivity(page: Page, game: keyof typeof STARS, mode: 'easy' | 'hard' = 'easy'): Promise<void> {
  await page.goto('./');
  await expectScene(page, 'hub');
  if (mode === 'hard') {
    await setMode(page, 'hard');
    await expectScene(page, 'hub');
  }
  await enterPlace(page, 'hanukkah');
  await expectScene(page, 'world:hanukkah');
  await tap(page, STARS[game]);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${KIND[game]}:play`, { timeout: waitFor(10_000) });
}

/** Wait for the done star and the panel closing itself, back in the world: the star, saved on the device. */
async function collectStar(page: Page, game: keyof typeof STARS): Promise<void> {
  const g = page.locator('#game');
  // The panel closes by itself after the done line. (Not tapping the star: it can race the close and land on a world star.)
  // `:done` lasts only as long as that line, so by the time the test looks the panel may already be shut: accept either.
  // The star and the saved "done" below prove the game was finished, not closed early.
  await expect(g).toHaveAttribute('data-activity', new RegExp(`^(${KIND[game]}:done|none)$`), { timeout: waitFor(15_000) });
  await expect(g).toHaveAttribute('data-activity', 'none', { timeout: waitFor(15_000) });
  await expect(g).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
  expect(saved.children[0].done).toEqual([`hanukkah/${game}`]);
}

/** A point well inside a coloring region (and not inside any region listed before it). */
function pointIn(page: ColoringPage, id: string): Pt {
  const region = page.regions.find((r) => r.id === id)!;
  const xs = region.points.map((p) => p[0]);
  const ys = region.points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best: { p: Pt; margin: number } | null = null;
  for (let x = x0; x <= x1; x += 4) {
    for (let y = y0; y <= y1; y += 4) {
      if (!inside([x, y], region.points) || regionAt(page, [x, y])?.id !== id) continue;
      // Prefer points with room around them, so a tap lands in the part, not on its edge.
      let margin = 0;
      while (margin < 30 && [[margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([dx, dy]) => regionAt(page, [x + dx, y + dy])?.id === id)) margin += 2;
      if (!best || margin > best.margin) best = { p: { x, y }, margin };
    }
  }
  if (!best) throw new Error(`no tap point in ${id}`);
  return pagePoint(best.p.x, best.p.y);
}

test.describe('Hanukkah world', () => {
  test('the hub has a door to the Hanukkah world at night, with stars to find', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    await enterPlace(page, 'hanukkah');
    await expectScene(page, 'world:hanukkah');
    await expect.poll(() => spoken(page), { timeout: waitFor(15_000) }).toContain(say('arrive')); // said 900 ms after arriving, on the game clock
  });

  test('menorah, Easy: light the shamash first, then night 1, 2 and 3; a wrong tap gets a hint', async ({ page }) => {
    test.setTimeout(waitFor(120_000)); // the map walk in plus a full game; the shared build box is often heavily loaded
    await recordSpeech(page);
    await openActivity(page, 'menorah');
    const g = page.locator('#game');
    await expect(g).toHaveAttribute('data-menorah', '1|shamash|1|0');

    // A candle before the shamash: a gentle hint, nothing lit.
    await tap(page, holderTap(HOLDERS - 1));
    await expect.poll(() => spoken(page)).toContain(say('menorah.hint.shamash-first'));
    await expect(g).toHaveAttribute('data-menorah', '1|shamash|1|0');

    for (const night of [1, 2, 3]) {
      await expect(g).toHaveAttribute('data-menorah', `${night}|shamash|${night}|0`, { timeout: waitFor(10_000) });
      await tap(page, SHAMASH_TAP);
      await expect(g).toHaveAttribute('data-menorah', `${night}|light|${night}|0`);
      // Easy: any order. Light them right to left here.
      for (let i = 0; i < night; i++) {
        await tap(page, holderTap(HOLDERS - 1 - i));
        await expect(g).toHaveAttribute('data-menorah', new RegExp(`^${night}\\|(light|finished)\\|${night}\\|${i + 1}$`));
      }
    }
    // Collect first: the done state lasts only as long as the done line (300 ms with the stand-in voice),
    // so polling for the line first can miss it.
    await collectStar(page, 'menorah');
    expect(await spoken(page)).toEqual(expect.arrayContaining([say('count.3'), say('menorah.done')]));
  });

  test('menorah, Hard: candles go in from the right and are lit from the left (newest first)', async ({ page }) => {
    test.setTimeout(waitFor(120_000)); // the map walk in plus a full game; the shared build box is often heavily loaded
    await recordSpeech(page);
    await openActivity(page, 'menorah', 'hard');
    const g = page.locator('#game');

    for (let n = 0; n < 2; n++) {
      await expect(g).toHaveAttribute('data-menorah', /^\d\|place\|0\|0$/, { timeout: waitFor(10_000) });
      const night = Number((await attr(page, 'menorah'))!.split('|')[0]);
      // Placing from the left is a slip: candles go in from the right.
      if (n === 0) {
        await tap(page, holderTap(0));
        await expect.poll(() => spoken(page)).toContain(say('menorah.hint.from-right'));
      }
      for (let i = 0; i < night; i++) await tap(page, holderTap(HOLDERS - 1 - i));
      await expect(g).toHaveAttribute('data-menorah', `${night}|shamash|${night}|0`);
      await tap(page, SHAMASH_TAP);
      await expect(g).toHaveAttribute('data-menorah', `${night}|light|${night}|0`);
      // Lighting the rightmost first is a slip: the newest candle (leftmost) is lit first.
      if (n === 0) {
        await tap(page, holderTap(HOLDERS - 1));
        await expect.poll(() => spoken(page)).toContain(say('menorah.hint.from-left'));
        await expect(g).toHaveAttribute('data-menorah', `${night}|light|${night}|0`);
      }
      for (let h = HOLDERS - night; h < HOLDERS; h++) await tap(page, holderTap(h));
      await expect(g).toHaveAttribute('data-menorah', new RegExp(`^${night}\\|(light|finished)\\|${night}\\|${night}$`));
    }
    await collectStar(page, 'menorah');
  });

  test('dreidel, Easy: spin, hear the letter, tap what it means, for all four letters', async ({ page }) => {
    test.setTimeout(waitFor(120_000)); // the map walk in plus a full game; the shared build box is often heavily loaded
    await recordSpeech(page);
    await openActivity(page, 'dreidel');
    const g = page.locator('#game');
    let slipped = false;

    for (let spin = 0; spin < 4; spin++) {
      await expect(g).toHaveAttribute('data-dreidel', /^spin\|/, { timeout: waitFor(10_000) });
      await page.waitForTimeout(300); // cards from the last turn tidy away
      await tap(page, DREIDEL);
      await expect(g).toHaveAttribute('data-dreidel', /^move\|[a-z]+\|/, { timeout: waitFor(5_000) });
      const [, letter, choiceList] = (await attr(page, 'dreidel'))!.split('|');
      const choices = choiceList.split(',') as Move[];
      const right = LETTER_MOVE[letter as Letter];
      expect(choices).toContain(right);
      await expect.poll(() => spoken(page)).toContain(say(`dreidel.letter.${letter}`));
      await page.waitForTimeout(400); // the cards pop in

      if (!slipped) {
        // A wrong picture: Nubbin says what the letter means, and the turn waits.
        slipped = true;
        await tap(page, cardFor(choices.find((m) => m !== right)!, choices));
        await expect.poll(() => spoken(page)).toContain(say(`dreidel.means.${letter}`));
        await expect(g).toHaveAttribute('data-dreidel', new RegExp(`^move\\|${letter}\\|`));
      }
      await tap(page, cardFor(right, choices));
    }
    await expect(g).toHaveAttribute('data-dreidel', /^finished\|/);
    await expect.poll(() => spoken(page)).toContain(say('dreidel.miracle'));
    await collectStar(page, 'dreidel');
  });

  test('latkes, Easy: grate, mix, scoop three, flip each when golden, add a topping', async ({ page }) => {
    test.setTimeout(waitFor(120_000)); // the map walk in plus a full game; the shared build box is often heavily loaded
    await recordSpeech(page);
    await openActivity(page, 'latkes');
    const g = page.locator('#game');
    await expect.poll(() => spoken(page)).toContain(say('latkes.safe'));

    // Out of order: a hint names the step to do now.
    await tap(page, SPOON);
    await expect.poll(() => spoken(page)).toContain(say('latkes.hint.now-grate'));

    for (let i = 0; i < 3; i++) await tap(page, POTATO);
    await expect(g).toHaveAttribute('data-latkes', /^mix\|/);
    await tap(page, BOWL);
    await expect(g).toHaveAttribute('data-latkes', /^scoop\|/);
    for (let i = 0; i < 3; i++) await tap(page, SPOON);
    // Three latkes in the pan; on a slow machine the first can already be golden by the time we look.
    await expect(g).toHaveAttribute('data-latkes', /^fry\|(pale|golden),(pale|golden),(pale|golden)$/);

    // (Flipping too early is a rule test: tests/unit/hanukkah.test.ts. Here the timing would be flaky.)
    await expect(g).toHaveAttribute('data-latkes', 'fry|golden,golden,golden', { timeout: waitFor(8_000) });
    for (let i = 0; i < 3; i++) await tap(page, latkeAt(i, 3));
    await expect(g).toHaveAttribute('data-latkes', /^fry\|(flipped|cooked),(flipped|cooked),(flipped|cooked)$/);
    await expect(g).toHaveAttribute('data-latkes', /^topping\|cooked,cooked,cooked$/, { timeout: waitFor(8_000) });
    await tap(page, APPLESAUCE);
    await collectStar(page, 'latkes');
  });

  test('coloring, Easy: tapping off the picture hints; coloring every part gives the star', async ({ page }) => {
    test.setTimeout(waitFor(120_000)); // the map walk in plus a full game; the shared build box is often heavily loaded
    await recordSpeech(page);
    await openActivity(page, 'coloring');
    const g = page.locator('#game');
    const total = DREIDEL_PAGE.regions.length;
    await expect(g).toHaveAttribute('data-coloring', `night|0/${total}`);

    // A corner of the paper, outside the picture.
    await tap(page, pagePoint(-10, -10));
    await expect.poll(() => spoken(page)).toContain(say('coloring.hint.tap-picture'));

    const crayons = ['sun', 'portal', 'coral', 'leaf', 'lilac', 'night'] as const;
    for (const [i, region] of DREIDEL_PAGE.regions.entries()) {
      const c = crayons[i % crayons.length];
      await tap(page, crayonAt(c));
      await tap(page, pointIn(DREIDEL_PAGE, region.id));
      await expect(g).toHaveAttribute('data-coloring', `${c}|${i + 1}/${total}`);
    }
    await collectStar(page, 'coloring');
  });

  test('switching to Hard in the panel restarts the activity; closing before the end gives no star', async ({ page }) => {
    await recordSpeech(page);
    await openActivity(page, 'latkes');
    const g = page.locator('#game');
    await tap(page, POTATO);
    await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
    await expect(g).toHaveAttribute('data-mode', 'hard');
    await expect(g).toHaveAttribute('data-latkes', /^grate\|/);
    // The Hard line first, then the activity's own start (said by its start step, not cut off).
    await expect.poll(() => spoken(page), { timeout: waitFor(10_000) }).toEqual(expect.arrayContaining([say('latkes.safe')]));
    await tap(page, POTATO);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(g).toHaveAttribute('data-activity', 'none');
    await expectScene(page, 'world:hanukkah');
    await page.waitForTimeout(800);
    await expect(g).toHaveAttribute('data-stars', '0');
  });
});
