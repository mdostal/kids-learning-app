#!/usr/bin/env node
/*
 * The listening cue, captured (backlog t-117; src/core/listenCue.ts, docs/dev.md "The listening cue").
 *
 * Plays the built game and keeps what a person needs to judge the cue, and what it costs:
 *
 *   clips   short videos of the cue in the situations a child meets: a first hearing in several
 *           games, a round's question, a wrong try, the sound off, Calm, a drawing game, a tracing
 *           game, a later sitting, and the first-time "how to play" card. Each is cut from the
 *           recording to the few seconds that matter (needs `ffmpeg` on the machine; without it the
 *           whole recording is kept).
 *   posters the still each clip shows before it is played (from the clip, a third of the way in,
 *           where the curtains hang), made with every clip; `--do posters` makes them again for
 *           clips already in --out, without opening the game.
 *   stills  the sound off, as a still of the one-second wait, in three games (one of them a
 *           question that is only a sound, with the speaker picture at the guide's shoulder).
 *   fps     frames per second and the game's own work per frame (ms) while the guide speaks, with
 *           the cue and without it, and again after taps open, three times each in turn, on Canvas
 *           and on WebGL. "Without" is the same build with the waiting switched off for the page
 *           (window.__klaTestListen = 'off', as the browser tests do): the game says the same lines
 *           and draws the same things, and no cue is ever drawn.
 *
 * It needs `npm run build` first. No window opens. Nothing is written outside --out.
 *
 *   node tools/listen-cue/capture.mjs --out <dir> [--port 4409] [--dist dist] [--do clips,stills,fps|posters]
 *        [--clips first-letters,wrong,...] [--fps-games find-letter,memory] [--webgl gpu|software|none]
 *
 * `--out` gets clips/ and capture.json (what was made and the frame rates); tools/listen-cue/page.mjs
 * makes the review page from it.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CANVAS_ARGS, GPU_ARGS, KID_HOST, kidHostArgs, serveDist, sleep, slowFactor } from '../taps/harness.mjs';
import { arg, log, tapRight, tapWrong, untilOpen, visit } from './lib.mjs';

const root = resolve(new URL('../..', import.meta.url).pathname);
const out = resolve(arg('out', '/pantheon/scratch/kids-learning-app/listen-cue/capture'));
const port = Number(arg('port', '4409'));
const dist = resolve(arg('dist', join(root, 'dist')));
const todo = new Set(arg('do', 'clips,stills,fps').split(','));
const wantClips = arg('clips', '');
const fpsGames = arg('fps-games', 'find-letter,memory').split(',');
const webgl = arg('webgl', 'gpu');
const SOFTWARE_ARGS = ['--use-angle=swiftshader', '--ignore-gpu-blocklist'];

if (!existsSync(join(dist, 'index.html'))) throw new Error(`No build at ${dist}: run \`npm run build\` first.`);
mkdirSync(join(out, 'clips'), { recursive: true });
const slow = await slowFactor(0);
// `--do posters` only reads clips already made: no game, no port.
const plays = ['clips', 'stills', 'fps'].some((k) => todo.has(k));
const server = plays ? await serveDist(dist, port) : null;
const baseUrl = `http://${KID_HOST}:${port}/`;
const { chromium } = await import('@playwright/test');
const report = existsSync(join(out, 'capture.json')) ? JSON.parse(readFileSync(join(out, 'capture.json'), 'utf8')) : {};
report.made = new Date().toISOString();
report.clips ??= [];
report.fps ??= [];
const save = () => writeFileSync(join(out, 'capture.json'), JSON.stringify(report, null, 1));
const browserFor = (args) => chromium.launch({ headless: true, args: [...args, '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...kidHostArgs(port)] });

/** A finger on the first answer the cue has a curtain on (a tap that has to wait). */
async function tapAnAnswer(v) {
  const a = (await v.page.evaluate(() => window.__cue.answers()))[0];
  if (a) await v.h.tapDesign(a.x, a.y);
  return !!a;
}

/**
 * The clips. `run` plays the part to keep; what comes before it (opening the game, getting to a
 * round) is `before`. `lead` and `tail`: how much to keep round the part (ms).
 */
const CLIPS = [
  {
    id: 'first-letters',
    game: 'find-letter',
    title: 'The first time: Find the letter',
    look: 'A curtain comes down on each flower while the guide explains, the sign with the letter is never covered, and when she has finished the curtains go up and each flower pops.',
    run: async (v) => {
      await v.open('find-letter', { first: true, sound: true });
      await untilOpen(v, 1600);
    },
  },
  {
    id: 'tap-waits',
    game: 'hungry-fish',
    title: 'A finger that cannot wait: Bigger number',
    look: 'A tap on a curtain does not move it: the guide answers with a ring of sound, so the eye goes to her.',
    run: async (v) => {
      await v.open('hungry-fish', { first: true, sound: true });
      await v.when('listen', 'hold', 1500);
      for (let i = 0; i < 3; i++) {
        await tapAnAnswer(v);
        await sleep(650);
      }
      await untilOpen(v, 1400);
    },
  },
  {
    id: 'wrong',
    game: 'find-letter',
    title: 'After a wrong try: Find the letter',
    look: 'After the wrong flower shakes its head the cloth fades in where it hangs and fades away after the hint: nothing drops on the flower she tapped, and nothing sounds.',
    before: async (v) => {
      await v.open('find-letter', { first: true, sound: true });
      await untilOpen(v, 900);
    },
    run: async (v) => {
      await sleep(400);
      await tapWrong(v);
      await untilOpen(v, 1400);
    },
  },
  {
    id: 'question',
    game: 'hungry-fish',
    title: 'A round\'s question: Bigger number',
    look: 'Every round\'s question gets the same curtains, quicker and with a shorter sound, so it is not a show every time.',
    before: async (v) => {
      await v.open('hungry-fish', { first: true, sound: true });
      await untilOpen(v, 900);
    },
    run: async (v) => {
      await sleep(300);
      await tapRight(v);
      await untilOpen(v, 1400);
    },
  },
  {
    id: 'drag',
    game: 'shape-sort',
    title: 'A game of dragging: Sort the shapes',
    look: 'The blocks and the holes they go in all wait, so each has a curtain.',
    run: async (v) => {
      await v.open('shape-sort', { first: true, sound: true });
      await untilOpen(v, 1600);
    },
  },
  {
    id: 'memory',
    game: 'memory',
    title: 'Many answers: Memory match',
    look: 'Six cards, six curtains; later, when a card says its own word, only the guide shows she is speaking.',
    run: async (v) => {
      await v.open('memory', { first: true, sound: true });
      await untilOpen(v, 1000);
      await tapAnAnswer(v);
      await sleep(2600);
    },
  },
  {
    id: 'sound-off',
    game: 'letter-sounds',
    title: 'The sound off: Letter sounds',
    look: 'With the sound off taps wait one second, shown by the same curtains; the speaker picture at the guide\'s shoulder and the bee (the question) have none.',
    run: async (v) => {
      await v.open('letter-sounds', { first: false, sound: false });
      await untilOpen(v, 1800);
    },
  },
  {
    id: 'calm',
    game: 'find-letter',
    title: 'Calm Mode: Find the letter',
    look: 'Nothing moves: the curtains fade in and out, the rings round the guide stand still, and a soft glow on each flower says "your turn".',
    run: async (v) => {
      await v.open('find-letter', { first: true, sound: true, calm: true });
      await untilOpen(v, 1800);
    },
    after: async (v) => {
      await v.page.evaluate(() => {
        const s = window.__klaGame.registry.get('services');
        s.progress.updateChild(s.progress.child.id, { calm: false });
      });
    },
  },
  {
    id: 'draw',
    game: 'free-draw',
    title: 'A drawing game: Free draw',
    look: 'The page to draw on gets one curtain over the whole of it; the colours and brushes each get their own.',
    run: async (v) => {
      await v.open('free-draw', { first: true, sound: true });
      await untilOpen(v, 1600);
    },
  },
  {
    id: 'trace',
    game: 'trace-shapes',
    title: 'A tracing game: Trace shapes',
    look: 'A line can start anywhere, so one curtain hangs over the whole play area and the shape to trace reads through the thin cloth.',
    run: async (v) => {
      await v.open('trace-shapes', { first: true, sound: true });
      await untilOpen(v, 1600);
    },
  },
  {
    id: 'jigsaw',
    game: 'jigsaw',
    title: 'A puzzle: Jigsaw',
    look: 'One curtain hangs over the board and the loose pieces together, and the small finished picture in the bar stays free.',
    run: async (v) => {
      await v.open('jigsaw', { first: true, sound: true });
      await untilOpen(v, 1600);
    },
  },
  {
    id: 'breathing',
    game: 'breathing',
    title: 'A calm game: Balloon breathing',
    look: 'The balloon is the thing to touch, so the curtain is on the balloon.',
    run: async (v) => {
      await v.open('breathing', { first: true, sound: true });
      await untilOpen(v, 1600);
    },
  },
  {
    id: 'later',
    game: 'find-letter',
    title: 'A later day: Find the letter',
    look: 'On a later day her first tap cuts the explanation short; the curtains stay down for the short question and go up when a tap will count.',
    run: async (v) => {
      await v.open('find-letter', { first: false, sound: true });
      await v.when('listen', 'hold', 1300);
      await tapAnAnswer(v);
      await untilOpen(v, 1600);
    },
  },
  {
    id: 'card',
    game: 'find-letter',
    card: true,
    title: 'With the "how to play" card: Find the letter',
    look: 'Nothing is drawn over the "how to play" card: its green "Let\'s play!" is pale while the guide speaks and wakes with a ring of light and "your turn".',
    run: async (v) => {
      await v.open('find-letter', { first: true, sound: true });
      await untilOpen(v, 900);
      if ((await v.marks()).tutorial !== 'none') await v.h.tapDesign(795, 712);
      await sleep(1400);
    },
  },
];

/** The still a clip shows before it is played: a third of the way in (2.5 s at most), where the curtains hang. */
function poster(clip) {
  const to = join(out, clip.file.replace(/\.webm$/, '.jpg'));
  const at = Math.min(2.5, clip.seconds * 0.35);
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', at.toFixed(2), '-i', join(out, clip.file), '-frames:v', '1', '-q:v', '5', to], { encoding: 'utf8' });
  if (r.status === 0) clip.poster = clip.file.replace(/\.webm$/, '.jpg');
  else log(`  no poster for ${clip.id} (${r.error?.message ?? r.stderr?.trim().split('\n').pop() ?? r.status})`);
}

/** Ruling L5: the sound off in three games. The last is a question that is only a sound. */
const SOUND_OFF = [
  { game: 'find-letter', note: 'Find the letter: the letter is on the sign, so nothing more is needed.' },
  { game: 'hungry-fish', note: 'Bigger number: the question is in the picture.' },
  { game: 'letter-sounds', note: 'Letter sounds: the question is only a sound, so the speaker picture is at the guide\'s shoulder, free to tap.' },
];

function cut(from, to, startMs, lengthMs) {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', (startMs / 1000).toFixed(2), '-t', (lengthMs / 1000).toFixed(2), '-i', from, '-an', '-vf', 'fps=24', '-c:v', 'libvpx-vp9', '-crf', '40', '-b:v', '0', '-deadline', 'good', '-cpu-used', '4', to], { encoding: 'utf8' });
  if (r.status === 0) return true;
  log(`  ffmpeg could not cut the clip (${r.error?.message ?? r.stderr?.trim().split('\n').pop() ?? r.status}): the whole recording is kept`);
  return false;
}

try {
  if (todo.has('clips')) {
    const browser = await browserFor(CANVAS_ARGS);
    const wanted = CLIPS.filter((c) => !wantClips || wantClips.split(',').includes(c.id));
    for (const clip of wanted) {
      log(`clip ${clip.id} (${clip.game})`);
      const tmp = join(out, 'clips', `.tmp-${clip.id}`);
      mkdirSync(tmp, { recursive: true });
      // The recording starts with the page.
      const t0 = Date.now();
      const v = await visit(browser, { baseUrl, slow, card: !!clip.card, video: tmp });
      try {
        await clip.before?.(v);
        const from = Date.now() - t0;
        await clip.run(v);
        const to = Date.now() - t0;
        await clip.after?.(v);
        const video = v.page.video();
        const errors = v.errors.slice();
        await v.close();
        const whole = await video.path();
        const file = join(out, 'clips', `${clip.id}.webm`);
        if (!cut(whole, file, Math.max(0, from - 500), to - from + 700)) renameSync(whole, file);
        report.clips = report.clips.filter((c) => c.id !== clip.id);
        const made = { id: clip.id, game: clip.game, title: clip.title, look: clip.look, file: `clips/${clip.id}.webm`, seconds: Math.round((to - from + 700) / 100) / 10, bytes: statSync(file).size, ...(errors.length ? { errors } : {}) };
        poster(made);
        report.clips.push(made);
        save();
      } catch (e) {
        log(`  failed: ${String(e?.message ?? e).split('\n')[0]}`);
        await v.close().catch(() => undefined);
      }
      rmSync(tmp, { recursive: true, force: true });
    }
    await browser.close();
  }

  if (todo.has('posters')) {
    for (const clip of report.clips) if (existsSync(join(out, clip.file))) poster(clip);
    save();
  }

  if (todo.has('stills')) {
    const browser = await browserFor(CANVAS_ARGS);
    const v = await visit(browser, { baseUrl, slow });
    report.stills = [];
    for (const { game, note } of SOUND_OFF) {
      log(`still: the sound off in ${game}`);
      await v.open(game, { first: false, sound: false });
      // The middle of the one-second wait.
      if (!(await v.when('listen', 'hold', 480, 8000))) log('  the wait was over before it could be pictured');
      const marks = await v.frozen(async () => {
        await v.picture(join(out, 'stills', `sound-off-${game}.jpg`));
        return v.marks();
      });
      report.stills.push({ id: `sound-off-${game}`, game, note, file: `stills/sound-off-${game}.jpg`, cue: marks.cue, listen: marks.listen, speaker: marks.speaker ?? '' });
      save();
      await untilOpen(v, 600);
    }
    await v.close();
    await browser.close();
  }

  if (todo.has('fps')) {
    report.fps = [];
    const runs = [['canvas', CANVAS_ARGS]];
    if (webgl !== 'none') runs.push(['webgl', webgl === 'software' ? SOFTWARE_ARGS : GPU_ARGS]);
    for (const [name, args] of runs) {
      const browser = await browserFor(args);
      // Two pages of the same build: the cue as a child has it, and the waiting switched off (no cue is ever drawn).
      const pages = { cue: await visit(browser, { baseUrl, slow }), none: await visit(browser, { baseUrl, slow }) };
      await pages.none.page.evaluate(() => {
        window.__klaTestListen = 'off';
      });
      for (const kind of fpsGames) {
        for (let round = 0; round < 3; round++)
          for (const which of ['none', 'cue']) {
            const v = pages[which];
            await v.page.bringToFront();
            await v.open(kind, { first: true, sound: true, level: kind === 'memory' ? 2 : 0 });
            await sleep(1100);
            for (const moment of ['speaking', 'after']) {
              if (moment === 'after') {
                // The same moment of the game on both pages: the opening has been said and the cue has left.
                if (which === 'cue') await untilOpen(v, 1500);
                else await sleep(9000 * slow);
              }
              const m = await v.page.evaluate(() => window.__cue.meter(2500));
              if (!m.frames) throw new Error(`The meter counted no frames in ${kind}: the numbers would mean nothing.`);
              const marks = await v.marks();
              if (moment === 'speaking' && which === 'cue' && m.listen !== 'hold') log(`  ${kind}: the wait ended inside the measure`);
              log(`fps ${name} ${kind} ${which} ${moment} #${round + 1}: ${m.fps} fps, ${m.workMs} ms work (p95 ${m.p95Ms}), ${m.things} cue pieces`);
              report.fps.push({ run: name, renderer: marks.renderer, game: kind, which, moment, round, ...m });
              save();
            }
          }
      }
      await browser.close();
    }
  }
} finally {
  save();
  server?.close();
}
log(`done: ${out}/capture.json`);
