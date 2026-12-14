#!/usr/bin/env node
/**
 * The update check: a device that already has the app saved is moved on to a newer build.
 *
 * It builds the app twice under two build names, serves the first, lets a browser save it,
 * swaps the second in behind the same address, and then checks what a returning device sees:
 *
 *   1. it opens its saved copy (the old build) and the "new version" bar shows at once;
 *   2. the new build is fetched in the background and the bar says it is ready,
 *      while the old build keeps playing untouched;
 *   3. one tap on the bar's button changes over to the new build, with no bar left.
 *
 * Run: `npm run update-check` (needs the Playwright browsers; set UPDATE_PORT for another port).
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const PORT = Number(process.env.UPDATE_PORT ?? 4396);
// Work files go where the caller says. On dragon that is under /pantheon (TMPDIR=/pantheon/scratch/tmp); never /tmp.
const BASE = process.env.UPDATE_DIR ?? process.env.TMPDIR;
if (!BASE) {
  console.error('Set UPDATE_DIR (or TMPDIR) to a folder for the two builds.');
  process.exit(2);
}
const ROOT = join(BASE, 'update-check');
const A = join(ROOT, 'a');
const B = join(ROOT, 'b');
const URL = `http://localhost:${PORT}/`;
const WAIT = Number(process.env.UPDATE_WAIT ?? 240_000);
/** "At once": the bar is up this soon after a returning device opens the app. */
const AT_ONCE = Number(process.env.UPDATE_AT_ONCE ?? 20_000);
/**
 * UPDATE_OLD_DIST: a build of an older commit (today's production, say) to use as the saved copy, to prove a
 * device in the field moves on. Builds before 2026-12-12 have no bar: the new version takes over by itself
 * (public/sw-update.js) and they reload themselves once.
 */
const OLD_DIST = process.env.UPDATE_OLD_DIST;

function build(name, dir) {
  execFileSync('npx', ['vite', 'build', '--outDir', dir, '--emptyOutDir'], { env: { ...process.env, BUILD_ID: name }, stdio: ['ignore', 'ignore', 'inherit'] });
}
/**
 * The server: plain files from whichever build is live, read fresh on every request, with the headers
 * production sends for the files that decide an update (vercel.json: sw.js is never cached). Going live is
 * changing one variable, so there is no moment with half a build on disk and nothing remembered from the old one.
 */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.ico': 'image/x-icon' };
let live = A;
function swapIn(dir) {
  live = dir;
}
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new globalThis.URL(req.url, URL).pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(live, path);
  try {
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    const body = readFileSync(file);
    const fresh = /(^|\/)(sw\.js|index\.html|manifest\.webmanifest)$/.test(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': body.length, 'Cache-Control': fresh ? 'no-cache, no-store, must-revalidate' : 'public, max-age=0' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});

const steps = [];
const t0 = Date.now();
function check(name, ok, detail = '') {
  steps.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}  [${Math.round((Date.now() - t0) / 1000)} s]`);
}

for (const dir of [A, B]) rmSync(dir, { recursive: true, force: true });
mkdirSync(ROOT, { recursive: true });
if (OLD_DIST) {
  if (!existsSync(join(OLD_DIST, 'sw.js'))) {
    console.error(`${OLD_DIST} is not a build of the app (no sw.js).`);
    process.exit(2);
  }
  console.log(`old build: ${OLD_DIST}; building the new one...`);
  cpSync(OLD_DIST, A, { recursive: true });
} else {
  console.log('building the old and the new build...');
  build('old-build', A);
}
build('new-build', B);
swapIn(A);

await new Promise((done) => server.listen(PORT, done));
let browser;
try {
  browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
  const game = page.locator('#game');
  const attr = (name) => game.getAttribute(name);
  const bar = page.locator('#update-bar');
  // Note: waitForFunction does not await an async predicate (a Promise is truthy), so poll inside evaluate.
  const saved = () =>
    page.evaluate(async (timeoutMs) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.active?.state === 'activated' && navigator.serviceWorker.controller !== null) return;
        await new Promise((r) => setTimeout(r, 250));
      }
      throw new Error('service worker did not activate in time');
    }, WAIT);
  const onHome = () => page.waitForFunction(() => ['home', 'hub'].includes(document.getElementById('game')?.dataset.scene ?? ''), null, { timeout: WAIT });

  // A first visit saves the app. No bar, then or after: the first copy is not an update.
  await page.goto(URL);
  await onHome();
  await saved();
  await page.waitForTimeout(1500);
  check('a first visit saves the app and shows no bar', !(await bar.isVisible().catch(() => false)) && (await attr('data-update')) !== 'ready' && (await attr('data-update')) !== 'getting', `update ${await attr('data-update')}`);
  await page.reload();
  await onHome();
  await page.waitForTimeout(3000);
  if (!OLD_DIST) check('opened again with nothing new: the saved copy, no bar', (await attr('data-build')) === 'old-build' && (await attr('data-update')) === 'none' && !(await bar.isVisible()), `build ${await attr('data-build')}, update ${await attr('data-update')}`);

  // A newer build goes live; the device comes back.
  swapIn(B);
  const back = Date.now();
  await page.reload();
  if (OLD_DIST) {
    // A page from before the bar: it moves on by itself, once the browser has looked for a newer version.
    // A real browser looks after a visit; a headless one does not, so the look is asked for here.
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: WAIT });
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    await page.waitForFunction(() => document.getElementById('game')?.dataset.build === 'new-build', null, { timeout: WAIT }).catch(() => undefined);
    check('a device holding the older build moves on to the new one by itself', (await attr('data-build')) === 'new-build', `build ${await attr('data-build')}, ${Math.round((Date.now() - back) / 1000)} s`);
    await onHome();
    await page.waitForTimeout(3000);
    check('and no bar is left', (await attr('data-update')) === 'none' && !(await bar.isVisible()), `update ${await attr('data-update')}`);
  } else {
    await onHome();
    check('a returning device opens its saved copy', (await attr('data-build')) === 'old-build', `build ${await attr('data-build')}`);
    await bar.waitFor({ state: 'visible', timeout: AT_ONCE }).catch(() => undefined);
    check(`the bar shows at once that a newer version exists (within ${AT_ONCE / 1000} s)`, await bar.isVisible(), `update ${await attr('data-update')}, ${Math.round((Date.now() - back) / 1000)} s after coming back`);
    await page.waitForFunction(() => document.getElementById('game')?.dataset.update === 'ready', null, { timeout: WAIT }).catch(() => undefined);
    check('the new version is fetched in the background and the bar says ready', (await attr('data-update')) === 'ready', `update ${await attr('data-update')}, ${Math.round((Date.now() - back) / 1000)} s after coming back`);
    check('the old build keeps playing until the tap', (await attr('data-build')) === 'old-build', `build ${await attr('data-build')}`);
    await page.screenshot({ path: join(ROOT, 'bar-ready.png') });

    await bar.locator('button').click();
    await page.waitForFunction(() => document.getElementById('game')?.dataset.build === 'new-build', null, { timeout: WAIT }).catch(() => undefined);
    check('one tap changes over to the new build', (await attr('data-build')) === 'new-build', `build ${await attr('data-build')}`);
    await onHome();
    await page.waitForTimeout(3000);
    check('and no bar is left', (await attr('data-update')) === 'none' && !(await bar.isVisible()), `update ${await attr('data-update')}`);
  }
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
const failed = steps.filter((s) => !s.ok).length;
console.log(`\n${steps.length - failed} of ${steps.length} passed.${OLD_DIST ? '' : ` Screenshot: ${join(ROOT, 'bar-ready.png')}`}`);
process.exit(failed ? 1 : 0);
