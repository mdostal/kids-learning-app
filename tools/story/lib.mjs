/*
 * Capture parts of the build-story tools (docs/story/README.md):
 *   - saving any picture as a story JPG (about 1280 wide, at most 250 KB)
 *   - the tablet browser (1180x820, 2x, touch, no service worker)
 *   - the shot list every capture uses: first load, home with the top bar, map, a place,
 *     the sticker book and one game; on builds that have them, a place's card, today's path and
 *     the grown-ups' gate
 *
 * Nothing here is part of the app build. Playwright and sharp are loaded only when used.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { SHOTS_DIR, slug } from './schema.mjs';

export * from './schema.mjs';

/** The public production site; `?look=lantern` is harmless on builds where it is already the default. */
export const PRODUCTION_URL = 'https://kids-learning-app-jade.vercel.app/?look=lantern';
/** Scratch for worktrees, logs and old builds. Override with STORY_SCRATCH; never inside the repo. */
export const DEFAULT_SCRATCH = process.env.STORY_SCRATCH ?? '/pantheon/scratch/kids-learning-app/story';

/** The tablet the game is designed for: landscape, 2x screen, touch. */
export const VIEWPORT = { width: 1180, height: 820 };
export const DPR = 2;
export const JPG_WIDTH = 1280;
export const JPG_MAX_BYTES = 250 * 1024;

/**
 * Save an image (a buffer or a file path) as a story JPG: about 1280 wide, at most 250 KB.
 * Lowers the quality, then the width, until it fits. Returns the bytes written.
 */
export async function saveStoryJpg(input, outPath, { width = JPG_WIDTH, maxBytes = JPG_MAX_BYTES } = {}) {
  const sharp = (await import('sharp')).default;
  mkdirSync(dirname(outPath), { recursive: true });
  let w = width;
  for (let tries = 0; tries < 12; tries++) {
    for (const quality of [80, 72, 64, 56, 48]) {
      const buf = await sharp(input)
        .rotate()
        .resize({ width: w, withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality, mozjpeg: true })
        .toBuffer();
      if (buf.length <= maxBytes) {
        writeFileSync(outPath, buf);
        return buf.length;
      }
    }
    w = Math.round(w * 0.85);
  }
  throw new Error(`could not fit ${outPath} under ${maxBytes} bytes`);
}

/** Which kind of site a URL is, for the timeline. A preview's address is never written down. */
export function targetOf(url) {
  const u = new URL(url);
  if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return 'local';
  return u.hostname === new URL(PRODUCTION_URL).hostname ? 'production' : 'preview';
}

/* ----------------------------------------------------------------------------------------------
 * The shot list. Each step is best-effort: an old build may have no map or no sticker book, so a
 * step that cannot reach its screen is skipped and noted, and the rest still run.
 * ------------------------------------------------------------------------------------------- */

export const SHOT_LIST = [
  { id: '01-first-load', caption: 'First load' },
  { id: '02-home', caption: 'Home, with the top bar' },
  { id: '03-map', caption: 'The map' },
  { id: '04-sticker-book', caption: 'The sticker book' },
  { id: '05-place', caption: 'A place' },
  { id: '06-game', caption: 'A game' },
  { id: '07-place-card', caption: "A place's card on the map" },
  { id: '08-todays-path', caption: "Today's path" },
  { id: '09-grown-ups-gate', caption: "The grown-ups' gate" },
];

/**
 * Top-bar buttons and the picture-map spot of the Letter Garden, in design pixels
 * (HUD in src/core/layout.ts). The map button moved from x 356 to 214 with the interface redo
 * (2026-12-18), so `maps` lists every place it has been, newest first: old builds are still captured.
 */
const HUD = {
  unlock: { x: 590, y: 700 },
  book: { x: 72, y: 70 },
  maps: [{ x: 214, y: 70 }, { x: 356, y: 70 }],
  /**
   * The Letter Garden on the map: its pin on a build from 2026-12-19 on that does not say where its pins are
   * (newer ones do: `data-map-pins`), then the old painted spot.
   */
  mapLetters: [{ x: 197, y: 671 }, { x: 240, y: 585 }],
  /**
   * Places whose games stand on the home map, by their picture-map pins (MAP_PINS in src/core/layout.ts):
   * going there from the map sets the guide down among the game signs.
   */
  mapPlayPins: { maker: { x: 742, y: 654 }, shore: { x: 1000, y: 447 } },
  /** Today's path's lantern, bottom right of the home map (PATH_LANTERN, 2026-12-19). */
  pathLantern: { x: 1038, y: 754 },
  /** The grown-ups' padlock (HUD.grownUp). */
  grownUp: { x: 1010, y: 64 },
};

/**
 * Tap the Letter Garden on an open map. On the pin map (2026-12-19) that raises its place card
 * (`data-map-card-sheet` "open"); older maps open a peek or go straight there. Returns 'card' when a card rose.
 */
async function tapMapLetters(page, slow) {
  const [then, old] = HUD.mapLetters;
  const said = ((await data(page, 'data-map-pins')) ?? '').match(/(?:^| )letters:(\d+),(\d+)/);
  const pin = said ? { x: Number(said[1]), y: Number(said[2]) } : then;
  await tapDesign(page, pin.x, pin.y);
  if ((await waitData(page, 'data-map-card-sheet', (v) => v === 'open', 5000 * slow)) !== null) return 'card';
  if ((await data(page, 'data-map-card-sheet')) === null) await tapDesign(page, old.x, old.y);
  return 'old';
}

/** Taps the map button wherever this build has it. Returns true once the game says the map is open. */
async function openMap(page, slow) {
  for (const at of HUD.maps) {
    await tapDesign(page, at.x, at.y);
    if ((await waitData(page, 'data-map', (v) => v === '1', 6000 * slow)) !== null) return true;
  }
  return false;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function data(page, key) {
  return page.evaluate((k) => document.querySelector('#game')?.getAttribute(k) ?? null, key).catch(() => null);
}

async function tapDesign(page, x, y) {
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('no game canvas');
  await page.touchscreen.tap(box.x + (x / VIEWPORT.width) * box.width, box.y + (y / VIEWPORT.height) * box.height);
}

async function waitData(page, key, test, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const v = await data(page, key);
    if (test(v)) return v;
    await sleep(250);
  }
  return null;
}

/** Load the page and wait for the game to draw: a `data-scene` past "loading", or at least a canvas. */
async function load(page, url, slow) {
  await page.goto(url, { waitUntil: 'load', timeout: 120_000 * slow });
  const scene = await waitData(page, 'data-scene', (v) => !!v && v !== 'loading' && v !== 'boot', 90_000 * slow);
  if (!scene) await page.locator('canvas').first().waitFor({ timeout: 30_000 * slow });
  await sleep(4000 * slow);
}

async function homeAgain(page, url, slow) {
  await load(page, url, slow);
  await tapDesign(page, HUD.unlock.x, HUD.unlock.y);
  await sleep(3000 * slow);
}

/**
 * The home-map game sign nearest the middle of the screen (`data-home-games` in map pixels, camera
 * at `data-cam-x/y`), as a screen point; `onScreen` says whether it can be tapped yet.
 */
async function nearestHomeGame(page) {
  const list = ((await data(page, 'data-home-games')) ?? '').split(' ').filter(Boolean);
  const camX = Number(await data(page, 'data-cam-x'));
  const camY = Number(await data(page, 'data-cam-y'));
  if (!list.length || !Number.isFinite(camX) || !Number.isFinite(camY)) return null;
  let best = null;
  for (const entry of list) {
    const at = entry.split(':')[1];
    if (!at) continue;
    const [wx, wy] = at.split(',').map(Number);
    const x = wx - camX;
    const y = wy - camY;
    const d = Math.hypot(x - VIEWPORT.width / 2, y - VIEWPORT.height / 2);
    if (!best || d < best.d) best = { x, y, d };
  }
  if (!best) return null;
  return { x: best.x, y: best.y, onScreen: best.x > 40 && best.x < 1140 && best.y > 130 && best.y < 790 };
}

/**
 * The game signs on screen now (`data-home-games`, map screen px, less the camera), well inside it: clear of
 * the top bar, of the screen edges and of today's path's lantern at the bottom right. Nearest the guide first.
 */
async function homeGamesInView(page) {
  const list = ((await data(page, 'data-home-games')) ?? '').split(' ').filter(Boolean);
  const camX = Number(await data(page, 'data-cam-x'));
  const camY = Number(await data(page, 'data-cam-y'));
  if (!list.length || !Number.isFinite(camX) || !Number.isFinite(camY)) return [];
  const [gx, gy] = ((await data(page, 'data-guide-at')) ?? '').split(',').map(Number);
  const guide = Number.isFinite(gx) && Number.isFinite(gy) ? { x: gx - camX, y: gy - camY } : { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2 };
  const out = [];
  for (const entry of list) {
    const [key, at] = entry.split(':');
    if (!at) continue;
    const [wx, wy] = at.split(',').map(Number);
    const x = wx - camX;
    const y = wy - camY;
    const lantern = Math.abs(x - HUD.pathLantern.x) < 110 && Math.abs(y - HUD.pathLantern.y) < 110;
    if (x > 100 && x < VIEWPORT.width - 100 && y > 190 && y < VIEWPORT.height - 150 && !lantern) out.push({ key, x, y, d: Math.hypot(x - guide.x, y - guide.y), onScreen: true });
  }
  return out.sort((a, b) => a.d - b.d);
}

/**
 * A game sign the guide can see: one already on screen, else go to a place whose games stand on the map
 * (from the picture map, by its pin and its card's go button) and pick one there, else the old walk toward
 * the nearest sign. Uses the game's own markers (`data-home-games`, `data-guide-at`), never a fixed point,
 * so it follows the founder's Dev Mode layout wherever it puts the signs.
 */
async function homeGameInView(page, slow, log) {
  const now = await homeGamesInView(page);
  if (now.length) return now[0];
  const places = [...new Set(((await data(page, 'data-home-games')) ?? '').split(' ').map((e) => e.split('/')[0]).filter(Boolean))];
  for (const place of Object.keys(HUD.mapPlayPins).filter((p) => places.includes(p))) {
    if (!(await openMap(page, slow))) break;
    await sleep(1200 * slow);
    const pin = HUD.mapPlayPins[place];
    await tapDesign(page, pin.x, pin.y);
    const visit = await waitData(page, 'data-map-peek-visit', (v) => !!v && v.includes(','), 8000 * slow);
    if (visit) {
      await sleep(400);
      const [vx, vy] = visit.split(',').map(Number);
      await tapDesign(page, vx, vy);
    }
    await waitData(page, 'data-map', (v) => v !== '1', 8000 * slow);
    await waitData(page, 'data-walk-target', (v) => v === null || v === 'none', 20_000 * slow);
    await sleep(2500 * slow);
    const there = await homeGamesInView(page);
    log(`  went to ${place} from the map: ${there.length} game sign(s) in view`);
    if (there.length) return there[0];
  }
  return homeGameOnScreen(page, slow);
}

/** Walk the guide toward the nearest game sign (a few taps at the screen edge) until it is on screen. */
async function homeGameOnScreen(page, slow) {
  for (let i = 0; i < 10; i++) {
    const g = await nearestHomeGame(page);
    if (!g) return null;
    if (g.onScreen) return g;
    // Stay clear of the top bar and of today's path's lantern (bottom right since 2026-12-19).
    const x = Math.min(1080, Math.max(100, g.x));
    const y = Math.min(660, Math.max(200, g.y));
    await tapDesign(page, x, y);
    await sleep(1000);
    // Wait for the walk to end (data-walk-target goes back to "none"), or a while on builds without it.
    await waitData(page, 'data-walk-target', (v) => v === null || v === 'none', 12_000 * slow);
    await sleep(800 * slow);
  }
  const g = await nearestHomeGame(page);
  return g?.onScreen ? g : null;
}

/**
 * Run the shot list on a page. `save(id, pngBuffer)` is called for every screen reached.
 * `only` limits it to some shot ids (first load and home always run).
 * Returns `{ taken: [...ids], skipped: [{ id, why }] }`.
 */
export async function runShotList(page, url, save, { slow = 1, log = () => {}, only = null } = {}) {
  const taken = [];
  const skipped = [];
  const want = (id) => !only || only.includes(id);
  const shoot = async (id) => {
    await save(id, await page.screenshot({ type: 'png' }));
    taken.push(id);
    log(`  shot ${id} (scene=${(await data(page, 'data-scene')) ?? '-'})`);
  };
  const step = async (id, fn) => {
    if (!want(id)) return;
    try {
      await fn();
    } catch (err) {
      skipped.push({ id, why: String(err?.message ?? err).split('\n')[0].slice(0, 160) });
      log(`  skipped ${id}: ${skipped.at(-1).why}`);
    }
  };

  await step('01-first-load', async () => {
    await load(page, url, slow);
    await shoot('01-first-load');
  });
  await step('02-home', async () => {
    await tapDesign(page, HUD.unlock.x, HUD.unlock.y);
    await sleep(4000 * slow);
    await shoot('02-home');
  });
  await step('03-map', async () => {
    if (!(await openMap(page, slow))) throw new Error('the map did not open');
    await sleep(2000 * slow);
    await shoot('03-map');
  });
  await step('05-place', async () => {
    // Still on the map: open the Letter Garden from it, through its peek card when there is one.
    if (want('03-map') && !taken.includes('03-map')) throw new Error('no map to go from');
    if (!want('03-map')) {
      if (!(await openMap(page, slow))) throw new Error('the map did not open');
      await sleep(1000 * slow);
    }
    const before = await data(page, 'data-scene');
    if ((await tapMapLetters(page, slow)) === 'card' && want('07-place-card')) {
      await sleep(1200 * slow);
      await shoot('07-place-card');
    }
    // Newer maps open a peek of the place with an "Enter" button (data-map-peek-go); older ones go straight there.
    const go = await waitData(page, 'data-map-peek-go', (v) => !!v && v.includes(','), 5000 * slow);
    const enter = go ?? (await waitData(page, 'data-map-peek-visit', (v) => !!v && v.includes(','), 1000));
    if (enter) {
      await sleep(400);
      const [vx, vy] = enter.split(',').map(Number);
      await tapDesign(page, vx, vy);
    }
    let scene = await waitData(page, 'data-scene', (v) => !!v && v !== before && v !== 'home' && v !== 'hub', 8_000 * slow);
    if (!scene) {
      // The painted look (2026-12-19): the map closes, the guide is set down at the place on the home map
      // and its name card opens (data-card = the place id), so the scene stays "home".
      if ((await waitData(page, 'data-map', (v) => v !== '1', 5_000 * slow)) !== null) {
        const card = await waitData(page, 'data-card', (v) => !!v && v !== 'none', 20_000 * slow);
        if (card) scene = await data(page, 'data-scene');
      }
    }
    if (!scene) throw new Error('did not reach a place from the map');
    await sleep(4000 * slow);
    await shoot('05-place');
  });
  await step('04-sticker-book', async () => {
    await homeAgain(page, url, slow);
    await tapDesign(page, HUD.book.x, HUD.book.y);
    await sleep(2500 * slow);
    await shoot('04-sticker-book');
  });
  // Today's path and the gate run before the game: a game left open changes what home shows after a reload.
  await step('08-todays-path', async () => {
    await homeAgain(page, url, slow);
    await tapDesign(page, HUD.pathLantern.x, HUD.pathLantern.y);
    if ((await waitData(page, 'data-trail', (v) => v === 'open', 8000 * slow)) === null) throw new Error("no today's path lantern");
    await sleep(2000 * slow);
    await shoot('08-todays-path');
  });
  await step('09-grown-ups-gate', async () => {
    await homeAgain(page, url, slow);
    await tapDesign(page, HUD.grownUp.x, HUD.grownUp.y);
    if ((await waitData(page, 'data-parent', (v) => v === 'gate', 8000 * slow)) === null) throw new Error('the gate did not open');
    await sleep(1500 * slow);
    await shoot('09-grown-ups-gate');
  });
  await step('06-game', async () => {
    await homeAgain(page, url, slow);
    const at = await homeGameInView(page, slow, log);
    if (!at) throw new Error('no game sign on screen at home');
    await tapDesign(page, at.x, at.y);
    // The guide walks over and a name card asks first (data-game-card); older builds open the game straight away.
    const card = await waitData(page, 'data-game-card', (v) => v === null || (!!v && v !== 'none'), 30_000 * slow);
    const go = card ? await data(page, 'data-game-card-go') : null;
    log(`  game sign ${at.key ?? '?'} at ${Math.round(at.x)},${Math.round(at.y)}; card ${card ?? '-'}`);
    if (go && go.includes(',')) {
      await sleep(400);
      const [gx, gy] = go.split(',').map(Number);
      await tapDesign(page, gx, gy);
    }
    const playing = await waitData(page, 'data-activity', (v) => !!v && v !== 'none', 30_000 * slow);
    if (!playing) throw new Error('no game opened');
    await sleep(2500 * slow);
    await shoot('06-game');
  });
  return { taken, skipped };
}

/**
 * Other Chromium builds to try when Playwright's own is not downloaded (a shared machine may have
 * older Playwright builds, or a system Chromium). STORY_CHROMIUM names one explicitly.
 */
function fallbackChromiums() {
  const out = [];
  if (process.env.STORY_CHROMIUM) out.push(process.env.STORY_CHROMIUM);
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(cache)) {
    const shells = readdirSync(cache)
      .filter((d) => /^chromium_headless_shell-\d+$/.test(d))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const d of shells) out.push(join(cache, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
  }
  out.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome');
  return out.filter((p) => existsSync(p));
}

async function launchChromium() {
  const { chromium } = await import('@playwright/test');
  try {
    return await chromium.launch();
  } catch (err) {
    if (!/Executable doesn't exist/.test(String(err?.message))) throw err;
    for (const executablePath of fallbackChromiums()) {
      try {
        const browser = await chromium.launch({ executablePath });
        console.log(`  (Playwright's Chromium is not installed; using ${executablePath})`);
        return browser;
      } catch {
        /* try the next one */
      }
    }
    throw err;
  }
}

/** A new browser page set up like the tablet: 1180x820, 2x, touch, service worker blocked. */
export async function tabletPage({ headers } = {}) {
  const browser = await launchChromium();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DPR,
    hasTouch: true,
    isMobile: false,
    serviceWorkers: 'block',
    extraHTTPHeaders: headers,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { browser, page, errors };
}

/**
 * Capture the shot list from `url` into docs/story/shots/<date>-<label>/ and return the timeline
 * entry for it (the caller decides whether to write it).
 */
export async function captureToStory({
  url,
  label,
  date,
  kind = 'capture',
  era,
  title,
  what,
  commits = [],
  source = 'capture',
  headers,
  slow = 1,
  only = null,
  log = console.log,
}) {
  const folder = `${date}-${slug(label)}`;
  const outDir = join(SHOTS_DIR, folder);
  mkdirSync(outDir, { recursive: true });
  const { browser, page, errors } = await tabletPage({ headers });
  const pictures = [];
  let result;
  let build;
  try {
    result = await runShotList(
      page,
      url,
      async (id, png) => {
        const file = `${id}.jpg`;
        const bytes = await saveStoryJpg(png, join(outDir, file));
        const cap = SHOT_LIST.find((s) => s.id === id)?.caption ?? id;
        pictures.push({ src: `shots/${folder}/${file}`, caption: `${cap} (${label})`, source });
        log(`    saved shots/${folder}/${file} (${Math.round(bytes / 1024)} KB)`);
      },
      { slow, log, only },
    );
    build = (await data(page, 'data-build')) ?? undefined;
  } finally {
    await browser.close();
  }
  pictures.sort((a, b) => (a.src < b.src ? -1 : 1));
  const skippedNote = result.skipped.length ? `Not reached: ${result.skipped.map((s) => `${s.id} (${s.why})`).join('; ')}.` : undefined;
  const errorNote = errors.length ? `${errors.length} page error(s) during the run.` : undefined;
  const entry = {
    id: `${kind}-${folder}`,
    date,
    era,
    kind,
    title: title ?? `Screenshots: ${label}`,
    what: what ?? `The story shot list, captured at 1180x820 from the ${targetOf(url)} site.`,
    prs: [],
    commits,
    pictures,
    target: targetOf(url),
    ...(build && build !== 'unknown' ? { build } : {}),
    ...(skippedNote || errorNote ? { note: [skippedNote, errorNote].filter(Boolean).join(' ') } : {}),
  };
  return { entry, result, outDir };
}
