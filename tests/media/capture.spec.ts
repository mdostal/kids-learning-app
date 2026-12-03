import { expect, test } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { earnStar, expectScene, openActivity, passGate, SPOTS, tapDesign, tapSpot, enterPlace } from '../e2e/helpers';

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };

test('capture the default look: hub, guide, world stars, sticker book, grown-ups area, at 1180x820', async ({ browser }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp`, size: SIZE } });
  // Headless Chromium has no voices; a stand-in "speaks" each line for 1.6 s so the talking guide shows up.
  await context.addInitScript(() => {
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 1600);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  });
  const page = await context.newPage();
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/01-hub.png` });

  await tapDesign(page, 600, 700); // first tap: Nubbin walks and says hello
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/02-guide-talking.png` });
  await page.waitForTimeout(1200);

  await tapDesign(page, 1116, 64); // mute on
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/03-hub-muted.png` });
  await tapDesign(page, 1116, 64); // mute off

  await enterPlace(page, 'letters');
  await expectScene(page, 'world:letters');
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/04-world.png` });

  await earnStar(page, SPOTS.star1); // find the letter, then: star, sticker, surprise flowers, a dance
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/05-world-star-earned.png` });
  await page.waitForTimeout(1500);
  await earnStar(page, SPOTS.star2);
  await page.waitForTimeout(3000);

  await tapSpot(page, SPOTS.book);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/06-sticker-book.png` });
  await page.waitForTimeout(800);
  await tapSpot(page, SPOTS.bookClose);
  await page.waitForTimeout(600);

  await tapSpot(page, SPOTS.homeDoor);
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/07-hub-door-stars.png` });

  await tapSpot(page, SPOTS.grownUp);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/08-grown-up-gate.png` });
  await passGate(page);
  await page.locator('#parent [data-mode="hard"]').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/09-parent-settings.png` });
  await page.locator('#parent [data-mode="easy"]').click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Back to play' }).click();
  await page.waitForTimeout(1000);

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/walkthrough.webm`);
  await rm(`${OUT}/tmp`, { recursive: true, force: true });
});

/** Taps the right answer the activity marks in data-target, `times` times (or until it ends). */
async function tapTargets(page: import('@playwright/test').Page, times: number, wait = 700): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < times; i++) {
    if (!(await game.getAttribute('data-activity'))?.endsWith(':play')) return;
    const t = await game.getAttribute('data-target');
    if (t) {
      const [x, y] = t.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(wait);
  }
}

async function waitClosed(page: import('@playwright/test').Page): Promise<void> {
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(1800);
}

test('capture the Christmas world and its five activities at 1180x820', async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-xmas`, size: SIZE } });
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
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(800);
  await enterPlace(page, 'christmas');
  await expectScene(page, 'world:christmas');
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${OUT}/christmas-01-world.png` });

  // Decorate the tree: one right, one wrong (gentle hint), then the rest.
  await tapDesign(page, 220, 690);
  await page.locator('#game[data-activity="decorate:play"]').waitFor();
  await page.waitForTimeout(1500);
  await tapTargets(page, 1);
  const t = (await page.locator('#game').getAttribute('data-target'))!;
  const wrong = [720, 860, 1000].find((x) => !t.startsWith(`${x},`))!;
  await tapDesign(page, wrong, 420);
  await page.waitForTimeout(300);
  await tapDesign(page, wrong, 420);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/christmas-02-decorate-hint.png` });
  await page.waitForTimeout(1200);
  await tapTargets(page, 1);
  await page.waitForTimeout(500);
  await tapTargets(page, 1);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/christmas-03-decorate-star.png` });
  await waitClosed(page);
  await page.screenshot({ path: `${OUT}/christmas-04-world-star-earned.png` });

  await tapDesign(page, 540, 660);
  await page.locator('#game[data-activity="count:play"]').waitFor();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/christmas-05-count-easy.png` });
  await tapTargets(page, 6, 1100);
  await waitClosed(page);

  // Presents in Hard: the child switches at the activity (three stars).
  await tapDesign(page, 720, 540);
  await page.locator('#game[data-activity="presents:play"]').waitFor();
  await page.waitForTimeout(800);
  await tapDesign(page, 330, 178);
  await page.locator('#game[data-mode="hard"]').waitFor();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/christmas-06-presents-hard.png` });
  await tapTargets(page, 8, 1200);
  await waitClosed(page);

  await tapDesign(page, 900, 650);
  await page.locator('#game[data-activity="maze:play"]').waitFor();
  await page.waitForTimeout(800);
  await tapTargets(page, 6, 350);
  await page.screenshot({ path: `${OUT}/christmas-07-maze-hard.png` });
  await tapTargets(page, 40, 350);
  await waitClosed(page);

  // Back to Easy for the coloring page.
  await tapDesign(page, 1040, 560);
  await page.locator('#game[data-activity="coloring:play"]').waitFor();
  await page.waitForTimeout(800);
  await tapDesign(page, 230, 178);
  await page.locator('#game[data-mode="easy"]').waitFor();
  await page.waitForTimeout(1000);
  for (const [crayon, taps] of [
    [6, 1], // brown trunk
    [5, 1], // green tree
    [2, 1], // yellow star
    [1, 1], // blue present
  ] as const) {
    const at = { x: crayon < 4 ? 120 : 220, y: 310 + (crayon % 4) * 125 };
    await tapDesign(page, at.x, at.y);
    await page.waitForTimeout(300);
    for (let i = 0; i < taps; i++) await tapTargets(page, 1, 400);
  }
  await page.screenshot({ path: `${OUT}/christmas-08-coloring.png` });
  await tapDesign(page, 120, 310); // red crayon for the bow
  await page.waitForTimeout(300);
  await tapTargets(page, 1, 400);
  await waitClosed(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/christmas-09-all-stars.png` });

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/christmas.webm`);
  await rm(`${OUT}/tmp-xmas`, { recursive: true, force: true });
});

test('capture the Kwanzaa world and its four activities at 1180x820', async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-kwanzaa`, size: SIZE } });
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
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/kwanzaa-01-hub-door.png` });
  await enterPlace(page, 'kwanzaa');
  await expectScene(page, 'world:kwanzaa');
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${OUT}/kwanzaa-02-world.png` });

  // Light the kinara: a candle out of turn first (gentle hint, then glow), then all seven.
  await tapDesign(page, 240, 670);
  await page.locator('#game[data-activity="kinara:play"]').waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/kwanzaa-03-kinara-easy.png` });
  await tapDesign(page, 275, 475);
  await page.waitForTimeout(300);
  await tapDesign(page, 905, 475);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/kwanzaa-04-kinara-hint.png` });
  await page.waitForTimeout(1200);
  await tapTargets(page, 4, 900);
  await page.screenshot({ path: `${OUT}/kwanzaa-05-kinara-lighting.png` });
  await tapTargets(page, 3, 900);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/kwanzaa-06-kinara-star.png` });
  await waitClosed(page);

  await tapDesign(page, 520, 640);
  await page.locator('#game[data-activity="harvest:play"]').waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/kwanzaa-07-harvest-easy.png` });
  await tapTargets(page, 1, 1300);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/kwanzaa-08-harvest-fruit.png` });
  await tapTargets(page, 4, 1300);
  await waitClosed(page);

  // The bead pattern in Hard: the child switches at the activity.
  await tapDesign(page, 780, 560);
  await page.locator('#game[data-activity="pattern:play"]').waitFor();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/kwanzaa-09-pattern-easy.png` });
  await tapDesign(page, 330, 178);
  await page.locator('#game[data-mode="hard"]').waitFor();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/kwanzaa-10-pattern-hard.png` });
  await tapTargets(page, 4, 1300);
  await waitClosed(page);

  // Back to Easy for the coloring page; then Hard to show the candles left to color.
  await tapDesign(page, 1000, 650);
  await page.locator('#game[data-activity="coloring:play"]').waitFor();
  await page.waitForTimeout(800);
  await tapDesign(page, 230, 178);
  await page.locator('#game[data-mode="easy"]').waitFor();
  await page.waitForTimeout(1000);
  for (const crayon of [5, 4, 3]) {
    const at = { x: crayon < 4 ? 120 : 220, y: 310 + (crayon % 4) * 125 };
    await tapDesign(page, at.x, at.y);
    await page.waitForTimeout(300);
    await tapTargets(page, 1, 400);
  }
  await page.screenshot({ path: `${OUT}/kwanzaa-11-coloring.png` });
  await tapDesign(page, 120, 310);
  await page.waitForTimeout(300);
  await tapTargets(page, 4, 400);
  await waitClosed(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/kwanzaa-12-all-stars.png` });

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/kwanzaa.webm`);
  await rm(`${OUT}/tmp-kwanzaa`, { recursive: true, force: true });
});

test('capture the Letter Garden and its spelling activities across its zones at 1180x820', async ({ browser }) => {
  test.setTimeout(420_000);
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp-letters`, size: SIZE } });
  await context.addInitScript(() => {
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 900);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  });
  const page = await context.newPage();
  const game = page.locator('#game');
  const shot = (name: string) => page.screenshot({ path: `${OUT}/letters-${name}.png` });
  const open = async (x: number, y: number, kind: string) => {
    await openActivity(page, { x, y }, kind);
    await page.waitForTimeout(1200);
  };
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(800);
  await tapDesign(page, 600, 700); // first tap: Nubbin says hello
  await page.waitForTimeout(2500);
  await enterPlace(page, 'letters');
  await expectScene(page, 'world:letters');
  await page.waitForTimeout(2200);
  await shot('01-world');

  // Find the letter (Easy): the sign shows the letter; a wrong flower gets a hint.
  await open(190, 690, 'find-letter');
  await shot('02-find-letter-easy');
  await tapTargets(page, 30, 900);
  await waitClosed(page);
  await shot('03-world-star-earned');

  // Walk on to the next zone (the next sign waits while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, 1110, 795);
    await expect(game).toHaveAttribute('data-scene', 'world:letters:block-bridge', { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
  await page.waitForTimeout(2200);
  // Spin the blocks (Easy): turn each block to its letter; a finished word gets the check and points.
  await open(470, 640, 'spin-blocks');
  await shot('04-spin-blocks-easy');
  for (let i = 0; i < 20 && (await game.getAttribute('data-check')) !== 'shown'; i++) {
    if (i === 1) await shot('05-spin-blocks-turning');
    await tapTargets(page, 1, 350);
  }
  await page.waitForTimeout(300);
  await shot('06-spin-blocks-check');
  // Hard: every block carries the whole alphabet, and the word only shows for a moment at the top level.
  await tapDesign(page, 330, 178);
  await page.locator('#game[data-mode="hard"]').waitFor();
  await page.waitForTimeout(1500);
  await shot('07-spin-blocks-hard');
  await tapDesign(page, 1075, 178); // close early, no star
  await page.waitForTimeout(1200);

  // Letter wheel (Hard spelling): no letters shown; pick each one from the whole alphabet.
  await open(820, 620, 'letter-wheel');
  await shot('08-letter-wheel');
  const want = (await game.getAttribute('data-target'))!;
  await tapDesign(page, want === '800,274' ? 1038 : 800, want === '800,274' ? 512 : 274); // a wrong letter (A or E): a gentle hint
  await page.waitForTimeout(600);
  await shot('09-letter-wheel-hint');
  await tapTargets(page, 2, 600);
  await shot('10-letter-wheel-filling');
  await tapTargets(page, 200, 500);
  await waitClosed(page);

  // Holiday words: the same blocks, on a sign in the holiday world's door color, with what the word means.
  await open(640, 500, 'holiday-words');
  await shot('14-holiday-words');
  await tapTargets(page, 200, 500);
  await waitClosed(page);
  // Walk on to the next zone (the next sign waits while Nubbin is still walking in).
  await expect(async () => {
    await tapDesign(page, 1110, 795);
    await expect(game).toHaveAttribute('data-scene', 'world:letters:picture-pond', { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
  await page.waitForTimeout(2200);
  // Picture and word: match each word card to its picture.
  await open(300, 520, 'picture-word');
  if ((await game.getAttribute('data-mode')) === 'hard') {
    await tapDesign(page, 230, 178); // back to Easy (the mode is saved, so it is still Hard from the blocks)
    await page.locator('#game[data-mode="easy"]').waitFor();
    await page.waitForTimeout(1500);
  }
  await shot('11-picture-word');
  await tapTargets(page, 3, 600);
  await shot('12-picture-word-placed');
  await tapTargets(page, 200, 500);
  await waitClosed(page);

  // Missing letter: pop the bubble that fills the gap.
  await open(560, 510, 'missing-letter');
  await shot('13-missing-letter');
  await tapTargets(page, 200, 900);
  await waitClosed(page);

  await page.waitForTimeout(1500);
  await shot('15-picture-pond-stars');

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/letters.webm`);
  await rm(`${OUT}/tmp-letters`, { recursive: true, force: true });
});
