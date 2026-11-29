import { test } from '@playwright/test';
import { rename } from 'node:fs/promises';
import { expectScene, passGate, SPOTS, tapDesign, tapSpot } from '../e2e/helpers';

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };

test('capture the default look: hub, guide, world stars, sticker book, grown-ups area, at 1180x820', async ({ browser }) => {
  test.setTimeout(90_000);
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

  await tapSpot(page, SPOTS.hubDoor);
  await expectScene(page, 'world:stub');
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/04-world.png` });

  await tapSpot(page, SPOTS.star1); // Nubbin walks over: star, sticker, surprise flowers, a dance
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/05-world-star-earned.png` });
  await page.waitForTimeout(1500);
  await tapSpot(page, SPOTS.star2);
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
});
