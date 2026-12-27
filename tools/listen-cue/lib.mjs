/*
 * What the listening-cue tools share (sweep.mjs, capture.mjs): the page's own helpers, a visit to
 * the built game, and the taps that reach a wrong try and the next round's question.
 *
 * Everything is driven the way the sweeps drive the game (src/main.ts: __klaGames, __klaOpenGame)
 * and read from #game's data-* marks (data-listen, data-cue, data-cue-things, data-target). The
 * voice is the recorded one, so the waits last what they last for a child.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { makeHelpers, sleep } from '../taps/harness.mjs';

export const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
export const has = (name) => process.argv.includes(`--${name}`);
export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/** The bar's buttons (src/core/layout.ts ACTIVITY_BAR), with the name of the thing that takes their tap and the box they are seen in. */
export const BAR = [
  { id: 'guide', name: 'activity-guide', x: 120, y: 178, w: 77, h: 94 },
  { id: 'easy', name: 'mode-easy', x: 230, y: 178, w: 80, h: 80 },
  { id: 'hard', name: 'mode-hard', x: 330, y: 178, w: 80, h: 80 },
  { id: 'play', name: 'mode-play', x: 430, y: 178, w: 80, h: 80 },
  { id: 'help', name: 'activity-help', x: 916, y: 88, w: 72, h: 72 },
  { id: 'close', name: 'activity-close', x: 1075, y: 178, w: 88, h: 88 },
];

/** What the page gets before the game starts: the sweeps' hooks and `window.__cue`. */
export function pageSetup({ card }) {
  window.__klaTapSweep = true;
  if (!card) window.__klaTestTutorials = 'off';
  const NOT_GAME = /^(activity-|game-|mode-|listen-|tutorial-|all-done|cue-)/;
  const TOP = 226;
  const game = () => window.__klaGame;
  const scene = () => game().scene.getScene('activity');
  const svc = () => game().registry.get('services');
  const data = () => document.getElementById('game').dataset;
  const round = (v) => Math.round(v * 10) / 10;

  /** The box a thing takes taps in, on the screen: its hit area through its own and its parents' transforms. */
  const tapBox = (o) => {
    const a = o.input?.hitArea;
    if (!a || typeof o.getWorldTransformMatrix !== 'function') return null;
    let x, y, w, h;
    if (typeof a.radius === 'number') [x, y, w, h] = [a.x - a.radius, a.y - a.radius, a.radius * 2, a.radius * 2];
    else if (typeof a.width === 'number' && typeof a.height === 'number' && typeof a.x === 'number') [x, y, w, h] = a.type === 1 ? [a.x - a.width / 2, a.y - a.height / 2, a.width, a.height] : [a.x, a.y, a.width, a.height];
    else {
      const b = o.getBounds?.();
      return b ? { x: round(b.centerX), y: round(b.centerY), w: round(b.width), h: round(b.height) } : null;
    }
    const m = o.getWorldTransformMatrix();
    const ox = o.displayOriginX ?? 0;
    const oy = o.displayOriginY ?? 0;
    const xs = [];
    const ys = [];
    for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
      const p = m.transformPoint(cx - ox, cy - oy);
      xs.push(p.x);
      ys.push(p.y);
    }
    const l = Math.min(...xs);
    const r = Math.max(...xs);
    const t = Math.min(...ys);
    const u = Math.max(...ys);
    return { x: round((l + r) / 2), y: round((t + u) / 2), w: round(r - l), h: round(u - t) };
  };
  const seenBox = (o) => {
    try {
      const b = o.getBounds?.();
      return b && Number.isFinite(b.width) && b.width > 0 ? { x: round(b.centerX), y: round(b.centerY), w: round(b.width), h: round(b.height) } : null;
    } catch {
      return null;
    }
  };

  window.__cue = {
    /** Open a game: a first hearing (nothing heard yet) or a later one, the sound on or off, Calm on or off. */
    open(kind, o) {
      const s = svc();
      s.progress.updateChild(s.progress.child.id, { calm: !!o.calm });
      if (o.first) s.progress.me.heardGames = [];
      else s.progress.markGameHeard(kind);
      s.sound.setMuted(!o.sound);
      if (o.sound) s.sound.unlock();
      const g = window.__klaGames().find((x) => x.kind === kind);
      if (!g) return false;
      s.progress.setLevel(g.worldId, g.activityId, g.kind, o.level ?? 0);
      return window.__klaOpenGame(g.worldId, g.activityId);
    },
    /** The middles of everything in the game that takes a tap. */
    answers() {
      return this.facts().taps.filter((t) => !t.sheet && !t.marked && t.y >= TOP + 6 && t.y <= 790 && t.x >= 50 && t.x <= 1130 && t.w <= 900);
    },
    target() {
      const [x, y] = (data().target ?? '').split(',').map(Number);
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    },
    /**
     * What is on the game's panel now, measured by this tool and not by the cue: everything that
     * takes a tap (`taps`), every piece the cue has drawn (`cue`), everything seen that takes no tap
     * (`seen`: words and pictures), what a finger on each bar button would land on (`bar`), and the
     * speaker picture.
     */
    facts() {
      const sc = scene();
      const taps = [];
      const seen = [];
      const cue = [];
      const free = (sc.freeSpots ?? []).map((r) => ({ x: r.centerX, y: r.centerY, w: r.width, h: r.height }));
      const walk = (list, depth, inAnswer, marked) => {
        for (const o of list) {
          if (o.visible === false) continue;
          const d = depth ?? o.depth ?? 0;
          const name = o.name ?? '';
          if (/^cue-/.test(name)) {
            const b = seenBox(o);
            if (b) cue.push({ name, ...b, alpha: round(o.alpha) });
            continue;
          }
          if (d >= 88 || NOT_GAME.test(name)) continue;
          const mark = marked || o.data?.get('cue') === 'not-answer';
          const takes = !!o.input?.enabled;
          if (takes) {
            const b = tapBox(o);
            // On a spot the view keeps free (ActivityScene.keepFree): it takes its tap all along, like the bar.
            const kept = !!b && free.some((f) => Math.abs(b.x - f.x) <= f.w / 2 && Math.abs(b.y - f.y) <= f.h / 2);
            if (b) taps.push({ name, type: o.type, key: o.texture?.key ?? '', ...b, marked: mark || kept, sheet: b.w >= 1080 && b.h >= 640 });
          } else if (!inAnswer && ['Text', 'Image', 'Sprite', 'BitmapText'].includes(o.type) && (o.alpha ?? 1) > 0.2) {
            const b = seenBox(o);
            if (b && b.y >= TOP && b.y <= 800) seen.push({ name, type: o.type, key: o.texture?.key ?? '', text: typeof o.text === 'string' ? o.text.slice(0, 24) : '', ...b });
          }
          if (Array.isArray(o.list)) walk(o.list, d, inAnswer || takes, mark);
        }
      };
      walk(sc.children.list, null, false, false);
      const cam = sc.cameras.main;
      const under = (x, y) => {
        const hit = sc.input.manager.hitTest({ x, y }, sc.input._list, cam);
        return sc.input.sortGameObjects(hit, { camera: cam })[0]?.name ?? '';
      };
      const speaker = sc.children.getByName('listen-speaker');
      return { taps, seen, cue, free: free.map((f) => ({ ...f, top: under(f.x, f.y) })), under: (window.__cueBar ?? []).map((b) => ({ id: b.id, top: under(b.x, b.y) })), speaker: speaker ? seenBox(speaker) : null, surface: sc.data?.get('cue.surface') ?? null };
    },
    /** Resolve `after` ms after the mark `key` has the value `want` (checked every frame), or null when `ms` runs out. */
    when(key, want, after, ms) {
      return new Promise((done) => {
        const end = performance.now() + ms;
        let seenAt = null;
        const tick = () => {
          const now = performance.now();
          const v = data()[key] ?? '';
          if (seenAt === null && (want instanceof RegExp ? want.test(v) : v === want)) seenAt = now;
          if (seenAt !== null && now - seenAt >= after) return done({ value: v, waited: Math.round(now - (end - ms)) });
          if (now > end) return done(null);
          requestAnimationFrame(tick);
        };
        tick();
      });
    },
    /** True once taps wait for a wait of this kind (a round's question: not a cheer, a card's word or a hint), or false when `ms` runs out. */
    whenKind(kind, ms) {
      return new Promise((done) => {
        const end = performance.now() + ms;
        const tick = () => {
          const d = data();
          if (d.listen === 'hold' && d.holdKind === kind) return done(true);
          if (performance.now() > end) return done(false);
          requestAnimationFrame(tick);
        };
        tick();
      });
    },
    freeze() {
      game().loop.sleep();
    },
    thaw() {
      game().loop.wake();
    },
    marks() {
      const d = data();
      return { listen: d.listen, cue: d.cue, things: Number(d.cueThings ?? 0), kind: d.holdKind, holdMs: Number(d.holdMs ?? 0), end: d.holdEnd, hint: d.hint, heldTaps: Number(d.heldTaps ?? 0), speaker: d.speaker, tutorial: d.tutorial, renderer: d.renderer, activity: d.activity, family: d.gameKind, cut: Number(d.openingCut ?? 0) };
    },
    /** The camera: the game's own picture every `every` ms, half size, with the marks at that moment. */
    cam: {
      frames: [],
      last: 0,
      from: 0,
      hook: null,
      start(every) {
        this.frames = [];
        this.from = performance.now();
        this.last = -1e9;
        const canvas = document.querySelector('#game canvas');
        const small = document.createElement('canvas');
        small.width = 590;
        small.height = 410;
        const c = small.getContext('2d');
        this.hook = () => {
          const now = performance.now();
          if (now - this.last < every - 4) return;
          this.last = now;
          c.drawImage(canvas, 0, 0, 590, 410);
          const d = data();
          this.frames.push({ t: Math.round(now - this.from), listen: d.listen, cue: d.cue, things: Number(d.cueThings ?? 0), jpg: small.toDataURL('image/jpeg', 0.8) });
        };
        game().events.on('postrender', this.hook);
      },
      stop() {
        if (this.hook) game().events.off('postrender', this.hook);
        this.hook = null;
        const f = this.frames;
        this.frames = [];
        return f;
      },
    },
    /** Count frames and the game's own work per frame for `ms`. */
    meter(ms) {
      return new Promise((done) => {
        // The loop keeps its own bound copy of the game's step, so that is the one to time.
        const loop = game().loop;
        const step = loop.callback;
        const work = [];
        loop.callback = (time, delta) => {
          const a = performance.now();
          step(time, delta);
          work.push(performance.now() - a);
        };
        const from = performance.now();
        setTimeout(() => {
          loop.callback = step;
          const took = performance.now() - from;
          const sorted = [...work].sort((a, b) => a - b);
          done({
            fps: Math.round((work.length / took) * 10000) / 10,
            workMs: Math.round((work.reduce((s, v) => s + v, 0) / Math.max(1, work.length)) * 100) / 100,
            p95Ms: Math.round((sorted[Math.floor(sorted.length * 0.95)] ?? 0) * 100) / 100,
            frames: work.length,
            things: Number(data().cueThings ?? 0),
            listen: data().listen,
          });
        }, ms);
      });
    },
  };
}

/**
 * A fresh visit to the built game in a page of its own. `card`: leave the first-time "how to play"
 * card on. `video`: a folder to record the page into. `before`: run in the page before the game.
 */
export async function visit(browser, { baseUrl, slow, size = [1180, 820], card = false, video = null }) {
  const view = { viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1, hasTouch: true };
  const context = await browser.newContext({ ...view, isMobile: false, serviceWorkers: 'block', ...(video ? { recordVideo: { dir: video, size: { width: size[0], height: size[1] } } } : {}) });
  await context.addInitScript(pageSetup, { card });
  await context.addInitScript((bar) => {
    window.__cueBar = bar;
  }, BAR);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const h = makeHelpers(page, { baseUrl, view, slow });
  await h.load('');
  await h.unlock();
  const when = (key, want, after = 0, ms = 30_000) => page.evaluate(([k, w, re, a, m]) => window.__cue.when(k, re ? new RegExp(w) : w, a, m), [key, want instanceof RegExp ? want.source : want, want instanceof RegExp, after, ms * slow]);
  const open = async (kind, o) => {
    const ok = await page.evaluate(([k, oo]) => window.__cue.open(k, oo), [kind, o]);
    if (!ok) throw new Error(`the game "${kind}" did not open`);
    if (!(await h.waitData('activity', (x) => x === `${kind}:play`, 20_000))) throw new Error(`the game "${kind}" never showed`);
  };
  const marks = () => page.evaluate(() => window.__cue.marks());
  const facts = () => page.evaluate(() => window.__cue.facts());
  /** Freeze the game, run `shot` (a picture, the facts), let it go on. */
  const frozen = async (shot) => {
    await page.evaluate(() => window.__cue.freeze());
    try {
      return await shot();
    } finally {
      await page.evaluate(() => window.__cue.thaw()).catch(() => undefined);
    }
  };
  const picture = async (file) => {
    mkdirSync(join(file, '..'), { recursive: true });
    await page.screenshot({ path: file, type: file.endsWith('.jpg') ? 'jpeg' : 'png', ...(file.endsWith('.jpg') ? { quality: 82 } : {}) });
  };
  return { context, page, h, slow, when, open, marks, facts, frozen, picture, errors, close: () => context.close() };
}

export const untilOpen = (v, after = 0) => v.when('listen', 'open', after, 40_000);

/** A wrong try: an answer that is not the one the game marks. A game where things are picked up first gets the thing, then a wrong place. */
export async function tapWrong(v) {
  const pick = async () => {
    const [answers, target] = await v.page.evaluate(() => [window.__cue.answers(), window.__cue.target()]);
    if (!target) return null;
    return { target, wrong: answers.find((a) => Math.hypot(a.x - target.x, a.y - target.y) > 70) ?? null };
  };
  let p = await pick();
  if (!p?.wrong) return false;
  await v.h.tapDesign(p.wrong.x, p.wrong.y);
  if (await v.page.evaluate((ms) => window.__cue.whenKind('wrong', ms), 1500 * v.slow)) return true;
  // Nothing was judged: pick the marked thing up, then put it in a wrong place.
  await v.h.tapDesign(p.target.x, p.target.y);
  await sleep(500 * v.slow);
  p = await pick();
  if (!p?.wrong) return false;
  await v.h.tapDesign(p.wrong.x, p.wrong.y);
  return v.page.evaluate((ms) => window.__cue.whenKind('wrong', ms), 1500 * v.slow);
}

/**
 * A right answer (twice for a game where a thing is picked up, then placed), then the wait for the next
 * round's question: the game may first say the answer and a cheer (up to 9 seconds).
 */
export async function tapRight(v) {
  let target = await v.page.evaluate(() => window.__cue.target());
  if (!target) return false;
  await v.h.tapDesign(target.x, target.y);
  await sleep(700 * v.slow);
  const next = await v.page.evaluate(() => window.__cue.target());
  const m = await v.marks();
  // The mark moved and nothing is being said: a thing was picked up, and now it is put in its place.
  if (next && m.listen === 'open' && Math.hypot(next.x - target.x, next.y - target.y) > 40) {
    target = next;
    await v.h.tapDesign(target.x, target.y);
  }
  return v.page.evaluate((ms) => window.__cue.whenKind('ask', ms), 9000 * v.slow);
}
