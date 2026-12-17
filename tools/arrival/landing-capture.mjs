#!/usr/bin/env node
/**
 * The arrival's landing frame (PANT-2725, tools/arrival/README.md step 1): opens the app with
 * `?arrival=landing` (the home map alone, held on ARRIVAL.landing at view zoom 1) at 1180x820 and
 * 1x, waits until the landing tiles are drawn, and saves the canvas as lossless WebP. When that is
 * over the 90 KB poster budget it steps down from q99 until it fits.
 *
 *   node tools/arrival/landing-capture.mjs [app url] [--out public/assets/lantern/arrival/landing.webp]
 *
 * The app url defaults to http://localhost:5173/ (`npm run dev`).
 */
import { chromium } from '@playwright/test';
import { statSync } from 'node:fs';
import sharp from 'sharp';

const VIEW = { width: 1180, height: 820 };
const BUDGET = 90 * 1024;

const args = process.argv.slice(2);
const at = args.indexOf('--out');
const out = at >= 0 ? args.splice(at, 2)[1] : 'public/assets/lantern/arrival/landing.webp';
const base = (args[0] ?? 'http://localhost:5173/').replace(/\/?$/, '/');

const browser = await chromium.launch();
let png;
try {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 1, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}?arrival=landing&dpr=1`);
  // Ready for a whole second (large tiles are checked every 250 ms, so a late swap shows up as loading).
  for (let i = 0, ready = 0; ready < 4; i++) {
    if (i > 240) throw new Error('the landing tiles never finished loading');
    await page.waitForTimeout(250);
    const state = await page.evaluate(() => document.getElementById('game')?.dataset.arrivalLanding);
    ready = state === 'ready' ? ready + 1 : 0;
  }
  if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
  png = await page.locator('#game canvas').screenshot();
} finally {
  await browser.close();
}

const meta = await sharp(png).metadata();
if (meta.width !== VIEW.width || meta.height !== VIEW.height) throw new Error(`canvas is ${meta.width}x${meta.height}, want ${VIEW.width}x${VIEW.height}`);
const img = () => sharp(png).removeAlpha();
await img().webp({ lossless: true, effort: 6 }).toFile(out);
let note = 'lossless';
for (let q = 99; statSync(out).size > BUDGET && q >= 80; q--) {
  await img().webp({ quality: q, smartSubsample: true, effort: 6 }).toFile(out);
  note = `q${q}`;
}
const size = statSync(out).size;
console.log(`${out}  ${(size / 1024).toFixed(0)} KB (${note}, budget 90 KB)`);
if (size > BUDGET) process.exitCode = 1;
