// Renders the app icon and launch screens for the tablet apps from public/icons/icon.svg
// (Nubbin, our own guide), replacing Capacitor's template images.
// Run after `npx cap add`: node scripts/make-native-icons.mjs  (uses Playwright's Chromium)
import { chromium } from '@playwright/test';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const SKY = '#bfe8ff';
const icon = await readFile(join(root, 'public/icons/icon.svg'), 'utf8');
const inner = icon.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
// Store icons must be square and opaque (iOS and Android mask them), so no rounded corners.
const squareIcon = icon.replace('rx="96"', 'rx="0"');
// Nubbin alone, for the adaptive icon's foreground and the launch screen.
const nubbinOnly = inner
  .split('\n')
  .filter((l) => !l.includes('<rect') && !l.includes('cy="560"'))
  .join('\n');
// Nubbin spans about x 106..406, y 60..400 in the 512 icon.
const nubbin = (box) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${nubbinOnly}</svg>`;

/** Width and height from a PNG's IHDR chunk. */
async function pngSize(path) {
  const b = await readFile(path);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const browser = await chromium.launch();
async function render(svg, w, h, out, { round = false, background = 'transparent' } = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const clip = round ? 'border-radius:50%;overflow:hidden;' : '';
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}div{width:${w}px;height:${h}px;background:${background};${clip}display:flex;align-items:center;justify-content:center}svg{display:block;width:100%;height:100%}</style><div>${svg}</div>`,
  );
  await page.screenshot({ path: out, omitBackground: true });
  await page.close();
}

// Android launcher icons.
const res = join(root, 'android/app/src/main/res');
if (existsSync(res)) {
  const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [dpi, px] of Object.entries(legacy)) {
    const dir = join(res, `mipmap-${dpi}`);
    await render(squareIcon, px, px, join(dir, 'ic_launcher.png'));
    await render(squareIcon, px, px, join(dir, 'ic_launcher_round.png'), { round: true });
    // Adaptive foreground is 108dp with a 66dp safe circle: Nubbin fits inside it.
    const fg = Math.round((px * 108) / 48);
    await render(nubbin('-50 -76 612 612'), fg, fg, join(dir, 'ic_launcher_foreground.png'));
  }
  await writeFile(
    join(res, 'values/ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${SKY.toUpperCase()}</color>\n</resources>\n`,
  );
  // Launch screens: same sizes as the template's.
  for (const d of await readdir(res)) {
    const p = join(res, d, 'splash.png');
    if (!existsSync(p)) continue;
    const { w, h } = await pngSize(p);
    await render(nubbin(splashBox(w, h)), w, h, p, { background: SKY });
  }
}

// iOS: one 1024 app icon and the launch image set.
const assets = join(root, 'ios/App/App/Assets.xcassets');
if (existsSync(assets)) {
  await render(squareIcon, 1024, 1024, join(assets, 'AppIcon.appiconset/AppIcon-512@2x.png'));
  const splash = join(assets, 'Splash.imageset');
  for (const f of await readdir(splash)) {
    if (!f.endsWith('.png')) continue;
    const { w, h } = await pngSize(join(splash, f));
    await render(nubbin(splashBox(w, h)), w, h, join(splash, f), { background: SKY });
  }
}
await browser.close();

/** A viewBox that puts Nubbin in the middle at about a third of the short side. */
function splashBox(w, h) {
  const scale = 340 / (Math.min(w, h) / 3); // svg units per pixel
  const vw = w * scale;
  const vh = h * scale;
  return `${256 - vw / 2} ${230 - vh / 2} ${vw} ${vh}`;
}
