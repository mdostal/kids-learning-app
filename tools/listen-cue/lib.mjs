/*
 * What the listening-cue tools share (sweep.mjs, capture.mjs, cost.mjs): the page's own helpers, a
 * visit to the built game, and the taps and drags that reach a wrong try, the next round's question
 * and a wait in the middle of a round.
 *
 * Everything is driven the way the sweeps drive the game (src/main.ts: __klaGames, __klaOpenGame)
 * and read from #game's data-* marks (data-listen, data-hold-kind, data-cue, data-target). The voice
 * is the recorded one, so the waits last what they last for a child.
 *
 * What the tools say about the cue they measure themselves, from the scene's display list: what
 * takes a tap, what is drawn of the cue and how see-through each piece is (from its picture's own
 * pixels), and when the sheet that holds the taps is really down. Nothing is taken from the cue's
 * own account of itself.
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
      // The things themselves, for `cover` to read each one's own pixels (`thing` is its place in this list).
      const things = (window.__cueThings = []);
      const free = (sc.freeSpots ?? []).map((r) => ({ x: r.centerX, y: r.centerY, w: r.width, h: r.height }));
      const walk = (list, depth, inAnswer, marked) => {
        for (const o of list) {
          if (o.visible === false) continue;
          const d = depth ?? o.depth ?? 0;
          const name = o.name ?? '';
          if (/^cue-/.test(name)) {
            const b = seenBox(o);
            if (b) cue.push({ name, ...b, alpha: round(o.alpha), key: o.texture?.key ?? '', depth: d });
            continue;
          }
          if (d >= 88 || NOT_GAME.test(name)) continue;
          const mark = marked || o.data?.get('cue') === 'not-answer';
          const takes = !!o.input?.enabled;
          if (takes) {
            const b = tapBox(o);
            // On a spot the view keeps free (ActivityScene.keepFree): it takes its tap all along, like the bar.
            const kept = !!b && free.some((f) => Math.abs(b.x - f.x) <= f.w / 2 && Math.abs(b.y - f.y) <= f.h / 2);
            // (A thing still growing in from nothing, or shrinking away, has no size a finger could land on.)
            if (b && b.w >= 8 && b.h >= 8) taps.push({ name, type: o.type, key: o.texture?.key ?? '', ...b, marked: mark || kept, notAnswer: mark, sheet: b.w >= 1080 && b.h >= 640, drag: !!o.input.draggable, drop: !!o.input.dropZone });
          } else if (!inAnswer && ['Text', 'Image', 'Sprite', 'BitmapText'].includes(o.type) && (o.alpha ?? 1) > 0.2) {
            const b = seenBox(o);
            if (b && b.y >= TOP && b.y <= 800) {
              seen.push({ name, type: o.type, key: o.texture?.key ?? '', text: typeof o.text === 'string' ? o.text.slice(0, 24) : '', ...b, thing: things.length });
              things.push(o);
            }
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
    /**
     * How much of what is under it the cue hides, measured: for every point of each box (design px),
     * the cue's pieces drawn there are taken from the scene as they stand (where each is, how big,
     * how see-through it is as a whole) and from the pixels of each one's own picture, and laid over
     * each other. A point is hidden when more than half of what is under it is covered. A box with
     * a `thing` (a word or a picture from the last `facts()`) counts only the points where that
     * thing itself is drawn (its own pixels), not the empty corners of its box. For each box: how
     * many points are hidden, the most any point is covered, which pieces do it, and where.
     */
    cover(boxes) {
      const sc = scene();
      const maps = new Map();
      const mapOf = (img) => {
        const f = img.frame;
        const key = `${img.texture.key}|${f.name}`;
        let m = maps.get(key);
        if (!m) {
          const c = document.createElement('canvas');
          c.width = f.cutWidth;
          c.height = f.cutHeight;
          const x = c.getContext('2d', { willReadFrequently: true });
          x.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
          const d = x.getImageData(0, 0, c.width, c.height).data;
          m = { w: c.width, h: c.height, a: new Uint8Array(c.width * c.height) };
          for (let i = 0; i < m.a.length; i++) m.a[i] = d[i * 4 + 3];
          maps.set(key, m);
        }
        return m;
      };
      const pieces = [];
      for (const o of sc.children.list) {
        if (!/^cue-/.test(o.name ?? '') || o.visible === false || !(o.alpha > 0) || !o.frame) continue;
        const m = mapOf(o);
        const b = o.getBounds();
        // A picture shown only in part (a curtain on its way down) hides nothing where it is not shown.
        const crop = o.isCropped ? o._crop : null;
        pieces.push({ name: o.name, alpha: o.alpha, x: o.x, y: o.y, sx: o.scaleX, sy: o.scaleY, cos: Math.cos(-o.rotation), sin: Math.sin(-o.rotation), ox: o.originX * m.w, oy: o.originY * m.h, m, l: b.left, r: b.right, t: b.top, u: b.bottom, cl: crop ? crop.x : 0, ct: crop ? crop.y : 0, cr: crop ? crop.x + crop.width : m.w, cu: crop ? crop.y + crop.height : m.h });
      }
      // A word's or a picture's own pixels, and the way from the screen into them. Null: only its box is known.
      const own = (i) => {
        const o = window.__cueThings?.[i];
        const f = o?.frame;
        if (!o || !f?.source?.image || f.cutWidth !== f.realWidth || f.cutHeight !== f.realHeight || !(o.width > 0) || !(o.height > 0)) return null;
        const c = document.createElement('canvas');
        c.width = f.cutWidth;
        c.height = f.cutHeight;
        const x = c.getContext('2d', { willReadFrequently: true });
        try {
          x.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
        } catch {
          return null;
        }
        const d = x.getImageData(0, 0, c.width, c.height).data;
        const a = new Uint8Array(c.width * c.height);
        for (let k = 0; k < a.length; k++) a[k] = d[k * 4 + 3];
        const m = o.getWorldTransformMatrix();
        const out = { x: 0, y: 0 };
        return (px, py) => {
          m.applyInverse(px, py, out);
          const lx = Math.floor(((out.x + o.displayOriginX) * c.width) / o.width);
          const ly = Math.floor(((out.y + o.displayOriginY) * c.height) / o.height);
          return lx >= 0 && ly >= 0 && lx < c.width && ly < c.height && a[ly * c.width + lx] > 25;
        };
      };
      return boxes.map((box) => {
        const drawn = box.thing === undefined ? null : own(box.thing);
        const l = Math.ceil(box.x - box.w / 2);
        const r = Math.floor(box.x + box.w / 2);
        const t = Math.ceil(box.y - box.h / 2);
        const u = Math.floor(box.y + box.h / 2);
        const near = pieces.filter((p) => p.l < r && p.r > l && p.t < u && p.u > t);
        let n = 0;
        let most = 0;
        const by = new Set();
        const at = { l: Infinity, t: Infinity, r: -Infinity, u: -Infinity };
        if (near.length)
          for (let py = t; py < u; py++)
            for (let px = l; px < r; px++) {
              let through = 1;
              let top = null;
              let topA = 0;
              for (const p of near) {
                const dx = px + 0.5 - p.x;
                const dy = py + 0.5 - p.y;
                const lx = Math.floor((dx * p.cos - dy * p.sin) / p.sx + p.ox);
                const ly = Math.floor((dx * p.sin + dy * p.cos) / p.sy + p.oy);
                if (lx < p.cl || ly < p.ct || lx >= p.cr || ly >= p.cu) continue;
                const a = (p.m.a[ly * p.m.w + lx] / 255) * p.alpha;
                if (a <= 0) continue;
                through *= 1 - a;
                if (a > topA) {
                  topA = a;
                  top = p.name;
                }
              }
              const hidden = 1 - through;
              if (hidden <= 0.5 && hidden <= most) continue;
              if (drawn && !drawn(px + 0.5, py + 0.5)) continue;
              if (hidden > most) most = hidden;
              if (hidden > 0.5) {
                n++;
                if (top) by.add(top);
                at.l = Math.min(at.l, px);
                at.r = Math.max(at.r, px + 1);
                at.t = Math.min(at.t, py);
                at.u = Math.max(at.u, py + 1);
              }
            }
        return { n, most: round(most * 100) / 100, by: [...by], at: n ? `${at.l},${at.t} to ${at.r},${at.u}` : '' };
      });
    },
    /**
     * Freeze the game `after` ms into a wait of one of these kinds (so it can be pictured and
     * measured where it stands), and say which kind it is; null when no such wait lasts that long
     * within `ms`. A wait that ends sooner is passed over and the next one is waited for. With
     * `freeze` false the game is left running (a clip being recorded).
     */
    trap(kinds, after, ms, freeze = true) {
      return new Promise((done) => {
        const end = performance.now() + ms;
        let at = null;
        const tick = () => {
          const d = data();
          const now = performance.now();
          const on = d.listen === 'hold' && kinds.includes(d.holdKind);
          if (!on) at = null;
          else if (at === null) at = now;
          if (on && now - at >= after) {
            if (freeze) game().loop.sleep();
            return done({ kind: d.holdKind, form: d.cue });
          }
          if (now > end) return done(null);
          requestAnimationFrame(tick);
        };
        tick();
      });
    },
    /**
     * Watch the cue leave, from a wait that is on now: `window.__cueLift` resolves `limit` ms (on
     * the game's own clock, frame by frame) after the sheet that holds the taps is really down,
     * with how many pieces of the cue are still drawn then, and when the last one went. `again`: a
     * new wait began before that, so the cue is rightly back.
     */
    armLift(limit) {
      const g = game();
      const sc = scene();
      const up = () => !!sc.shield?.input?.enabled;
      const left = () => sc.children.list.filter((o) => /^cue-/.test(o.name ?? '') && o.visible !== false);
      window.__cueLift = new Promise((done) => {
        if (!up()) return done({ opened: false });
        let t = null;
        let wall = 0;
        let gone = null;
        let goneWall = null;
        let most = 0;
        const from = performance.now();
        const finish = (r) => {
          g.events.off('poststep', step);
          done(r);
        };
        const step = (_time, delta) => {
          const now = performance.now();
          if (t === null) {
            if (up()) return now - from > 60_000 ? finish({ opened: false }) : undefined;
            t = 0;
            wall = now;
            most = left().length;
            if (most === 0) gone = goneWall = 0;
            return;
          }
          t += delta;
          if (up()) return finish({ opened: true, again: true, atMs: Math.round(t) });
          const still = left();
          if (still.length) gone = goneWall = null;
          else if (gone === null) {
            gone = Math.round(t);
            goneWall = Math.round(now - wall);
          }
          if (t >= limit) finish({ opened: true, again: false, left: still.length, names: [...new Set(still.map((o) => o.name))], goneMs: gone, goneWallMs: goneWall, wallMs: Math.round(now - wall), pieces: most });
        };
        g.events.on('poststep', step);
      });
    },
    /**
     * What the game judged since `reset()`: every answer it took (`feedback` with a verdict, a
     * round noted or ended, a wrong try a view answers itself). For "is this thing an answer?".
     */
    judge: {
      log: [],
      reset() {
        const sc = scene();
        if (!sc.__cueJudge) {
          sc.__cueJudge = true;
          for (const name of ['feedback', 'holdAfterWrong', 'noteRound', 'endRound']) {
            const real = sc[name];
            sc[name] = (...a) => {
              if (!(name === 'feedback' && a[0]?.verdict === 'ignored')) this.log.push(name === 'feedback' ? `feedback:${a[0]?.verdict}` : name);
              return real.apply(sc, a);
            };
          }
        }
        this.log = [];
      },
      read() {
        return this.log.slice();
      },
    },
    /**
     * Start a wait with the scene's own calls, where no tap leads to one: a round's question
     * (`hear` with the game's short question), a wrong try a view answers itself (it says its hint,
     * here the short question, and calls `holdAfterWrong`), or a line in the middle of a round
     * (`sayAndWait`). False when the game is over and nothing waits.
     */
    call(what) {
      const sc = scene();
      if (sc.finished) return false;
      const ask = sc.shortAsk;
      if (what === 'ask') sc.hear([ask]);
      else if (what === 'wrong') {
        sc.say(ask);
        sc.holdAfterWrong();
      } else sc.sayAndWait([ask]);
      return data().listen === 'hold';
    },
    over() {
      return !!scene().finished;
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
    /**
     * For the cost measure: keep the wait that is on from ending (`true`), or let it end as it would
     * (`false`). The curtains hang still for as long as the measure needs, whatever the voice does.
     */
    holdOpen(on) {
      const sc = scene();
      if (on) sc.tickHold = () => {};
      else delete sc.tickHold;
    },
    /**
     * For the cost measure: take the cue away (`false`) or put it back (`true`), in the middle of a
     * wait. Away means nothing of it is drawn (its pieces leave the display list) and none of its
     * code runs in a frame; the game, its wait and its voice go on as they were.
     */
    cueSwitch(on) {
      const sc = scene();
      const cue = sc.cue;
      if (!cue) return false;
      if (!on && !this._off) {
        this._off = { update: cue.update, pieces: sc.children.list.filter((o) => /^cue-/.test(o.name ?? '')) };
        for (const o of this._off.pieces) o.removeFromDisplayList();
        cue.update = () => {};
      } else if (on && this._off) {
        for (const o of this._off.pieces) o.addToDisplayList();
        cue.update = this._off.update;
        this._off = null;
      }
      return true;
    },
    /**
     * What the cue adds to a frame, measured in one run of `ms`: the cue is there for a few frames,
     * then away for as many (`cueSwitch`), and so on, so whatever else the machine is doing falls on
     * both alike. The first two frames after each switch are left out. A frame's work is the game's
     * whole step (every update and the drawing) and, on Canvas, the painting: there the browser may
     * only note the drawing down during the step and paint it later, or paint it inside the step when
     * it has noted down enough, so one pixel is read back to have every frame painted inside its own
     * measure. (WebGL hands its frame to the graphics card; only the handing over is counted.)
     *
     * The slowest tenth of each kind of frame is left out of the means (the machine was busy with
     * something else, and which kind it falls on is chance). `codeMs`: how much of it is the cue's
     * own code.
     */
    compare(ms, block = 8) {
      return new Promise((done) => {
        // The loop keeps its own bound copy of the game's step, so that is the one to time.
        const loop = game().loop;
        const step = loop.callback;
        const canvas = document.querySelector('#game canvas');
        const paint = data().renderer === 'canvas' ? canvas.getContext('2d') : null;
        const work = { on: [], off: [] };
        const code = [];
        const cue = scene().cue;
        if (!cue) return done(null);
        const real = cue.update;
        const timed = function (delta) {
          const a = performance.now();
          real.call(cue, delta);
          code.push(performance.now() - a);
        };
        cue.update = timed;
        let on = true;
        let n = 0;
        loop.callback = (time, delta) => {
          const a = performance.now();
          step(time, delta);
          paint?.getImageData(0, 0, 1, 1);
          if (n >= 2) work[on ? 'on' : 'off'].push(performance.now() - a);
          if (++n < block) return;
          n = 0;
          on = !on;
          this.cueSwitch(on);
        };
        const from = performance.now();
        setTimeout(() => {
          loop.callback = step;
          const took = performance.now() - from;
          this.cueSwitch(true);
          cue.update = real;
          const r3 = (v) => Math.round(v * 1000) / 1000;
          const mean = (list) => {
            const kept = [...list].sort((a, b) => a - b).slice(0, Math.max(1, Math.ceil(list.length * 0.9)));
            return kept.reduce((t, v) => t + v, 0) / kept.length;
          };
          done({ frames: work.on.length + work.off.length, fps: Math.round((((work.on.length + work.off.length) * block) / (block - 2) / took) * 1000), onMs: r3(mean(work.on)), offMs: r3(mean(work.off)), codeMs: r3(mean(code)), listen: data().listen });
        }, ms);
      });
    },
    /**
     * What painting the cue takes on Canvas, by itself: the game is frozen and the pieces that are
     * drawn now are painted by Phaser's own Canvas drawing onto a spare picture of the game's size,
     * and one pixel is read back so the painting is really done, 10 times over in each of 80 goes.
     * The middle go, in ms a frame; for all the pieces, and for each kind. Null on WebGL.
     */
    paint() {
      const g = game();
      const r = g.renderer;
      if (data().renderer !== 'canvas') return null;
      const sc = scene();
      const cam = sc.cameras.main;
      const spare = document.createElement('canvas');
      spare.width = g.canvas.width;
      spare.height = g.canvas.height;
      const c = spare.getContext('2d');
      const was = r.currentContext;
      c.imageSmoothingEnabled = was.imageSmoothingEnabled;
      const drawn = sc.children.list.filter((o) => /^cue-/.test(o.name ?? '') && o.visible && o.alpha > 0);
      const time = (list) => {
        const goes = [];
        for (let n = 0; n < 80; n++) {
          const a = performance.now();
          for (let k = 0; k < 10; k++) {
            for (const o of list) o.renderCanvas(r, o, cam, null);
            c.getImageData(0, 0, 1, 1);
          }
          goes.push((performance.now() - a) / 10);
        }
        goes.sort((a, b) => a - b);
        return Math.round(goes[40] * 1000) / 1000;
      };
      g.loop.sleep();
      r.currentContext = c;
      try {
        // All of them three times, spread out, and the middle one kept: a busy machine can spoil one of them.
        const all = [time(drawn)];
        const kinds = {};
        for (const name of new Set(drawn.map((o) => o.name))) kinds[name] = time(drawn.filter((o) => o.name === name));
        all.push(time(drawn), time(drawn));
        return { ms: all.sort((a, b) => a - b)[1], kinds, drawn: drawn.length };
      } finally {
        r.currentContext = was;
        g.loop.wake();
      }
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
  const thaw = () => page.evaluate(() => window.__cue.thaw()).catch(() => undefined);
  /** Freeze the game `after` ms into a wait of one of these kinds; null when none comes within `ms`. The caller thaws. `freeze` false: only wait for it. */
  const trap = (kinds, after, ms = 9000, freeze = true) => page.evaluate(([k, a, m, f]) => window.__cue.trap(k, a, m, f), [kinds, after, ms * slow, freeze]);
  /** A finger goes down on one spot, slides to another and lifts (design px). */
  const drag = async (from, to, steps = 8) => {
    const box = await h.canvasBox();
    const at = (p) => ({ x: Math.round(box.x + (p.x / size[0]) * box.width), y: Math.round(box.y + (p.y / size[1]) * box.height) });
    const cdp = await context.newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(from)] });
      await sleep(80);
      for (let i = 1; i <= steps; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps })] });
        await sleep(30);
      }
      await sleep(60);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await cdp.detach().catch(() => undefined);
    }
  };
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
  return { context, page, h, slow, when, open, marks, facts, frozen, thaw, trap, drag, picture, errors, close: () => context.close() };
}

export const untilOpen = (v, after = 0) => v.when('listen', 'open', after, 40_000);

/** The game's taps count now, and its things have settled: wait for that (true), or give up (false). */
export async function ready(v, ms = 40_000) {
  if (!(await v.when('listen', 'open', 0, ms))) return false;
  await v.when('cue', 'none', 0, 3000);
  return true;
}

/**
 * A wrong try by taps: an answer that is not the one the game marks. A game where things are picked
 * up first gets the thing, then a wrong place. True when taps wait for a wrong try afterwards; the
 * game is then frozen in the middle of that wait (`v.trap`), for the caller to look at and thaw
 * (`freeze` false: it is left running).
 */
export async function tapWrong(v, mid, freeze = true) {
  const pick = async () => {
    const [answers, target] = await v.page.evaluate(() => [window.__cue.answers(), window.__cue.target()]);
    if (!target) return null;
    return { target, wrong: answers.find((a) => Math.hypot(a.x - target.x, a.y - target.y) > 70) ?? null };
  };
  let p = await pick();
  if (!p?.wrong) return null;
  await v.h.tapDesign(p.wrong.x, p.wrong.y);
  let hit = await v.trap(['wrong'], mid, 1500, freeze);
  if (hit) return hit;
  // Nothing was judged: pick the marked thing up, then put it in a wrong place.
  await v.h.tapDesign(p.target.x, p.target.y);
  await sleep(500 * v.slow);
  p = await pick();
  if (!p?.wrong) return null;
  await v.h.tapDesign(p.wrong.x, p.wrong.y);
  hit = await v.trap(['wrong'], mid, 1500, freeze);
  return hit;
}

/**
 * A child who finds no pair, for the games of finding pairs (memory match, sight word memory, sound
 * memory): each call of the function this gives back turns two cards that do not match, cards she
 * has not turned yet first, so that every card has been turned as soon as can be. It resolves with
 * the game's marks once the two are open (or the look-help has begun), and with null when there
 * was no card to turn. `between`, when given, is run with the marks while her first card is open and
 * the second is not yet turned: the glow that helps a turn is up only then. `cards` is how many
 * cards the board has.
 */
export async function pairMisser(v) {
  const data = () => v.page.evaluate(() => ({ ...document.getElementById('game').dataset }));
  const until = async (test, ms) => {
    const end = Date.now() + ms * v.slow;
    for (;;) {
      const d = await data();
      if (test(d)) return d;
      if (Date.now() > end) return null;
      await sleep(60);
    }
  };
  const list = (text) => (text ? text.split(',').map(Number) : []);
  const at = await v.page.evaluate(() =>
    window.__klaGame.scene
      .getScene('activity')
      .children.list.filter((o) => /^card-\d+$/.test(o.name))
      .map((o) => ({ i: Number(o.name.slice(5)), x: o.x, y: o.y }))
      .sort((p, q) => p.i - q.i),
  );
  const turned = new Set();
  let from = 0;
  const order = (not) => {
    const round = at.map((_, k) => (from + k) % at.length).filter((i) => !not.includes(i));
    return [...round.filter((i) => !turned.has(i)), ...round.filter((i) => turned.has(i))];
  };
  const miss = async (between) => {
    if (!(await until((d) => d.listen !== 'hold', 15_000))) return null;
    await sleep(250 * v.slow);
    let d = await data();
    const a = order(list(d.up))[0];
    if (a === undefined) return null;
    await v.h.tapDesign(at[a].x, at[a].y);
    d = await until((x) => x.open === String(a), 5000);
    if (!d) return null;
    if (between) await between(d);
    // The game points at the open card's partner: any other card is a miss.
    const [tx, ty] = (d.target ?? '').split(',').map(Number);
    const partner = at.findIndex((p) => Math.abs(p.x - tx) <= 1 && Math.abs(p.y - ty) <= 1);
    const c = order([a, partner])[0];
    if (c === undefined) return null;
    await v.h.tapDesign(at[c].x, at[c].y);
    turned.add(a).add(c);
    from = (c + 1) % at.length;
    return until((x) => x.open === `${a},${c}` || x.help === 'look', 5000);
  };
  return Object.assign(miss, { cards: at.length, data, until });
}

/**
 * A wrong try by a drag, for a game whose things are dragged: a thing that is not the marked one
 * is dragged to a place, or the marked one to a place that is not the marked one, until the game
 * says "no". Frozen in the wait like tapWrong; null when no drag was judged wrong.
 */
export async function dragWrong(v, mid) {
  const inPlay = (t) => t.y >= 232 && t.y <= 790 && t.x >= 50 && t.x <= 1130 && !t.sheet && !t.marked;
  for (let n = 0; n < 5; n++) {
    const [f, target] = await v.page.evaluate(() => [window.__cue.facts(), window.__cue.target()]);
    const things = f.taps.filter((t) => t.drag && inPlay(t));
    if (!things.length) return null;
    const far = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) > d;
    // A thing that is not the marked one first: wherever it is put, it is wrong.
    const thing = things.find((t) => !target || far(t, target, 70)) ?? things[0];
    const places = [...f.taps.filter((t) => t.drop && !t.marked), ...f.taps.filter((t) => !t.drag && inPlay(t)), { x: thing.x, y: 330 }, { x: 590, y: 480 }, { x: thing.x, y: 640 }].filter((p) => far(p, thing, 110) && (!target || far(p, target, 70) || thing !== things[0]));
    const place = places[n % Math.max(1, places.length)];
    if (!place) return null;
    await v.drag(thing, place);
    const hit = await v.trap(['wrong'], mid, 1200);
    if (hit) return { ...hit, from: { x: Math.round(thing.x), y: Math.round(thing.y) }, to: { x: Math.round(place.x), y: Math.round(place.y) } };
    if (!(await ready(v, 12_000))) return null;
  }
  return null;
}

/**
 * A right answer: a tap on the thing the game marks (twice for a game where a thing is picked up,
 * then placed). False when the game marks nothing. The caller waits for what the game says next.
 */
export async function tapRight(v) {
  let target = await v.page.evaluate(() => window.__cue.target());
  if (!target) return false;
  await v.h.tapDesign(target.x, target.y);
  await sleep(500 * v.slow);
  const next = await v.page.evaluate(() => window.__cue.target());
  const m = await v.marks();
  // The mark moved and nothing is being said: a thing was picked up, and now it is put in its place.
  if (next && m.listen === 'open' && Math.hypot(next.x - target.x, next.y - target.y) > 40) {
    target = next;
    await v.h.tapDesign(target.x, target.y);
  }
  return true;
}
