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
 *   C4   the guide is crisp: its crop (data-guide-box) is saved at 2x and scored for sharpness, and
 *        compared with the test-bed reference render when tests/deploy/ref/guide-home.png exists.
 *        The eyes are cropped and compared the same way once the app marks data-guide-eyes.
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
 * Options: --url <url>, --out <dir>, --runs <n> (repeat and report the median timings),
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
import { crop, cropDiff, findTears, isBlank, motion, sharpness } from './frame-checks.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROD = 'https://kids-learning-app-jade.vercel.app';
const REPO = 'mdostal/kids-learning-app';
const SCALE = 2;
const VIEW = { width: 1180, height: 820 };
const GPU_ARGS = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'];
const SOFTWARE_ARGS = ['--use-angle=swiftshader', '--ignore-gpu-blocklist'];
const GPU_FAULT = /WebGL|GL_INVALID|GL_OUT_OF|shader/i;
/** Design-pixel spots on the route (tests/e2e/helpers.ts SPOTS.map and mapSpot('maker'); src/core/layout.ts ACTIVITY_BAR.close). */
const SPOT = { mapButton: { x: 350, y: 70 }, makerOnMap: { x: 860, y: 570 }, closeGame: { x: 1180 - 105, y: 178 } };
const ROUTE_GAME = 'maker/my-room';
/** C4: the in-app guide must keep at least this share of the reference render's sharpness. */
const C4_SHARP_SHARE = 0.8;
/** C4: and differ from a same-size reference by at most this much (0..1). */
const C4_MAX_DIFF = 0.12;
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
    if ((m.type() === 'warning' || m.type() === 'error') && GPU_FAULT.test(m.text())) errors.gpu.push(m.text());
  });
  page.on('requestfailed', (r) => errors.requests.push(`${r.failure()?.errorText ?? 'failed'} ${r.url()}`));
  page.on('response', (r) => {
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
    const tears = findTears(img);
    steps.push({ step: name, file, tears });
    checks.push({
      id: 'C1',
      step: name,
      status: tears.length ? 'fail' : 'pass',
      detail: tears.length ? tears.map((t) => `${t.kind} at y=${(t.y / SCALE).toFixed(1)} (${t.rows} rows, ${Math.round(t.coverage * 100)}% wide)`).join('; ') : 'no full-width line or band',
    });
    return img;
  };
  const guideCrop = async (img, name) => {
    const boxes = { guide: await attr('guide-box'), eyes: await attr('guide-eyes') };
    for (const [part, raw] of Object.entries(boxes)) {
      if (!raw) {
        checks.push({ id: 'C4', step: name, part, status: 'skip', detail: `the app does not mark data-guide-${part === 'guide' ? 'box' : 'eyes'} yet` });
        continue;
      }
      const [x, y, w, h] = raw.split(',').map(Number);
      const c = crop(img, { x: x * SCALE, y: y * SCALE, w: w * SCALE, h: h * SCALE });
      const file = join(dir, `${tag}${name}-${part}.png`);
      writeFileSync(file, encodePng(c));
      const sharp = sharpness(c);
      const refFile = join(ROOT, 'tests/deploy/ref', `${part}-${name}.png`);
      if (!existsSync(refFile)) {
        checks.push({ id: 'C4', step: name, part, status: 'skip', detail: `sharpness ${sharp.toFixed(1)}; no reference render at tests/deploy/ref/${part}-${name}.png to compare with`, sharpness: sharp, file });
        continue;
      }
      const ref = decodePng(readFileSync(refFile));
      const refSharp = sharpness(ref);
      const diff = cropDiff(c, ref);
      const sharpOk = sharp >= C4_SHARP_SHARE * refSharp;
      const diffOk = diff === null || diff <= C4_MAX_DIFF;
      checks.push({
        id: 'C4',
        step: name,
        part,
        status: sharpOk && diffOk ? 'pass' : 'fail',
        detail: `sharpness ${sharp.toFixed(1)} vs reference ${refSharp.toFixed(1)} (need ${Math.round(C4_SHARP_SHARE * 100)}%)` + (diff === null ? '; sizes differ, no pixel diff' : `; diff ${diff.toFixed(3)} (max ${C4_MAX_DIFF})`),
        sharpness: sharp,
        file,
      });
    }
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
      await page.goto(url, { waitUntil: 'commit' });
      // Frame times come from the page's own clock (ms since navigation started), so a slow network
      // before the first byte does not count against the boot screen.
      const frames = [];
      const pageMs = () => page.evaluate(() => Math.round(performance.now())).catch(() => 0);
      while (frames.length < 2 || (frames.at(-1).at < C6_MOTION_MS + 400 && frames.length < 8)) {
        const buf = await page.screenshot({ scale: 'css' });
        frames.push({ at: await pageMs(), img: decodePng(buf), buf });
      }
      frames.forEach((f, i) => writeFileSync(join(dir, `${tag}boot-${i}-${f.at}ms.png`), f.buf));
      let movedAt = null;
      for (let i = 1; i < frames.length && movedAt === null; i++) {
        if (!isBlank(frames[i].img) && motion(frames[i - 1].img, frames[i].img) >= 0.002) movedAt = frames[i].at;
      }
      const progress = [];
      const end = Date.now() + 60_000;
      for (;;) {
        const scene = await attr('scene');
        const p = await attr('boot-progress');
        if (p !== null && progress[progress.length - 1] !== p) progress.push(p);
        if (scene && scene !== 'loading') {
          timings.homeShownMs = Date.now() - t0;
          break;
        }
        if (Date.now() > end) throw new Error('the game never left the loading screen');
        await page.waitForTimeout(25);
      }
      timings.firstMotionMs = movedAt;
      const nums = progress.map(Number);
      const climbs = nums.length >= 2 && nums.every((v, i) => i === 0 || v >= nums[i - 1]) && nums[nums.length - 1] >= 1;
      const motionOk = movedAt !== null && movedAt <= C6_MOTION_MS;
      checks.push({
        id: 'C6',
        step: 'boot',
        status: motionOk && climbs ? 'pass' : 'fail',
        detail:
          (motionOk ? `moving at ${movedAt} ms` : movedAt === null ? `nothing moved in the first ${frames.at(-1)?.at ?? 0} ms (${frames.length} frames)` : `first motion at ${movedAt} ms (need <= ${C6_MOTION_MS})`) +
          '; ' +
          (climbs ? `progress bar ${nums.join(' -> ')}` : progress.length ? `progress bar did not climb to 1 (${progress.join(' -> ')})` : 'no progress bar (data-boot-progress never set)'),
      });
    });

    await step('home', async () => {
      await waitAttr('scene', (v) => v === 'home' || v === 'hub', 30_000);
      if ((await attr('scene')) !== 'home') throw new Error('the site opened the classic hub, not the Lantern home map (is this deploy older than the Lantern look?)');
      await settle();
      const img = await shot('home');
      await guideCrop(img, 'home');
    });

    await step('map', async () => {
      await tap(SPOT.mapButton);
      await waitAttr('map', (v) => v === '1', 10_000);
      await page.waitForTimeout(800);
      await shot('map');
    });

    await step('maker', async () => {
      await tap(SPOT.makerOnMap);
      await waitAttr('map', (v) => v === '0', 10_000);
      await settle();
      const img = await shot('maker');
      await guideCrop(img, 'maker');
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
      await tap(SPOT.closeGame);
      await waitAttr('activity', (v) => v === 'none', 10_000);
      await page.waitForTimeout(800);
      await shot('closed');
    });
  } catch {
    // The failed step is already a check; the error checks below still run on what was seen.
  }

  const renderer = await attr('renderer');
  const want = args.canvas ? ['webgl', 'canvas'] : ['webgl'];
  checks.push({ id: 'C10', part: 'renderer', status: want.includes(renderer) ? 'pass' : 'fail', detail: `drew with ${renderer ?? 'nothing'}` });
  for (const [kind, list] of Object.entries(errors)) {
    checks.push({ id: 'C10', part: kind, status: list.length ? 'fail' : 'pass', detail: list.length ? list.slice(0, 5).join(' | ') + (list.length > 5 ? ` (+${list.length - 5} more)` : '') : `no ${kind} errors` });
  }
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
    for (let r = 1; r <= args.runs; r++) runs.push(await walk(browser, url, dir, r, args));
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
    `**${failed.length ? `${failed.length} failed` : 'all passed'}** (${checks.filter((c) => c.status === 'pass').length} passed, ${checks.filter((c) => c.status === 'skip').length} skipped)`,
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
