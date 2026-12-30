#!/usr/bin/env node
/*
 * The held-press sweep: find things that end differently when a finger stays down a moment
 * (docs/dev.md "The held-press sweep").
 *
 * A finger stays on the glass for 50 to 200 ms. A test's tap sends the press and the lift at once, inside one
 * frame, so no test or sweep could see a thing that opens when the finger goes down and is closed, or
 * answered, when the same finger lifts. The name card in a room did exactly that in 1.1.2 (backlog t-102).
 *
 * For each thing on every screen the tap sweep reaches, and each kind of thing in every game's play screen,
 * this makes up to four tries, each from a fresh open:
 *
 *   quick   press and lift at once (what the tests do);
 *   held    press, 150 ms, lift, as two separate events;
 *   again   only where the quick try opened something that has a marker: put it away the way a child would
 *           (Not now, the close button), then press the same thing held. This is the try that shows the name
 *           card's fault: the guide then stands at the sign, and the card opens under the finger;
 *   long    press, 400 ms, lift: on the screens only, against the 150 ms press (no screen has a long press).
 *
 * and compares where the game is 1 s and 3 s after the lift, as a signature of kinds (tools/hold/compare.mjs):
 * the scene, whether a game is playing, which cards, sheets, panels and pages are open, whether a round was
 * judged, whether the game ended. When the press sent the guide walking, the clock starts when it stands still.
 * A difference is made again before it is believed: both tries a second time, each from a fresh open. If the
 * same press then ends another way, the thing is listed as "could not be compared", not as a difference.
 *
 * It exits 0 only when the differences found are exactly the lines of tools/hold/known.json (each has a
 * verdict: fault, drag or harmless): a new difference fails it, and so does a listed one that is gone.
 * Output (default /pantheon/scratch/kids-learning-app/hold-sweep/<date-time>/): report.json, and a picture of
 * where each side of a difference ended.
 *
 * The code check that goes with it (every lift handler in src, tools/hold/lifts.json) runs in the unit tests.
 *
 * Run:   npm run hold:sweep -- [--build] [--screens <ids>|none] [--games <kinds|n>|none] [--only <words>]
 *                              [--desktop] [--no-long] [--write-known] [--from <dirs>] [--dist <dir>] [--url <site>]
 *                              [--out <dir>] [--workers <n>] [--slow <x>] [--port <n>] [--max <n>] [--list]
 * See `--help`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gamesByKind, openGame } from '../motion/games.mjs';
import { build, CANVAS_ARGS, clearVisit, KID_HOST, kidHostArgs, makeHelpers, serveDist, sleep, slowFactor } from '../taps/harness.mjs';
import { installTapProbe } from '../taps/probe.mjs';
import { SCREENS } from '../taps/screens.mjs';
import { listDom, locate, skipReason, thingKey } from '../taps/things.mjs';
import { compareKnown, compareTries, differenceKey, knownProblems, openedBy, sampleKinds, signatureOf } from './compare.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const KNOWN_FILE = join(ROOT, 'tools/hold/known.json');
const args = process.argv.slice(2);
const flag = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const has = (name) => args.includes(name);

if (has('--help') || has('-h')) {
  console.log(`held-press sweep: press everything quick and held, and report what ends differently.

  --screens <ids>    comma list of screens or prefixes from the tap sweep (default: all); "none" for games only
  --games <list|n>   comma list of game kinds, or a number: only the first n (default: all); "none" for screens only
  --only <words>     comma list: only things whose name holds one of these words (the known list is then
                     compared for the things pressed only)
  --max <n>          at most n things a screen or game (a smoke run; the known list as with --only)
  --desktop          the screens with a mouse (down, wait, up) in a 1413x893 window; no games, no 400 ms pass
  --no-long          leave out the 400 ms pass on the screens
  --write-known      write the differences found to tools/hold/known.json (the lines of what was run; a verdict
                     already given is kept, a new line needs one from you)
  --from <dirs>      no browser: judge the report.json of earlier runs (comma list of their --out folders)
                     together against the known list, as one run; a later folder wins, thing by thing
  --build            run \`npm run build\` first (otherwise dist/ must exist)
  --dist <dir>       serve this build instead of dist/ (e.g. one made before a fix, to compare)
  --url <site>       sweep a deployed site, screens only (VERCEL_AUTOMATION_BYPASS_SECRET is sent for a preview)
  --out <dir>        where to write (default /pantheon/scratch/kids-learning-app/hold-sweep/<stamp>)
  --workers <n>      pages working at once (default 2)
  --slow <x>         stretch the waits that are not being measured (default from the machine's load)
  --port <n>         port for the built-in server (default 4397)
  --list             print the screens and the game kinds, and stop
  --things           open each screen asked for once, print the name of everything on it, and press nothing
  --verbose          print each open and each press as it is made
`);
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const OUT = resolve(flag('--out', `/pantheon/scratch/kids-learning-app/hold-sweep/${stamp}`));
const PORT = Number(flag('--port', process.env.HOLD_PORT || 4397));
const WORKERS = Math.max(1, Number(flag('--workers', 2)) || 2);
const MAX = Number(flag('--max', 0)) || Infinity;
const DESKTOP = has('--desktop');
const URL_ = flag('--url');
const LONG = !has('--no-long') && !DESKTOP;
const ONLY = (flag('--only', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
const WANT_SCREENS = flag('--screens', '');
const WANT_GAMES = flag('--games', DESKTOP || URL_ ? 'none' : '');
/** How long the finger stays down, ms. Real time, never stretched. */
const HELD_MS = 150;
const LONG_MS = 400;
const VIEW = DESKTOP ? { viewport: { width: 1413, height: 893 }, deviceScaleFactor: 1, hasTouch: false } : { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true };
const VIEW_NAME = DESKTOP ? 'mouse' : 'touch';
const TRIES = ['held', 'again', ...(LONG ? ['long'] : [])];

const readKnown = () => JSON.parse(readFileSync(KNOWN_FILE, 'utf8'));
/** With --verbose: each open and each press as it is made, with how long it took. */
const VERBOSE = has('--verbose');
const THINGS = has('--things');
const detail = (text) => VERBOSE && console.log(`      . ${text}`);

// ---- judging saved reports, with no browser ---------------------------------------------------------------
if (flag('--from')) {
  const reports = flag('--from').split(',').map((d) => JSON.parse(readFileSync(join(resolve(d.trim()), 'report.json'), 'utf8')));
  const views = [...new Set(reports.map((r) => r.view))];
  let bad = 0;
  for (const view of views) {
    const mine = reports.filter((r) => r.view === view);
    // A screen or game run in two reports counts as its latest run; a later run of only some of its things
    // (--only, --max) replaces those things and keeps the others.
    const latest = new Map();
    for (const r of mine) {
      for (const res of r.results) {
        const old = latest.get(res.id);
        if (!old || !r.limited || !res.reached) latest.set(res.id, { ...res, limited: r.limited });
        else latest.set(res.id, { ...old, things: [...old.things.filter((t) => !res.things.some((n) => n.thing === t.thing)), ...res.things] });
      }
    }
    const results = [...latest.values()];
    const tries = [...new Set(mine.flatMap((r) => r.tries))];
    const limited = results.some((r) => r.limited);
    bad += judge({ results, view, tries, limited, label: `${view}: ${results.length} screens and games from ${mine.length} reports` });
  }
  process.exit(bad ? 1 : 0);
}

// ---- the browser -----------------------------------------------------------------------------------------
const SLOW = await slowFactor(flag('--slow', 0));
const wait = (ms) => sleep(ms * SLOW);
let baseUrl = URL_;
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
} else if (!baseUrl.endsWith('/')) baseUrl += '/';
mkdirSync(join(OUT, 'shots'), { recursive: true });
const { chromium } = await import('@playwright/test');
const launch = () => chromium.launch({ headless: true, args: [...CANVAS_ARGS, '--mute-audio', ...(URL_ ? [] : kidHostArgs(PORT))] });
let browser = await launch();
let relaunching = null;
const bypass = URL_ && process.env.VERCEL_AUTOMATION_BYPASS_SECRET ? { extraHTTPHeaders: { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET } } : {};

/** A fresh visit: a new browser context (nothing saved), the probe in, a game's first-time "how to play" card kept away. */
async function freshVisit() {
  if (!browser.isConnected()) {
    relaunching ??= launch().then((b) => {
      console.log('  (the browser closed; started a new one)');
      browser = b;
      relaunching = null;
    });
    await relaunching;
  }
  const context = await browser.newContext({ ...VIEW, isMobile: false, serviceWorkers: 'block', ...bypass });
  await context.addInitScript(installTapProbe, {});
  await context.addInitScript(() => {
    window.__klaTestTutorials = 'off';
  });
  const page = await context.newPage();
  return { context, page, h: makeHelpers(page, { baseUrl, view: VIEW, slow: SLOW }) };
}

/**
 * A visit with nothing saved, for the next try. On the built-in server the same browser context is kept and
 * what the last visit saved is cleared on an empty page (so its downloaded pictures are reused); on a deployed
 * site every try gets a new context.
 */
async function cleanVisit(v) {
  if (v && server && !v.page.isClosed()) {
    await clearVisit(v.page, baseUrl);
    return v;
  }
  if (v) await v.context.close().catch(() => undefined);
  return freshVisit();
}

// ---- reading where the game is ---------------------------------------------------------------------------
/** The running scenes, the #game markers, and the open game's sitting book (src/core/sitting.ts). */
const readState = (page) =>
  page.evaluate(() => {
    const game = window.__klaGame;
    const el = document.getElementById('game');
    const data = el ? { ...el.dataset } : {};
    const scenes = game ? game.scene.getScenes(true).map((s) => s.sys.settings.key) : [];
    let book = null;
    try {
      const act = game && game.scene.getScene('activity');
      const b = act && act.sys.isActive() ? act.book : null;
      if (b && Array.isArray(b.written)) book = { rounds: b.written.length, answered: b.round != null, tries: (b.misses || 0) + (b.wrongTries || 0) };
    } catch {
      /* no game open */
    }
    return { scenes, data, book };
  });

/** A signature in a few words, for the log and the report. */
function words(s) {
  const open = Object.entries(s.open).map(([k, v]) => `${k}=${v}`);
  return [s.scene, s.playing ? 'playing' : '', s.ended ? 'ended' : '', s.judged ? 'judged' : '', ...open].filter(Boolean).join(' ');
}

// ---- one press -------------------------------------------------------------------------------------------
/** Where to press a listed thing now (it may have moved with the camera), or null when it is gone or off the page. */
async function aim(page, thing) {
  let at = { ...thing.tapAt };
  if (thing.id) {
    const now = await page.evaluate((id) => window.__tapProbe.whereIs(id), thing.id);
    if (!now) return null;
    at = { x: at.x + now.x - (thing.box.x + thing.box.w / 2), y: at.y + now.y - (thing.box.y + thing.box.h / 2) };
  }
  const { width, height } = VIEW.viewport;
  if (at.x < 4 || at.y < 4 || at.x > width - 4 || at.y > height - 4) return null;
  return at;
}

/**
 * Press `thing` (`how`: 'quick', or the ms the finger stays down) and read where the game is 1 s and 3 s after
 * the lift. When the press sent the guide walking, the clock starts when the guide stands still: what a sign
 * does comes when it arrives. Returns null when the thing cannot be pressed.
 */
async function press(v, thing, how, { shot = false } = {}) {
  const at = await aim(v.page, thing);
  if (!at) return null;
  const before = signatureOf(await readState(v.page));
  if (how === 'quick') await v.h.tapPage(at.x, at.y);
  else await v.h.holdPage(at.x, at.y, how);
  let t0 = Date.now();
  await v.h.settled(14_000);
  const walked = Date.now() - t0 > 900;
  if (walked) t0 = Date.now();
  await sleep(Math.max(0, t0 + 1000 - Date.now()));
  const s1 = signatureOf(await readState(v.page), before);
  await sleep(Math.max(0, t0 + 3000 - Date.now()));
  const s3 = signatureOf(await readState(v.page), before);
  detail(`pressed ${how}${walked ? ' (the guide walked)' : ''}: ${words(s3)}`);
  const png = shot ? await v.page.screenshot().catch(() => null) : null;
  return { before, s1, s3, walked, png };
}

/** Where each side of a difference ended, side by side. */
async function savePair(file, a, b) {
  if (!a || !b) return null;
  const sharp = (await import('sharp')).default;
  const w = 590;
  const one = (png) => sharp(png).resize({ width: w }).toBuffer();
  const [x, y] = await Promise.all([one(a), one(b)]);
  const h = (await sharp(x).metadata()).height;
  await sharp({ create: { width: w * 2 + 8, height: h, channels: 3, background: '#ffffff' } })
    .composite([{ input: x, left: 0, top: 0 }, { input: y, left: w + 8, top: 0 }])
    .jpeg({ quality: 72 })
    .toFile(join(OUT, file));
  return file;
}

// ---- putting away what a quick press opened ----------------------------------------------------------------
/** The place a signature is in (the home map, a room), whatever sheet is open over it. */
const placeOf = (s) => s.scene.split(' ')[0];
/** Did a press take the child somewhere else (another place, into or out of a game)? A sheet over the same place has not. */
const leftTheScreen = (before, now) => placeOf(now) !== placeOf(before) || now.playing !== before.playing;
/** Markers that turn a page inside something already open: there is nothing to put away. */
const PAGE_KEYS = new Set(['bookPage', 'bookPlace', 'bookSub', 'bookKind', 'playPage', 'playTrayPlace', 'mapRooms']);
const CLOSE_NAME = /(^|-)close$|^card-stay$/;
const CLOSE_WORDS = /^(close|back|not now|done|put (it )?away|go back)\b|^[×✕x]$/i;

/**
 * Put away what the quick press opened, the way a child would: Not now on a card, else the close button of
 * what is on top. True once the screen is as it was before the press (`base`), false when it cannot be done.
 */
async function putAway(v, base) {
  const back = (now) => now.scene === base.scene && !openedBy(base, now).some((k) => !PAGE_KEYS.has(k));
  for (let i = 0; i < 3; i++) {
    const now = signatureOf(await readState(v.page));
    if (leftTheScreen(base, now)) return false;
    if (back(now)) return true;
    const stay = now.open.gameCard ? await v.h.data('gameCardStay') : now.open.card ? await v.h.data('cardStay') : null;
    if (stay && stay.includes(',')) {
      const [x, y] = stay.split(',').map(Number);
      await v.h.tapDesign(x, y);
    } else {
      // A page over the game (the grown-up gate) is on top of everything drawn; else the scenes come from the
      // top down, so the first close button listed belongs to what is on top.
      const dom = (await listDom(v.page)).find((t) => CLOSE_WORDS.test(t.label) && !t.disabled && !t.covered);
      const listing = dom ? null : await v.page.evaluate(() => window.__tapProbe.list());
      const btn = dom ?? (listing.targets ?? []).find((t) => CLOSE_NAME.test(t.name) && !t.catchAll);
      if (!btn) return false;
      await v.h.tapPage(btn.tapAt.x, btn.tapAt.y);
    }
    await wait(900);
    await v.h.settled(6000);
  }
  return back(signatureOf(await readState(v.page)));
}

// ---- the tries on one thing ------------------------------------------------------------------------------
/**
 * Make the tries on one thing and say how they compare.
 *   `open()`   a fresh open of the screen or game; returns the visit, or a string saying why it could not;
 *   `find(v)`  the thing on that visit, with where to press it, or null.
 * Returns `{ result, lines, tries, notes, shots }`. `result` is 'same', 'difference', 'not compared' or 'not pressed'.
 */
async function tryThing({ open, find, long, shotName }) {
  const out = { result: 'same', differences: [], notes: [], tries: {} };
  const sides = { held: { a: 'the quick press', b: 'the held one' }, again: { a: 'the quick press', b: 'the held one made again' }, long: { a: `the ${HELD_MS} ms press`, b: `the ${LONG_MS} ms one` } };
  /**
   * One try from a fresh open. `how`: 'quick', a hold in ms, 'again' (quick, put away, then held) or
   * 'again-quick' (quick, put away, then quick: what a second press does with no finger held).
   */
  const make = async (how, shot = false) => {
    const m0 = Date.now();
    const v = await open();
    detail(`${how}: a fresh open, ${Date.now() - m0} ms`);
    if (typeof v === 'string') return { error: v };
    const thing = await find(v);
    if (!thing) return { error: 'the thing was not found on a fresh open' };
    if (how !== 'again' && how !== 'again-quick') return (await press(v, thing, how, { shot })) ?? { error: 'the thing could not be pressed (gone, or off the page)' };
    const first = await press(v, thing, 'quick', { shot });
    if (!first) return { error: 'the thing could not be pressed (gone, or off the page)' };
    const second = await pressAgain(v, thing, first, find, shot, how === 'again' ? HELD_MS : 'quick');
    return second.error ? second : { quick: first, ...second };
  };
  /** After a quick press that opened something: put it away, then the same thing held (or, as a control, quick). */
  const pressAgain = async (v, thing, first, findIt, shot, second = HELD_MS) => {
    if (!(await putAway(v, first.before))) return { error: `could not put away what the quick press opened (${openedBy(first.before, first.s3).join(', ')})` };
    const there = await findIt(v, thing);
    if (!there) return { error: 'the thing was not there after what it opened was put away' };
    return (await press(v, there, second, { shot })) ?? { error: 'the thing could not be pressed again' };
  };
  /** The "again" try starts where the quick one left the guide: how far the map scrolls then is not compared. */
  const how = (name) => ({ scroll: name !== 'again' });
  const stable = (name, x, y) => compareTries(x, y, undefined, how(name)).length === 0;

  // quick, and "again" straight after it on the same visit
  const v0 = await open();
  if (typeof v0 === 'string') return { ...out, result: 'not pressed', notes: [v0] };
  const thing0 = await find(v0);
  if (!thing0) return { ...out, result: 'not pressed', notes: ['the thing was not found on a fresh open'] };
  const quick = await press(v0, thing0, 'quick');
  if (!quick) return { ...out, result: 'not pressed', notes: ['the thing could not be pressed (gone, or off the page)'] };
  out.tries.quick = { s1: words(quick.s1), s3: words(quick.s3), walked: quick.walked };
  const opened = openedBy(quick.before, quick.s3);
  let againTry = null;
  if (opened.length) {
    out.opened = opened;
    if (leftTheScreen(quick.before, quick.s3)) out.notes.push(`no "again" try: the quick press left the screen (${words(quick.s3)})`);
    else {
      againTry = await pressAgain(v0, thing0, quick, find, false);
      if (againTry.error) out.notes.push(`no "again" try: ${againTry.error}`);
      else out.tries.again = { s1: words(againTry.s1), s3: words(againTry.s3) };
    }
  }
  const held = await make(HELD_MS);
  if (held.error) return { ...out, result: 'not compared', notes: [...out.notes, `held: ${held.error}`] };
  out.tries.held = { s1: words(held.s1), s3: words(held.s3) };
  const longTry = long ? await make(LONG_MS) : null;
  if (longTry?.error) out.notes.push(`long: ${longTry.error}`);
  else if (longTry) out.tries.long = { s1: words(longTry.s1), s3: words(longTry.s3) };

  // Each difference is made again before it is believed.
  const unsteady = [];
  const confirm = async (name, a, b, redoA, redoB, control) => {
    const lines = compareTries(a, b, sides[name], how(name));
    if (!lines.length) return;
    const a2 = await redoA();
    const b2 = await redoB();
    if (a2.error || b2.error) return unsteady.push(`${name}: differed once (${lines[0]}) and could not be made again (${a2.error ?? b2.error})`);
    const twice = { a: 'the first time', b: 'the second' };
    if (!stable(name, a, a2)) return unsteady.push(`${name}: ${sides[name].a} ended two ways from two fresh opens (${compareTries(a, a2, twice, how(name))[0]})`);
    if (!stable(name, b, b2)) return unsteady.push(`${name}: ${sides[name].b} ended two ways from two fresh opens (${compareTries(b, b2, twice, how(name))[0]})`);
    // A second press can end another way than the first with no finger held (the guide now stands on the
    // thing): then the holding is not what made the difference.
    const c = control ? await control() : null;
    if (c?.error) return unsteady.push(`${name}: differed (${lines[0]}), and a second quick press could not be made to compare with (${c.error})`);
    if (c && stable(name, c, b)) return out.notes.push(`"again" differs from the first press (${lines[0]}), and so does a second quick press, the same way: not from holding`);
    const shot = await savePair(`shots/${shotName}-${name}.jpg`, a2.png, b2.png).catch(() => null);
    out.differences.push({ try: name, found: lines.join('; '), ...(shot ? { shot } : {}) });
  };
  await confirm('held', quick, held, () => make('quick', true), () => make(HELD_MS, true));
  if (againTry && !againTry.error) {
    // The second time round both sides come from one visit, as the first time.
    let redo = null;
    const both = async () => (redo ??= await make('again', true));
    const quickSide = async () => {
      const r = await both();
      return r.error ? r : r.quick;
    };
    await confirm('again', quick, againTry, quickSide, both, () => make('again-quick'));
  }
  if (longTry && !longTry.error) await confirm('long', held, longTry, () => make(HELD_MS, true), () => make(LONG_MS, true));
  if (unsteady.length) {
    out.notes.push(...unsteady);
    out.unsteady = unsteady.map((u) => u.split(':')[0]);
  }
  out.result = out.differences.length ? 'difference' : unsteady.length ? 'not compared' : 'same';
  return out;
}

const wantedThing = (name) => !ONLY.length || ONLY.some((w) => name.includes(w));
const say = (where, r, name, ms) => {
  const mark = { same: 'same', difference: 'DIFFERENT', 'not compared': 'not compared', 'not pressed': 'not pressed' }[r.result];
  console.log(`  [${where}] ${mark.padEnd(12)} ${name.slice(0, 44).padEnd(44)} ${Object.keys(r.tries).join(',').padEnd(22)} ${Math.round(ms / 1000)} s`);
  for (const d of r.differences) console.log(`      ${d.try}: ${d.found}`);
  for (const n of r.notes) console.log(`      (${n})`);
};

// ---- a screen ------------------------------------------------------------------------------------------
/** What a thing on a screen is called in the report and the known list. Map things by their place on the map. */
function nameOnScreen(t, all, home) {
  const base = t.name || (t.dom ? `dom:${t.label}` : '') || t.picture?.texture || t.texture || t.label || t.type;
  if (home && t.world && !t.fixed && t.scene !== 'ui') return `${base}@${Math.round(t.world.x / 24)},${Math.round(t.world.y / 24)}`;
  const same = all.filter((x) => (x.name || (x.dom ? `dom:${x.label}` : '') || x.picture?.texture || x.texture || x.label || x.type) === base);
  return same.length > 1 ? `${base}#${same.indexOf(t) + 1}` : base;
}

async function sweepScreen(lane, screen, found) {
  const started = Date.now();
  const where = screen.home ? 'home' : screen.id;
  const result = { id: screen.id, where, title: screen.title, kind: 'screen', reached: false, why: '', things: [], reaches: 0, ms: 0 };
  const reach = async () => {
    lane.v = await cleanVisit(lane.v);
    result.reaches++;
    const ok = await screen.reach(lane.v.h, found).catch((e) => String(e?.message ?? e).split('\n')[0]);
    if (ok !== true) return typeof ok === 'string' ? ok : 'could not reach the screen';
    await lane.v.h.settled();
    return lane.v;
  };
  const first = await reach();
  if (typeof first === 'string') {
    result.why = first;
    result.ms = Date.now() - started;
    return result;
  }
  result.reached = true;
  const listing = await lane.v.page.evaluate(() => window.__tapProbe.list());
  const all = [...(listing.targets ?? []), ...(await listDom(lane.v.page))];
  let fresh = true;
  let pressed = 0;
  found.seenHome ??= new Set();
  for (const t of all) {
    const key = thingKey(t);
    const name = nameOnScreen(t, all, screen.home);
    if (screen.home) {
      // The home stops overlap: a thing already pressed at an earlier stop is not pressed again.
      if (found.seenHome.has(key)) continue;
      found.seenHome.add(key);
    }
    const skip = skipReason(t);
    if (THINGS) {
      console.log(`  [${screen.id}] ${name.padEnd(44)} ${skip ? `not pressed: ${skip}` : `${t.scene ?? 'page'} ${t.type ?? ''}`}`);
      continue;
    }
    if (skip) {
      result.things.push({ thing: name, result: 'skipped', notes: [skip] });
      continue;
    }
    if (!wantedThing(name) || pressed >= MAX) continue;
    pressed++;
    const t0 = Date.now();
    const open = async () => {
      // The visit the things were listed on is still fresh for the first try of the first thing.
      if (fresh) {
        fresh = false;
        return lane.v;
      }
      return reach();
    };
    // The probe numbers things afresh on every load: after a fresh open the thing is found by what and where it is.
    const find = async (v, same) => {
      if (!same) t.id = undefined;
      return (await locate(v.page, t, key)) ? t : null;
    };
    const r = await tryThing({ open, find, long: LONG, shotName: `${screen.id}-${name}`.replace(/[^\w.-]+/g, '-') }).catch((e) => ({ result: 'not compared', differences: [], tries: {}, notes: [String(e?.message ?? e).split('\n')[0].slice(0, 200)] }));
    fresh = false;
    result.things.push({ thing: name, ...r });
    say(screen.id, r, name, Date.now() - t0);
  }
  result.ms = Date.now() - started;
  return result;
}

// ---- a game ------------------------------------------------------------------------------------------
/** What a kind of thing in a game is called: its name without the last part, or its picture, and which one was pressed. */
function nameInGame(pick) {
  const [, type, stemName, stemTex, size] = pick.kind.split('|');
  const base = stemName || stemTex || `${type} ${size}`;
  return pick.of > 1 ? `${base}:${pick.nth === 1 ? 'first' : 'last'}` : base;
}
const inGame = (listing) => (listing.targets ?? []).filter((t) => t.scene === 'activity' && !t.catchAll && !skipReason(t));

async function sweepGame(lane, game) {
  const started = Date.now();
  const where = `game:${game.kind}`;
  const result = { id: where, where, title: game.kind, kind: 'game', reached: false, why: '', things: [], sampled: [], reaches: 0, ms: 0 };
  // Every try starts from a visit with nothing saved: a press can change the level, save a round or wake the
  // map under the game, and the next try must not start from that.
  let listed = false;
  const open = async () => {
    // The visit the things were listed on is still fresh for the first try of the first thing.
    if (listed) {
      listed = false;
      return lane.v;
    }
    result.reaches++;
    lane.v = await cleanVisit(lane.v);
    await lane.v.h.load('');
    await lane.v.h.unlock();
    if (!(await openGame(lane.v, game, false))) return 'the game did not open';
    await wait(900);
    return lane.v;
  };
  const v = await open();
  if (typeof v === 'string') {
    result.why = v;
    result.ms = Date.now() - started;
    return result;
  }
  const state = await readState(v.page);
  if (!state.book) {
    result.why = "the game's sitting book could not be read, so a judged round cannot be seen";
    result.ms = Date.now() - started;
    return result;
  }
  result.reached = true;
  listed = true;
  const picks = sampleKinds(inGame(await v.page.evaluate(() => window.__tapProbe.list())));
  result.sampled = picks.filter((p) => p.of > 2 && p.nth === 1).map((p) => `${nameInGame(p).replace(/:first$/, '')}: 2 of ${p.of} pressed`);
  // Two kinds with one name (the same tiles in two sizes) are told apart by their size.
  const names = picks.map(nameInGame);
  const clash = new Set(picks.filter((p, i) => picks.some((q, j) => j !== i && q.kind !== p.kind && names[j] === names[i])).map((p) => p.kind));
  let pressed = 0;
  for (const pick of picks) {
    const name = clash.has(pick.kind) ? `${nameInGame(pick)} (${pick.kind.split('|')[4]})` : nameInGame(pick);
    if (!wantedThing(name) || pressed >= MAX) continue;
    pressed++;
    const t0 = Date.now();
    // The same kind of thing on another open: the first of its kind, or the last. The deal may differ.
    const find = async (vv, same) => {
      if (same && (await vv.page.evaluate((id) => window.__tapProbe.whereIs(id), same.id))) return same;
      const things = inGame(await vv.page.evaluate(() => window.__tapProbe.list()));
      const like = sampleKinds(things).find((p) => p.kind === pick.kind && (p.nth === 1) === (pick.nth === 1))?.thing;
      // A thing cut or drawn to another size on every deal (a jigsaw piece, a ribbon to measure) is found by its name.
      return like ?? things.find((t) => t.name && t.name === pick.thing.name && t.scene === pick.thing.scene && t.type === pick.thing.type) ?? null;
    };
    const r = await tryThing({ open, find, long: false, shotName: `${where}-${name}`.replace(/[^\w.-]+/g, '-') }).catch((e) => ({ result: 'not compared', differences: [], tries: {}, notes: [String(e?.message ?? e).split('\n')[0].slice(0, 200)] }));
    result.things.push({ thing: name, ...r });
    say(where, r, name, Date.now() - t0);
  }
  result.ms = Date.now() - started;
  return result;
}

// ---- the run ---------------------------------------------------------------------------------------------
const screens = SCREENS.filter((s) => !s.expand);
let games = [];
if (!URL_ && (WANT_GAMES !== 'none' || has('--list'))) {
  const first = await freshVisit();
  await first.h.load('');
  games = await gamesByKind(first.page);
  await first.context.close();
}
if (has('--list')) {
  console.log(`screens (${screens.length}):\n  ${screens.map((s) => s.id).join(' ')}\n\ngames (${games.length}):\n  ${games.map((g) => g.kind).join(' ')}`);
  await browser.close();
  server?.close();
  process.exit(0);
}
const wantScreens = WANT_SCREENS === 'none' ? [] : WANT_SCREENS ? screens.filter((s) => WANT_SCREENS.split(',').some((w) => s.id === w || s.id.startsWith(`${w}:`))) : screens;
const wantGames = WANT_GAMES === 'none' ? [] : /^\d+$/.test(WANT_GAMES) ? games.slice(0, Number(WANT_GAMES)) : WANT_GAMES ? games.filter((g) => WANT_GAMES.split(',').includes(g.kind)) : games;
const unknownGames = WANT_GAMES && WANT_GAMES !== 'none' && !/^\d+$/.test(WANT_GAMES) ? WANT_GAMES.split(',').filter((k) => !games.some((g) => g.kind === k)) : [];
if (unknownGames.length) {
  console.error(`No game is called: ${unknownGames.join(', ')}. --list names them.`);
  await browser.close();
  server?.close();
  process.exit(2);
}

const t0 = Date.now();
console.log(`held-press sweep (${VIEW_NAME}): ${wantScreens.length} screens, ${wantGames.length} games; tries ${['quick', ...TRIES].join(', ')}; ${WORKERS} at once, waits x${SLOW}${ONLY.length ? `; only things named ${ONLY.join(', ')}` : ''}`);
const found = { games: [] };
const done = [];
const limited = ONLY.length > 0 || MAX !== Infinity;
const header = () => ({ started: new Date(t0).toISOString(), url: baseUrl, view: VIEW_NAME, tries: TRIES, slow: SLOW, heldMs: HELD_MS, longMs: LONG_MS, limited, only: ONLY });
const save = () => writeFileSync(join(OUT, 'report.json'), JSON.stringify({ ...header(), results: done }, null, 1));

// The home stops share what they have pressed, so they run one after another on one page; the other
// screens and the games are handed out to whichever page is free.
const homeJobs = wantScreens.filter((s) => s.home).map((screen) => ({ screen }));
const otherJobs = [...wantScreens.filter((s) => !s.home).map((screen) => ({ screen })), ...wantGames.map((game) => ({ game }))];
async function lane(mine) {
  const me = { v: null };
  for (;;) {
    const job = mine.shift() ?? otherJobs.shift();
    if (!job) break;
    const id = job.screen ? job.screen.id : `game:${job.game.kind}`;
    console.log(`\n== ${id}`);
    let r;
    try {
      r = job.screen ? await sweepScreen(me, job.screen, found) : await sweepGame(me, job.game);
    } catch (e) {
      r = { id, where: job.screen?.home ? 'home' : id, kind: job.screen ? 'screen' : 'game', reached: false, why: String(e?.message ?? e).split('\n')[0], things: [], ms: 0 };
      if (me.v) await me.v.context.close().catch(() => undefined);
      me.v = null;
    }
    if (!r.reached) console.log(`  ${id} not run: ${r.why}`);
    else console.log(`  ${id}: ${r.things.filter((t) => t.result !== 'skipped').length} things, ${Math.round(r.ms / 1000)} s, ${r.reaches} opens`);
    done.push(r);
    save();
  }
  if (me.v) await me.v.context.close().catch(() => undefined);
}
try {
  await Promise.all([lane(homeJobs), ...Array.from({ length: Math.max(0, WORKERS - 1) }, () => lane([]))]);
} finally {
  await browser.close().catch(() => undefined);
  server?.close();
}
const order = (id) => {
  const i = screens.findIndex((s) => s.id === id);
  return i >= 0 ? i : screens.length + games.findIndex((g) => `game:${g.kind}` === id);
};
done.sort((a, b) => order(a.id) - order(b.id));
if (THINGS) process.exit(0);
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ ...header(), finished: new Date().toISOString(), results: done }, null, 1));
console.log(`\ntook ${((Date.now() - t0) / 60000).toFixed(1)} minutes; report: ${join(OUT, 'report.json')}`);
const bad = judge({ results: done, view: VIEW_NAME, tries: TRIES, limited, label: `${VIEW_NAME}: ${done.length} screens and games` });
const notRun = done.filter((r) => !r.reached);
// A sweep that could not open most of what it was asked to has not checked anything.
process.exit(bad ? 1 : notRun.length > done.length * 0.2 ? 2 : 0);

// ---- the verdict of a run, against the known list ----------------------------------------------------------
/** Print the summary of `results` and compare with tools/hold/known.json (or write it). Returns how many things are wrong. */
function judge({ results, view, tries, limited, label }) {
  const known = readKnown();
  const reached = results.filter((r) => r.reached);
  // The home map is one place, pressed over its stops. With a stop left out (or a run held to some things by
  // --only or --max) a listed line is judged only when its thing was pressed.
  const homeStops = SCREENS.filter((s) => s.home).map((s) => s.id);
  const ranHome = reached.filter((r) => r.where === 'home').map((r) => r.id);
  const partial = limited || (results.some((r) => r.where === 'home') && !homeStops.every((id) => ranHome.includes(id)));
  const things = reached.flatMap((r) => r.things.map((t) => ({ ...t, where: r.where, id: r.id, kind: r.kind })));
  const pressed = things.filter((t) => t.result !== 'skipped' && t.result !== 'not pressed');
  const differences = things.flatMap((t) => t.differences?.map((d) => ({ where: t.where, thing: t.thing, try: d.try, view, found: d.found })) ?? []);
  const notCompared = things.filter((t) => t.result === 'not compared' || t.unsteady?.length);
  const of = (kind) => ({ n: reached.filter((r) => r.kind === kind).length, pressed: pressed.filter((t) => t.kind === kind).length });
  console.log(`\n${label}`);
  console.log(`  screens: ${of('screen').n} run, ${of('screen').pressed} things pressed   games: ${of('game').n} run, ${of('game').pressed} kinds of thing pressed`);
  console.log(`  skipped on purpose: ${things.filter((t) => t.result === 'skipped').length}   not pressed: ${things.filter((t) => t.result === 'not pressed').length}   "again" tries made: ${pressed.filter((t) => t.tries?.again).length}`);
  const sampled = reached.flatMap((r) => (r.sampled ?? []).map((s) => `${r.id} ${s}`));
  if (sampled.length) console.log(`  sampled (the first and the last of a kind): ${sampled.length} kinds in ${new Set(sampled.map((s) => s.split(' ')[0])).size} games; report.json results[].sampled`);
  for (const r of results.filter((x) => !x.reached)) console.log(`  NOT RUN  ${r.id}: ${r.why}`);
  for (const t of things.filter((x) => x.result === 'not pressed')) console.log(`  NOT PRESSED  ${t.id} ${t.thing}: ${t.notes.join('; ')}`);
  for (const t of notCompared) console.log(`  COULD NOT COMPARE  ${t.id} ${t.thing}: ${t.notes.filter((n) => !n.startsWith('no "again"')).join('; ')}`);

  // A line is judged only where this run could have found it.
  const wheres = [...new Set(reached.map((r) => r.where))];
  const pressedKeys = new Set(pressed.map((t) => `${t.where}|${t.thing}`));
  const scope = known.differences.filter((k) => !partial || pressedKeys.has(`${k.where}|${k.thing}`));
  const ran = { wheres, view, tries, notCompared: notCompared.flatMap((t) => (t.result === 'not compared' ? ['held', 'again', 'long'] : t.unsteady).map((name) => differenceKey({ where: t.where, thing: t.thing, try: name, view }))) };
  if (has('--write-known')) {
    // The lines this run could have found are written afresh; the others stay as they are.
    const judged = new Set([...compareKnown([], scope, ran).gone, ...differences].map(differenceKey));
    const kept = known.differences.filter((k) => !judged.has(differenceKey(k)));
    const lines = differences.map((d) => {
      const old = known.differences.find((k) => differenceKey(k) === differenceKey(d));
      return { ...d, verdict: old?.verdict ?? '', ...(old?.triage ? { triage: old.triage } : {}), ...(old?.reason ? { reason: old.reason } : {}) };
    });
    const all = [...kept, ...lines].sort((a, b) => (differenceKey(a) < differenceKey(b) ? -1 : 1));
    writeFileSync(KNOWN_FILE, `{\n  "about": ${JSON.stringify(known.about)},\n  "differences": [\n${all.map((d) => '    ' + JSON.stringify(d)).join(',\n')}\n  ]\n}\n`);
    const need = lines.filter((l) => !l.verdict).length;
    console.log(`Wrote ${all.length} lines to tools/hold/known.json${need ? `; ${need} new ones need a verdict (fault with its triage entry, drag, or harmless with a reason)` : ''}.`);
    return 0;
  }
  const { fresh, gone } = compareKnown(differences, scope, ran);
  const problems = knownProblems(known.differences);
  console.log(`\nknown differences: ${known.differences.length} listed; ${differences.length} found in this run.`);
  for (const d of differences.filter((x) => !fresh.includes(x))) console.log(`  known  ${d.where} ${d.thing} (${d.try}): ${known.differences.find((k) => differenceKey(k) === differenceKey(d)).verdict}`);
  for (const d of fresh) console.log(`  NEW    ${d.where} ${d.thing} (${d.try}): ${d.found}`);
  for (const k of gone) console.log(`  GONE   ${k.where} ${k.thing} (${k.try}): it ends the same now, or the thing is not there; remove the line from tools/hold/known.json`);
  for (const p of problems) console.log(`  PROBLEM  ${p}`);
  const bad = fresh.length + gone.length + problems.length;
  console.log(bad ? `FAILED: ${fresh.length} new, ${gone.length} gone, ${problems.length} problems.` : 'The differences found are exactly the known list.');
  return bad;
}
