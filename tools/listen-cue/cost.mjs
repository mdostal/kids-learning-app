#!/usr/bin/env node
/*
 * What the listening cue costs a frame, measured while the wait is held (backlog t-117, ruling L23;
 * src/scenes/activities/listenCue.ts, docs/dev.md "The listening cue").
 *
 * The cue's cost is what it adds to a frame while its curtains hang: that is where a child sits for
 * seconds at a time. A round opens the game afresh, waits until the curtains hang (2.2 s into its
 * first hearing), keeps the wait from ending, and takes two measures of the same moment:
 *
 *   by itself   the cue's own code in each frame, timed for 6 s, and (on Canvas) the painting of its
 *               pieces by Phaser's own drawing, timed apart with the game frozen. The round's number
 *               is the two together. The limit is held against this one.
 *   on and off  the whole frame with the cue, less the whole frame without it, the cue switched away
 *               and back every eight frames of those 6 s (lib.mjs `compare`). On Canvas a frame's
 *               painting is counted in it. A whole frame is 15 to 40 ms of a machine that is busy
 *               with other things, so one round can be off by a millisecond or two either way: it is
 *               printed to show that nothing big is missed by the first measure.
 *
 * Why the painting is timed at all: on Canvas the browser notes the drawing down during the game's
 * step and paints it afterwards, where a clock round the step does not see it, or inside the step
 * when a frame has a lot to draw. A clock round the step alone gave 0.1 ms for a game of flowers and
 * 14 ms for a tracing game, for the same work. On WebGL the graphics card paints, unseen.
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
const MEASURE_MS = 6000;
/** Memory is measured with a bigger board than the first level's. */
const LEVEL = { memory: 2 };

if (!existsSync(join(dist, 'index.html'))) throw new Error(`No build at ${dist}: run \`npm run build\` first.`);
mkdirSync(out, { recursive: true });
const slow = await slowFactor(0);
const server = await serveDist(dist, port);
const baseUrl = `http://${KID_HOST}:${port}/`;
const { chromium } = await import('@playwright/test');
const r3 = (v) => Math.round(v * 1000) / 1000;
const report = { made: new Date().toISOString(), slow, limit: LIMIT, measureMs: MEASURE_MS, runs: [] };
const save = () => writeFileSync(join(out, 'cost.json'), JSON.stringify(report, null, 1));

/** One round: the game opened afresh, and the cue compared with no cue in the middle of its first hearing. */
async function round(v, kind, n) {
  await v.open(kind, { first: true, sound: true, level: LEVEL[kind] ?? 0 });
  if (!(await v.when('listen', 'hold', 2200, 15_000))) return { round: n, missed: 'the wait was over before the curtains hung' };
  await v.page.evaluate(() => window.__cue.holdOpen(true));
  const before = await v.marks();
  try {
    const m = await v.page.evaluate((ms) => window.__cue.compare(ms), MEASURE_MS);
    if (!m?.frames) return { round: n, missed: 'no frame was counted' };
    if (m.listen !== 'hold') return { round: n, missed: 'the wait ended inside the measure' };
    const paint = await v.page.evaluate(() => window.__cue.paint());
    return { round: n, form: before.cue, pieces: before.things, ...m, paintMs: paint?.ms ?? null, paintKinds: paint?.kinds ?? null, costMs: r3(m.codeMs + (paint?.ms ?? 0)), switchedMs: r3(m.onMs - m.offMs) };
  } finally {
    await v.page.evaluate(() => window.__cue.holdOpen(false));
  }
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
log(`cost ${name} ${kind} #${n}: ${r.costMs.toFixed(3)} ms a frame (code ${r.codeMs}${r.paintMs === null ? '' : `, painting ${r.paintMs}`}); on and off ${r.switchedMs.toFixed(2)} (with ${r.onMs} / without ${r.offMs}); ${r.pieces} pieces, ${r.fps} fps`);
        n++;
        await sleep(300);
      }
      const costs = got.map((r) => r.costMs);
      const mean = costs.length ? r3(costs.reduce((a, b) => a + b, 0) / costs.length) : null;
      const worst = costs.length ? Math.max(...costs) : null;
      const renderer = (await v.marks()).renderer;
      const kept = name !== 'canvas' ? null : costs.length >= rounds && mean <= LIMIT.mean && worst <= LIMIT.round;
      if (kept === false) failed++;
      report.runs.push({ run: name, renderer, game: kind, rounds: got, meanMs: mean, worstMs: worst, meanSwitchedMs: got.length ? r3(got.reduce((a, r) => a + r.switchedMs, 0) / got.length) : null, kept });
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

console.log(`\nWhat the cue costs a frame while its curtains hang (ms; the limit on Canvas is a mean of ${LIMIT.mean} with no round over ${LIMIT.round}; on WebGL its code only):`);
for (const r of report.runs) {
  console.log(`  ${r.run.padEnd(7)} ${r.game.padEnd(14)} ${r.rounds.map((x) => x.costMs.toFixed(2).padStart(6)).join(' ')}   mean ${String(r.meanMs).padStart(6)}${r.kept === null ? '' : r.kept ? '  ok' : '  OVER'}`);
  console.log(`  ${''.padEnd(7)} ${'  on and off'.padEnd(14)} ${r.rounds.map((x) => x.switchedMs.toFixed(2).padStart(6)).join(' ')}   mean ${String(r.meanSwitchedMs).padStart(6)}`);
}
console.log(`Report: ${join(out, 'cost.json')}`);
if (failed) process.exit(1);
