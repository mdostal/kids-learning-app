#!/usr/bin/env node
/*
 * The tester walk over every world screen (PANT-1806).
 *
 * SimMan looks at the screen the way a person does and taps what it sees, so it
 * works inside the game canvas. For every game on a screen this walk opens the
 * game from its picture sign, judges the opening screen (cut off? overlapping?
 * readable? clear without words?) and closes it. Opening a game by its picture
 * also checks that the sign's picture says which game it is.
 *
 * The name-it walk (PANT-1836) asks the other way round: on each screen, before
 * anything is tapped, the tester names every sign from its picture alone and
 * guesses what each game is about; then it opens each game from its sign.
 *
 *   node scripts/simman-walk.mjs gen            write tests/simman/walk/walk-<world>-<zone>.yaml and tests/simman/signs/signs-<world>-<zone>.yaml
 *   node scripts/simman-walk.mjs check          fail when the walk files are not what "gen" would write
 *   node scripts/simman-walk.mjs report <dir>   read the JSON results in <dir> and print every miss
 *   node scripts/simman-walk.mjs score <dir>    read name-it results in <dir>: which signs the tester named, per world
 *
 * What it visits and the words for each picture: tests/simman/walk/screens.json.
 * What counts as naming a sign: tests/simman/signs/answers.json.
 * How to run the walks: docs/dev.md, "The tester walk".
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'tests/simman/walk');
const SIGNS = join(ROOT, 'tests/simman/signs');
/** The four things asked about every game's opening screen. */
const CHECK =
  'Look only at the big cream panel. All four of these are true: ' +
  "(1) nothing inside it is cut off by the panel's brown border; " +
  '(2) no picture, number or letter lies on top of another one so that part of it is hidden or hard to see; ' +
  '(3) every number and letter in it is easy to read; ' +
  '(4) from the pictures alone, without reading any words, a young child could tell what to tap or do first.';
/** The judging step: it only waits, so SimMan always passes it. Its verdict is in `visionVerify`. */
const JUDGE = "Look at the game's opening screen";
/** The name-it steps: they only wait, and the tester's answer is its reason (`why`). No picture words are given. */
const NAME = 'Before tapping anything, name every round sign';
const GUESS = 'Before tapping anything, guess what each game is';
const NAME_ASK =
  'Several round white signs, each with a small picture, are on screen (some stand on posts, some lie flat on the ground). Set pass to true if you can see them, ' +
  'and make your reason a list of every round white sign from left to right, each as: <number>. <what its picture shows, in two to five plain words>';
const GUESS_ASK =
  'Several round white signs, each with a small picture, are on screen (some stand on posts, some lie flat on the ground), and each one opens a game for a young child. Set pass to true if you can see them, ' +
  'and make your reason a list of every round white sign from left to right, each as: <number>. <what you guess a child does in that game, in three to eight plain words>';

/** A YAML double-quoted string (JSON's quoting is valid YAML). */
const q = (s) => JSON.stringify(s);

/** The steps that walk from the home screen to a world's screen `zi` (classic look). */
function toScreen(step, places, w, zi) {
  step('Open the game', 'A flat cartoon outdoor scene with a round teal creature and arched wooden doors.', '{ goto: "/?look=classic" }');
  step('Tap the map button in the top bar', 'A picture map is open with two rows of round place pictures.', '{ vision: "the folded paper map button in the top bar, to the right of the star counter" }');
  step(
    `Tap the place picture that shows ${places[w.id]}`,
    'The map has closed. The screen shows an outdoor place with the round teal creature and several round white signs that each have a small picture on them.',
    `{ vision: ${q(`the round place picture on the map that shows ${places[w.id]}`)} }`,
  );
  for (let k = 0; k < zi; k++)
    step(
      'Tap the arrow sign at the bottom right to walk to the next screen',
      'The round teal creature has walked on and the screen now shows a different set of round white picture signs than before.',
      '{ vision: "the wooden arrow sign pointing right, near the bottom right corner of the screen" }',
    );
}

/** Every walk as { path relative to the repo: text }. */
function walks() {
  const { places, pictures, worlds } = JSON.parse(readFileSync(join(DIR, 'screens.json'), 'utf8'));
  const files = {};
  let games = 0;
  for (const w of worlds) {
    w.zones.forEach((z, zi) => {
      const picture = (kind) => {
        const p = pictures[`${kind}@${w.id}`] ?? pictures[kind];
        if (!p) throw new Error(`screens.json has no picture words for "${kind}"`);
        return p;
      };
      const head = (id, what) => [
        `# SimMan tester walk, generated by scripts/simman-walk.mjs (do not edit; change screens.json and run "gen").`,
        `# ${w.name}, screen ${zi + 1} (${z.id}). Classic look.`,
        what,
        '# The verdicts come from a vision model, so read a miss before believing it (docs/dev.md, "The tester walk").',
        `id: ${id}`,
        'baseUrl: http://127.0.0.1:4620',
        '',
        'steps:',
      ];
      const stepper = (out) => (action, expected, act) => out.push(`  - action: ${q(action)}`, `    expected: ${q(expected)}`, `    do: ${act}`, '');
      // A sign first shows the game's name card (W21c): its picture, its name and a round green Play button.
      const open = (step, kind) => {
        step(
          `[${kind}] Tap the picture sign that shows ${picture(kind)}`,
          `A small cream card with a brown border has appeared. It shows a big picture of ${picture(kind)} and has a round green button with a white triangle on it.`,
          `{ vision: ${q(`the round white picture sign (on a post or lying flat) whose picture is ${picture(kind)}`)} }`,
        );
        step(
          `[${kind}] Tap the round green button with the white triangle on the card`,
          `A large cream panel with a brown border has opened, and the small name plate on the panel's top edge shows a small picture of ${picture(kind)}.`,
          '{ vision: "the round green button with a white triangle pointing right, on the small cream card" }',
        );
      };
      const close = (step, kind) =>
        step(`[${kind}] Tap the round close button with the white X`, 'The cream panel is gone and the round white picture signs are visible again.', '{ vision: "the round orange button with a white X at the top right of the cream panel" }');

      // The opening-screen walk (PANT-1806).
      const id = `walk-${w.id}-${z.id}`;
      const out = head(id, '# For every game here: open it from its picture sign, judge the opening screen, close it.');
      const step = stepper(out);
      toScreen(step, places, w, zi);
      for (const kind of z.games) {
        open(step, kind);
        step(`[${kind}] ${JUDGE}`, CHECK, '{ wait: 2500 }');
        close(step, kind);
        games++;
      }
      files[`tests/simman/walk/${id}.yaml`] = out.join('\n');

      // The name-it walk (PANT-1836): name every sign before tapping, then open each one.
      const sid = `signs-${w.id}-${z.id}`;
      const sout = head(sid, `# Before tapping, the tester names every sign from its picture alone and guesses each game (${z.games.length} signs), then opens each game from its sign.`);
      const sstep = stepper(sout);
      toScreen(sstep, places, w, zi);
      sstep(NAME, NAME_ASK, '{ wait: 2500 }');
      sstep(GUESS, GUESS_ASK, '{ wait: 500 }');
      for (const kind of z.games) {
        open(sstep, kind);
        close(sstep, kind);
      }
      files[`tests/simman/signs/${sid}.yaml`] = sout.join('\n');
    });
  }
  return { files, games };
}

function gen() {
  const { files, games } = walks();
  mkdirSync(DIR, { recursive: true });
  mkdirSync(SIGNS, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(ROOT, name), text);
  console.log(`${Object.keys(files).length} walks, ${games} games`);
}

/** Are the walk files what "gen" would write now? (A unit test runs this.) */
function check() {
  const { files } = walks();
  const onDisk = [DIR, SIGNS].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.yaml')).map((f) => `${d.slice(ROOT.length + 1)}/${f}`));
  const stale = Object.entries(files).filter(([name, text]) => !existsSync(join(ROOT, name)) || readFileSync(join(ROOT, name), 'utf8') !== text).map(([name]) => name);
  const extra = onDisk.filter((f) => !(f in files));
  if (stale.length || extra.length) {
    console.error(`walks out of date: ${[...stale, ...extra.map((f) => `${f} (no such screen)`)].join(', ')}. Run "node scripts/simman-walk.mjs gen".`);
    process.exit(1);
  }
  console.log(`${onDisk.length} walks up to date`);
}

function report(dir) {
  let steps = 0;
  let passed = 0;
  let judged = 0;
  let doubted = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    let run;
    try {
      run = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    } catch {
      console.log(`## ${f}: not a result (empty or cut short)`);
      continue;
    }
    const misses = [];
    for (const s of run.steps ?? []) {
      // A run that died part way has a step with no action, only what went wrong.
      if (typeof s.action !== 'string') {
        misses.push(`  DIED   ${s.fatal ?? s.error ?? JSON.stringify(s).slice(0, 200)}`);
        continue;
      }
      steps++;
      if (s.pass) passed++;
      const judge = s.action.includes(JUDGE) || s.action === NAME || s.action === GUESS;
      if (judge) judged++;
      // A judging step always "passes"; what the model thought of the screen is in visionVerify.
      if (judge && !s.visionVerify) {
        doubted++;
        misses.push(`  SCREEN ${s.action.split(']')[0]}] ${s.why ?? ''}`);
      } else if (!judge && !s.pass) misses.push(`  STEP   ${s.action.slice(0, 70)} | ${s.why ?? s.error ?? ''}`);
    }
    console.log(`## ${f.replace(/\.json$/, '')} ${run.stepsPassed}`);
    for (const m of misses) console.log(m);
  }
  console.log(`\n${passed} of ${steps} steps passed; ${doubted} of ${judged} opening screens questioned. Read each one: most are the tester's own.`);
  // No steps at all means the walks never ran (no browser, no key): that is a failed gate, not a clean one.
  if (steps === 0) {
    console.error('no walk results: the tester walks did not run');
    process.exit(1);
  }
}

/** The tester's list ("1. a crab 2. a blue bucket ...") as its items. */
export function namesIn(why) {
  return String(why ?? '')
    .replace(/\\n/g, '\n') // the reason is read out of the model's JSON without unescaping it
    .split(/(?:^|[\s;,])\d{1,2}[.)]\s+/)
    .map((x) => x.trim().replace(/[;,.]+$/, ''))
    .filter(Boolean);
}

/**
 * Does a name hold an accepted word, at the start of a word ("crabs") or the
 * end of one ("sailboat" for "boat"), any case?
 */
export function holds(name, word) {
  const w = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${w}|${w}(e?s)?($|[^a-z])`, 'i').test(name);
}

/**
 * Which of a screen's games were named: each name counts for at most one game
 * (a maximum matching), so "a basket of leaves" cannot name two signs at once.
 * Returns { kind: the name that named it, or null }.
 */
export function named(games, names, answers) {
  // Each game's candidate names, the ones holding more of its words first.
  const fits = games.map((g) =>
    names
      .map((n, i) => ({ i, hits: answers[g].filter((w) => holds(n, w)).length }))
      .filter((c) => c.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .map((c) => c.i),
  );
  const owner = new Array(names.length).fill(-1);
  const take = (g, seen) => {
    for (const i of fits[g]) {
      if (seen.has(i)) continue;
      seen.add(i);
      if (owner[i] < 0 || take(owner[i], seen)) {
        owner[i] = g;
        return true;
      }
    }
    return false;
  };
  games.forEach((_, g) => take(g, new Set()));
  return Object.fromEntries(games.map((kind, g) => [kind, owner.indexOf(g) >= 0 ? names[owner.indexOf(g)] : null]));
}

function score(dir) {
  const { worlds } = JSON.parse(readFileSync(join(DIR, 'screens.json'), 'utf8'));
  const { answers } = JSON.parse(readFileSync(join(SIGNS, 'answers.json'), 'utf8'));
  const answersFor = (w, kind) => answers[`${kind}@${w}`] ?? answers[kind];
  let all = 0;
  let got = 0;
  let opened = 0;
  for (const w of worlds) {
    let wAll = 0;
    let wGot = 0;
    const lines = [];
    for (const z of w.zones) {
      const file = join(dir, `signs-${w.id}-${z.id}.json`);
      let run;
      try {
        run = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        lines.push(`  ${z.id}: no result`);
        continue;
      }
      const steps = run.steps ?? [];
      const at = (a) => steps.find((s) => s.action === a);
      const names = namesIn(at(NAME)?.why);
      const guesses = namesIn(at(GUESS)?.why);
      const res = named(z.games, names, Object.fromEntries(z.games.map((k) => [k, answersFor(w.id, k)])));
      lines.push(`  ${z.id}: tester named ${names.length} signs: ${names.join(' | ')}`);
      lines.push(`    guesses: ${guesses.join(' | ')}`);
      for (const kind of z.games) {
        const ok = res[kind];
        const op = steps.find((s) => s.action?.startsWith(`[${kind}] Tap the picture sign`));
        if (op?.pass) opened++;
        lines.push(`    ${ok ? 'NAMED ' : 'MISSED'} ${kind}${ok ? ` as "${ok}"` : ''}${op?.pass ? '' : `; open: ${op ? `missed (${op.why ?? op.error ?? ''})` : 'not reached'}`}`);
        wAll++;
        if (ok) wGot++;
      }
    }
    all += wAll;
    got += wGot;
    console.log(wAll ? `## ${w.name}: ${wGot} of ${wAll} named${wGot * 5 >= wAll * 4 ? '' : ' (under four in five)'}` : `## ${w.name}: no results`);
    for (const l of lines) console.log(l);
  }
  console.log(`\n${got} of ${all} signs named before tapping (target four in five, ${Math.ceil((all * 4) / 5)}); ${opened} opened from their sign.`);
  if (opened === 0) {
    console.error('no sign was opened: the name-it walks did not run');
    process.exit(1);
  }
}

// Run as a command only (a unit test imports namesIn and named).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'gen') gen();
  else if (cmd === 'check') check();
  else if (cmd === 'report' && arg) report(arg);
  else if (cmd === 'score' && arg) score(arg);
  else {
    console.error('usage: node scripts/simman-walk.mjs gen | check | report <results-dir> | score <results-dir>');
    process.exit(1);
  }
}
