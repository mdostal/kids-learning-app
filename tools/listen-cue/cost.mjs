#!/usr/bin/env node
/*
 * What the listening cue costs a frame, measured while the wait is held (backlog t-117, ruling L23;
 * src/scenes/activities/listenCue.ts, docs/dev.md "The listening cue").
 *
 * The cue's cost is what it adds to a frame while its curtains hang: that is where a child sits for
 * seconds at a time. So the measure is taken in the middle of a first hearing, with the curtains
 * down, and the two things compared are the same moment of the same wait:
 *
 *   on   the cue as a child has it;
 *   off  the cue taken away: nothing of it is drawn (its pieces are off the display list) and none
 *        of its code runs in a frame. The game, its wait and its voice go on as they were.
 *
 * A round opens the game afresh, waits until the curtains hang (2.2 s into the wait), keeps the wait
 * from ending for the length of the measure, and times four stretches of 1.5 s, on and off in turn
 * (the order swaps from round to round, so nothing that drifts with time is counted as the cue).
 * The round's number is the mean of the game's own work per frame (its whole step: every update and
 * the drawing) with the cue, less the mean without it. On WebGL that is the work of handing the
 * frame to the graphics card, not the card's own.
 *
 * The limit, on Canvas: 0.6 ms a frame as the mean of a game's rounds, and no round over 0.9. The
 * tool prints every round and exits 1 when a game does not keep to it.
 *
 * It needs `npm run build` first. No window opens. Nothing is written outside --out. The machine
 * should be as quiet as it can be made: a busy one adds noise to every round, in both directions.
 *
 *   node tools/listen-cue/cost.mjs --out <dir> [--port 4409] [--dist dist] [--rounds 6]
 *        [--games find-letter,memory,number-line,trace-shapes,jigsaw] [--webgl gpu|software|none]
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CANVAS_ARGS, GPU_ARGS, KID_HOST, kidHostArgs, serveDist, sleep, slowFactor } from '../taps/harness.mjs';
import { arg, log, visit } from './lib.mjs';

const root = resolve(new URL('../..', import.meta.url).pathname);
const out = resolve(arg('out', '/pantheon/scratch/kids-learning-app/listen-cue/cost'));
const port = Number(arg('port', '4409'));
const dist = resolve(arg('dist', join(root, 'dist')));
const rounds = Math.max(5, Number(arg('rounds', '6')));
const games = arg('games', 'find-letter,memory,number-line,trace-shapes,jigsaw').split(',');
const webgl = arg('webgl', 'gpu');
const SOFTWARE_ARGS = ['--use-angle=swiftshader', '--ignore-gpu-blocklist'];
const LIMIT = { mean: 0.6, round: 0.9 };
const STRETCH_MS = 1500;
/** Memory is measured with a bigger board than the first level's. */
const LEVEL = { memory: 2 };

if (!existsSync(join(dist, 'index.html'))) throw new Error(`No build at ${dist}: run \`npm run build\` first.`);
mkdirSync(out, { recursive: true });
const slow = await slowFactor(0);
const server = await serveDist(dist, port);
const baseUrl = `http://${KID_HOST}:${port}/`;
const { chromium } = await import('@playwright/test');
const r3 = (v) => Math.round(v * 1000) / 1000;
const report = { made: new Date().toISOString(), slow, limit: LIMIT, stretchMs: STRETCH_MS, runs: [] };
const save = () => writeFileSync(join(out, 'cost.json'), JSON.stringify(report, null, 1));

/** One round: the game opened afresh, and four stretches timed in the middle of its first hearing. */
async function round(v, kind, n) {
  await v.open(kind, { first: true, sound: true, level: LEVEL[kind] ?? 0 });
  if (!(await v.when('listen', 'hold', 2200, 15_000))) return { round: n, missed: 'the wait was over before the curtains hung' };
  await v.page.evaluate(() => window.__cue.holdOpen(true));
  const before = await v.marks();
  const stretches = [];
  try {
    for (const on of n % 2 ? [true, false, true, false] : [false, true, false, true]) {
      if (!(await v.page.evaluate((o) => window.__cue.cueSwitch(o), on))) return { round: n, missed: 'the game has no cue' };
      const m = await v.page.evaluate((ms) => window.__cue.work(ms), STRETCH_MS);
      if (!m.frames) return { round: n, missed: 'no frame was counted' };
      if (m.listen !== 'hold') return { round: n, missed: 'the wait ended inside the measure' };
      stretches.push({ on, ...m });
    }
  } finally {
    await v.page.evaluate(() => {
      window.__cue.cueSwitch(true);
      window.__cue.holdOpen(false);
    });
  }
  const mean = (on, key) => {
    const s = stretches.filter((x) => x.on === on);
    return s.reduce((t, x) => t + x[key] * x.frames, 0) / s.reduce((t, x) => t + x.frames, 0);
  };
  return { round: n, form: before.cue, pieces: before.things, onMs: r3(mean(true, 'meanMs')), offMs: r3(mean(false, 'meanMs')), costMs: r3(mean(true, 'meanMs') - mean(false, 'meanMs')), costMidMs: r3(mean(true, 'midMs') - mean(false, 'midMs')), fps: Math.round(stretches.reduce((t, x) => t + x.fps, 0) / stretches.length), stretches };
}

let failed = 0;
try {
  const runs = [['canvas', CANVAS_ARGS]];
  if (webgl !== 'none') runs.push(['webgl', webgl === 'software' ? SOFTWARE_ARGS : GPU_ARGS]);
  for (const [name, args] of runs) {
    const browser = await chromium.launch({ headless: true, args: [...args, '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...kidHostArgs(port)] });
    const v = await visit(browser, { baseUrl, slow });
    for (const kind of games) {
      const got = [];
      // A round the game spoils (the wait ended first) is run again, twice at most.
      for (let n = 1, tries = 0; n <= rounds && tries < rounds + 2; tries++) {
        const r = await round(v, kind, n);
        if (r.missed) {
          log(`cost ${name} ${kind} #${n}: not measured (${r.missed})`);
          continue;
        }
        got.push(r);
        log(`cost ${name} ${kind} #${n}: ${r.costMs.toFixed(3)} ms a frame (with ${r.onMs} / without ${r.offMs}; middle values ${r.costMidMs.toFixed(3)}; ${r.pieces} pieces, ${r.fps} fps)`);
        n++;
        await sleep(300);
      }
      const costs = got.map((r) => r.costMs);
      const mean = costs.length ? r3(costs.reduce((a, b) => a + b, 0) / costs.length) : null;
      const worst = costs.length ? Math.max(...costs) : null;
      const renderer = (await v.marks()).renderer;
      const kept = name !== 'canvas' ? null : costs.length >= rounds && mean <= LIMIT.mean && worst <= LIMIT.round;
      if (kept === false) failed++;
      report.runs.push({ run: name, renderer, game: kind, rounds: got, meanMs: mean, worstMs: worst, meanMidMs: got.length ? r3(got.reduce((a, r) => a + r.costMidMs, 0) / got.length) : null, kept });
      save();
      log(`cost ${name} ${kind}: mean ${mean} ms, worst round ${worst} ms${kept === null ? '' : kept ? ' (keeps to the limit)' : ' (DOES NOT keep to the limit)'}`);
    }
    await v.close();
    await browser.close();
  }
} finally {
  save();
  server.close();
}

console.log(`\nWhat the cue adds to a frame while its curtains hang (ms; the limit on Canvas is a mean of ${LIMIT.mean} with no round over ${LIMIT.round}):`);
for (const r of report.runs) console.log(`  ${r.run.padEnd(7)} ${r.game.padEnd(14)} ${r.rounds.map((x) => x.costMs.toFixed(2).padStart(6)).join(' ')}   mean ${String(r.meanMs).padStart(6)}${r.kept === null ? '' : r.kept ? '  ok' : '  OVER'}`);
console.log(`Report: ${join(out, 'cost.json')}`);
if (failed) process.exit(1);
