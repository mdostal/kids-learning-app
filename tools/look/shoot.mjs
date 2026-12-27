/*
 * The look stills (tools/look/README.md): draws each scene of tools/look/page.ts in a headless browser
 * and saves it as a PNG, checks the sizes against the design's size table, then lays the comparison
 * pictures side by side.
 *
 *   LOOK_OUT=<folder> [LOOK_PORT=<port>] [LOOK_TODAY=<picture of today's table>]
 *     [LOOK_PAINTED=<a painted mock, or a folder of them>] [LOOK_ONLY=<scene>,<scene>] node tools/look/shoot.mjs
 *
 * It serves tools/look itself on LOOK_PORT (default 4394) and stops when it is done. Nothing is written
 * outside LOOK_OUT and LOOK_WORK (default: LOOK_OUT/../work).
 */
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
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
/** While working on one scene: shoot only these, and skip the comparison pictures. */
const only = process.env.LOOK_ONLY?.split(',');
const TABLET = [[1180, 820], [1024, 768]];
/** Each scene and the window sizes it is shot at. 960 by 600 is the smallest tablet form; 844 by 390 is the small form. */
const SHOTS = {
  empty: TABLET,
  'her-railway': TABLET,
  'a-loop': [...TABLET, [960, 600], [844, 390]],
  turning: TABLET,
  rubber: TABLET,
  'left-hand': TABLET,
  'lesson-1': [...TABLET, [960, 600]],
  'lesson-2': [...TABLET, [960, 600]],
  // For one question or for checking: one size is enough.
  'no-words': [[1180, 820]],
  pieces: [[1180, 820]],
};
/** The design's size table: the square at each window size, in free play and in a lesson. */
const SQUARE = { '1180x820': [120, 140], '1024x768': [100, 134], '960x600': [92, 114], '844x390': [60, 68] };
/** Nothing a child presses is smaller than this, or nearer the window's bottom edge than the margin. */
const SMALLEST = 88, MARGIN = 12;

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
  const sizes = [];
  for (const [scene, list] of Object.entries(SHOTS)) {
    if (only && !only.includes(scene)) continue;
    for (const [w, h] of list) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`http://127.0.0.1:${port}/?scene=${scene}&w=${w}&h=${h}`, { timeout: 120_000 });
      await page.waitForFunction((s) => document.body.dataset.done === s, scene, { timeout: 120_000 });
      const look = JSON.parse(await page.evaluate(() => document.body.dataset.look));
      const lesson = scene.startsWith('lesson');
      const small = look.unit !== SMALLEST;
      const wrong = [];
      if (look.square !== SQUARE[`${w}x${h}`][lesson ? 1 : 0]) wrong.push(`square ${look.square}, want ${SQUARE[`${w}x${h}`][lesson ? 1 : 0]}`);
      // The small form is reported, not failed: none of its buttons is 88.
      if (!small && look.smallest < SMALLEST) wrong.push(`a button of ${look.smallest}, want at least ${SMALLEST}`);
      if (!small && !lesson && (look.rack.w !== 184 || look.rack.h !== 376)) wrong.push(`rack ${look.rack.w} by ${look.rack.h}, want 184 by 376`);
      if (look.bottom < MARGIN) wrong.push(`something pressed ${look.bottom} px from the bottom edge, want at least ${MARGIN}`);
      if (look.overlap) wrong.push('two buttons overlap');
      if (!look.inside) wrong.push('something is outside the margin');
      const file = join(out, `${scene}-${w}.png`);
      await page.locator('canvas').screenshot({ path: file });
      const line = `${scene} ${w} by ${h}${small ? ' (small form)' : ''}: square ${look.square}, table ${look.table.w} by ${look.table.h}, bar ${look.bar.h} high, `
        + `smallest button ${look.smallest}, rack ${look.rack.w} by ${look.rack.h}, caption ${look.captionUnder ? 'under the table' : 'over the mat\'s bottom edge'}, `
        + `${look.bottom} px under the lowest thing pressed`;
      sizes.push(line + (wrong.length ? `  WRONG: ${wrong.join('; ')}` : ''));
      console.log(file);
      console.log('  ' + sizes[sizes.length - 1]);
      if (wrong.length) failed = true;
    }
  }
  if (only) throw 'only';
  writeFileSync(join(out, 'sizes.txt'), sizes.join('\n') + '\n');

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
    await page.setViewportSize({ width: 5200, height: 1000 });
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
  if (mock && existsSync(mock)) {
    const mocks = statSync(mock).isDirectory() ? readdirSync(mock).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort().map((f) => join(mock, f)) : [mock];
    await shoot('compare-painted', [drawn, ...mocks.map((f, i) => picture(`a painted mock-up${mocks.length > 1 ? ' ' + (i + 1) : ''} (not built)`, f))]);
  }
} catch (e) {
  if (e !== 'only') throw e;
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
