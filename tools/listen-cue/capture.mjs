#!/usr/bin/env node
/*
 * The listening cue, captured (backlog t-117; src/core/listenCue.ts, docs/dev.md "The listening cue").
 *
 * The cue shows a child when the guide is speaking and taps wait, and when touching is open again.
 * It is a design round: three options behind a switch only a tool's browser can set. This tool
 * plays the built game with each option and keeps what a person needs to judge them:
 *
 *   stills   the game frozen in the middle of a wait, and 120 ms after taps open, as PNG, at each
 *            window size. Situations: a game's first hearing, a round's question, a wrong try,
 *            the sound off, Calm, a tap that has to wait, and the first hearing under the
 *            "how to play" card.
 *   strips   the game's own picture every 100 ms through a wait and its end, as small JPEGs, with
 *            the time of each and whether taps were open (frames.json). Canvas only.
 *   clips    a video of one game: first hearing to open, a wrong try to open, the next question.
 *   fps      frames per second and the game's own work per frame (ms) during a wait, with each
 *            option and with none, three times each in turn, on Canvas and on WebGL.
 *
 * Everything is driven the way the sweeps drive the game (src/main.ts: __klaGames, __klaOpenGame)
 * and read from #game's data-* marks (data-listen, data-cue, data-cue-things, data-target). The
 * voice is the recorded one, so the waits last what they last for a child.
 *
 * It needs `npm run build` first. No window opens. Nothing is written outside --out.
 *
 *   node tools/listen-cue/capture.mjs --out <dir> [--port 4409] [--dist dist]
 *        [--options off,a,b,c] [--games find-letter,hungry-fish,shape-sort,memory]
 *        [--do stills,strips,clips,fps] [--sizes 1180x820,1024x768] [--webgl gpu|software|none]
 *
 * `--out` gets stills/, strips/, clips/ and capture.json (what was made, the waits' lengths, the
 * frame rates); tools/listen-cue/page.mjs makes the review page from it.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CANVAS_ARGS, GPU_ARGS, KID_HOST, kidHostArgs, makeHelpers, serveDist, sleep, slowFactor } from '../taps/harness.mjs';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const root = resolve(new URL('../..', import.meta.url).pathname);
const out = resolve(arg('out', '/pantheon/scratch/kids-learning-app/listen-cue/capture'));
const port = Number(arg('port', '4409'));
const dist = resolve(arg('dist', join(root, 'dist')));
const options = arg('options', 'off,a,b,c').split(',');
const games = arg('games', 'find-letter,hungry-fish,shape-sort,memory').split(',');
const todo = new Set(arg('do', 'stills,strips,clips,fps').split(','));
const sizes = arg('sizes', '1180x820,1024x768').split(',').map((s) => s.split('x').map(Number));
const webgl = arg('webgl', 'gpu');
const SOFTWARE_ARGS = ['--use-angle=swiftshader', '--ignore-gpu-blocklist'];

if (!existsSync(join(dist, 'index.html'))) throw new Error(`No build at ${dist}: run \`npm run build\` first.`);
mkdirSync(out, { recursive: true });
const slow = await slowFactor(0);
const server = await serveDist(dist, port);
const baseUrl = `http://${KID_HOST}:${port}/`;
const { chromium } = await import('@playwright/test');
const report = existsSync(join(out, 'capture.json')) ? JSON.parse(readFileSync(join(out, 'capture.json'), 'utf8')) : {};
report.made = new Date().toISOString();
report.stills ??= [];
report.strips ??= [];
report.clips ??= [];
report.fps ??= [];
report.waits ??= [];
const save = () => writeFileSync(join(out, 'capture.json'), JSON.stringify(report, null, 1));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/** What the page gets before the game starts: the sweeps' hooks, the option, and a camera on the game's own picture. */
function pageSetup({ option, card }) {
  window.__klaTapSweep = true;
  if (option !== 'off') window.__klaTestCue = option;
  if (!card) window.__klaTestTutorials = 'off';
  const BAR = /^(activity-|game-|mode-|listen-|tutorial-|all-done|cue-)/;
  const game = () => window.__klaGame;
  const scene = () => game().scene.getScene('activity');
  const svc = () => game().registry.get('services');
  const data = () => document.getElementById('game').dataset;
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
      const outList = [];
      const walk = (list, depth) => {
        for (const o of list) {
          if (o.visible === false) continue;
          const d = depth ?? o.depth ?? 0;
          if (d >= 88) continue;
          if (Array.isArray(o.list)) walk(o.list, d);
          if (!o.input?.enabled || BAR.test(o.name ?? '')) continue;
          const m = o.getWorldTransformMatrix?.();
          const x = m ? m.tx : o.x;
          const y = m ? m.ty : o.y;
          if (y < 232 || y > 790 || x < 50 || x > 1130) continue;
          const w = o.input.hitArea?.width ?? o.width ?? 0;
          if (w > 900) continue;
          outList.push({ name: o.name ?? '', x: Math.round(x), y: Math.round(y) });
        }
      };
      walk(scene().children.list, null);
      return outList;
    },
    target() {
      const [x, y] = (data().target ?? '').split(',').map(Number);
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    },
    /** Resolve `after` ms after the mark `key` has the value `want` (checked every frame), or null when `ms` runs out. */
    when(key, want, after, ms) {
      return new Promise((done) => {
        const end = performance.now() + ms;
        let seen = null;
        const tick = () => {
          const now = performance.now();
          const v = data()[key] ?? '';
          if (seen === null && (want instanceof RegExp ? want.test(v) : v === want)) seen = now;
          if (seen !== null && now - seen >= after) return done({ value: v, waited: Math.round(now - (end - ms)) });
          if (now > end) return done(null);
          requestAnimationFrame(tick);
        };
        tick();
      });
    },
    /** True once taps wait for a round's question (not a cheer, a card's word or a hint), or false when `ms` runs out. */
    whenAsked(ms) {
      return new Promise((done) => {
        const end = performance.now() + ms;
        const tick = () => {
          const d = data();
          if (d.listen === 'hold' && d.holdKind === 'ask') return done(true);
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
      return { listen: d.listen, cue: d.cue, things: Number(d.cueThings ?? 0), kind: d.holdKind, holdMs: Number(d.holdMs ?? 0), end: d.holdEnd, hint: d.hint, heldTaps: Number(d.heldTaps ?? 0), speaker: d.speaker, tutorial: d.tutorial, renderer: d.renderer, activity: d.activity };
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

async function visit(browser, { option, size, card = false, video = null }) {
  const view = { viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1, hasTouch: true };
  const context = await browser.newContext({ ...view, isMobile: false, serviceWorkers: 'block', ...(video ? { recordVideo: { dir: video, size: { width: size[0], height: size[1] } } } : {}) });
  await context.addInitScript(pageSetup, { option, card });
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
  /** Freeze the game, take the picture, let it go on. */
  const still = async (name, meta) => {
    await page.evaluate(() => window.__cue.freeze());
    const dir = join(out, 'stills', `${size[0]}x${size[1]}`, option);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${name}.png`);
    await page.screenshot({ path: file });
    const m = await marks();
    await page.evaluate(() => window.__cue.thaw());
    report.stills = report.stills.filter((s) => s.file !== file.slice(out.length + 1));
    report.stills.push({ file: file.slice(out.length + 1), option, size: `${size[0]}x${size[1]}`, ...meta, cue: m.cue, things: m.things, listen: m.listen });
    save();
  };
  return { context, page, h, when, open, marks, still, errors, close: () => context.close() };
}

/** A wrong try: an answer that is not the one the game marks. A game where things are picked up first gets the thing, then a wrong place. */
async function tapWrong(v) {
  const before = await v.marks();
  const pick = async () => {
    const [answers, target] = await v.page.evaluate(() => [window.__cue.answers(), window.__cue.target()]);
    if (!target) return null;
    return { target, wrong: answers.find((a) => Math.hypot(a.x - target.x, a.y - target.y) > 70) ?? null };
  };
  let p = await pick();
  if (!p?.wrong) return false;
  await v.h.tapDesign(p.wrong.x, p.wrong.y);
  if (await v.when('holdKind', 'wrong', 0, 1500)) if ((await v.marks()).listen === 'hold') return true;
  // Nothing was judged: pick the marked thing up, then put it in a wrong place.
  await v.h.tapDesign(p.target.x, p.target.y);
  await sleep(500 * slow);
  p = await pick();
  if (!p?.wrong) return false;
  await v.h.tapDesign(p.wrong.x, p.wrong.y);
  await v.when('listen', 'hold', 0, 1500);
  const after = await v.marks();
  return after.listen === 'hold' && after.kind === 'wrong' && after.hint !== before.hint ? true : after.listen === 'hold' && after.kind === 'wrong';
}

/**
 * A right answer (twice for a game where a thing is picked up, then placed), then the wait for the next
 * round's question: the game may first say the answer and a cheer (up to 9 seconds).
 */
async function tapRight(v) {
  const asked = () => v.page.evaluate((ms) => window.__cue.whenAsked(ms), 9000 * slow);
  let target = await v.page.evaluate(() => window.__cue.target());
  if (!target) return false;
  await v.h.tapDesign(target.x, target.y);
  await sleep(700 * slow);
  const next = await v.page.evaluate(() => window.__cue.target());
  const m = await v.marks();
  // The mark moved and nothing is being said: a thing was picked up, and now it is put in its place.
  if (next && m.listen === 'open' && Math.hypot(next.x - target.x, next.y - target.y) > 40) {
    target = next;
    await v.h.tapDesign(target.x, target.y);
  }
  return asked();
}

const untilOpen = (v, after = 0) => v.when('listen', 'open', after, 40_000);

/** The situations of one game, for the stills. `mid`: how long into a wait the middle picture is taken. */
async function stillsOf(v, kind, wide) {
  const note = (situation, extra = {}) => ({ game: kind, situation, ...extra });
  // A first hearing, to the moment taps open.
  await v.open(kind, { first: true, sound: true });
  await v.when('listen', 'hold', 1800);
  await v.still(`${kind}-first-hold`, note('first hearing', { moment: 'hold' }));
  if (wide) {
    // A tap that has to wait, on an answer.
    const a = (await v.page.evaluate(() => window.__cue.answers()))[0];
    if (a) {
      await v.h.tapDesign(a.x, a.y);
      await sleep(130);
      await v.still(`${kind}-first-tap`, note('a tap that waits', { moment: 'hold' }));
    }
  }
  await untilOpen(v, 120);
  await v.still(`${kind}-first-open`, note('first hearing', { moment: 'open' }));
  const first = await v.marks();
  report.waits.push({ option: v.option, game: kind, situation: 'first hearing', ms: first.holdMs, end: first.end });
  await v.when('cue', /^(none|)$/, 0, 3000);
  await sleep(700);
  if (wide) await v.still(`${kind}-first-after`, note('first hearing', { moment: 'after' }));
  // A wrong try.
  if (await tapWrong(v)) {
    await sleep(750);
    await v.still(`${kind}-wrong-hold`, note('wrong try', { moment: 'hold' }));
    await untilOpen(v, 120);
    await v.still(`${kind}-wrong-open`, note('wrong try', { moment: 'open' }));
    const m = await v.marks();
    report.waits.push({ option: v.option, game: kind, situation: 'wrong try', ms: m.holdMs, end: m.end });
    await sleep(900);
  } else log(`  ${kind}: no wrong try to be had by a tap`);
  if (!wide) return;
  // The next round's question.
  if (await tapRight(v)) {
    await sleep(450);
    await v.still(`${kind}-ask-hold`, note('a round\'s question', { moment: 'hold' }));
    await untilOpen(v, 120);
    await v.still(`${kind}-ask-open`, note('a round\'s question', { moment: 'open' }));
    const m = await v.marks();
    report.waits.push({ option: v.option, game: kind, situation: 'question', ms: m.holdMs, end: m.end });
  } else log(`  ${kind}: no next question after a right answer`);
  // The sound off: nothing is said, taps wait one second.
  await v.open(kind, { first: false, sound: false });
  await v.when('listen', 'hold', 450, 5000);
  await v.still(`${kind}-soundoff-hold`, note('sound off', { moment: 'hold' }));
  await untilOpen(v, 120);
  await v.still(`${kind}-soundoff-open`, note('sound off', { moment: 'open' }));
  // Calm: a first hearing again, nothing moves.
  await v.open(kind, { first: true, sound: true, calm: true });
  await v.when('listen', 'hold', 1800);
  await v.still(`${kind}-calm-hold`, note('Calm', { moment: 'hold' }));
  await untilOpen(v, 150);
  await v.still(`${kind}-calm-open`, note('Calm', { moment: 'open' }));
  await sleep(600);
  await v.page.evaluate(() => {
    const s = window.__klaGame.registry.get('services');
    s.progress.updateChild(s.progress.child.id, { calm: false });
  });
}

/** The strip of one wait: every 100 ms from `lead` ms before it ends to `tail` ms after. */
async function strip(v, name, meta, run) {
  await v.page.evaluate(() => window.__cue.cam.start(100));
  await run();
  const frames = await v.page.evaluate(() => window.__cue.cam.stop());
  const dir = join(out, 'strips', v.option, name);
  mkdirSync(dir, { recursive: true });
  const index = frames.map((f, i) => {
    const file = `f${String(i).padStart(3, '0')}.jpg`;
    writeFileSync(join(dir, file), Buffer.from(f.jpg.split(',')[1], 'base64'));
    return { file, t: f.t, listen: f.listen, cue: f.cue, things: f.things };
  });
  writeFileSync(join(dir, 'frames.json'), JSON.stringify(index));
  report.strips = report.strips.filter((s) => !(s.option === v.option && s.name === name));
  report.strips.push({ option: v.option, name, dir: `strips/${v.option}/${name}`, frames: index.length, ...meta });
  save();
}

const browserFor = (args) => chromium.launch({ headless: true, args: [...args, '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...kidHostArgs(port)] });

try {
  if (todo.has('stills') || todo.has('strips')) {
    const browser = await browserFor(CANVAS_ARGS);
    for (const option of options) {
      if (todo.has('stills'))
        for (const [si, size] of sizes.entries()) {
          const v = { ...(await visit(browser, { option, size })), option };
          for (const kind of games) {
            log(`stills ${option} ${size.join('x')} ${kind}`);
            try {
              await stillsOf(v, kind, si === 0);
            } catch (e) {
              log(`  failed: ${e.message}`);
              await v.page.evaluate(() => window.__cue.thaw()).catch(() => undefined);
            }
          }
          if (v.errors.length) log(`  page errors: ${v.errors.join(' | ')}`);
          report.errors = [...(report.errors ?? []), ...v.errors.map((e) => `${option}: ${e}`)];
          await v.close();
          if (si === 0) {
            // The first hearing under the "how to play" card.
            const c = { ...(await visit(browser, { option, size, card: true })), option };
            log(`stills ${option} card`);
            try {
              await c.open(games[0], { first: true, sound: true });
              await c.when('listen', 'hold', 1800);
              await c.still(`${games[0]}-card-hold`, { game: games[0], situation: 'under the how-to card', moment: 'hold' });
              await untilOpen(c, 120);
              await c.still(`${games[0]}-card-open`, { game: games[0], situation: 'under the how-to card', moment: 'open' });
              if (await c.when('tutorial', 'none', 150, 25_000)) await c.still(`${games[0]}-card-closed`, { game: games[0], situation: 'under the how-to card', moment: 'after' });
            } catch (e) {
              log(`  failed: ${e.message}`);
            }
            await c.close();
          }
        }
      if (todo.has('strips')) {
        const v = { ...(await visit(browser, { option, size: sizes[0] })), option };
        const kind = games[0];
        log(`strips ${option} ${kind}`);
        await v.open(kind, { first: true, sound: true });
        await strip(v, 'first', { game: kind, situation: 'first hearing to open' }, async () => {
          await untilOpen(v, 1200);
        });
        await sleep(400);
        await strip(v, 'wrong', { game: kind, situation: 'wrong try to open' }, async () => {
          await sleep(300);
          await tapWrong(v);
          await untilOpen(v, 1200);
        });
        await strip(v, 'ask', { game: kind, situation: 'a right answer, the next question, open' }, async () => {
          if (await tapRight(v)) await sleep(200);
          await untilOpen(v, 1200);
        });
        await v.close();
      }
    }
    await browser.close();
  }

  if (todo.has('clips')) {
    const browser = await browserFor(CANVAS_ARGS);
    for (const option of options) {
      const kind = games[0];
      log(`clip ${option} ${kind}`);
      const tmp = join(out, 'clips', `.tmp-${option}`);
      mkdirSync(tmp, { recursive: true });
      const v = { ...(await visit(browser, { option, size: sizes[0], video: tmp })), option };
      const from = Date.now();
      const at = {};
      await v.open(kind, { first: true, sound: true });
      at.opened = Date.now() - from;
      await untilOpen(v, 1500);
      at.firstOpen = Date.now() - from - 1500;
      await tapWrong(v);
      at.wrongTap = Date.now() - from;
      await untilOpen(v, 1500);
      at.wrongOpen = Date.now() - from - 1500;
      if (await tapRight(v)) await sleep(200);
      await untilOpen(v, 1500);
      const video = v.page.video();
      await v.close();
      const file = join(out, 'clips', `${option}-${kind}.webm`);
      renameSync(await video.path(), file);
      report.clips = report.clips.filter((c) => c.option !== option);
      report.clips.push({ option, game: kind, file: `clips/${option}-${kind}.webm`, at });
      save();
    }
    await browser.close();
  }

  if (todo.has('fps')) {
    report.fps = [];
    const runs = [['canvas', CANVAS_ARGS]];
    if (webgl !== 'none') runs.push(['webgl', webgl === 'software' ? SOFTWARE_ARGS : GPU_ARGS]);
    for (const [name, args] of runs) {
      const browser = await browserFor(args);
      const pages = {};
      for (const option of options) pages[option] = { ...(await visit(browser, { option, size: sizes[0] })), option };
      for (const kind of [games[0], games[games.length - 1]]) {
        for (let round = 0; round < 3; round++)
          for (const option of options) {
            const v = pages[option];
            await v.page.bringToFront();
            await v.open(kind, { first: true, sound: true, level: kind === 'memory' ? 2 : 0 });
            await v.when('listen', 'hold', 900);
            const m = await v.page.evaluate(() => window.__cue.meter(2500));
            if (!m.frames) throw new Error(`The meter counted no frames in ${kind} with cue ${option}: the numbers would mean nothing.`);
            const renderer = (await v.marks()).renderer;
            log(`fps ${name} ${kind} ${option} #${round + 1}: ${m.fps} fps, ${m.workMs} ms work (p95 ${m.p95Ms}), ${m.things} things, still waiting: ${m.listen === 'hold'}`);
            report.fps.push({ run: name, renderer, game: kind, option, round, ...m });
            save();
            await untilOpen(v, 300);
          }
      }
      await browser.close();
    }
  }
} finally {
  save();
  server.close();
}
log(`done: ${out}/capture.json`);
