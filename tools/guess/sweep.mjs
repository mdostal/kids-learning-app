#!/usr/bin/env node
/*
 * The guess sweep: can a child who guesses get through a game, and does a child who knows it move up?
 * (docs/dev.md "The guess sweep").
 *
 * Made-up children play every game at every level on the game's real rules (src/core/activities), through
 * the sitting book (src/core/sitting.ts) and into a real record (src/core/progress.ts), 300 of each kind:
 *
 *   blind         taps any answer at random
 *   one-side      always taps the same place
 *   each-in-turn  tries every answer in turn
 *   knows-it      takes the right answer 8 times in 10
 *   puzzle-8, -5  on the games whose round is the whole piece: places a piece right 8 times in 10, or half the time
 *
 * and five checks are made of what they meet (tools/guess/checks.ts): a sitting ends (a), a guess is seldom
 * right first time (b), guessing seldom moves her up (c), knowing it does (d), and the game teaches before it
 * asks (e). With --browser two more children play in a real browser (tools/guess/browser.mjs): the one who
 * waits, and the one who taps before the question ends.
 *
 * It exits 0 only when the failures found are exactly the lines of tools/guess/known-failures.json: a new
 * failure fails it, and so does a listed line that now passes (take the line off the list).
 * Output (default /pantheon/scratch/kids-learning-app/guess-sweep/<date-time>/): report.json; a short table is printed.
 *
 * Run:   npm run guess:sweep -- [--only <kinds>] [--children <n>] [--seed <n>] [--workers <n>] [--out <dir>]
 *                               [--write-known] [--browser [--port <n>] [--build] [--dist <dir>] [--pages <n>]]
 * See `--help`.
 */
import { fork } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const HERE = join(ROOT, 'tools/guess');
const args = process.argv.slice(2);
const flag = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const has = (name) => args.includes(name);

if (has('--help') || has('-h')) {
  console.log(`guess sweep: made-up children play every game on its rules; five checks; an exact list of known failures.

  --only <kinds>     comma list of game kinds (count-tap,memory...): only these (the list is then compared for these only)
  --children <n>     made-up children of each kind (default 300; the known list is made with 300)
  --seed <n>         the run's seed (default 1); the same seed gives the same figures
  --workers <n>      processes for the rules part (default: a quarter of the cores, 2 to 8)
  --out <dir>        where report.json goes (default /pantheon/scratch/kids-learning-app/guess-sweep/<stamp>)
  --write-known      write the failures found to tools/guess/known-failures.json (for the games and checks run)

  --browser          also the browser part: the child who waits, the child who taps early (needs a build)
  --port <n>         port for the built-in server (default 4396)
  --pages <n>        browser pages working at once (default 2)
  --build            run \`npm run build\` first (otherwise dist/ must exist)
  --dist <dir>       serve this build instead of dist/
  --slow <x>         stretch the browser's waits (default from the machine's load)
`);
  process.exit(0);
}

/** The game's TypeScript, loaded as it is: Vite turns each file into JavaScript as it is asked for. */
async function loadRules() {
  const server = await createServer({ root: ROOT, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
  const load = (file) => server.ssrLoadModule(`/tools/guess/${file}`);
  return { rules: await load('rules.ts'), checks: await load('checks.ts'), close: () => server.close() };
}

/** The games that take longest to play (many taps a sitting): handed out first, so no worker ends on one. */
const SLOW_FIRST = ['calm-maze', 'dot-to-dot', 'jigsaw', 'menorah', 'letter-wheel', 'spelling-bee', 'skip-count', 'sight-memory', 'hanukkah-window', 'rhythm', 'latkes'];

// ---- a worker: plays each game it is sent and sends the figures back, until it is told there are no more -----
if (has('--worker')) {
  const loaded = loadRules();
  process.on('message', async (job) => {
    const { rules, close } = await loaded;
    if (job.done) {
      await close();
      process.exit(0);
    }
    process.send(rules.runRules(job));
  });
} else await main();

async function main() {
  const started = Date.now();
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const OUT = resolve(flag('--out', `/pantheon/scratch/kids-learning-app/guess-sweep/${stamp}`));
  const CHILDREN = Number(flag('--children', 300));
  const SEED = Number(flag('--seed', 1));
  const WORKERS = Math.max(1, Number(flag('--workers', Math.min(8, Math.max(2, Math.floor(availableParallelism() / 4))))));
  const ONLY = flag('--only', '') ? flag('--only', '').split(',').map((s) => s.trim()).filter(Boolean) : null;
  const readJson = (name) => JSON.parse(readFileSync(join(HERE, name), 'utf8'));

  const { rules, checks, close } = await loadRules();
  const levelsOf = new Map(rules.gameLevels().map((g) => [g.game, g.levels]));
  const kinds = [...levelsOf.keys()];
  const unknown = (ONLY ?? []).filter((k) => !kinds.includes(k));
  if (unknown.length) {
    console.error(`No game is called: ${unknown.join(', ')}. The kinds are:\n${kinds.join(' ')}`);
    await close();
    process.exit(2);
  }
  const games = ONLY ? kinds.filter((k) => ONLY.includes(k)) : kinds;

  // ---- the rules part ------------------------------------------------------------------------------------------
  // Each worker takes one level of one game at a time from the same pile, the slow games first and their top
  // levels before the rest. Every game, level and child has a seed of its own, so the figures do not depend on
  // which worker played what.
  const slow = (g) => (SLOW_FIRST.includes(g) ? SLOW_FIRST.indexOf(g) : SLOW_FIRST.length);
  const pile = games
    .flatMap((game) => Array.from({ length: levelsOf.get(game) }, (_, level) => ({ game, level })))
    .sort((a, b) => slow(a.game) - slow(b.game) || b.level - a.level);
  const hands = Array.from({ length: Math.min(WORKERS, pile.length) });
  const byGame = new Map();
  await Promise.all(
    hands.map(
      () =>
        new Promise((ok, fail) => {
          const child = fork(fileURLToPath(import.meta.url), ['--worker']);
          let over = false;
          const next = () => {
            const job = pile.shift();
            if (job) return child.send({ only: [job.game], levels: [job.level], children: CHILDREN, seed: SEED });
            over = true;
            child.send({ done: true });
          };
          child.on('message', (part) => {
            for (const g of part.games) {
              const have = byGame.get(g.game);
              if (!have) byGame.set(g.game, g);
              else {
                have.rows = [...have.rows, ...g.rows].sort((a, b) => a.level - b.level);
                have.ms += g.ms;
              }
            }
            next();
          });
          child.on('error', fail);
          child.on('exit', (code) => (over && code === 0 ? ok() : fail(new Error(`a worker stopped with code ${code} before its games were played`))));
          next();
        }),
    ),
  );
  const report = { children: CHILDREN, seed: SEED, ms: Date.now() - started, games: games.map((g) => byGame.get(g)) };
  const rulesSeconds = report.ms / 1000;

  const exempt = readJson('exempt.json');
  const cards = readJson('cards.json');
  const known = readJson('known-failures.json').failures;
  const problems = [...checks.exemptProblems(exempt, report), ...checks.cardProblems(cards)];
  const faults = report.games.flatMap((g) => g.rows.flatMap((r) => Object.entries(r.children).filter(([, c]) => c.faults > 0).map(([who, c]) => `${g.game} L${r.level}: the driver named an answer right ${c.faults} times that the rules called wrong (${who})`)));
  problems.push(...faults);
  const failures = checks.judge(report, exempt, cards);
  const ran = [...checks.RULES_CHECKS];
  const counts = checks.playedCounts(report);

  // ---- the browser part ----------------------------------------------------------------------------------------
  let browser = null;
  if (has('--browser')) {
    const { runBrowser } = await import('./browser.mjs');
    console.log(`browser part: ${games.length} games, ${flag('--pages', 2)} pages at once...`);
    browser = await runBrowser({
      root: ROOT,
      games: report.games.map((g) => ({ kind: g.game, levels: g.levels, played: g.played })),
      exempt: checks.exemptLevels(exempt),
      port: Number(flag('--port', process.env.GUESS_PORT || 4396)),
      workers: Number(flag('--pages', 2)),
      dist: flag('--dist', undefined),
      build: has('--build'),
      slow: Number(flag('--slow', 0)),
      log: (line) => console.log(line),
    });
    failures.push(...browser.failures);
    problems.push(...browser.problems);
    ran.push(...checks.BROWSER_CHECKS);
  }
  await close();

  // With --write-known the list is about to say what was found: there is nothing to compare.
  const compared = has('--write-known') ? { fresh: [], gone: [] } : checks.compare(failures, known, ONLY, ran);

  // ---- the known list, written afresh on request ---------------------------------------------------------------
  if (has('--write-known')) {
    // Lines of games or checks this run did not touch stay as they are.
    const kept = known.filter((f) => !ran.includes(f.check) || (ONLY && !ONLY.includes(f.game)));
    const order = (f) => [kinds.indexOf(f.game), f.level === 'all' ? 99 : Number(f.level.slice(1)), f.check];
    const all = [...kept, ...failures].sort((x, y) => {
      const [a, b] = [order(x), order(y)];
      return a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0);
    });
    const about = readJson('known-failures.json').about;
    // One line a failure, so a change to the list reads as lines added and lines gone.
    writeFileSync(join(HERE, 'known-failures.json'), `{\n  "about": ${JSON.stringify(about)},\n  "failures": [\n${all.map((f) => '    ' + JSON.stringify(f)).join(',\n')}\n  ]\n}\n`);
    console.log(`Wrote ${all.length} lines to tools/guess/known-failures.json.`);
  }

  // ---- report.json and the short table -------------------------------------------------------------------------
  mkdirSync(OUT, { recursive: true });
  const out = {
    when: new Date().toISOString(),
    children: CHILDREN,
    seed: SEED,
    only: ONLY,
    rulesSeconds,
    workers: hands.length,
    played: counts,
    checks: Object.fromEntries(ran.map((c) => [c, { means: checks.CHECK_WORDS[c], failures: failures.filter((f) => f.check === c).length }])),
    failures,
    known: { listed: known.length, fresh: compared.fresh, gone: compared.gone },
    problems,
    games: report.games,
    browser: browser && { seconds: browser.ms / 1000, pages: browser.workers, rows: browser.rows },
  };
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(out, null, 1));

  const n = (x) => String(x).padStart(5);
  console.log(`\nguess sweep: ${games.length} games, ${CHILDREN} children of each kind, seed ${SEED}; rules part ${rulesSeconds.toFixed(1)} s on ${hands.length} workers`);
  if (rulesSeconds > 60) console.log(`  (over the 60 seconds it is meant to take: the machine is busy, or a game got slow; the slowest are in report.json under games[].ms)`);
  const np = counts.notPlayed;
  console.log(`  played on the rules: ${report.games.filter((g) => g.played === 'rules').length}   strokes: ${np.strokes?.length ?? 0}   free: ${np.free?.length ?? 0}   browser only: ${np.browser?.length ?? 0}${np.browser?.length ? ' (' + np.browser.join(', ') + ')' : ''}`);
  console.log(`  games each child could play: ${Object.entries(counts.children).map(([who, k]) => `${who} ${k}`).join(', ')}`);

  console.log(`\ncheck      fails  what it asks; the worst`);
  for (const c of ran) {
    const fails = failures.filter((f) => f.check === c);
    console.log(`${c.padEnd(10)} ${n(fails.length)}  ${checks.CHECK_WORDS[c]}`);
    const worst = worstOf(c, fails, report).slice(0, 6);
    if (worst.length) console.log(`                  ${worst.join('; ')}`);
  }

  const puzzles = report.games.flatMap((g) => g.rows.filter((r) => r.children['puzzle-8'] && !r.top).map((r) => `${g.game} L${r.level} ${r.children['puzzle-8'].upIn100}/${r.children['puzzle-5'].upIn100}`));
  if (puzzles.length) console.log(`\npuzzle children, of 100 who move up within 10 sittings (right on a piece 8 in 10 / half the time):\n  ${puzzles.join(', ')}`);
  if (browser) {
    console.log(`\nbrowser part: ${(browser.ms / 60000).toFixed(1)} minutes for ${browser.rows.length} games on ${browser.workers} pages`);
    // Every early tap is accounted for: the ones at a level that asks nothing are counted, never dropped.
    const taps = browser.rows.flatMap((r) => r.early.map((e) => ({ ...e, game: r.game })));
    const n = (test) => taps.filter(test).length;
    const through = (e) => e.verdict === 'let through';
    console.log(`  early taps: ${taps.length}; held ${n((e) => e.verdict === 'held')}; let through where a question is asked ${n((e) => through(e) && e.asks)} (the game was seen to answer ${n((e) => through(e) && e.asks && e.seen.length)} of them); let through where nothing is asked ${n((e) => through(e) && !e.asks)}; nothing to tap ${n((e) => e.verdict === 'nothing to tap')}`);
  }

  console.log(`\nknown failures: ${known.length} listed; ${failures.length} found in this run.`);
  for (const f of compared.fresh) console.log(`  NEW   ${f.game} ${f.level} ${f.check}: ${f.found ?? ''}  (${checks.CHECK_WORDS[f.check]})`);
  for (const f of compared.gone) console.log(`  GONE  ${f.game} ${f.level} ${f.check}: it passes now; remove the line from tools/guess/known-failures.json`);
  for (const p of problems) console.log(`  PROBLEM  ${p}`);
  console.log(`report: ${join(OUT, 'report.json')}`);
  const bad = compared.fresh.length + compared.gone.length + problems.length;
  console.log(bad ? `FAILED: ${compared.fresh.length} new, ${compared.gone.length} gone, ${problems.length} problems.` : has('--write-known') ? 'The known list now says what was found.' : 'The failures found are exactly the known list.');
  process.exit(bad ? 1 : 0);
}

/** The failures of one check, worst first, each in a few words. */
function worstOf(check, fails, report) {
  const row = (f) => report.games.find((g) => g.game === f.game)?.rows.find((r) => `L${r.level}` === f.level);
  const guess = (f, key) => Math.max(row(f)?.children.blind?.[key] ?? 0, row(f)?.children['one-side']?.[key] ?? 0);
  const score = { b: (f) => -guess(f, 'firstIn100'), c: (f) => -guess(f, 'upIn100'), d: (f) => row(f)?.children['knows-it']?.upIn100 ?? 0 }[check];
  const sorted = score ? [...fails].sort((x, y) => score(x) - score(y)) : fails;
  return sorted.map((f) => `${f.game} ${f.level}${f.found && check !== 'e' ? ` (${f.found})` : ''}`);
}
