import { test } from '@playwright/test';
import { rename } from 'node:fs/promises';
import { expectScene, tapDesign } from '../e2e/helpers';

const OUT = 'docs/media';
const SIZE = { width: 1180, height: 820 };

test('capture hub, door, stub world at 1180x820', async ({ browser }) => {
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir: `${OUT}/tmp`, size: SIZE } });
  const page = await context.newPage();
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/01-hub.png` });

  await tapDesign(page, 600, 650); // walk around a bit
  await page.waitForTimeout(900);
  await tapDesign(page, 1116, 64); // mute on
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/02-hub-muted.png` });
  await tapDesign(page, 1116, 64); // mute off

  await tapDesign(page, 940, 480); // door
  await expectScene(page, 'world:stub');
  await page.waitForTimeout(800);
  await tapDesign(page, 840, 560); // activity spot
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `${OUT}/03-stub-world.png` });

  await tapDesign(page, 140, 540); // home
  await expectScene(page, 'hub');
  await page.waitForTimeout(800);

  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/walkthrough.webm`);
});
