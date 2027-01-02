#!/usr/bin/env node
/*
 * Verify the deployed site the way a child's tablet sees it (PANT-2040, docs/plan/playtest.md).
 * Founder rule (2026-12-05): verify the app on deploy, don't just claim it is done.
 *
 * Opens the site in Chromium on the machine's real GPU (WebGL, as the tablets draw it) at the
 * tablet size, 1180x820 at 2x, walks one fixed route, saves a screenshot of every step and runs
 * these checks on what it saw:
 *
 *   C1   no tear: nothing runs straight across the whole screen (a texture seam, the white band
 *        behind the top bar). scripts/frame-checks.mjs findTears, on every step's screenshot.
 *   C4   the guide and its eyes match the test bed (PANT-2038): the site is opened again with
 *        ?guide=still, the guide (data-guide-box) and eyes (data-guide-eyes) are cropped and compared
 *        with tests/reference/guide-c4/*.png under the limits of scripts/guide-check.mjs. Skipped
 *        when the build has no ?guide=still or the references are not in this checkout.
 *   C6   the boot is alive: something moves on screen within 300 ms of opening, and a progress
 *        bar (data-boot-progress on #game, 0 to 1) climbs to full before the home map shows.
 *   C10  zero page errors, console errors, failed requests or GPU complaints on the whole route,
 *        and the game really drew with WebGL.
 *
 * The route: boot -> home map -> picture map -> walk to Making -> open My Room -> close it.
 *
 *   node scripts/deploy-check.mjs --target prod
 *   node scripts/deploy-check.mjs --target preview            the Vercel preview of HEAD (gh finds it)
 *   node scripts/deploy-check.mjs --target dev                the Vercel preview of origin/dev
 *   node scripts/deploy-check.mjs --target pr-80 --url https://kids-learning-app-xyz.vercel.app
 *
 * Options: --url <url>, --out <dir>, --runs <n> (repeat and report the median timings), --tries <n>
 * (walk again when a walk fails, default 3; earlier failures are listed as RETRIED),
 * --software (WebGL in software, for a machine without a GPU: slow), --canvas (allow Canvas; for
 * trying the script against a local build only).
 *
 * Environment: VERCEL_AUTOMATION_BYPASS_SECRET is sent as x-vercel-protection-bypass so protected
 * preview deploys open; DEPLOY_URL_<TARGET> (e.g. DEPLOY_URL_DEV) sets a target's URL;
 * DEPLOY_CHECK_OUT replaces /pantheon/scratch/kids-learning-app/deploy-check as the output root;
 * WEBGL_ARGS replaces the browser's GPU flags (as in playwright.webgl.config.ts).
 *
 * Writes <out>/<date>-<target>/: one PNG per step, guide crops, report.json and report.md.
 * Exits 1 when any check fails, 2 when the site could not be checked at all.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { decodePng, encodePng } from './png.mjs';
import { crop, findTears, guideCompare, isBlank, motion, realTears } from './frame-checks.mjs';
import { goFromMap, openMap } from './map-route.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROD = 'https://kids-learning-app-jade.vercel.app';
const REPO = 'mdostal/kids-learning-app';
const SCALE = 2;
const VIEW = { width: 1180, height: 820 };
const GPU_ARGS = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'];
const SOFTWARE_ARGS = ['--use-angle=swiftshader', '--ignore-gpu-blocklist'];
/** A GPU fault in the console: WebGL errors, lost contexts, shader failures. Not Chrome's driver performance notes ("GPU stall due to ReadPixels"), which the script's own screenshots cause. */
const GPU_FAULT = /WebGL: [A-Z_]+|GL_INVALID|GL_OUT_OF_MEMORY|CONTEXT_LOST|context lost|shader|GPU process/i;
const GPU_NOTE = /GL Driver Message \([^)]*,\s*Performance,/i;
/** Design-pixel spot on the route (src/core/layout.ts ACTIVITY_BAR.close). The map's own spots come from the layout file, through scripts/map-route.mjs. */
const SPOT = { closeGame: { x: 1180 - 105, y: 178 } };
const ROUTE_PLACE = 'maker';
const ROUTE_GAME = 'maker/my-room';
/** C4: the test bed's renders and the limits PANT-2038 set for them (keep in step with scripts/guide-check.mjs LIMITS and PAD). */
const C4_REF = 'tests/reference/guide-c4';
const C4_PAD = 6;
const C4_LIMITS = { guide: { maxDiff: 7, minSharp: 0.4, maxSharp: 1.15 }, eyes: { maxDiff: 11, minSharp: 0.4, maxSharp: 1.15 } };
/** C6: the first moving frame must come within this long of the page starting to load. */
const C6_MOTION_MS = 300;

function parseArgs(argv) {
  const a = { target: 'prod', url: null, out: null, runs: 1, software: process.env.WEBGL_SOFTWARE === '1', canvas: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--target') a.target = argv[++i];
    else if (k === '--url') a.url = argv[++i];
    else if (k === '--out') a.out = argv[++i];
    else if (k === '--runs') a.runs = Math.max(1, Number(argv[++i]) || 1);
    else if (k === '--tries') a.tries = Math.max(1, Number(argv[++i]) || 1);
    else if (k === '--software') a.software = true;
    else if (k === '--canvas') a.canvas = true;
    else if (k === '--help' || k === '-h') {
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
      process.exit(0);
    } else throw new Error(`unknown option ${k}`);
  }
  return a;
}

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

const VERCEL_SCOPE = 'mathew-dostals-projects';

function gh(...args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

/** The URL Vercel deployed for a commit, from the GitHub deployment Vercel records for it (empty when none). */
export function vercelUrlFor(sha) {
  try {
    for (const d of JSON.parse(gh('api', `repos/${REPO}/deployments?sha=${sha}&per_page=20`))) {
      const statuses = JSON.parse(gh('api', `repos/${REPO}/deployments/${d.id}/statuses?per_page=20`));
      const ok = statuses.find((s) => s.state === 'success' && (s.environment_url || s.target_url));
      if (ok) return ok.environment_url || ok.target_url;
    }
  } catch { /* fall through to the next source */ }
  return '';
}

/** The preview URL from the Vercel bot comment on a branch's open PR (its `[vc]:` line carries base64 JSON). */
export function previewUrlFromComments(bodies) {
  for (const body of [...bodies].reverse()) {
    const m = /\[vc\]: #[^:]+:([A-Za-z0-9+/=]+)/.exec(body);
    if (!m) continue;
    try {
      const url = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')).projects?.find((p) => p.previewUrl)?.previewUrl;
      if (url) return url.startsWith('http') ? url : `https://${url}`;
    } catch { /* not the JSON we expect */ }
  }
  return '';
}

function previewUrlForBranch(branch) {
  try {
    const pr = JSON.parse(gh('pr', 'view', branch, '-R', REPO, '--json', 'comments'));
    return previewUrlFromComments(pr.comments.filter((c) => c.author?.login === 'vercel').map((c) => c.body));
  } catch {
    return '';
  }
}

/** Vercel's stable alias for the latest deploy of a branch (exact for short branch names; long ones are hashed). */
export function branchAlias(branch) {
  return `https://kids-learning-app-git-${branch.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${VERCEL_SCOPE}.vercel.app`;
}

function resolveUrl(args) {
  if (args.url) return args.url;
  const env = process.env[`DEPLOY_URL_${args.target.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`];
  if (env) return env;
  if (args.target === 'prod') return PROD;
  if (args.target === 'preview') {
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
    const url = vercelUrlFor(git('rev-parse', 'HEAD')) || previewUrlForBranch(branch);
    if (url) return url;
    throw new Error(`no Vercel preview found for ${branch} (push it, open the PR, wait for the Vercel comment) — or pass --url`);
  }
  if (args.target === 'dev') return branchAlias('dev');
  throw new Error(`no URL for target "${args.target}": pass --url or set DEPLOY_URL_${args.target.toUpperCase()}`);
}

function outDir(args) {
  const root = args.out ?? process.env.DEPLOY_CHECK_OUT ?? '/pantheon/scratch/kids-learning-app/deploy-check';
  const date = new Date().toISOString().slice(0, 10);
  let dir = join(root, `${date}-${args.target}`);
  for (let n = 2; existsSync(dir); n++) dir = join(root, `${date}-${args.target}-${n}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

const median = (xs) => {
  const s = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

/** One walk of the route. Returns its checks, steps and timings. */
async function walk(browser, url, dir, run, args) {
  const headers = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
    ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET, 'x-vercel-set-bypass-cookie': 'true' }
    : undefined;
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SCALE, hasTouch: true, extraHTTPHeaders: headers });
  const page = await context.newPage();
  const origin = new URL(url).origin;
  const errors = { page: [], console: [], requests: [], gpu: [] };
  page.on('pageerror', (e) => errors.page.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.console.push(m.text());
    if ((m.type() === 'warning' || m.type() === 'error') && GPU_FAULT.test(m.text()) && !GPU_NOTE.test(m.text())) errors.gpu.push(m.text());
  });
  // Chrome stops a music file's first download once it has buffered enough and asks for the rest later; that
  // stop is reported as an aborted request and is not a fault. The music check below asks for the positive proof.
  const music = [];
  page.on('requestfailed', (r) => {
    const why = r.failure()?.errorText ?? 'failed';
    if (why === 'net::ERR_ABORTED' && r.resourceType() === 'media') return;
    errors.requests.push(`${why} ${r.url()}`);
  });
  // The boot bar's values, written down in the page itself: on a fast load the bar is full before this
  // script's first look, and a look from outside then sees only the last value.
  await page.addInitScript(() => {
    window.__bootProgress = [];
    new MutationObserver((list) => {
      for (const m of list) {
        const v = m.target.getAttribute?.('data-boot-progress');
        if (v !== null && v !== undefined && window.__bootProgress.at(-1) !== v) window.__bootProgress.push(v);
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-boot-progress'] });
  });
  page.on('response', (r) => {
    if (r.url().includes('/audio/music/')) music.push(`${r.status()} ${r.url().split('/').pop()}`);
    if (r.status() >= 400 && r.url().startsWith(origin)) errors.requests.push(`${r.status()} ${r.url()}`);
  });

  const tag = args.runs > 1 ? `run${run}-` : '';
  const steps = [];
  const checks = [];
  const timings = {};
  const game = page.locator('#game');
  const attr = (name) => game.getAttribute(`data-${name}`).catch(() => null);
  const tap = async ({ x, y }) => {
    const box = await page.locator('#game canvas').boundingBox();
    if (!box) throw new Error('no game canvas');
    await page.touchscreen.tap(box.x + (x / VIEW.width) * box.width, box.y + (y / VIEW.height) * box.height);
  };
  const io = { press: tap, attr, pause: (ms) => page.waitForTimeout(ms) };
  const waitAttr = async (name, test, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = await attr(name);
      if (test(v)) return v;
      if (Date.now() > end) throw new Error(`timed out waiting for data-${name} (last: ${v})`);
      await page.waitForTimeout(100);
    }
  };
  /** Wait until the guide and the camera have stood still for `quiet` ms. */
  const settle = async (quiet = 1500, ms = 45_000) => {
    const end = Date.now() + ms;
    let last = '';
    let since = Date.now();
    for (;;) {
      const now = `${await attr('guide-at')}|${await attr('cam-x')}|${await attr('cam-y')}`;
      if (now !== last) {
        last = now;
        since = Date.now();
      } else if (Date.now() - since >= quiet) return;
      if (Date.now() > end) throw new Error('the guide or the map never stood still');
      await page.waitForTimeout(100);
    }
  };
  const shot = async (name) => {
    const file = join(dir, `${tag}${name}.png`);
    const buf = await page.screenshot({ path: file });
    const img = decodePng(buf);
    const tears = realTears(findTears(img), name, SCALE);
    steps.push({ step: name, file, tears });
    checks.push({
      id: 'C1',
      step: name,
      status: tears.length ? 'fail' : 'pass',
      detail: tears.length ? tears.map((t) => `${t.kind} at y=${(t.y / SCALE).toFixed(1)} (${t.rows} rows, ${Math.round(t.coverage * 100)}% wide)`).join('; ') : 'no full-width line or band',
    });
    return img;
  };
  const step = async (name, fn) => {
    const t = Date.now();
    try {
      await fn();
      timings[name] = Date.now() - t;
    } catch (e) {
      timings[name] = null;
      checks.push({ id: 'route', step: name, status: 'fail', detail: e.message.split('\n')[0] });
      await page.screenshot({ path: join(dir, `${tag}${name}-failed.png`) }).catch(() => {});
      throw e;
    }
  };

  try {
    // C6: frames from the first moment, and the progress bar's values, until the home map shows.
    await step('boot', async () => {
      const t0 = Date.now();
      // Frames come from Chrome's screencast, which sends each frame as it is painted with its paint
      // time; a screenshot loop is far too slow for a 300 ms limit (two frames in 6 s on a busy page).
      // Times count from the first frame the page shows, so a slow network or a busy machine before
      // that first paint does not count against the boot screen.
      const cdp = await context.newCDPSession(page);
      const painted = [];
      cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
        painted.push({ wall: metadata.timestamp * 1000, buf: Buffer.from(data, 'base64') });
        cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      });
      await cdp.send('Page.startScreencast', { format: 'png', maxWidth: VIEW.width, maxHeight: VIEW.height, everyNthFrame: 1 });
      await page.goto(url, { waitUntil: 'commit' });
      const origin = await page.evaluate(() => performance.timeOrigin);
      const pageNow = () => page.evaluate(() => performance.now()).catch(() => 0);
      // Keep filming until 700 ms after the first frame that shows something (a loaded machine paints late,
      // and Chrome may send an empty frame long before; that wait is the browser's, not the boot screen's).
      let looked = 0;
      let firstShown = null;
      const firstWall = () => {
        while (firstShown === null && looked < painted.length) {
          const f = painted[looked++];
          if (!isBlank(decodePng(f.buf))) firstShown = f.wall;
        }
        return firstShown;
      };
      for (let end = Date.now() + 15_000; Date.now() < end; ) {
        const first = firstWall();
        if (first !== null && origin + (await pageNow()) - first > C6_MOTION_MS + 400) break;
        await page.waitForTimeout(50);
      }
      await cdp.send('Page.stopScreencast').catch(() => {});
      await cdp.detach().catch(() => {});
      const shown = painted.find((f) => !isBlank(decodePng(f.buf)));
      const frames = (shown ? painted.slice(painted.indexOf(shown)) : [])
        .map((f) => ({ at: Math.round(f.wall - shown.wall), buf: f.buf }))
        .filter((f) => f.at <= C6_MOTION_MS + 400)
        .slice(0, 40)
        .map((f) => ({ ...f, img: decodePng(f.buf) }));
      frames.forEach((f, i) => writeFileSync(join(dir, `${tag}boot-${i}-${f.at}ms.png`), f.buf));
      timings.firstPaintMs = shown ? Math.round(shown.wall - origin) : null;
      // Motion is measured against the first frame shown, so a slow bob (a little per frame) still counts.
      let movedAt = null;
      for (let i = 1; i < frames.length && movedAt === null; i++) {
        if (motion(frames[0].img, frames[i].img) >= 0.002) movedAt = frames[i].at;
      }
      const end = Date.now() + 60_000;
      for (;;) {
        const scene = await attr('scene');
        if (scene && scene !== 'loading') {
          timings.homeShownMs = Date.now() - t0;
          break;
        }
        if (Date.now() > end) throw new Error('the game never left the loading screen');
        await page.waitForTimeout(25);
      }
      timings.firstMotionMs = movedAt;
      const progress = await page.evaluate(() => window.__bootProgress ?? []).catch(() => []);
      const nums = progress.map(Number);
      const climbs = nums.length >= 2 && nums.every((v, i) => i === 0 || v >= nums[i - 1]) && nums[nums.length - 1] >= 1;
      const motionOk = movedAt !== null && movedAt <= C6_MOTION_MS;
      checks.push({
        id: 'C6',
        step: 'boot',
        status: motionOk && climbs ? 'pass' : 'fail',
        detail:
          (motionOk ? `moving at ${movedAt} ms` : movedAt === null ? `nothing moved in the ${C6_MOTION_MS + 400} ms after the first paint (${frames.length} painted frame${frames.length === 1 ? '' : 's'}; Chrome only sends a frame when the screen changes)` : `first motion at ${movedAt} ms (need <= ${C6_MOTION_MS})`) +
          '; ' +
          (climbs ? `progress bar ${nums.join(' -> ')}` : progress.length ? `progress bar did not climb to 1 (${progress.join(' -> ')})` : 'no progress bar (data-boot-progress never set)'),
      });
    });

    await step('home', async () => {
      await waitAttr('scene', (v) => v === 'home' || v === 'hub', 30_000);
      if ((await attr('scene')) !== 'home') throw new Error('the site opened the classic hub, not the Lantern home map (is this deploy older than the Lantern look?)');
      await settle();
      await shot('home');
    });

    await step('map', async () => {
      await openMap(io, 10_000);
      await page.waitForTimeout(800);
      await shot('map');
    });

    await step('maker', async () => {
      await goFromMap(io, ROUTE_PLACE, 10_000);
      await settle();
      await shot('maker');
    });

    await step('game', async () => {
      const entry = ((await attr('home-games')) ?? '').split(' ').find((s) => s.startsWith(`${ROUTE_GAME}:`));
      if (!entry) throw new Error(`no ${ROUTE_GAME} sign on the home map`);
      const [wx, wy] = entry.split(':')[1].split(',').map(Number);
      await tap({ x: wx - Number(await attr('cam-x')), y: wy - Number(await attr('cam-y')) });
      await waitAttr('game-card', (v) => v && v !== 'none', 30_000);
      await page.waitForTimeout(300);
      const [gx, gy] = ((await attr('game-card-go')) ?? '').split(',').map(Number);
      await tap({ x: gx, y: gy });
      await waitAttr('activity', (v) => v?.endsWith(':play'), 30_000);
      await page.waitForTimeout(800);
      await shot('game');
    });

    await step('closed', async () => {
      // A first visit shows the game's "how to play" card over it. A tap on the X then closes the card and
      // nothing else (TutorialOverlay: the way out closes the instructions, not the game); the next tap closes the game.
      // (A build from before that change closes both on the first tap: then there is no second tap to make.)
      if (((await attr('tutorial')) ?? 'none') !== 'none') {
        await tap(SPOT.closeGame);
        await waitAttr('tutorial', (v) => !v || v === 'none', 10_000);
        await page.waitForTimeout(500);
      }
      if (((await attr('activity')) ?? 'none') !== 'none') await tap(SPOT.closeGame);
      await waitAttr('activity', (v) => v === 'none', 10_000);
      await page.waitForTimeout(800);
      await shot('closed');
    });
  } catch {
    // The failed step is already a check; the error checks below still run on what was seen.
  }

  // Music: after the taps above the home piece is playing (data-music has no ":silent") and its file came from the site.
  const playing = await attr('music');
  if (playing !== null) {
    const got = music.some((m) => /^(200|206|304) /.test(m));
    checks.push({
      id: 'music',
      status: playing && !playing.endsWith(':silent') && playing !== 'none' && got ? 'pass' : 'fail',
      detail: `data-music is ${playing}; ${music.length ? `music files: ${[...new Set(music)].join(', ')}` : 'no music file was asked for'}`,
    });
  }

  // C10 covers the route; it is tallied before C4 reloads the page, whose navigation cancels requests.
  const renderer = await attr('renderer');
  const want = args.canvas ? ['webgl', 'canvas'] : ['webgl'];
  checks.push({ id: 'C10', part: 'renderer', status: want.includes(renderer) ? 'pass' : 'fail', detail: `drew with ${renderer ?? 'nothing'}` });
  for (const [kind, list] of Object.entries(errors)) {
    checks.push({ id: 'C10', part: kind, status: list.length ? 'fail' : 'pass', detail: list.length ? list.slice(0, 5).join(' | ') + (list.length > 5 ? ` (+${list.length - 5} more)` : '') : `no ${kind} errors` });
  }

  // C4: the guide alone and still (?guide=still, PANT-2038), against the test bed's render.
  await step('guide', async () => {
    const refs = ['guide', 'eyes'].filter((part) => existsSync(join(ROOT, C4_REF, `${part}.png`)));
    if (refs.length < 2) {
      checks.push({ id: 'C4', status: 'skip', detail: `no test-bed renders in ${C4_REF} (PANT-2038)` });
      return;
    }
    const still = new URL(url);
    still.searchParams.set('guide', 'still');
    await page.goto(still.href);
    try {
      await waitAttr('guide-box', (v) => !!v, 60_000);
    } catch {
      checks.push({ id: 'C4', status: 'skip', detail: 'the site does not mark the still guide (no ?guide=still in this build; PANT-2038)' });
      return;
    }
    // The camera eases onto the guide: wait until its box stops moving.
    for (let i = 0, same = 0, last = ''; i < 40 && same < 3; i++) {
      await page.waitForTimeout(250);
      const now = await attr('guide-box');
      same = now === last ? same + 1 : 0;
      last = now;
    }
    const canvas = await page.locator('#game canvas').boundingBox();
    if (!canvas) throw new Error('no game canvas');
    const k = canvas.width / VIEW.width;
    const buf = await page.screenshot({ path: join(dir, `${tag}guide-still.png`) });
    const img = decodePng(buf);
    for (const part of ['guide', 'eyes']) {
      const raw = await attr(part === 'guide' ? 'guide-box' : 'guide-eyes');
      if (!raw) {
        checks.push({ id: 'C4', part, status: 'fail', detail: `no data-guide-${part === 'guide' ? 'box' : 'eyes'} on the still guide` });
        continue;
      }
      const [x, y, w, h] = raw.split(',').map(Number);
      const app = crop(img, {
        x: Math.round((canvas.x + (x - C4_PAD) * k) * SCALE),
        y: Math.round((canvas.y + (y - C4_PAD) * k) * SCALE),
        w: Math.round((w + 2 * C4_PAD) * k * SCALE),
        h: Math.round((h + 2 * C4_PAD) * k * SCALE),
      });
      const file = join(dir, `${tag}guide-${part}.png`);
      writeFileSync(file, encodePng(app));
      const r = guideCompare(decodePng(readFileSync(join(ROOT, C4_REF, `${part}.png`))), app);
      const lim = C4_LIMITS[part];
      const ok = r.diff <= lim.maxDiff && r.sharp >= lim.minSharp && r.sharp <= lim.maxSharp;
      checks.push({
        id: 'C4',
        part,
        status: ok ? 'pass' : 'fail',
        detail: `diff ${r.diff.toFixed(1)} (max ${lim.maxDiff}), sharp ${r.sharp.toFixed(2)} (${lim.minSharp} to ${lim.maxSharp})`,
        file,
      });
    }
  }).catch(() => {});

  await context.close();
  return { checks, steps, timings };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let url;
  try {
    url = resolveUrl(args);
  } catch (e) {
    console.error(`deploy-check: ${e.message}`);
    process.exit(2);
  }
  // A protected preview answers with a redirect to Vercel's login; screenshots of that page prove nothing.
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const probe = await fetch(url, { redirect: 'manual', headers: secret ? { 'x-vercel-protection-bypass': secret } : {} }).catch((e) => e);
  if (probe instanceof Error) {
    console.error(`deploy-check: cannot reach ${url}: ${probe.message}`);
    process.exit(2);
  }
  if (probe.status >= 300 && probe.status < 400 && /vercel\.com\/(sso|login)/.test(probe.headers.get('location') ?? '')) {
    console.error(`deploy-check: ${url} is behind Vercel deployment protection; set VERCEL_AUTOMATION_BYPASS_SECRET (Vercel project > Settings > Deployment Protection > Protection Bypass for Automation)`);
    process.exit(2);
  }
  const dir = outDir(args);
  const given = process.env.WEBGL_ARGS?.split(' ').filter(Boolean) ?? [];
  const browserArgs = given.length ? given : args.software ? SOFTWARE_ARGS : GPU_ARGS;
  console.log(`deploy-check ${args.target}: ${url}\n  screenshots -> ${dir}`);
  const browser = await chromium.launch({ args: browserArgs });
  const runs = [];
  try {
    // dragon is a shared machine: a starved browser paints two frames in a second or times out on a
    // screenshot. A walk that fails is walked again (--tries, default 3); the failures of the earlier
    // tries stay in the report as retried, so a fault that comes and goes is still seen.
    for (let r = 1; r <= args.runs; r++) {
      const retried = [];
      let w;
      for (let t = 1; t <= (args.tries ?? 3); t++) {
        w = await walk(browser, url, dir, r, args);
        const bad = w.checks.filter((c) => c.status === 'fail');
        if (!bad.length) break;
        if (t < (args.tries ?? 3)) retried.push(...bad.map((c) => ({ ...c, status: 'retried', detail: `try ${t}: ${c.detail}` })));
      }
      w.checks.push(...retried);
      runs.push(w);
    }
  } finally {
    await browser.close();
  }
  const checks = runs.flatMap((r, i) => r.checks.map((c) => ({ ...c, run: i + 1 })));
  const timingKeys = [...new Set(runs.flatMap((r) => Object.keys(r.timings)))];
  const timings = Object.fromEntries(timingKeys.map((k) => [k, median(runs.map((r) => r.timings[k]))]));
  const failed = checks.filter((c) => c.status === 'fail');
  const report = { target: args.target, url, at: new Date().toISOString(), commit: (() => { try { return git('rev-parse', 'HEAD'); } catch { return null; } })(), software: args.software, runs: args.runs, timings, checks, steps: runs.flatMap((r) => r.steps) };
  writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2));
  const line = (c) => `- ${c.status.toUpperCase()} ${c.id}${c.step ? ` ${c.step}` : ''}${c.part ? ` (${c.part})` : ''}${args.runs > 1 ? ` [run ${c.run}]` : ''}: ${c.detail}`;
  const md = [
    `# Deploy check: ${args.target}`,
    '',
    `${url} at ${report.at}${args.software ? ' (software WebGL)' : ''}`,
    '',
    `**${failed.length ? `${failed.length} failed` : 'all passed'}** (${checks.filter((c) => c.status === 'pass').length} passed, ${checks.filter((c) => c.status === 'skip').length} skipped, ${checks.filter((c) => c.status === 'retried').length} failed on an earlier try)`,
    '',
    '## Checks',
    ...checks.map(line),
    '',
    `## Timings (ms${args.runs > 1 ? `, median of ${args.runs}` : ''})`,
    ...Object.entries(timings).map(([k, v]) => `- ${k}: ${v ?? 'n/a'}`),
    '',
  ].join('\n');
  writeFileSync(join(dir, 'report.md'), md);
  console.log(md);
  process.exit(failed.length ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(`deploy-check: ${e.stack ?? e}`);
    process.exit(2);
  });
}
