import { test } from '@playwright/test';
import { rename } from 'node:fs/promises';
import { expectScene, tapDesign } from '../e2e/helpers';

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };

test('capture the default look: hub, guide talking, world, at 1180x820', async ({ browser }) => {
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

  await tapDesign(page, 940, 480); // door
  await expectScene(page, 'world:stub');
  await page.waitForTimeout(1800);
  await tapDesign(page, 840, 560); // activity spot
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/04-world.png` });

  await page.waitForTimeout(1000);
  await tapDesign(page, 140, 540); // home
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/walkthrough.webm`);
});
