/*
 * The look stills (tools/look/README.md): draws each scene of tools/look/page.ts in a headless browser
 * and saves it as a PNG, then lays the comparison pictures side by side.
 *
 *   LOOK_OUT=<folder> [LOOK_TODAY=<picture of today's table>] [LOOK_PAINTED=<a painted mock>] node tools/look/shoot.mjs
 *
 * It serves tools/look itself on LOOK_PORT (default 4394) and stops when it is done. Nothing is written
 * outside LOOK_OUT and LOOK_WORK (default: LOOK_OUT/../work).
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = process.env.LOOK_OUT;
if (!out) {
  console.error('Set LOOK_OUT to the folder the stills go in.');
  process.exit(2);
}
const work = process.env.LOOK_WORK ?? resolve(out, '../work');
const port = Number(process.env.LOOK_PORT ?? 4394);
const SCENES = ['empty', 'her-railway', 'a-loop', 'turning', 'left-hand', 'a-loop-grooves', 'pieces'];
/** Scenes that are for checking or for one question: one size is enough. */
const ONCE = ['a-loop-grooves', 'pieces'];
const SIZES = [[1180, 820], [1024, 768]];
/** The design's size table: the square at each window size, and the smallest thing a child presses. */
const SQUARE = { 1180: 130, 1024: 110 };
const SMALLEST = 88;

mkdirSync(out, { recursive: true });
mkdirSync(work, { recursive: true });

const server = await createServer({
  configFile: false,
  root: here,
  cacheDir: join(work, 'vite'),
  logLevel: 'warn',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { host: '127.0.0.1', port, strictPort: true, fs: { allow: [root] } },
});
await server.listen();
const browser = await chromium.launch({ headless: true });
let failed = false;
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  page.on('pageerror', (e) => {
    failed = true;
    console.error('page error:', e.message);
  });
  for (const scene of SCENES) {
    for (const [w, h] of SIZES) {
      if (ONCE.includes(scene) && w !== 1180) continue;
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`http://127.0.0.1:${port}/?scene=${scene}&w=${w}&h=${h}`, { timeout: 120_000 });
      await page.waitForFunction((s) => document.body.dataset.done === s, scene, { timeout: 120_000 });
      const { square, smallest } = await page.evaluate(() => ({ square: Number(document.body.dataset.square), smallest: Number(document.body.dataset.smallest) }));
      if (square !== SQUARE[w] || smallest < SMALLEST) {
        failed = true;
        console.error(`${scene} ${w}: square ${square} (want ${SQUARE[w]}), smallest button ${smallest} (want at least ${SMALLEST})`);
      }
      const file = join(out, `${scene}-${w}.png`);
      await page.locator('canvas').screenshot({ path: file });
      console.log(file, `square ${square}, smallest button ${smallest}`);
    }
  }

  // The comparison pictures: plain pages of pictures with a label over each.
  const url = (p) => pathToFileURL(resolve(p)).href;
  const sheet = (panels) => `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; background: #2b2018; font: 700 30px ui-rounded, system-ui, sans-serif; color: #fff6e3; }
    #row { display: inline-flex; gap: 28px; padding: 28px; align-items: flex-start; }
    figure { margin: 0; } figcaption { padding: 0 0 12px 4px; }
    img, .card { display: block; border-radius: 14px; }
    .card { background: #fff6e3; padding: 12px; color: #2b2018; font-size: 18px; }
    .crop { background-repeat: no-repeat; margin-top: 10px; }
  </style><div id="row">${panels.join('')}</div>`;
  const picture = (label, file, height = 820) => `<figure><figcaption>${label}</figcaption><img src="${url(file)}" height="${height}"></figure>`;
  const shoot = async (name, panels) => {
    const html = join(work, name + '.html');
    writeFileSync(html, sheet(panels));
    await page.setViewportSize({ width: 4200, height: 1000 });
    await page.goto(url(html));
    await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
    await page.locator('#row').screenshot({ path: join(out, name + '.png') });
    console.log(join(out, name + '.png'));
  };
  const drawn = picture('code-drawn', join(out, 'a-loop-1180.png'));
  const props = join(root, 'public/assets/lantern/props/home-props.webp');
  // The props sheet is 1152 by 576 at two picture pixels to one: first at the size the game shows it,
  // then its wooden things (the right-hand half) close up.
  const painted = `<figure><figcaption>the game's painted props</figcaption><div class="card">
    at the game's size
    <img src="${url(props)}" width="576" height="288" style="margin-top:10px">
    <div style="margin-top:14px">close up</div>
    <div class="crop" style="width:576px;height:576px;background-image:url('${url(props)}');background-position:-576px 0"></div>
  </div></figure>`;
  const today = process.env.LOOK_TODAY;
  if (today && existsSync(today)) await shoot('compare', [picture('today', today), drawn, painted]);
  else await shoot('compare', [drawn, painted]);
  const mock = process.env.LOOK_PAINTED;
  if (mock && existsSync(mock)) await shoot('compare-painted', [drawn, picture('a painted mock (not built)', mock)]);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
