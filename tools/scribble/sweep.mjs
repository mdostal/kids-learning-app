#!/usr/bin/env node
/*
 * The scribble sweep: does the drawing judge take a careful child's line, and refuse a scribble?
 * (docs/dev.md "The scribble sweep").
 *
 * Every model of every tracing and writing game (the grey triangle, each letter, each word, each
 * warm-up path), at each level's size, is drawn two ways and handed to the game's own judge
 * (src/core/activities/writing), with no browser:
 *
 *   the pass list   lines a careful child draws: the model with a slow wobble, a little small, a
 *                   little big, a little short, a little long. The judge must take all of them.
 *   the fail list   lines that are not the shape: a circle on the triangle, rounded corners, a
 *                   to-and-fro scribble, an oval on V, a closed O on C, a blind zigzag, three
 *                   scribbles where a letter is written, a 12 px mark in Play. It must take none.
 *
 * Both lists, with the reason for every entry, are tools/scribble/lists.ts. The run also reports the
 * roundest corner the first triangle is taken with, and the sharp turns of every model.
 *
 * It exits 0 only when the failures found are exactly the lines of tools/scribble/known-failures.json:
 * a new failure fails it, and so does a listed line that now passes (take the line off the list).
 * Output (default /pantheon/scratch/kids-learning-app/scribble-sweep/<date-time>/): report.json and
 * turns.md; a short table is printed.
 *
 * Run:   npm run scribble:sweep -- [--only <games>] [--seed <n>] [--workers <n>] [--out <dir>] [--write-known]
 * See `--help`.
 */
import { fork } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTs } from '../guess/load.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const HERE = join(ROOT, 'tools/scribble');
const args = process.argv.slice(2);
const flag = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const has = (name) => args.includes(name);

if (has('--help') || has('-h')) {
  console.log(`scribble sweep: a careful child's lines and a scribbler's, against every model the drawing judge knows; an exact list of known failures.

  --only <games>     comma list of game kinds (trace-shapes,print-upper-lines...): only these (the list is then compared for these only)
  --seed <n>         the run's seed (default 1; the known list is made with 1); the same seed gives the same lines
  --workers <n>      processes that share the work (default: a quarter of the cores, 2 to 8)
  --out <dir>        where report.json and turns.md go (default /pantheon/scratch/kids-learning-app/scribble-sweep/<stamp>)
  --write-known      write the failures found to tools/scribble/known-failures.json (for the games run)
`);
  process.exit(0);
}

/** The game's TypeScript and the sweep's, loaded as they are (tools/guess/load.mjs). */
async function loadAll() {
  const { load, close } = await loadTs(ROOT);
  const [run, lists, models, turns, guess] = await Promise.all([...['run.ts', 'lists.ts', 'models.ts', 'turns.ts'].map((f) => load(`/tools/scribble/${f}`)), load('/tools/guess/known.ts')]);
  return { run, lists, models, turns, guess, close };
}

// ---- a worker: runs both lists on each level of a game it is sent, until it is told there are no more ------------
if (has('--worker')) {
  const loaded = loadAll();
  process.on('message', async (job) => {
    const { run, close } = await loaded;
    if (job.done) {
      await close();
      process.exit(0);
    }
    process.send(run.runPart(job.game, job.level, job.seed));
  });
  // Nothing below is for a worker.
  await new Promise(() => {});
}

const started = Date.now();
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const OUT = resolve(flag('--out', `/pantheon/scratch/kids-learning-app/scribble-sweep/${stamp}`));
const SEED = Number(flag('--seed', 1));
const WORKERS = Math.max(1, Number(flag('--workers', Math.min(8, Math.max(2, Math.floor(availableParallelism() / 4))))));
const ONLY = flag('--only', '') ? flag('--only', '').split(',').map((s) => s.trim()).filter(Boolean) : null;

const { run, lists, models, turns, guess, close } = await loadAll();
const kinds = [...models.STROKE_GAMES];
const unknown = (ONLY ?? []).filter((k) => !kinds.includes(k));
if (unknown.length) {
  console.error(`No tracing or writing game is called: ${unknown.join(', ')}. The games are:\n${kinds.join(' ')}`);
  await close();
  process.exit(2);
}

// Each worker takes one level of one game at a time from the same pile, the levels with the most to judge first
// (long joined words take the judge longest). Every try has a seed of its own, so the lines do not depend on
// which worker ran what, and the parts are put back in the order of the games.
const SLOW_FIRST = ['write-words', 'greeting-card', 'letter-partners', 'my-name', 'cursive-upper', 'cursive-joins', 'cursive-lower-2', 'free-letters', 'cursive-lower-1'];
const slow = (g) => (SLOW_FIRST.includes(g) ? SLOW_FIRST.indexOf(g) : SLOW_FIRST.length);
const pile = run
  .gamesOf(ONLY)
  .flatMap((game) => models.LEVELS.map((level) => ({ game, level, seed: SEED })))
  .sort((a, b) => slow(a.game) - slow(b.game));
const hands = Array.from({ length: Math.min(WORKERS, pile.length) });
const parts = [];
await Promise.all(
  hands.map(
    () =>
      new Promise((ok, fail) => {
        const child = fork(fileURLToPath(import.meta.url), ['--worker']);
        let over = false;
        const next = () => {
          const job = pile.shift();
          if (job) return child.send(job);
          over = true;
          child.send({ done: true });
        };
        child.on('message', (part) => {
          parts.push(part);
          next();
        });
        child.on('error', fail);
        child.on('exit', (code) => (over && code === 0 ? ok() : fail(new Error(`a worker stopped with code ${code} before its levels were run`))));
        next();
      }),
  ),
);
const report = run.join(parts, SEED, Date.now() - started);
const file = JSON.parse(readFileSync(join(HERE, 'known-failures.json'), 'utf8'));
const known = file.failures;
const problems = run.knownProblems(known);
await close();

// With --write-known the list is about to say what was found: there is nothing to compare.
const compared = has('--write-known') ? { fresh: [], gone: [] } : run.compare(report.failures, known, ONLY);

// ---- the known list, written afresh on request -------------------------------------------------------------------
if (has('--write-known')) {
  // Lines of games this run did not touch stay as they are; the rest are what was found, in the order of the games.
  const kept = ONLY ? known.filter((f) => !ONLY.includes(f.game)) : [];
  const all = [...kept, ...report.failures].map((f, i) => ({ f, i })).sort((x, y) => kinds.indexOf(x.f.game) - kinds.indexOf(y.f.game) || x.i - y.i).map((x) => x.f);
  writeFileSync(join(HERE, 'known-failures.json'), guess.knownText(file.about, all));
  console.log(`Wrote ${all.length} lines to tools/scribble/known-failures.json.`);
}

// ---- report.json, turns.md and the short table -------------------------------------------------------------------
mkdirSync(OUT, { recursive: true });
const seconds = report.ms / 1000;
const out = {
  when: new Date().toISOString(),
  seconds,
  workers: hands.length,
  seed: SEED,
  only: ONLY,
  hand: lists.HAND,
  games: report.perGame,
  models: report.models,
  pass: report.pass,
  reported: report.reported,
  fail: report.fail,
  note: lists.PATHS_NOTE,
  roundest: report.roundest,
  roundestTop: report.roundestTop,
  failures: report.failures,
  known: { listed: known.length, fresh: compared.fresh, gone: compared.gone },
  problems,
  turnCounts: report.turnCounts,
  between: report.between,
  turns: report.turns,
};
writeFileSync(join(OUT, 'report.json'), JSON.stringify(out, null, 1));
writeFileSync(join(OUT, 'turns.md'), turns.turnPage(report.turns));

const n = (x) => String(x).padStart(6);
const how = (h) => models.allModels(ONLY).filter((m) => m.how === h).length;
console.log(`\nscribble sweep: ${report.games.length} games, ${report.models} models (${how('trace')} traced, ${how('free')} written with no model, ${how('pull')} warm-up paths), seed ${SEED}; ${seconds.toFixed(1)} s on ${hands.length} workers`);
if (seconds > 90) console.log(`  (over the 90 seconds it is meant to take: the machine is busy, or the judge got slow)`);

console.log(`\nthe pass list (must be taken, ${lists.HAND.tries} tries in ${lists.HAND.tries})`);
console.log(`  lines  refused  entry`);
for (const p of report.pass) console.log(`${n(p.lines)}  ${n(p.failed)}   ${p.entry.padEnd(11)} ${p.what}`);
console.log(`run and reported, not required`);
console.log(`  lines    whole  entry`);
for (const p of report.reported) {
  const worst = [...p.refused].sort((a, b) => a.taken - b.taken).slice(0, 4).map((r) => `${r.game} ${r.level} ${r.model} ${r.taken}/${lists.HAND.tries}`);
  console.log(`${n(p.lines)}  ${n(p.whole)}   ${p.entry.padEnd(11)} ${p.what}: ${p.taken} of ${p.tries} tries taken${worst.length ? `; the worst: ${worst.join(', ')}` : ''}`);
}

console.log(`\nthe fail list (must not be taken)`);
console.log(`  lines    taken  entry`);
for (const f of report.fail) console.log(`${n(f.lines)}  ${n(f.passed)}   ${f.entry.padEnd(17)} ${f.what}`);

const lists2 = { pass: report.pass.reduce((s, p) => s + p.lines, 0), failed: report.pass.reduce((s, p) => s + p.failed, 0), fail: report.fail.reduce((s, f) => s + f.lines, 0), passed: report.fail.reduce((s, f) => s + f.passed, 0) };
console.log(`\nin all: ${lists2.pass} pass-list lines, ${lists2.failed} refused today; ${lists2.fail} fail-list lines, ${lists2.passed} taken today.`);

for (const r of [report.roundest, report.roundestTop].filter(Boolean)) {
  const at = r === report.roundest ? 'the triangle as first drawn' : 'the triangle at the top level';
  const gaps = r.unbroken ? 'every smaller rounding is taken too' : `not every smaller rounding is taken: refused at ${r.tried.filter((t) => !t.taken && t.share < r.share).map((t) => t.share).join(', ')}`;
  const next = r.tried.find((t) => t.share > r.share);
  console.log(`\nthe roundest corner taken today, ${at} (${r.game} ${r.level}, side ${r.side} px): rounded by ${r.share} of the side`);
  console.log(`  the line then passes ${r.miss.toFixed(1)} px from the corner it misses most; ${gaps}${next ? `; at ${next.share} it is refused` : '; nothing rounder can be drawn'}`);
}

const c = report.turnCounts;
const kindsOf = (k) => `${k.corner} corners, ${k.back} turns back, ${k.between} between the two, ${k.bend} bends`;
console.log(`\nsharp turns inside a stroke (every model's are in turns.md):`);
console.log(`  print letters and numerals: ${kindsOf(c.print)}`);
console.log(`  cursive letters:            ${kindsOf(c.cursive)}${report.between.length ? `\n  the cursive turns of 158 to 169 degrees: ${report.between.join(', ')}` : ''}`);
console.log(`  shapes: ${kindsOf(c.shapes)}; joined words: ${kindsOf(c.joined)}; warm-up paths: ${kindsOf(c.paths)}`);

console.log(`\nknown failures: ${known.length} listed; ${report.failures.length} found in this run.`);
const words = (f) => [...lists.PASS_LIST, ...lists.FAIL_LIST].find((e) => e.id === f.entry)?.what ?? '';
for (const f of compared.fresh) console.log(`  NEW   ${run.keyOf(f)}: ${f.found ?? ''}  (${words(f)})`);
for (const f of compared.gone) console.log(`  GONE  ${run.keyOf(f)}: it holds now; remove the line from tools/scribble/known-failures.json`);
for (const p of problems) console.log(`  PROBLEM  ${p}`);
console.log(`report: ${join(OUT, 'report.json')}`);
const bad = compared.fresh.length + compared.gone.length + problems.length;
console.log(bad ? `FAILED: ${compared.fresh.length} new, ${compared.gone.length} gone, ${problems.length} problems.` : has('--write-known') ? 'The known list now says what was found.' : 'The failures found are exactly the known list.');
process.exit(bad ? 1 : 0);
