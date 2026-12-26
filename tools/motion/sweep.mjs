#!/usr/bin/env node
/*
 * The motion sweep: find things that do not come back (docs/dev.md "The motion sweep").
 *
 * A bounce, a wiggle or a hop is a move there and back: the thing must end exactly where it began, however
 * fast a child taps. This sweep opens every game, and the screens round them, and taps each thing many times
 * in a row faster than its move lasts (and drags a finger across the play area), then asks the game's own
 * motion watch (src/core/motionWatch.ts, on `window.__klaMotion` in a test browser) what did not come back:
 *
 *   drift         every move on a value was there-and-back, yet the thing rests somewhere new (a stone that is
 *                 a little bigger after each tap);
 *   stacked-loop  a second never-ending move was started on a value that already had one (a pulse on a pulse).
 *
 * Each game is hammered twice: once as it opens, while the guide is still explaining (taps wait then, and the
 * guide bobs: src/core/listen.ts), and once with the waiting off, which is what a tablet with the sound off does.
 *
 * It exits 1 when anything drifted, so it can gate a release. Output (default
 * /pantheon/scratch/kids-learning-app/motion-sweep/<date-time>/): report.json, and a screenshot per fault.
 *
 * Run:   npm run motion:sweep -- [--build] [--games <kinds|n>] [--screens <ids>|none] [--max <things>]
 *                                [--taps <n>] [--workers <n>] [--slow <x>] [--out <dir>] [--webgl] [--list]
 * See `--help`.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, CANVAS_ARGS, GPU_ARGS, KID_HOST, kidHostArgs, makeHelpers, serveDist, sleep, slowFactor } from '../taps/harness.mjs';
import { installTapProbe } from '../taps/probe.mjs';
import { SCREENS } from '../taps/screens.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const args = process.argv.slice(2);
const flag = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const has = (name) => args.includes(name);

if (has('--help') || has('-h')) {
  console.log(`motion sweep: tap everything fast, many times, and report what did not come back to rest.

  --out <dir>        where to write (default /pantheon/scratch/kids-learning-app/motion-sweep/<stamp>)
  --games <list|n>   comma list of game kinds (sound-bench,slide-sled...), or a number: only the first n (default: all)
  --screens <ids>    comma list of screens or prefixes from the tap sweep (default: all but games); "none" for games only
  --max <n>          at most n things hammered per game or screen (default 14)
  --taps <n>         taps in a row on each thing (default 6, 45 ms apart)
  --build            run \`npm run build\` first (otherwise dist/ must exist)
  --dist <dir>       serve this build instead of dist/
  --port <n>         port for the built-in server (default 4383)
  --workers <n>      pages working at once (default 2)
  --slow <x>         stretch every wait (default from the machine's load)
  --webgl            draw with the GPU (WebGL) instead of Canvas
  --list             print the game kinds and screens, and stop
`);
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const OUT = resolve(flag('--out', `/pantheon/scratch/kids-learning-app/motion-sweep/${stamp}`));
const PORT = Number(flag('--port', process.env.MOTION_PORT || 4383));
const MAX = Number(flag('--max', 14));
const TAPS = Number(flag('--taps', 6));
const WORKERS = Math.max(1, Number(flag('--workers', 2)));
const SLOW = await slowFactor(flag('--slow', 0));
const WANT_GAMES = flag('--games', '');
const WANT_SCREENS = flag('--screens', '');
const VIEW = { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true };

if (has('--build')) await build(ROOT);
const dist = resolve(flag('--dist', join(ROOT, 'dist')));
if (!existsSync(join(dist, 'index.html'))) {
  console.error(`No build at ${dist}: run \`npm run build\` first, or pass --build.`);
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });
const server = await serveDist(dist, PORT);
const baseUrl = `http://${KID_HOST}:${PORT}/`;
const { chromium } = await import('@playwright/test');
const browser = await chromium.launch({ headless: true, args: [...(has('--webgl') ? GPU_ARGS : CANVAS_ARGS), '--mute-audio', ...kidHostArgs(PORT)] });
const wait = (ms) => sleep(ms * SLOW);

/** A fresh visit: nothing saved, the probe in, a game's first-time "how to play" card kept away (it takes every tap). */
async function freshPage() {
  const context = await browser.newContext({ ...VIEW, isMobile: false, serviceWorkers: 'block' });
  await context.addInitScript(installTapProbe, {});
  await context.addInitScript(() => {
    window.__klaTestTutorials = 'off';
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors, h: makeHelpers(page, { baseUrl, view: VIEW, slow: SLOW }) };
}

const faultsOf = (page) => page.evaluate(() => (window.__klaMotion ? window.__klaMotion.faults() : null));
const forget = (page) => page.evaluate(() => window.__klaMotion?.reset());

/** Tap one spot `n` times, faster than a bounce lasts. */
async function hammer(page, at, n = TAPS) {
  for (let i = 0; i < n; i++) {
    await page.touchscreen.tap(at.x, at.y).catch(() => undefined);
    await sleep(45);
  }
}

/** A finger dragged fast across the play area, three times: what a slide or a tracing game is given. */
async function drags(v) {
  const box = await v.h.canvasBox();
  const at = (x, y) => [box.x + (x / 1180) * box.width, box.y + (y / 820) * box.height];
  for (const y of [360, 470, 580]) {
    await v.page.mouse.move(...at(140, y));
    await v.page.mouse.down();
    for (let x = 140; x <= 1040; x += 90) await v.page.mouse.move(...at(x, y + ((x / 90) % 2 ? 26 : -26)));
    await v.page.mouse.up();
    await sleep(60);
  }
}

/**
 * Hammer every tappable thing on the page (up to MAX), then drag. After each thing `stay()` says whether to go
 * on: `true`, `false`, or 'again' when it opened the screen afresh, so the things are listed again and those
 * not yet hammered are found by what and where they are.
 */
async function hammerAll(v, { skip = () => false, stay = async () => true, withDrags = true } = {}) {
  const keyOf = (t) => `${t.scene}|${t.type}|${t.name}|${t.texture}|${Math.round(t.box.x / 24)},${Math.round(t.box.y / 24)}`;
  const seen = new Set();
  let going = true;
  for (let lists = 0; going && lists < 4 && seen.size < MAX; lists++) {
    const listing = await v.page.evaluate(() => window.__tapProbe.list());
    const things = (listing.targets ?? []).filter((t) => !t.catchAll && !skip(t) && !seen.has(keyOf(t)));
    if (!things.length) break;
    let again = false;
    for (const t of things) {
      if (seen.size >= MAX) break;
      seen.add(keyOf(t));
      const now = await v.page.evaluate((id) => window.__tapProbe.whereIs(id), t.id).catch(() => null);
      if (!now) continue;
      await hammer(v.page, { x: now.x, y: now.y });
      await sleep(120);
      const on = await stay();
      if (on === true) continue;
      going = on === 'again';
      again = going;
      break;
    }
    if (!again) break;
  }
  if (withDrags && going && (await stay()) !== false) await drags(v);
  return { hammered: seen.size };
}

/** After the last tap: let every move end, then read what did not come back. */
async function verdict(v, id, n) {
  await wait(2600);
  const faults = await faultsOf(v.page);
  if (faults === null) return { id, ...n, error: 'the motion watch is not on this page (window.__klaMotion)' };
  if (faults.length) await v.page.screenshot({ path: join(OUT, `${id.replace(/\W+/g, '-')}.png`) }).catch(() => undefined);
  await forget(v.page);
  const errors = v.errors.splice(0);
  return { id, ...n, faults, ...(errors.length ? { pageErrors: errors.slice(0, 3) } : {}) };
}

// ---- games -------------------------------------------------------------------------------------------------
/** Things on a game's bar that leave the game or restart it: hammering them only closes what is being checked. */
const LEAVES = /^(activity-close|mode-)/;

async function openGame(v, game, listen) {
  await v.page.evaluate((on) => {
    window.__klaTestListen = on ? undefined : 'off';
  }, listen);
  const ok = await v.page.evaluate(([w, a]) => window.__klaOpenGame(w, a), [game.worldId, game.activityId]);
  if (!ok) return false;
  return (await v.h.waitData('activity', (x) => x === `${game.kind}:play`, 20_000)) !== null;
}

async function sweepGame(v, game) {
  const id = `game:${game.kind}`;
  const playing = async () => (await v.h.data('activity')) === `${game.kind}:play`;
  await forget(v.page);
  // 1. As it opens, the guide still talking: taps wait, the guide bobs.
  if (!(await openGame(v, game, true))) return { id, error: 'the game did not open' };
  const held = (await v.h.data('listen')) === 'hold';
  await hammer(v.page, { x: 590, y: 480 }, 10);
  await hammer(v.page, { x: 300, y: 560 }, 6);
  // 2. The waiting off (a tablet with the sound off): every tap lands.
  if (!(await openGame(v, game, false))) return { id, error: 'the game did not open again' };
  await wait(900);
  let reopened = 0;
  const n = await hammerAll(v, {
    skip: (t) => LEAVES.test(t.name) || t.scene !== 'activity',
    stay: async () => {
      if (await playing()) return true;
      // The taps finished the game or left it: open it again and carry on with what has not been hammered yet.
      if (reopened++ >= 3 || !(await openGame(v, game, false))) return false;
      await wait(900);
      return 'again';
    },
  });
  return verdict(v, id, { ...n, heldAtOpen: held });
}

// ---- screens -----------------------------------------------------------------------------------------------
async function sweepScreen(v, screen, found) {
  const id = `screen:${screen.id}`;
  const ok = await screen.reach(v.h, found).catch((e) => String(e?.message ?? e).split('\n')[0]);
  if (ok !== true) return { id, error: typeof ok === 'string' ? ok : 'could not reach the screen' };
  await v.h.settled();
  await forget(v.page);
  // A tap may open a card or walk the guide off: the taps go on wherever that leads, as a child's would.
  const n = await hammerAll(v, { skip: (t) => /^(preview-|dev-|devmap|dev_)/i.test(t.name), withDrags: false });
  return verdict(v, id, n);
}

// ---- the run -----------------------------------------------------------------------------------------------
const first = await freshPage();
await first.h.load('');
const allGames = await first.page.evaluate(() => window.__klaGames());
// One entry per kind: the same game at another sign runs the same code.
const games = [...new Map(allGames.map((g) => [g.kind, g])).values()];
const screens = SCREENS.filter((s) => !s.expand);
if (has('--list')) {
  console.log(`games (${games.length}):\n  ${games.map((g) => g.kind).join(' ')}\n\nscreens (${screens.length}):\n  ${screens.map((s) => s.id).join(' ')}`);
  await browser.close();
  server.close();
  process.exit(0);
}
const wantGames = /^\d+$/.test(WANT_GAMES) ? games.slice(0, Number(WANT_GAMES)) : WANT_GAMES ? games.filter((g) => WANT_GAMES.split(',').includes(g.kind)) : games;
const wantScreens = WANT_SCREENS === 'none' ? [] : WANT_SCREENS ? screens.filter((s) => WANT_SCREENS.split(',').some((w) => s.id === w || s.id.startsWith(`${w}:`))) : screens;
await first.context.close();

console.log(`motion sweep: ${wantGames.length} games, ${wantScreens.length} screens, ${TAPS} taps a thing, up to ${MAX} things each, ${WORKERS} at once, waits x${SLOW}`);
const jobs = [...wantGames.map((game) => ({ game })), ...wantScreens.map((screen) => ({ screen }))];
const results = [];
const found = { games: [] };
const say = (r) => {
  const mark = r.error ? 'NOT RUN' : r.faults.length ? `FAULT x${r.faults.length}` : 'ok';
  console.log(`  ${mark.padEnd(9)} ${r.id}${r.error ? `: ${r.error}` : ` (${r.hammered} things)`}`);
  for (const f of r.faults ?? []) console.log(`            ${f.kind}: ${f.thing}: ${f.value} rested at ${f.rest}, now ${f.now} (${f.moves} moves)`);
};

async function worker() {
  let v = null;
  for (;;) {
    const job = jobs.shift();
    if (!job) break;
    let r;
    try {
      if (job.screen) {
        // Each screen is reached from a fresh visit, the way the tap sweep reaches it.
        if (v) await v.context.close().catch(() => undefined);
        v = await freshPage();
        r = await sweepScreen(v, job.screen, found);
      } else {
        if (!v || !(await v.page.evaluate(() => !!window.__klaOpenGame).catch(() => false))) {
          if (v) await v.context.close().catch(() => undefined);
          v = await freshPage();
          await v.h.load('');
          await v.h.unlock();
        }
        r = await sweepGame(v, job.game);
      }
    } catch (e) {
      r = { id: job.screen ? `screen:${job.screen.id}` : `game:${job.game.kind}`, error: String(e?.message ?? e).split('\n')[0] };
      if (v) await v.context.close().catch(() => undefined);
      v = null;
    }
    results.push(r);
    say(r);
  }
  if (v) await v.context.close().catch(() => undefined);
}
await Promise.all(Array.from({ length: WORKERS }, worker));
await browser.close();
server.close();

const faulty = results.filter((r) => r.faults?.length);
const notRun = results.filter((r) => r.error);
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ at: new Date().toISOString(), taps: TAPS, max: MAX, slow: SLOW, results }, null, 2));
console.log(`\n${results.length - notRun.length} swept, ${faulty.length} with something that did not come back, ${notRun.length} not run. Report: ${join(OUT, 'report.json')}`);
if (faulty.length) process.exit(1);
// A sweep that could not open most of what it was asked to has not checked anything.
if (notRun.length > results.length * 0.2) process.exit(2);
