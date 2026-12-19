#!/usr/bin/env node
/*
 * The tap sweep: find taps that do nothing (docs/dev.md "Tap sweep").
 *
 * For each screen it can reach (home map, the picture map and a place's card, each place, the sticker book
 * and its tabs, today's path, the grown-ups' gate, games' start screens) it lists every interactive Phaser
 * object and every DOM button, taps each one at its middle the way a finger does (touch, at page px worked out
 * from the canvas scaling), and records what visibly happened: a scene change, a #game data-* marker change,
 * a sound or a spoken line, a tween near the thing, a DOM change, or the pixels around it changing.
 *
 * It also flags, without tapping:
 *   - hit areas much smaller than the picture drawn for them, or under 44 design px a side (a child's finger);
 *   - things covered by another interactive object, so a tap at their middle goes to the wrong one;
 *   - pictures that look tappable (a sign, treasure, friend, critter, toy...) with nothing interactive on them.
 * Those "looks tappable" pictures are tapped too, to see whether anything at all answers.
 *
 * Output (default /pantheon/scratch/kids-learning-app/tap-sweep/<date-time>/): report.json, index.html, and a
 * crop (before / after, the tap marked) of every dead tap and every flagged thing.
 *
 * The browser never installs the service worker (`serviceWorkers: 'block'`): with it, every fresh visit
 * downloads the whole install copy (about 2,300 files), and this makes many fresh visits.
 *
 * Run:   npm run taps:sweep -- [--out <dir>] [--screens home,map,book...] [--url <url>] [--port 4382]
 *                              [--build] [--max <taps per screen>] [--games <n>] [--desktop] [--webgl]
 *                              [--dev-tools] [--workers <n>] [--slow <x>] [--list]
 * See `--help`.
 */
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installTapProbe } from './probe.mjs';
import { SCREENS, screenIds } from './screens.mjs';
import { writeReport } from './report.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const args = process.argv.slice(2);
const flag = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const has = (name) => args.includes(name);

if (has('--help') || has('-h')) {
  console.log(`tap sweep: tap everything on every screen and report taps that do nothing.

  --out <dir>        where to write (default /pantheon/scratch/kids-learning-app/tap-sweep/<stamp>)
  --screens <ids>    comma list of screens or prefixes (default: all). --list shows them.
  --url <url>        sweep a running site instead of serving dist/ (its dev tools may show)
  --port <n>         port for the built-in server of dist/ (default 4382)
  --build            run \`npm run build\` first (otherwise dist/ must exist)
  --dist <dir>       serve this build instead of dist/ (e.g. one made before a fix, to compare)
  --max <n>          at most n taps per screen (default: all)
  --games <n>        how many games' start screens to open (default: every one found)
  --desktop          a 1413x893 desktop window with a mouse, instead of the 1180x820 touch tablet
  --webgl            draw with the GPU (WebGL) instead of Canvas
  --dev-tools        serve on localhost so the dev tools (preview bar, Dev Mode) show; off by default, as on a kid's device
  --workers <n>      screens swept at once, each in its own browser context (default 2)
  --slow <x>         stretch every wait (default from the machine's load)
  --headed           show the browser
`);
  process.exit(0);
}
if (has('--list')) {
  console.log(screenIds().join('\n'));
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const OUT = resolve(flag('--out', `/pantheon/scratch/kids-learning-app/tap-sweep/${stamp}`));
const PORT = Number(flag('--port', process.env.TAPS_PORT || 4382));
const MAX = Number(flag('--max', 0)) || Infinity;
const GAMES = flag('--games') === undefined ? Infinity : Number(flag('--games'));
const DESKTOP = has('--desktop');
const WEBGL = has('--webgl');
const DEV_TOOLS = has('--dev-tools');
const { cpus, loadavg } = await import('node:os');
const busy = loadavg()[0] / cpus().length;
const SLOW = Number(flag('--slow', 0)) || (busy > 3 ? 2.5 : busy > 1.5 ? 1.7 : 1);
const WANT = (flag('--screens', '') || '').split(',').filter(Boolean);
mkdirSync(join(OUT, 'crops'), { recursive: true });

/** A kid's device is not localhost: this name maps to the local server, so the dev tools stay hidden. */
const KID_HOST = 'kids-sweep.test';

// ---- serving dist/ ----------------------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain', '.zip': 'application/zip', '.bin': 'application/octet-stream',
};

function serveDist(dir, port) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // An empty page on the game's own address: where the sweep clears what a visit saved, with the game not running.
    if (path === '/__tap-sweep-blank') {
      res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>blank</title>');
      return;
    }
    let file = normalize(join(dir, path));
    if (!file.startsWith(dir)) {
      res.writeHead(403).end();
      return;
    }
    if (!existsSync(file) || statSync(file).isDirectory()) file = existsSync(join(file, 'index.html')) ? join(file, 'index.html') : join(dir, 'index.html');
    // Pictures and code may be kept by the browser between visits (each reach reloads the page); the page itself may not.
    const cache = file.endsWith('index.html') ? 'no-cache' : 'max-age=3600';
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': cache });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => ok(server));
  });
}

async function build() {
  console.log('building (npm run build)...');
  await new Promise((ok, fail) => {
    const p = spawn('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
    p.on('exit', (code) => (code === 0 ? ok() : fail(new Error(`build failed (${code})`))));
  });
}

// ---- the browser ------------------------------------------------------------------------------------------
const VIEW = DESKTOP ? { viewport: { width: 1413, height: 893 }, deviceScaleFactor: 1, hasTouch: false } : { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true };
const CANVAS_ARGS = ['--disable-gpu', '--disable-3d-apis'];
const GPU_ARGS = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'];

let baseUrl = flag('--url');
let server = null;
if (!baseUrl) {
  if (has('--build')) await build();
  const dist = resolve(flag('--dist', join(ROOT, 'dist')));
  if (!existsSync(join(dist, 'index.html'))) {
    console.error(`No build at ${dist}: run \`npm run build\` first, or pass --build.`);
    process.exit(2);
  }
  server = await serveDist(dist, PORT);
  baseUrl = `http://${DEV_TOOLS ? 'localhost' : KID_HOST}:${PORT}/`;
}
const { chromium } = await import('@playwright/test');
const hostArgs = DEV_TOOLS || flag('--url') ? [] : [`--host-resolver-rules=MAP ${KID_HOST} 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=http://${KID_HOST}:${PORT}`];
const launch = () => chromium.launch({ headless: !has('--headed'), args: [...(WEBGL ? GPU_ARGS : CANVAS_ARGS), '--mute-audio', ...hostArgs] });
let browser = await launch();
/** One relaunch at a time, shared by the workers that find the browser gone. */
let relaunching = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wait = (ms) => sleep(ms * SLOW);

/** A fresh visit: a new browser context (no saved progress), the probe installed, the page loaded. */
async function freshPage() {
  // On a loaded machine the browser can die in a long sweep: start a new one, so the rest of the screens still run.
  if (!browser.isConnected()) {
    relaunching ??= launch().then((b) => {
      console.log('  (the browser closed; started a new one)');
      browser = b;
      relaunching = null;
    });
    await relaunching;
  }
  const context = await browser.newContext({ ...VIEW, isMobile: false, serviceWorkers: 'block' });
  await context.addInitScript(installTapProbe, {});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors };
}

// ---- helpers the screens use (screens.mjs) ----------------------------------------------------------------
function helpers(page) {
  const data = (key) => page.evaluate((k) => document.getElementById('game')?.dataset[k] ?? null, key).catch(() => null);
  const canvasBox = async () => {
    const box = await page.locator('#game canvas').first().boundingBox();
    if (!box) throw new Error('no game canvas');
    return box;
  };
  const tapPage = async (x, y) => {
    if (VIEW.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const tapDesign = async (x, y) => {
    const box = await canvasBox();
    await tapPage(box.x + (x / 1180) * box.width, box.y + (y / 820) * box.height);
  };
  const waitData = async (key, test, ms) => {
    const end = Date.now() + ms * SLOW;
    while (Date.now() < end) {
      const v = await data(key);
      if (test(v)) return v;
      await sleep(200);
    }
    return null;
  };
  /** Wait for the camera and the guide to stop (the home map follows the guide). */
  const settled = async (ms = 8000) => {
    let last = '';
    const end = Date.now() + ms * SLOW;
    while (Date.now() < end) {
      const nowAt = await page.evaluate(() => {
        const d = document.getElementById('game')?.dataset ?? {};
        return `${d.camX},${d.camY},${d.guideAt},${d.walkTarget}`;
      });
      if (nowAt === last) return true;
      last = nowAt;
      await sleep(300);
    }
    return false;
  };
  const load = async (query = '') => {
    await page.goto(baseUrl + query, { waitUntil: 'load', timeout: 120_000 * SLOW });
    await page.waitForFunction(() => {
      const s = document.getElementById('game')?.dataset.scene;
      return !!s && s !== 'loading' && s !== 'boot';
    }, null, { timeout: 120_000 * SLOW });
    await page.waitForFunction(() => !!window.__klaGame, null, { timeout: 30_000 });
    await wait(2500);
  };
  /** The first tap of a visit unlocks sound; on the home map it lands on open snow. */
  const unlock = async () => {
    await tapDesign(600, 640);
    await wait(2500);
    await settled();
  };
  return { page, data, tapDesign, tapPage, waitData, settled, load, unlock, wait, canvasBox };
}

// ---- what a tap did ----------------------------------------------------------------------------------------
/** Markers that change while the guide walks or the world idles: a change in them alone is "walked", not an answer. */
const WALK_KEYS = new Set(['camX', 'camY', 'guideAt', 'guideYaw', 'walkTarget', 'worldTile', 'lean', 'steps', 'mapHere', 'guideRing']);
const NOISE_KEYS = new Set(['fps', 'twilight', 'duskObjects', 'duskFx', 'duskMusic', 'bootProgress', 'voices', 'voicesDropped', 'snowfall', 'tiles', 'tilesLarge', 'music', 'forestBand', 'thingsMoving', 'pathLantern']);
/** Markers that mean "another screen is open"; a change in one means the screen must be reached again. */
const MODAL_KEYS = ['scene', 'card', 'gameCard', 'map', 'mapCardSheet', 'mapCard', 'mapRooms', 'book', 'bookPage', 'bookPlace', 'bookSub', 'bookKind', 'playPage', 'playTrayPlace', 'trail', 'parent', 'activity', 'askCard', 'walkerTray', 'peek', 'shop', 'who', 'tutorial', 'sledRide', 'delivery', 'geo', 'overlay', 'feedback', 'leaving', 'storyCarry', 'exitMoment'];

function signature(state) {
  return [state.scenes.slice().sort().join('+'), ...MODAL_KEYS.map((k) => `${k}=${state.data[k] ?? ''}`)].join('|');
}

async function grey(png, region) {
  const sharp = (await import('sharp')).default;
  const { data, info } = await sharp(png).extract(region).resize({ width: 96, height: Math.max(8, Math.round((96 * region.height) / region.width)), fit: 'fill' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { data, n: info.width * info.height };
}
function diffFrac(a, b) {
  let n = 0;
  for (let i = 0; i < a.n; i++) if (Math.abs(a.data[i] - b.data[i]) > 22) n++;
  return n / a.n;
}

function regionAround(box, tap, vw, vh) {
  const pad = 40;
  let x0 = Math.min(box.x, tap.x - 30) - pad;
  let y0 = Math.min(box.y, tap.y - 30) - pad;
  let x1 = Math.max(box.x + box.w, tap.x + 30) + pad;
  let y1 = Math.max(box.y + box.h, tap.y + 30) + pad;
  x0 = Math.max(0, Math.floor(x0));
  y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(vw, Math.ceil(x1));
  y1 = Math.min(vh, Math.ceil(y1));
  return { left: x0, top: y0, width: Math.max(16, x1 - x0), height: Math.max(16, y1 - y0) };
}

async function saveCrop(file, before, after, region, tap) {
  const sharp = (await import('sharp')).default;
  const ring = Buffer.from(`<svg width="${region.width}" height="${region.height}" xmlns="http://www.w3.org/2000/svg"><circle cx="${tap.x - region.left}" cy="${tap.y - region.top}" r="16" fill="none" stroke="#ff2d55" stroke-width="4"/><circle cx="${tap.x - region.left}" cy="${tap.y - region.top}" r="3" fill="#ff2d55"/></svg>`);
  const one = async (png) => sharp(png).extract(region).composite([{ input: ring }]).png().toBuffer();
  const a = await one(before);
  const parts = [{ input: a, left: 0, top: 0 }];
  let width = region.width;
  if (after) {
    parts.push({ input: await one(after), left: region.width + 8, top: 0 });
    width = region.width * 2 + 8;
  }
  await sharp({ create: { width, height: region.height, channels: 3, background: '#ffffff' } }).composite(parts).png().toFile(file);
}

/**
 * Tap one thing and say what happened. `thing` has `tapAt` and `box` (page px) and, for a Phaser object, an `id`
 * the probe can find again. Returns { response, signals, moved, ... }.
 */
async function tapAndWatch(h, thing, ambient) {
  const { page } = h;
  const vw = VIEW.viewport.width;
  const vh = VIEW.viewport.height;
  let tap = { ...thing.tapAt };
  let box = thing.box;
  if (thing.id) {
    const now = await page.evaluate((id) => window.__tapProbe.whereIs(id), thing.id);
    if (!now) return { response: 'gone', signals: [] };
    const dx = now.x - (thing.box.x + thing.box.w / 2);
    const dy = now.y - (thing.box.y + thing.box.h / 2);
    tap = { x: tap.x + dx, y: tap.y + dy };
    box = { ...box, x: box.x + dx, y: box.y + dy };
  }
  if (tap.x < 4 || tap.y < 4 || tap.x > vw - 4 || tap.y > vh - 4) return { response: 'off-screen', signals: [], tap };
  const receiver = thing.dom ? null : await page.evaluate(([x, y]) => window.__tapProbe.receiverAt(x, y), [tap.x, tap.y]);
  const region = regionAround(box, tap, vw, vh);
  const regionBox = { x: region.left, y: region.top, w: region.width, h: region.height };
  const framesOf = () => (thing.dom ? {} : page.evaluate((b) => window.__tapProbe.frames(b), regionBox));
  const shotA = await page.screenshot();
  const fA = await framesOf();
  await sleep(350);
  const shotB = await page.screenshot();
  const fB = await framesOf();
  const before = await page.evaluate(() => window.__tapProbe.state());
  const t0 = await page.evaluate(() => window.__tapProbe.now());
  await h.tapPage(tap.x, tap.y);
  // A shot while it answers (a wave or a bounce is over in a second), and one at the end.
  await sleep(300);
  const shotMid = await page.screenshot();
  const fMid = await framesOf();
  await h.wait(800);
  let after = await page.evaluate(() => window.__tapProbe.state());
  const changedKeys = () => {
    const keys = new Set([...Object.keys(before.data), ...Object.keys(after.data)]);
    return [...keys].filter((k) => before.data[k] !== after.data[k] && !NOISE_KEYS.has(k) && !(ambient.noisy || []).includes(k));
  };
  let changed = changedKeys();
  const walked = changed.some((k) => WALK_KEYS.has(k));
  if (walked || after.data.walkTarget && after.data.walkTarget !== 'none') {
    // The guide walks over first; what the thing does may come when it arrives.
    await h.waitData('walkTarget', (v) => v === null || v === 'none', 10_000);
    await h.wait(1200);
    after = await page.evaluate(() => window.__tapProbe.state());
    changed = changedKeys();
  }
  const shotC = await page.screenshot();
  const fC = await framesOf();
  const t1 = await page.evaluate(() => window.__tapProbe.now());
  // Pictures that changed frame while it answered, beyond those that changed on their own just before.
  const flips = (x, y) => Object.keys(x).filter((k) => k in y && x[k] !== y[k]).length;
  const frameFlips = Math.max(flips(fB, fMid), flips(fB, fC)) - flips(fA, fB);
  const sounds = await page.evaluate((t) => window.__tapProbe.soundsSince(t), t0);
  const dom = await page.evaluate((t) => window.__tapProbe.domSince(t), t0);
  const tweens = thing.dom ? 0 : await page.evaluate(([b, t, id]) => window.__tapProbe.tweensNear(b, t, id), [regionBox, t0, thing.id ?? 0]);
  const sceneChanged = before.scenes.slice().sort().join() !== after.scenes.slice().sort().join();
  const stateKeys = changed.filter((k) => !WALK_KEYS.has(k));
  const walkKeys = changed.filter((k) => WALK_KEYS.has(k));
  // Sound: more than the screen makes on its own in the same time (music loops, ambient chirps).
  const expectedAmbient = ((ambient.soundsPerSec || 0) * (t1 - t0)) / 1000;
  const soundHeard = sounds.length > expectedAmbient + 0.5;
  const domChanged = dom.length > (ambient.domPerSec || 0) * ((t1 - t0) / 1000) + 0.5;
  let pixels = 0;
  let ambientPixels = 0;
  try {
    const [a, b, m, c] = await Promise.all([grey(shotA, region), grey(shotB, region), grey(shotMid, region), grey(shotC, region)]);
    ambientPixels = diffFrac(a, b);
    pixels = Math.max(diffFrac(b, m), diffFrac(b, c));
  } catch {
    /* a region off the page */
  }
  const pixelChange = walkKeys.length === 0 && pixels > 0.03 && pixels > ambientPixels * 2.5 + 0.02;
  const signals = [];
  if (sceneChanged) signals.push(`scene:${before.scenes.join('+')}->${after.scenes.join('+')}`);
  if (stateKeys.length) signals.push(`state:${stateKeys.slice(0, 6).join(',')}`);
  if (soundHeard) signals.push(`sound:${[...new Set(sounds)].join(',')}`);
  if (tweens > 0) signals.push(`tween:${tweens}`);
  if (domChanged) signals.push(`dom:${dom.length}`);
  if (pixelChange) signals.push(`pixels:${Math.round(pixels * 100)}%`);
  if (frameFlips > 0) signals.push(`frames:${frameFlips}`);
  let response = 'works';
  if (!signals.length) response = walkKeys.length ? 'walk-only' : 'dead';
  else if (signals.every((s) => s.startsWith('pixels') || s.startsWith('frames'))) response = 'pixels-only';
  const moved = signature(before) !== signature(after);
  return { response, signals, walkKeys, receiver, tap: { x: Math.round(tap.x), y: Math.round(tap.y) }, moved, region, shotB, shotC, pixels: Math.round(pixels * 100) / 100, ambientPixels: Math.round(ambientPixels * 100) / 100 };
}

/** How much the screen changes on its own: noisy markers, sounds and DOM changes per second. */
async function measureAmbient(page) {
  const s0 = await page.evaluate(() => window.__tapProbe.state());
  await wait(2000);
  const s1 = await page.evaluate(() => window.__tapProbe.state());
  const secs = (s1.at - s0.at) / 1000 || 1;
  const keys = new Set([...Object.keys(s0.data), ...Object.keys(s1.data)]);
  return {
    noisy: [...keys].filter((k) => s0.data[k] !== s1.data[k]),
    soundsPerSec: (s1.sounds - s0.sounds) / secs,
    domPerSec: (s1.dom - s0.dom) / secs,
  };
}

/** Visible DOM buttons over the game (today's path, the gate, the update bar...), with who would really get a tap. */
async function listDom(page) {
  return page.evaluate(() => {
    const sel = 'button, [role=button], a[href], input[type=button], input[type=submit], summary, [onclick], [tabindex]:not([tabindex="-1"])';
    const out = [];
    let n = 0;
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('#game canvas')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0 || cs.pointerEvents === 'none') continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      const label = (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().replace(/\s+/g, ' ').trim().slice(0, 50);
      const key = `dom-${n++}`;
      el.setAttribute('data-tap-sweep', key);
      out.push({
        dom: true,
        key,
        type: el.tagName.toLowerCase(),
        name: el.id || '',
        label,
        texture: '',
        box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        hit: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        tapAt: { x: Math.round(x), y: Math.round(y) },
        minSide: Math.round(Math.min(r.width, r.height)),
        covered: top && top !== el && !el.contains(top) ? (top.id || top.className || top.tagName).toString().slice(0, 40) : null,
        disabled: !!el.disabled,
      });
    }
    return out;
  });
}

// ---- one screen ------------------------------------------------------------------------------------------
const thingKey = (t) => `${t.dom ? 'dom' : t.scene}|${t.type}|${t.name}|${t.texture}|${t.label ?? ''}|${t.world ? `${Math.round(t.world.x / 24)},${Math.round(t.world.y / 24)}` : `${Math.round(t.box.x / 24)},${Math.round(t.box.y / 24)}`}`;

/** Things that are dev tools only (never on a kid's device) or catch every tap on purpose. */
function skipReason(t) {
  if (/^(preview-|dev-|devmap|dev_)/i.test(t.name) || /dev mode|preview/i.test(t.label ?? '')) return 'dev tool';
  if (t.catchAll) return 'whole-screen catcher';
  if (/swipe|scroll|drag-area/i.test(t.name)) return 'a swipe area (a tap goes to what lies on it)';
  if (t.domCover) return `under a page overlay (${t.domCover})`;
  // What shows of it is all under the top bar or a fixed button: the map scrolls, a step of the guide shows it.
  if (t.selfSpot === false && t.receiver && (t.receiver.underTopBar || t.receiver.fixed)) return 'hidden under the top bar or a fixed button';
  // A zone with no handler of its own that only stops taps reaching the map under it (the band under the top bar).
  if (t.type === 'Zone' && !t.name && t.listeners === 0) return 'tap blocker (no handler)';
  if (t.receiver && t.receiver.catchAll && t.receiver.scene !== t.scene) return 'under a screen that covers it';
  if (t.disabled) return 'disabled';
  return null;
}

function isFixedThing(t) {
  return t.scene === 'ui' || !!t.fixed;
}

function flagsFor(t) {
  const flags = [];
  const min = t.minSide;
  if (min && min < 44) flags.push({ kind: 'too-small', note: `hit area ${t.hit?.w}x${t.hit?.h} px; a finger needs 44` });
  if (!t.dom && t.picture && t.pictureCoverage !== undefined && t.pictureCoverage < 0.5 && t.picture.id !== t.id) {
    flags.push({ kind: 'hit-smaller-than-picture', note: `a tap lands on it over ${Math.round(t.pictureCoverage * 100)}% of its picture (${t.picture.texture || t.picture.type})` });
  }
  // Covered: a tap at the middle of what shows of it goes to another thing (not the top bar, which hides the map's edge on purpose).
  // A fixed button (today's path's lantern, the walker switch) over a scrolling map thing is not counted either:
  // the map moves under it, and a step of the guide shows the thing again.
  const fixedOverMap = t.receiver && t.receiver.fixed && !isFixedThing(t);
  if (!t.dom && t.receiver && !t.receiver.same && !t.receiver.underTopBar && !t.receiver.catchAll && !fixedOverMap) {
    flags.push({ kind: 'covered', note: `a tap at its middle goes to ${t.receiver.scene}:${t.receiver.name || t.receiver.texture || t.receiver.type}${t.selfSpot ? '' : '; no spot of it gets a tap at all'}` });
  }
  if (t.dom && t.covered) flags.push({ kind: 'covered', note: `a tap at its middle goes to ${t.covered}` });
  return flags;
}

/**
 * Is thing `t` on the page now? Updates its id, box and tap point when it was drawn again (a reload, or a card
 * that rebuilds itself on every tap). Found by its key, else by its unique name, else by what it is near where it was.
 */
async function locate(page, t, key) {
  if (t.dom) {
    const r = await page.locator(`[data-tap-sweep="${t.key}"]`).boundingBox().catch(() => null);
    if (r) {
      t.tapAt = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      return true;
    }
    const pool = await listDom(page);
    const same = pool.find((x) => thingKey(x) === key) ?? pool.find((x) => x.label === t.label && x.type === t.type && Math.abs(x.box.x - t.box.x) < 80 && Math.abs(x.box.y - t.box.y) < 80);
    if (!same) return false;
    Object.assign(t, { key: same.key, box: same.box, tapAt: same.tapAt });
    return true;
  }
  if (t.id && (await page.evaluate((id) => window.__tapProbe.whereIs(id), t.id))) return true;
  const again = await page.evaluate(() => window.__tapProbe.list());
  const pool = t.kind === 'looks-tappable' ? again.looksTappable : again.targets;
  const byName = t.name ? pool.filter((x) => x.name === t.name && x.type === t.type) : [];
  const same =
    pool.find((x) => thingKey(x) === key) ??
    (byName.length === 1 ? byName[0] : null) ??
    pool.find((x) => x.type === t.type && x.name === t.name && x.texture === t.texture && (x.label ?? '') === (t.label ?? '') && Math.abs(x.box.x - t.box.x) < 60 && Math.abs(x.box.y - t.box.y) < 60);
  if (!same) return false;
  Object.assign(t, { id: same.id, box: same.box, tapAt: same.tapAt });
  return true;
}

async function sweepScreen(screen, found) {
  const started = Date.now();
  const result = { id: screen.id, title: screen.title, reached: false, why: '', things: [], looks: [], errors: [], ms: 0 };
  let visit = null;
  let h = null;
  const reach = async () => {
    if (visit && server) {
      // A fresh visit in the same browser context, so its downloaded pictures are reused: what the last visit
      // saved is cleared on an empty page of the same address, with the game not running to save it again.
      await visit.page.goto(`${baseUrl}__tap-sweep-blank`).catch(() => undefined);
      await visit.page.evaluate(async () => {
        localStorage.clear();
        sessionStorage.clear();
        const dbs = indexedDB.databases ? await indexedDB.databases() : [];
        await Promise.all(dbs.map((d) => new Promise((ok) => {
          const r = indexedDB.deleteDatabase(d.name);
          r.onsuccess = r.onerror = r.onblocked = () => ok();
        })));
      }).catch(() => undefined);
      visit.errors.length = 0;
    } else {
      if (visit) await visit.context.close().catch(() => undefined);
      visit = await freshPage();
    }
    h = helpers(visit.page);
    const r0 = Date.now();
    const ok = await screen.reach(h, found);
    result.reaches = (result.reaches ?? 0) + 1;
    result.reachMs = (result.reachMs ?? 0) + (Date.now() - r0);
    if (ok !== true) throw new Error(typeof ok === 'string' ? ok : 'could not reach the screen');
    await h.settled();
    const st = await visit.page.evaluate(() => window.__tapProbe.state());
    return signature(st);
  };
  let sig;
  try {
    sig = await reach();
  } catch (e) {
    result.why = String(e?.message ?? e).split('\n')[0];
    if (visit) await visit.context.close().catch(() => undefined);
    result.ms = Date.now() - started;
    return result;
  }
  result.reached = true;
  const ambient = await measureAmbient(visit.page);
  result.ambient = ambient;
  const listing = await visit.page.evaluate(() => window.__tapProbe.list());
  const dom = await listDom(visit.page);
  result.scenes = listing.scenes;
  const shot = await visit.page.screenshot();
  const sharp = (await import('sharp')).default;
  await sharp(shot).resize({ width: 590 }).jpeg({ quality: 70 }).toFile(join(OUT, 'crops', `${screen.id.replace(/\W+/g, '-')}-screen.jpg`));
  result.shot = `crops/${screen.id.replace(/\W+/g, '-')}-screen.jpg`;

  const all = [...listing.targets.map((t) => ({ ...t, kind: 'interactive' })), ...dom.map((t) => ({ ...t, kind: 'dom' })), ...listing.looksTappable.map((t) => ({ ...t, kind: 'looks-tappable' }))];
  let taps = 0;
  found.seenHome ??= new Set();
  for (const t of all) {
    const key = thingKey(t);
    // The home stops overlap: a thing already tapped at an earlier stop is not tapped again.
    if (screen.home) {
      if (found.seenHome.has(key)) {
        result.seenElsewhere = (result.seenElsewhere ?? 0) + 1;
        continue;
      }
      found.seenHome.add(key);
    }
    const entry = { key, kind: t.kind, scene: t.scene ?? 'dom', type: t.type, name: t.name, texture: t.texture, label: t.label, box: t.box, hit: t.hit, tapAt: t.tapAt, minSide: t.minSide, picture: t.picture?.texture, pictureCoverage: t.pictureCoverage };
    entry.flags = t.kind === 'looks-tappable' ? [{ kind: 'looks-tappable', note: `not interactive; a tap goes to ${t.receiver ? `${t.receiver.name || t.receiver.type} (whole screen)` : 'nothing'}` }] : flagsFor(t);
    const skip = t.kind !== 'looks-tappable' && skipReason(t);
    if (skip) {
      entry.response = 'skipped';
      entry.why = skip;
      result.things.push(entry);
      continue;
    }
    if (taps >= MAX) {
      entry.response = 'not-tapped';
      entry.why = '--max reached';
      result.things.push(entry);
      continue;
    }
    // Back to the screen when the last tap left it, and find this thing on it again.
    try {
      const st = await visit.page.evaluate(() => window.__tapProbe.state());
      if (signature(st) !== sig || (screen.atStop && !(await screen.atStop(h)))) sig = await reach();
      let ok = await locate(visit.page, t, key);
      if (!ok) {
        // Redrawn under a marker the sweep does not know (a page of the book, a room of a card): start over.
        sig = await reach();
        ok = await locate(visit.page, t, key);
      }
      if (!ok) {
        entry.response = 'not-found-again';
        result.things.push(entry);
        continue;
      }
      const out = await tapAndWatch(h, t, ambient);
      taps++;
      entry.response = out.response;
      entry.signals = out.signals;
      entry.walk = out.walkKeys;
      entry.tappedAt = out.tap;
      entry.tapReceiver = out.receiver ? `${out.receiver.scene}:${out.receiver.name || out.receiver.texture || out.receiver.type}` : null;
      entry.pixels = out.pixels;
      entry.ambientPixels = out.ambientPixels;
      const bad = ['dead', 'walk-only'].includes(out.response) || (t.kind === 'looks-tappable' && out.response !== 'works') || entry.flags.length;
      if (bad && out.shotB) {
        const file = `crops/${screen.id.replace(/\W+/g, '-')}-${result.things.length}.png`;
        await saveCrop(join(OUT, file), out.shotB, out.shotC, out.region, out.tap).catch(() => undefined);
        entry.crop = file;
      }
      // Remember how to open a game from here, for the game screens.
      if (screen.collectGames) await screen.collectGames(h, t, entry, found);
      console.log(`  [${screen.id}] ${out.response.padEnd(12)} ${entry.kind.padEnd(14)} ${(entry.name || entry.texture || entry.label || entry.type).slice(0, 40).padEnd(40)} ${out.signals.join(' ')}${entry.flags.length ? `  [${entry.flags.map((f) => f.kind).join(',')}]` : ''}`);
    } catch (e) {
      entry.response = 'error';
      entry.why = String(e?.message ?? e).split('\n')[0].slice(0, 200);
      console.log(`  [${screen.id}] error        ${entry.name || entry.texture}: ${entry.why}`);
    }
    result.things.push(entry);
  }
  result.errors = visit ? visit.errors.slice(0, 20) : [];
  if (visit) await visit.context.close().catch(() => undefined);
  result.ms = Date.now() - started;
  return result;
}

// ---- run -------------------------------------------------------------------------------------------------
const found = { games: [] };
const results = [];
const t0 = Date.now();
const WORKERS = Math.max(1, Number(flag('--workers', 2)) || 2);
const wanted = (screen) => !WANT.length || WANT.some((w) => screen.id === w || screen.id.startsWith(`${w}:`) || screen.id.startsWith(w));
const header = () => ({ started: new Date(t0).toISOString(), url: baseUrl, view: DESKTOP ? 'desktop' : 'tablet', renderer: WEBGL ? 'webgl' : 'canvas', slow: SLOW });

const done = [];
try {
  const plain = SCREENS.filter((s) => !s.expand && wanted(s));
  // The home stops share what they have tapped, so they run one after another, in one worker.
  const homeStops = plain.filter((s) => s.home);
  const others = plain.filter((s) => !s.home);
  const homeRun = (async () => {
    const out = [];
    for (const s of homeStops) {
      console.log(`\n== ${s.id} (${s.title})`);
      const r = await sweepScreen(s, found);
      if (!r.reached) console.log(`  ${s.id} not reached: ${r.why}`);
      out.push(r);
      done.push(r);
      await writeReport(OUT, { ...header(), results: done.slice() });
    }
    return out;
  })();
  const otherRun = (async () => {
    const out = [];
    let next = 0;
    const worker = async () => {
      while (next < others.length) {
        const s = others[next++];
        console.log(`\n== ${s.id} (${s.title})`);
        const r = await sweepScreen(s, found);
        if (!r.reached) console.log(`  ${s.id} not reached: ${r.why}`);
        out.push(r);
        done.push(r);
        await writeReport(OUT, { ...header(), results: done.slice() });
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(WORKERS - (homeStops.length ? 1 : 0), others.length)) }, worker));
    return out;
  })();
  await Promise.all([homeRun, otherRun]);
  // Games found on the way become screens of their own.
  for (const s of SCREENS.filter((x) => x.expand && wanted(x))) {
    const games = s.expand(found).slice(0, GAMES === Infinity ? undefined : GAMES);
    if (!games.length) continue;
    const gameResults = await (async () => {
      const out = [];
      let next = 0;
      const worker = async () => {
        while (next < games.length) {
          const g = games[next++];
          console.log(`\n== ${g.id} (${g.title})`);
          const r = await sweepScreen(g, found);
          if (!r.reached) console.log(`  ${g.id} not reached: ${r.why}`);
          out.push(r);
          done.push(r);
          await writeReport(OUT, { ...header(), results: done.slice() });
        }
      };
      await Promise.all(Array.from({ length: Math.min(WORKERS, games.length) }, worker));
      return out;
    })();
    void gameResults;
  }
} finally {
  await browser.close().catch(() => undefined);
  server?.close();
}
// The report lists screens in the order of SCREENS, then the games.
const order = (id) => {
  const i = SCREENS.findIndex((s) => s.id === id);
  return i >= 0 ? i : SCREENS.length;
};
done.sort((a, b) => order(a.id) - order(b.id) || (a.id < b.id ? -1 : 1));
results.push(...done);
const summary = await writeReport(OUT, { started: new Date(t0).toISOString(), finished: new Date().toISOString(), url: baseUrl, view: DESKTOP ? 'desktop' : 'tablet', renderer: WEBGL ? 'webgl' : 'canvas', slow: SLOW, results });
console.log(`\n${summary}\nreport: ${join(OUT, 'index.html')}`);
