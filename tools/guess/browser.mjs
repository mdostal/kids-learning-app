/*
 * The guess sweep, browser part (docs/dev.md "The guess sweep"). tools/guess/sweep.mjs runs it with --browser.
 *
 * Two made-up children the rules alone cannot play, because what they meet is the panel's timing:
 *
 *   the child who waits   opens a game at its first level with the sound on, hears the guide out, and
 *                         then does nothing for 15 seconds. It fails when anything points at the
 *                         answer meanwhile (the quiet ring, `data-guide-ring` on #game). Check `wait`.
 *                         The 15 seconds run from the moment the guide has finished and taps are let
 *                         through, not from the opening: the ring's own clock starts there, and a wait
 *                         counted from the opening would pass or fail by how long the guide talks.
 *   the child who taps    opens a game and taps the answer while the guide would still be asking:
 *   early                 one second later with the sound on (check `early-on`), half a second later
 *                         with it off (check `early-off`), where nothing is said and taps wait one
 *                         second after a round is drawn (SOUND_OFF_MS, src/core/listen.ts): a tap at
 *                         one second would land on the moment that pause ends. At the first and the
 *                         top level. It fails when the tap is let through at a level that asks
 *                         something: the listening wait did not keep it, so it reached the game,
 *                         whose rules judge every tap on an answer. A tap that cut a later sitting's
 *                         explanation short was kept too: it is not judged, and the short question
 *                         is then said (`data-opening-cut`). A game of strokes, a free game and a
 *                         free level (tools/guess/exempt.json) judge no tap, so a tap let through
 *                         there is counted, not failed.
 *
 * The game is opened by the hooks the tap and motion sweeps use (src/main.ts: __klaGames, __klaOpenGame),
 * the level is set in the child's own record, and the sound is turned on and off with the game's own
 * sound switch (SoundGate.setMuted). Nothing is read but the #game data-* markers.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, CANVAS_ARGS, KID_HOST, kidHostArgs, makeHelpers, serveDist, sleep, slowFactor } from '../taps/harness.mjs';
import { installTapProbe } from '../taps/probe.mjs';

/** How long the waiting child waits once the guide has finished, in ms. */
export const WAIT_MS = 15_000;
/** The longest the guide is given to finish (the listening wait lasts as long as its lines and a margin, src/core/listen.ts). */
const GUIDE_MS = 30_000;
/** How long after a game opens the early child taps, in ms: with the sound on, and with it off (inside the one-second pause). */
export const EARLY_MS = 1000;
export const EARLY_OFF_MS = 500;
const VIEW = { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true };
/** Things on the game's bar: they leave the game, restart it or say it again, and are never an answer. */
const BAR = /^(activity-|game-|mode-|level-|listen-shield|help|say-again)/;
/** How long after her tap the game is watched for what it shows, in ms. */
const WATCH_MS = 1500;
/**
 * Games no sign in a world opens: they start from the home map itself (the season tree: HubScene).
 * `__klaOpenGame` knows only the worlds' signs, so these are started the way the home map starts them.
 */
const HOME_GAMES = { 'season-tree': { worldId: 'hub', activityId: 'season-tree', kind: 'season-tree' } };

/**
 * @param {object} o
 * @param {string} o.root        the repository
 * @param {{kind: string, levels: number, played: string}[]} o.games  the games to play, in order; `played` as in the rules report
 * @param {Map<string, string>} o.exempt  "game L1" to free or shown (tools/guess/exempt.json)
 * @param {number} o.port        port for the built-in server
 * @param {number} [o.workers]   pages working at once (default 2)
 * @param {string} [o.dist]      the build to serve (default dist/)
 * @param {boolean} [o.build]    run `npm run build` first
 * @param {number} [o.slow]      stretch the waits that are not part of a check
 * @param {(line: string) => void} [o.log]
 * @returns {Promise<{rows: object[], failures: object[], problems: string[], ms: number, workers: number}>}
 */
export async function runBrowser(o) {
  const started = Date.now();
  const log = o.log ?? (() => undefined);
  const workers = Math.max(1, o.workers ?? 2);
  const slow = await slowFactor(o.slow ?? 0);
  if (o.build) await build(o.root);
  const dist = resolve(o.dist ?? join(o.root, 'dist'));
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`No build at ${dist}: run \`npm run build\` first, or pass --build.`);
  const server = await serveDist(dist, o.port);
  const baseUrl = `http://${KID_HOST}:${o.port}/`;
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ headless: true, args: [...CANVAS_ARGS, '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...kidHostArgs(o.port)] });
  const rows = [];
  const problems = [];
  try {
    /** A fresh visit: nothing saved, a game's first-time "how to play" card kept away (it takes every tap). */
    const freshPage = async () => {
      const context = await browser.newContext({ ...VIEW, isMobile: false, serviceWorkers: 'block' });
      await context.addInitScript(installTapProbe, {});
      await context.addInitScript(() => {
        window.__klaTestTutorials = 'off';
      });
      const page = await context.newPage();
      const h = makeHelpers(page, { baseUrl, view: VIEW, slow });
      await h.load('');
      // The first tap of a visit turns the sound on, as a child's does.
      await h.unlock();
      return { context, page, h };
    };
    const first = await freshPage();
    const spots = new Map();
    for (const g of await first.page.evaluate(() => window.__klaGames())) if (!spots.has(g.kind)) spots.set(g.kind, g);
    for (const [kind, spot] of Object.entries(HOME_GAMES)) if (!spots.has(kind)) spots.set(kind, { ...spot, home: true });
    const queue = [...o.games];
    let done = 0;

    /** Open a game at a level (0-based) with the sound on or off; true once the panel shows it. */
    const open = async (v, spot, level, sound) => {
      const ok = await v.page.evaluate(
        ([w, a, k, l, on, home]) => {
          const game = window.__klaGame;
          const svc = game.registry.get('services');
          svc.sound.setMuted(!on);
          if (on) svc.sound.unlock();
          svc.progress.setLevel(w, a, k, l);
          if (!home) return window.__klaOpenGame(w, a);
          // The same steps `__klaOpenGame` takes (src/main.ts), for a game the home map starts itself.
          game.scene.stop('activity');
          const hub = game.scene.getScene('hub');
          hub.scene.launch('activity', { worldId: w, activityId: a, kind: k, from: 'hub', noCloud: true });
          hub.scene.pause();
          game.scene.bringToTop('ui');
          return true;
        },
        [spot.worldId, spot.activityId, spot.kind, level, sound, spot.home === true],
      );
      if (!ok) return false;
      return (await v.h.waitData('activity', (x) => x === `${spot.kind}:play`, 20_000)) !== null;
    };
    const marks = (v) =>
      v.page.evaluate(() => {
        const d = document.getElementById('game')?.dataset ?? {};
        return { listen: d.listen ?? '', held: Number(d.heldTaps ?? 0), cut: Number(d.openingCut ?? 0), hint: d.hint ?? '', target: d.target ?? '', round: d.round ?? '', ring: d.guideRing ?? '', activity: d.activity ?? '', level: d.level ?? '' };
      });

    /** The child who waits. */
    const waits = async (v, spot) => {
      if (!(await open(v, spot, 0, true))) return { error: 'the game did not open' };
      const opened = Date.now();
      // The guide is heard out: her wait begins when taps are let through.
      let began = null;
      let ring = null;
      while (began === null ? Date.now() - opened < GUIDE_MS : Date.now() - began < WAIT_MS) {
        const m = await marks(v);
        if (began === null && m.listen !== 'hold') began = Date.now();
        if (m.ring && !ring) ring = { at: m.ring, afterMs: Date.now() - (began ?? opened) };
        if (m.activity !== `${spot.kind}:play`) return { error: `the game left by itself (${m.activity})` };
        await sleep(250);
      }
      if (began === null) return { error: 'the guide never finished: taps were still held after 30 seconds' };
      return { heldMs: began - opened, ring };
    };

    /** Where to tap: the answer the game marks, or else the first thing in the game that takes a tap. */
    const answerAt = async (v) => {
      const m = await marks(v);
      const box = await v.h.canvasBox();
      if (m.target) {
        const [x, y] = m.target.split(',').map(Number);
        return { x: box.x + (x / 1180) * box.width, y: box.y + (y / 820) * box.height, what: 'the answer' };
      }
      const listing = await v.page.evaluate(() => window.__tapProbe.list()).catch(() => null);
      const t = (listing?.targets ?? []).find((x) => x.scene === 'activity' && !x.catchAll && !BAR.test(x.name ?? ''));
      if (!t) return null;
      const at = await v.page.evaluate((id) => window.__tapProbe.whereIs(id), t.id).catch(() => null);
      return at ? { x: at.x, y: at.y, what: t.name || t.texture || 'a thing in the game' } : null;
    };

    /**
     * The child who taps early. Her tap is `held` (the listening wait kept it) or `let through` (it reached
     * the game). What the game then showed is kept as `seen` for the reader; it does not decide the line,
     * because it comes and goes with the deal (the same tap moved the answer's mark in one run and not the next).
     */
    const early = async (v, spot, level, sound) => {
      if (!(await open(v, spot, level, sound))) return { error: 'the game did not open' };
      const opened = Date.now();
      const at = await answerAt(v);
      if (!at) return { verdict: 'nothing to tap' };
      await sleep(Math.max(0, (sound ? EARLY_MS : EARLY_OFF_MS) - (Date.now() - opened)));
      const before = await marks(v);
      await v.h.tapPage(at.x, at.y);
      const tapped = Date.now();
      const seen = [];
      let held = false;
      while (Date.now() - tapped < WATCH_MS && !held && !seen.length) {
        await sleep(120);
        const now = await marks(v);
        held = now.held > before.held || now.cut > before.cut;
        for (const k of ['hint', 'target', 'round', 'activity']) if (now[k] !== before[k]) seen.push(k);
      }
      return { tapped: at.what, afterMs: tapped - opened, listen: before.listen, held, seen, verdict: held ? 'held' : 'let through' };
    };

    /** Does this level ask anything? A game of strokes, a free game and a free level judge no tap. */
    const asks = (game, level) => game.played === 'rules' && o.exempt.get(`${game.kind} L${level + 1}`) !== 'free';

    const play = async (v, game) => {
      const spot = spots.get(game.kind);
      const row = { game: game.kind, levels: game.levels, ms: 0, early: [] };
      const began = Date.now();
      if (!spot) row.error = 'no sign on the map opens this game';
      else {
        if (o.exempt.get(`${game.kind} L1`) === 'shown') row.wait = { skipped: 'shown from the start' };
        else row.wait = await waits(v, spot);
        for (const level of game.levels > 1 ? [0, game.levels - 1] : [0])
          for (const sound of [true, false]) row.early.push({ level: level + 1, sound: sound ? 'on' : 'off', asks: asks(game, level), ...(await early(v, spot, level, sound)) });
      }
      row.ms = Date.now() - began;
      return row;
    };

    const work = async (v) => {
      for (let game = queue.shift(); game; game = queue.shift()) {
        const row = await play(v, game).catch((e) => ({ game: game.kind, levels: game.levels, early: [], error: String(e?.message ?? e).split('\n')[0] }));
        rows.push(row);
        log(`  ${String(++done).padStart(3)}/${o.games.length} ${game.kind} ${Math.round((row.ms ?? 0) / 1000)} s${row.error ? ' ERROR ' + row.error : ''}`);
      }
    };
    const pages = [first];
    while (pages.length < Math.min(workers, queue.length)) pages.push(await freshPage());
    await Promise.all(pages.map(work));
  } finally {
    await browser.close().catch(() => undefined);
    await new Promise((ok) => server.close(ok));
  }

  const order = new Map(o.games.map((g, i) => [g.kind, i]));
  rows.sort((a, b) => order.get(a.game) - order.get(b.game));
  const failures = [];
  for (const r of rows) {
    const errors = [r.error, r.wait?.error, ...r.early.map((e) => e.error)].filter(Boolean);
    if (errors.length) problems.push(`${r.game}: ${[...new Set(errors)].join('; ')}`);
    if (r.wait?.ring) failures.push({ game: r.game, level: 'L1', check: 'wait', found: `a ring at ${r.wait.ring.at}, ${(r.wait.ring.afterMs / 1000).toFixed(0)} s after the guide finished` });
    for (const e of r.early)
      if (e.asks && e.verdict === 'let through')
        failures.push({ game: r.game, level: `L${e.level}`, check: `early-${e.sound}`, found: `tapped ${e.tapped}; let through${e.seen.length ? ', and the game answered (' + e.seen.join(', ') + ' changed)' : ', nothing seen to change'}` });
  }
  return { rows, failures, problems, ms: Date.now() - started, workers };
}
