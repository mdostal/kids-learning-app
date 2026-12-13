#!/usr/bin/env node
/**
 * The founder's-eye pass: look at the deployed game the way the founder does, and leave pictures.
 *
 * Every earlier check opened a fresh browser at tablet size and drove it by touch. He opens a desktop
 * window at normal pixel density and uses a mouse, and he goes into every place. This does that:
 *
 *   - a desktop window (1413 x 893, pixel ratio 1) and a tablet (1180 x 820, pixel ratio 2);
 *   - the home map, then every place, reached from its sign on the home map with mouse clicks
 *     (or with the picture map when the sign cannot be reached);
 *   - one picture of each, and what each turned out to be: a painted inside, games on the map,
 *     or a flat screen (not painted yet).
 *
 * It writes `index.html` (a contact sheet) and `report.json` into the output folder. It fails when
 * a place cannot be reached or a page error is thrown. The pictures are for a person or an agent to
 * LOOK at: the script cannot judge art. `--reviewed` is how the release gate knows someone did
 * (docs/dev.md).
 *
 * Run: node scripts/founders-eye.mjs --target dev|prod|<url> [--out <dir>]
 * Environment: VERCEL_AUTOMATION_BYPASS_SECRET for protected deployments (as deploy-check.mjs).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const TARGETS = {
  prod: 'https://kids-learning-app-jade.vercel.app/',
  dev: 'https://kids-learning-app-git-dev-mathew-dostals-projects.vercel.app/',
};
const DESIGN = { width: 1180, height: 820 };
const MAP_BUTTON = { x: 350, y: 70 };
const WINTER = ['kwanzaa', 'christmas', 'hanukkah'];
const LEARNING = ['letters', 'writing', 'numbers', 'woods', 'shore', 'maker', 'calm'];
const PLACES = [...WINTER, ...LEARNING];
const VIEWS = [
  { name: 'desktop', viewport: { width: 1413, height: 893 }, deviceScaleFactor: 1 },
  { name: 'tablet', viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 },
];
const WAIT = 60_000;

const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const target = flag('--target') ?? 'prod';
const url = TARGETS[target] ?? target;
const base = process.env.TMPDIR;
const out = flag('--out') ?? (base ? join(base, `founders-eye-${target.replace(/\W+/g, '-')}`) : null);
if (!out) {
  console.error('Give --out <dir> (or set TMPDIR).');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

function mapSpot(id) {
  const w = WINTER.indexOf(id);
  if (w >= 0) return { x: 590 + (w - 1) * 200, y: 300 };
  return { x: 590 + (LEARNING.indexOf(id) - 3) * 135, y: 570 };
}

const shots = [];
const faults = [];

async function run(view) {
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const browser = await chromium.launch();
  try {
    for (const place of ['home', ...PLACES]) {
      // A fresh visit for each place: one stuck place must not hide the others.
      const context = await browser.newContext({
        viewport: view.viewport,
        deviceScaleFactor: view.deviceScaleFactor,
        // No saved copy: with it every fresh visit downloads the whole install copy (about 2,300 files),
        // and this check makes 24 fresh visits. That was 50,000 requests a run on Vercel (2026-12-12).
        serviceWorkers: 'block',
        extraHTTPHeaders: secret ? { 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' } : {},
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const game = page.locator('#game');
      const attr = (name) => game.getAttribute(name);
      const click = async (x, y) => {
        const box = await page.locator('#game canvas').boundingBox();
        await page.mouse.click(box.x + (x / DESIGN.width) * box.width, box.y + (y / DESIGN.height) * box.height);
      };
      const settled = async () => {
        let last = '';
        for (let i = 0; i < 60; i++) {
          const now = `${await attr('data-cam-x')},${await attr('data-cam-y')},${await attr('data-guide-at')}`;
          if (now === last) return;
          last = now;
          await page.waitForTimeout(250);
        }
      };
      const file = `${view.name}-${place}.png`;
      const entry = { view: view.name, place, file, how: '', what: '', build: null, errors };
      try {
        await page.goto(url);
        await page.waitForFunction(() => document.getElementById('game')?.dataset.scene === 'home', null, { timeout: WAIT });
        await page.waitForTimeout(2500);
        entry.build = await attr('data-build');
        entry.look = await attr('data-look');
        if (place === 'home') {
          entry.what = entry.look === 'lantern' ? 'home map' : `NOT the painted look (${entry.look})`;
          if (entry.look !== 'lantern') faults.push(`${view.name}: the bare address did not open the painted look`);
        } else {
          // The way a child goes: the picture map walks the guide to the sign; the card asks; go.
          await click(MAP_BUTTON.x, MAP_BUTTON.y);
          await page.waitForFunction(() => document.getElementById('game')?.dataset.map === '1', null, { timeout: WAIT });
          await page.waitForTimeout(400);
          const spot = mapSpot(place);
          await click(spot.x, spot.y);
          await page.waitForFunction(() => document.getElementById('game')?.dataset.map === '0', null, { timeout: WAIT });
          entry.how = 'picture map';
          // Either a card asks (a place with an inside) or the games are right there on the map.
          await page.waitForFunction((id) => document.getElementById('game')?.dataset.card === id || (document.getElementById('game')?.dataset.homeGames ?? '').includes(`${id}/`), place, { timeout: WAIT }).catch(() => undefined);
          await settled();
          if ((await attr('data-card')) === place) {
            await page.waitForTimeout(400);
            const [gx, gy] = ((await attr('data-card-go')) ?? '').split(',').map(Number);
            await click(gx, gy);
            await page.waitForFunction((id) => document.getElementById('game')?.dataset.scene === `world:${id}`, place, { timeout: WAIT });
            await page.waitForTimeout(2500);
            const painted = await attr('data-place');
            entry.what = painted && painted !== 'none' ? `painted inside (${painted})` : 'FLAT SCREEN (no painted inside)';
            const tall = Number(await attr('data-guide-height'));
            if (tall) entry.guideHeight = tall;
            if (tall > 175) faults.push(`${view.name} ${place}: the guide is ${tall} px tall (170 is right)`);
          } else if (((await attr('data-home-games')) ?? '').includes(`${place}/`)) {
            entry.what = 'games on the home map';
            await page.waitForTimeout(1500);
          } else {
            entry.what = 'NOT REACHED';
            faults.push(`${view.name} ${place}: the picture map did not bring up its card or its games`);
          }
        }
        await page.screenshot({ path: join(out, file) });
      } catch (e) {
        entry.what = `FAILED: ${String(e.message ?? e).split('\n')[0]}`;
        faults.push(`${view.name} ${place}: ${entry.what}`);
        await page.screenshot({ path: join(out, file) }).catch(() => undefined);
      }
      if (errors.length) faults.push(`${view.name} ${place}: page error: ${errors[0]}`);
      shots.push(entry);
      console.log(`${view.name.padEnd(8)} ${place.padEnd(10)} ${entry.what}`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

for (const view of VIEWS) await run(view);

const flat = shots.filter((s) => s.what.startsWith('FLAT')).map((s) => s.place);
const report = { url, at: new Date().toISOString(), build: shots.find((s) => s.build)?.build ?? null, faults, flat: [...new Set(flat)], shots };
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
writeFileSync(
  join(out, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>Founder's-eye pass</title>
<style>body{font:15px/1.4 system-ui,sans-serif;margin:24px;color:#223}h2{margin-top:32px}figure{margin:0 0 28px}img{max-width:100%;border:1px solid #ccd}figcaption{font-weight:600;margin-bottom:6px}.bad{color:#b00020}</style>
<h1>Founder's-eye pass</h1><p>${esc(url)} · build ${esc(report.build)} · ${esc(report.at)}</p>
<h2>Faults (${faults.length})</h2><ul>${faults.map((f) => `<li class="bad">${esc(f)}</li>`).join('') || '<li>none found by the script</li>'}</ul>
<h2>Places with no painted inside (${report.flat.length})</h2><p>${esc(report.flat.join(', ') || 'none')}</p>
${VIEWS.map((v) => `<h2>${v.name} (${v.viewport.width} x ${v.viewport.height}, pixel ratio ${v.deviceScaleFactor})</h2>` + shots.filter((s) => s.view === v.name).map((s) => `<figure><figcaption class="${/FLAT|NOT|FAILED/.test(s.what) ? 'bad' : ''}">${esc(s.place)}: ${esc(s.what)}</figcaption><img src="${esc(s.file)}" loading="lazy"></figure>`).join('')).join('')}`,
);
console.log(`\n${shots.length} pictures in ${out}; ${faults.length} faults; flat places: ${report.flat.join(', ') || 'none'}`);
process.exit(faults.length ? 1 : 0);
