#!/usr/bin/env node
/*
 * The layout sweep: find things that are off-centre, cut off, overlapping or under the top bar, on every screen
 * (docs/dev.md "Layout sweep"). Made for the founder's note "ensure things are centered correctly, go through
 * and run a full pass for every single page and piece" (triage t-016, 2026-12-19).
 *
 * It reaches every screen the tap sweep reaches, the same way (tools/taps/screens.mjs, tools/taps/harness.mjs),
 * plus the grown-ups area's tabs, the caption bubble, the update bar and every game on the picture map's place
 * cards (tools/layout/screens.mjs), at three window sizes:
 *   tablet   1180 x 820, touch (the design size: src/core/layout.ts GAME_WIDTH x GAME_HEIGHT)
 *   phone     844 x 390, touch (a phone on its side: the game is scaled down to fit)
 *   desktop  1920 x 1080, mouse (a wide window: the game is scaled up, with bands at the sides)
 * On each it measures what is on the screen (tools/layout/probe.mjs lists the checks) twice, a moment apart, and
 * keeps what both looks agree on, so a sheet still sliding in is not a fault.
 *
 * The game draws in design px and Phaser scales it to fit, so the canvas's layout is the same at every size;
 * the page around it (the grown-ups area, today's path, captions, the update bar) is what changes. Games are
 * measured at the tablet size only, unless --games-views says otherwise.
 *
 * Output (default /pantheon/scratch/kids-learning-app/layout-sweep/<date-time>/): report.json, index.html, a
 * picture of every screen and a crop of every finding with its boxes drawn.
 *
 * Run:   npm run layout:sweep -- [--build] [--screens home,map,book,game:...|<group>] [--views tablet,phone]
 *                                [--compare <old report.json>] [--list] ...   See `--help`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, CANVAS_ARGS, clearVisit, GPU_ARGS, KID_HOST, kidHostArgs, makeHelpers, serveDist, sleep, slowFactor } from '../taps/harness.mjs';
import { installTapProbe } from '../taps/probe.mjs';
import { installLayoutProbe } from './probe.mjs';
import { discoverGames, gameScreen, GROUPS, SCREENS } from './screens.mjs';
import { compareReports, writeReport } from './report.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const args = process.argv.slice(2);
const flag = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const has = (name) => args.includes(name);

/**
 * The canvas is drawn in design px and scaled to fit, so its layout is the same at every size: the phone and
 * desktop sizes measure the page overlays (the grown-ups area, today's path, captions, the update bar), plus a
 * sample of canvas screens to see the game still fits the window.
 */
const DEFAULT_WIDE = 'overlays,home,map,book:play,book:finds,place:letters';
export const VIEWS = {
  tablet: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true },
  desktop: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, hasTouch: false },
};

if (has('--help') || has('-h')) {
  console.log(`layout sweep: measure every screen for things off-centre, cut off, overlapping or under the top bar.

  --out <dir>          where to write (default /pantheon/scratch/kids-learning-app/layout-sweep/<stamp>)
  --screens <ids>      comma list of screens, prefixes or groups (${Object.keys(GROUPS).join(', ')}); default all. --list shows them.
  --views <names>      window sizes: ${Object.keys(VIEWS).join(', ')} (default all three)
  --wide <ids>         screens also measured at the phone and desktop sizes (default ${DEFAULT_WIDE}; \`all\` for every one)
  --games-views <n>    window sizes for the game screens (default tablet)
  --games <n>          at most n game screens (default every game on the map's cards)
  --games-from <file>  the game list from an earlier run's games.json (skips finding them again)
  --tolerance <px>     how far off counts as off-centre (default 4)
  --compare <file>     an earlier report.json: the report shows before / after counts per screen
  --url <url>          measure a running site instead of serving dist/
  --port <n>           port for the built-in server of dist/ (default 4390, or LAYOUT_PORT)
  --build              run \`npm run build\` first (otherwise dist/ must exist)
  --dist <dir>         serve this build instead of dist/ (e.g. one made before a fix)
  --workers <n>        screens measured at once, each in its own browser context (default 2)
  --webgl              draw with the GPU (WebGL) instead of Canvas
  --slow <x>           stretch every wait (default from the machine's load)
  --headed             show the browser
`);
  process.exit(0);
}

const WANT = (flag('--screens', '') || '').split(',').filter(Boolean);
const wanted = (id) => !WANT.length || WANT.some((w) => (GROUPS[w] ? GROUPS[w](id) : id === w || id.startsWith(`${w}:`) || id.startsWith(w)));
if (has('--list')) {
  console.log([...SCREENS.map((s) => s.id), 'game:<place>/<game> (every game on the map cards)'].join('\n'));
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const OUT = resolve(flag('--out', `/pantheon/scratch/kids-learning-app/layout-sweep/${stamp}`));
const PORT = Number(flag('--port', process.env.LAYOUT_PORT || 4390));
const SLOW = await slowFactor(flag('--slow'));
const TOL = Number(flag('--tolerance', 4));
const WEBGL = has('--webgl');
const viewNames = (flag('--views', 'tablet,phone,desktop') || '').split(',').filter((v) => VIEWS[v]);
const gameViews = (flag('--games-views', 'tablet') || '').split(',').filter((v) => VIEWS[v] && viewNames.includes(v));
const WIDE = (flag('--wide', DEFAULT_WIDE) || '').split(',').filter(Boolean);
const wide = (id) => WIDE.includes('all') || WIDE.some((w) => (GROUPS[w] ? GROUPS[w](id) : id === w || id.startsWith(`${w}:`)));
const GAMES = flag('--games') === undefined ? Infinity : Number(flag('--games'));
const WORKERS = Math.max(1, Number(flag('--workers', 2)) || 2);
mkdirSync(join(OUT, 'crops'), { recursive: true });

let baseUrl = flag('--url');
let server = null;
if (!baseUrl) {
  if (has('--build')) await build(ROOT);
  const dist = resolve(flag('--dist', join(ROOT, 'dist')));
  if (!existsSync(join(dist, 'index.html'))) {
    console.error(`No build at ${dist}: run \`npm run build\` first, or pass --build.`);
    process.exit(2);
  }
  server = await serveDist(dist, PORT);
  baseUrl = `http://${KID_HOST}:${PORT}/`;
}
const { chromium } = await import('@playwright/test');
const launch = () => chromium.launch({ headless: !has('--headed'), args: [...(WEBGL ? GPU_ARGS : CANVAS_ARGS), '--mute-audio', ...(flag('--url') ? [] : kidHostArgs(PORT))] });
let browser = await launch();
let relaunching = null;

/** A browser context for one window size: no saved progress, both probes installed, the service worker blocked. */
async function freshVisit(view) {
  if (!browser.isConnected()) {
    relaunching ??= launch().then((b) => {
      console.log('  (the browser closed; started a new one)');
      browser = b;
      relaunching = null;
    });
    await relaunching;
  }
  const context = await browser.newContext({ ...VIEWS[view], isMobile: false, serviceWorkers: 'block' });
  await context.addInitScript(installTapProbe, {});
  await context.addInitScript(installLayoutProbe);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors };
}

const keyOf = (f) => `${f.kind}|${f.about.join('|')}`;

/** Measure twice, a moment apart; keep the findings both agree on (a sheet still sliding in is not a fault). */
async function measureStable(page) {
  const a = await page.evaluate((o) => window.__layoutProbe.measure(o), { tolerance: TOL });
  await sleep(700 * SLOW);
  const b = await page.evaluate((o) => window.__layoutProbe.measure(o), { tolerance: TOL });
  const seen = new Set(a.findings.map(keyOf));
  const unique = new Map();
  for (const f of b.findings) if (seen.has(keyOf(f)) && !unique.has(keyOf(f))) unique.set(keyOf(f), f);
  return { ...b, findings: [...unique.values()] };
}

async function saveShots(file, png, findings, view) {
  const sharp = (await import('sharp')).default;
  const { width, height } = VIEWS[view].viewport;
  await sharp(png).resize({ width: Math.min(width, 900) }).jpeg({ quality: 70 }).toFile(join(OUT, 'crops', `${file}-screen.jpg`));
  let n = 0;
  for (const f of findings) {
    if (n >= 60) break;
    const bs = f.boxes.filter((b) => b.w > 0 && b.h > 0);
    if (!bs.length) continue;
    const x0 = Math.max(0, Math.floor(Math.min(...bs.map((b) => b.x)) - 50));
    const y0 = Math.max(0, Math.floor(Math.min(...bs.map((b) => b.y)) - 50));
    const x1 = Math.min(width, Math.ceil(Math.max(...bs.map((b) => b.x + b.w)) + 50));
    const y1 = Math.min(height, Math.ceil(Math.max(...bs.map((b) => b.y + b.h)) + 50));
    if (x1 - x0 < 8 || y1 - y0 < 8) continue;
    const colors = ['#ff2d55', '#0a84ff', '#30d158', '#ff9f0a'];
    const rects = bs.map((b, i) => `<rect x="${b.x - x0}" y="${b.y - y0}" width="${b.w}" height="${b.h}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="3" stroke-dasharray="${i ? '6 4' : ''}"/>`).join('');
    const svg = Buffer.from(`<svg width="${x1 - x0}" height="${y1 - y0}" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`);
    f.crop = `crops/${file}-${n++}.png`;
    await sharp(png).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).composite([{ input: svg }]).png().toFile(join(OUT, f.crop)).catch(() => {
      delete f.crop;
    });
  }
}

/** Reach one screen at one window size and measure it (and its next state, for a game with a tutorial). */
async function sweepScreen(screen, view, visit) {
  const started = Date.now();
  const results = [];
  const base = { id: screen.id, title: screen.title, view, reached: false, why: '', findings: [], counts: {}, errors: [] };
  const h = makeHelpers(visit.page, { baseUrl, view: VIEWS[view], slow: SLOW });
  try {
    if (visit.used && server) await clearVisit(visit.page, baseUrl);
    visit.used = true;
    visit.errors.length = 0;
    const ok = await screen.reach(h);
    if (ok !== true) throw new Error(typeof ok === 'string' ? ok : 'could not reach the screen');
    // A screen that goes away by itself (a game's first tutorial) asks to be measured at once (`h.measureNow`).
    if (!h.measureNow) {
      await h.settled(4000);
      await h.wait(500);
    }
  } catch (e) {
    results.push({ ...base, why: String(e?.message ?? e).split('\n')[0], ms: Date.now() - started });
    return results;
  }
  const one = async (id, title) => {
    const m = await measureStable(visit.page);
    const r = { ...base, id, title, reached: true, findings: m.findings, counts: m.counts, canvas: m.canvas, scenes: await h.data('scene') };
    const file = `${id.replace(/\W+/g, '-')}-${view}`;
    await saveShots(file, await visit.page.screenshot(), r.findings, view);
    r.shot = `crops/${file}-screen.jpg`;
    r.errors = visit.errors.slice(0, 10);
    r.ms = Date.now() - started;
    results.push(r);
    const faults = r.findings.filter((f) => !f.info && !f.home).length;
    console.log(`  [${view}] ${id}: ${faults} fault(s), ${r.findings.filter((f) => f.home).length} on the home map, ${r.findings.filter((f) => f.info).length} info`);
  };
  await one(screen.id, screen.title);
  if (screen.next) {
    const more = await screen.next(h).catch(() => null);
    if (more) await one(`${screen.id}+${more}`, `${screen.title}, ${more}`);
  }
  return results;
}

/** Run `jobs` ([{ screen, view }]) on `WORKERS` workers, each keeping one browser context per window size. */
async function runJobs(jobs, done, header) {
  let next = 0;
  const worker = async () => {
    const visits = {};
    try {
      while (next < jobs.length) {
        const { screen, view } = jobs[next++];
        console.log(`\n== ${screen.id} @ ${view}`);
        visits[view] ??= await freshVisit(view);
        let rs;
        try {
          rs = await sweepScreen(screen, view, visits[view]);
        } catch (e) {
          rs = [{ id: screen.id, title: screen.title, view, reached: false, why: String(e?.message ?? e).split('\n')[0], findings: [], counts: {} }];
        }
        // A screen that was not reached may have left the page in a bad state: start the next one in a new context.
        if (rs.some((r) => !r.reached)) {
          console.log(`  not reached: ${rs[0].why}`);
          await visits[view].context.close().catch(() => undefined);
          delete visits[view];
        }
        done.push(...rs);
        writeReport(OUT, { ...header(), results: done.slice() });
      }
    } finally {
      for (const v of Object.values(visits)) await v.context.close().catch(() => undefined);
    }
  };
  await Promise.all(Array.from({ length: Math.min(WORKERS, jobs.length) }, worker));
}

const t0 = Date.now();
const header = () => ({ started: new Date(t0).toISOString(), url: baseUrl, views: viewNames, renderer: WEBGL ? 'webgl' : 'canvas', tolerance: TOL, slow: SLOW });
const done = [];
try {
  const plain = SCREENS.filter((s) => wanted(s.id));
  await runJobs(viewNames.flatMap((view) => plain.filter((screen) => view === 'tablet' || wide(screen.id)).map((screen) => ({ screen, view }))), done, header);
  // The games, found on the map's place cards.
  const wantGames = !WANT.length || WANT.some((w) => w === 'games' || w.startsWith('game'));
  if (wantGames && GAMES > 0 && gameViews.length) {
    let games;
    if (flag('--games-from')) games = JSON.parse(readFileSync(flag('--games-from'), 'utf8'));
    else {
      console.log('\n== finding the games on the map cards');
      const v = await freshVisit('tablet');
      games = await discoverGames(makeHelpers(v.page, { baseUrl, view: VIEWS.tablet, slow: SLOW }), undefined, console.log).finally(() => v.context.close().catch(() => undefined));
    }
    writeFileSync(join(OUT, 'games.json'), JSON.stringify(games, null, 1));
    const screens = games.map(gameScreen).filter((s) => !WANT.some((w) => w.startsWith('game:')) || wanted(s.id)).slice(0, GAMES === Infinity ? undefined : GAMES);
    console.log(`${screens.length} game screen(s)`);
    await runJobs(gameViews.flatMap((view) => screens.map((screen) => ({ screen, view }))), done, header);
  }
} finally {
  await browser.close().catch(() => undefined);
  server?.close();
}
const report = { ...header(), finished: new Date().toISOString(), results: done };
if (flag('--compare')) report.compare = compareReports(JSON.parse(readFileSync(flag('--compare'), 'utf8')), report);
const summary = writeReport(OUT, report);
console.log(`\n${summary}\nreport: ${join(OUT, 'index.html')}`);
