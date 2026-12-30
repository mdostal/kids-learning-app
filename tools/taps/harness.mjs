/*
 * What the sweeps share (tools/taps, tools/layout, tools/motion, tools/guess, tools/hold): serving a build of the game, the browser
 * a sweep drives, and the helpers every screen in tools/taps/screens.mjs uses to get somewhere with taps.
 *
 * The browser never installs the service worker (`serviceWorkers: 'block'`): with it, every fresh visit
 * downloads the whole install copy (about 2,300 files), and a sweep makes many fresh visits.
 */
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

/** The design size every screen is drawn at (src/core/layout.ts GAME_WIDTH x GAME_HEIGHT); Phaser scales it to fit. */
export const DESIGN = { width: 1180, height: 820 };

/** A kid's device is not localhost: this name maps to the local server, so the dev tools stay hidden. */
export const KID_HOST = 'kids-sweep.test';

/** An empty page on the game's own address: where a sweep clears what a visit saved, with the game not running. */
export const BLANK_PATH = '/__tap-sweep-blank';

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain', '.zip': 'application/zip', '.bin': 'application/octet-stream',
};

/** Serve a build folder on 127.0.0.1:`port` (unknown paths get index.html, as on Vercel). */
export function serveDist(dir, port) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === BLANK_PATH) {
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

/**
 * The environment a build is started with: this process's, without NODE_ENV. A sweep that has loaded
 * the game's TypeScript through Vite (the guess sweep's rules part) runs with NODE_ENV=development
 * from then on, and a build that inherits it is not the build families get: its service worker is
 * not minified and the budget check cannot read its list.
 */
export function buildEnv(env = process.env) {
  const rest = { ...env };
  delete rest.NODE_ENV;
  return rest;
}

/** `npm run build` in `root`. */
export async function build(root) {
  console.log('building (npm run build)...');
  await new Promise((ok, fail) => {
    const p = spawn('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', env: buildEnv() });
    p.on('exit', (code) => (code === 0 ? ok() : fail(new Error(`build failed (${code})`))));
  });
}

/** Chrome's flags: Canvas (no GPU, as the e2e tests draw) or WebGL on the GPU. */
export const CANVAS_ARGS = ['--disable-gpu', '--disable-3d-apis'];
export const GPU_ARGS = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'];

/** Flags that make KID_HOST reach the local server and count as a secure origin. */
export function kidHostArgs(port) {
  return [`--host-resolver-rules=MAP ${KID_HOST} 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=http://${KID_HOST}:${port}`];
}

/** How much to stretch every wait on a busy machine (load per core). */
export async function slowFactor(asked) {
  if (Number(asked)) return Number(asked);
  const { cpus, loadavg } = await import('node:os');
  const busy = loadavg()[0] / cpus().length;
  return busy > 3 ? 2.5 : busy > 1.5 ? 1.7 : 1;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The helpers the screens use (tools/taps/screens.mjs) on one page: read #game's data-* markers, tap at design
 * px the way a finger does (the canvas is scaled to fit the window), wait for markers, load a fresh visit.
 * `view.hasTouch` taps with the touchscreen, else with the mouse. Every wait is stretched by `slow`.
 */
export function makeHelpers(page, { baseUrl, view, slow = 1 }) {
  const wait = (ms) => sleep(ms * slow);
  const data = (key) => page.evaluate((k) => document.getElementById('game')?.dataset[k] ?? null, key).catch(() => null);
  const canvasBox = async () => {
    const box = await page.locator('#game canvas').first().boundingBox();
    if (!box) throw new Error('no game canvas');
    return box;
  };
  const tapPage = async (x, y) => {
    if (view.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const tapDesign = async (x, y) => {
    const box = await canvasBox();
    await tapPage(box.x + (x / DESIGN.width) * box.width, box.y + (y / DESIGN.height) * box.height);
  };
  /**
   * Press a page point and lift `ms` later, as a finger does: the press and the lift reach the page as two
   * events with time between them (`tapPage` sends both at once, usually inside one frame). The hold is real
   * time, never stretched: it is what is being measured (tools/hold/sweep.mjs).
   */
  const holdPage = async (x, y, ms) => {
    if (!view.hasTouch) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await sleep(ms);
      await page.mouse.up();
      return;
    }
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await sleep(ms);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await cdp.detach().catch(() => undefined);
    }
  };
  const waitData = async (key, test, ms) => {
    const end = Date.now() + ms * slow;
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
    const end = Date.now() + ms * slow;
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
    await page.goto(baseUrl + query, { waitUntil: 'load', timeout: 120_000 * slow });
    await page.waitForFunction(() => {
      const s = document.getElementById('game')?.dataset.scene;
      return !!s && s !== 'loading' && s !== 'boot';
    }, null, { timeout: 120_000 * slow });
    await page.waitForFunction(() => !!window.__klaGame, null, { timeout: 30_000 });
    await wait(2500);
  };
  /** The first tap of a visit unlocks sound; on the home map it lands on open snow. */
  const unlock = async () => {
    await tapDesign(600, 640);
    await wait(2500);
    await settled();
  };
  return { page, data, tapDesign, tapPage, holdPage, waitData, settled, load, unlock, wait, canvasBox };
}

/**
 * Clear what the last visit saved (progress, settings), on the blank page of the same address with the game
 * not running to save it again, so the next load is a fresh visit that reuses the downloaded pictures.
 */
export async function clearVisit(page, baseUrl) {
  await page.goto(`${baseUrl}${BLANK_PATH.slice(1)}`).catch(() => undefined);
  await page
    .evaluate(async () => {
      localStorage.clear();
      sessionStorage.clear();
      const dbs = indexedDB.databases ? await indexedDB.databases() : [];
      await Promise.all(
        dbs.map(
          (d) =>
            new Promise((ok) => {
              const r = indexedDB.deleteDatabase(d.name);
              r.onsuccess = r.onerror = r.onblocked = () => ok();
            }),
        ),
      );
    })
    .catch(() => undefined);
}
