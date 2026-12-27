#!/usr/bin/env node
/*
 * The table check: does a table hold up when a small child plays it? (docs/dev.md "The table check")
 *
 * Made-up children (the table tapper, the row layer, the coverer, the blind child) and fixed probes
 * play a game's table in three parts. This command runs the first two; the third is a browser test.
 *
 *   rules    the children on the game's rules alone, with no page and no clock
 *   dialog   the children and the probes by clicks on the real dialog in a bare page, on a clock
 *            that only moves when told: what is said and how often, whether every press is
 *            answered, whether she can leave
 *   finger   real touches in a browser (a test of the game's own)
 *
 * It exits 0 only when the failures found are exactly the lines of the known list for the parts it
 * ran: a new failure fails it, so does a listed line that now passes, and so does a listed line
 * whose numbers got worse.
 *
 * The game is handed in: --adapter is a module that exports `adapter` (tools/table/core/adapter.ts)
 * and may export `about` (the words at the top of its list); --known is its list; --out is where
 * the report goes. Paths are from the folder the command is run in.
 *
 * Run:   node tools/table/check.mjs --adapter <module> --known <file> --out <folder>
 *            [--only rules|dialog] [--children <n>] [--dialog-children <n>] [--seed <n>]
 *            [--write-known] [--take-first-list]
 *            [--child <kind or probe> --state <state> --seed <n> [--reduced]]
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { barePage } from './core/barePage.mjs';
import { loadTs } from './core/loadTs.mjs';

const ROOT = process.cwd();
const args = process.argv.slice(2);
// The last one wins, so a flag given after `npm run table:check --` replaces the script's own.
const flag = (name, dflt) => (args.includes(name) ? args[args.lastIndexOf(name) + 1] : dflt);
const has = (name) => args.includes(name);

if (has('--help') || has('-h')) {
  console.log(`table check: made-up children and fixed probes play a table; an exact list of known failures.

  --adapter <module>     the game: a module that exports \`adapter\` (needed)
  --known <file>         the game's list of known failures (needed)
  --out <folder>         where the report goes, in a folder named by the time (needed)

  --only <part>          rules or dialog: only that part (the list is then compared for that part only)
  --children <n>         children of each kind on the rules alone (default: the adapter's number)
  --dialog-children <n>  children of each kind on the dialog (default: the adapter's number)
  --seed <n>             the run's seed (default 1); the same seed makes up the same children

  --write-known          make the list shorter: take off the lines that pass now and lower the numbers
                         that got better. It never adds a line; a new failure still fails the check.
  --take-first-list      TAKE THE FIRST LIST: write what is found as the list. Done once, when a
                         table's check is first made. It refuses when the list is already there.

  See one sitting again, press by press, with what the game answered:
  --child <who>          a kind of child (table-tapper, row-layer, coverer, blind) or a probe's name
  --state <state>        the state the table is opened in
  --seed <n>             which child of that kind (the seed on her line of the list); for a probe,
                         which of its openings (leave it out for all of them)
  --reduced              play her with the game's reduced setting on
  --run-seed <n>         the seed of the run she was made up in (default 1)
`);
  process.exit(0);
}

const need = (name) => {
  const value = flag(name, '');
  if (!value) {
    console.error(`${name} is needed (see --help).`);
    process.exit(2);
  }
  return value;
};
const adapterFile = need('--adapter');
const KNOWN = resolve(ROOT, need('--known'));
const only = flag('--only', '');
if (only && !['rules', 'dialog'].includes(only)) {
  console.error(`--only takes rules or dialog, not "${only}". The finger part is a browser test.`);
  process.exit(2);
}
const number = (name) => (flag(name, '') ? Number(flag(name, '')) : undefined);
const child = flag('--child', '');
if (child && !flag('--state', '')) {
  console.error('--child needs --state <state> (and --seed <n> for a made-up child).');
  process.exit(2);
}
const replay = child ? { who: child, state: flag('--state', ''), child: number('--seed') ?? 0, reduced: has('--reduced') } : undefined;
const parts = only ? [only] : ['rules', 'dialog'];
const inRun = (line) => parts.includes(line.part);
const knownName = relative(ROOT, KNOWN);

if (has('--take-first-list') && existsSync(KNOWN)) {
  console.error(`REFUSED: ${knownName} is already there. A first list is taken once. A failure that is not on the list is fixed in the game, not added to the list.`);
  process.exit(2);
}

const closePage = barePage();
const { load, close } = await loadTs(ROOT);
let result, core, game;
try {
  core = await load('/tools/table/core/check.ts');
  game = await load('/' + relative(ROOT, resolve(ROOT, adapterFile)));
  if (!game.adapter) throw new Error(`${adapterFile} exports no \`adapter\``);
  result = core.runCheck(game.adapter, {
    parts,
    children: number('--children'),
    dialogChildren: number('--dialog-children'),
    seed: replay ? (number('--run-seed') ?? 1) : number('--seed'),
    only: replay,
    trace: replay ? (line) => console.log(line) : undefined,
  });
} finally {
  await close();
  closePage();
}

if (replay) {
  const sat = (result.rules?.sittings ?? 0) + (result.dialog?.sittings ?? 0);
  if (!sat) console.log(`No sitting of "${replay.who}" in the state "${replay.state}"${replay.child ? ` with the number ${replay.child}` : ''}. The children are table-tapper, row-layer, coverer and blind; a probe's name is the "who" of its line.`);
  process.exit(sat ? 0 : 2);
}

const { failures, unasked, notes } = result;
const rules = core.allRules(game.adapter.own?.rules);
let compared;
if (has('--take-first-list')) {
  if (only) {
    console.error('--take-first-list takes the list of both parts: leave --only out.');
    process.exit(2);
  }
  try {
    core.takeFirstList(KNOWN, game.about ?? 'What the table check finds failing. The list only gets shorter.', failures, new Date().toISOString().slice(0, 10));
  } catch (e) {
    console.error(String(e.message ?? e));
    process.exit(2);
  }
  console.log(`\nTHE FIRST LIST IS TAKEN: ${failures.length} lines written to ${knownName}. From now on the list only gets shorter.`);
  compared = { fresh: [], gone: [], worse: [], shorter: [], notAsked: [], listed: failures.length };
} else {
  try {
    compared = core.settleKnown(KNOWN, failures, inRun, { unasked, shrink: has('--write-known') });
  } catch (e) {
    console.error(String(e.message ?? e));
    process.exit(2);
  }
}

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const OUT = join(resolve(ROOT, need('--out')), stamp);
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ when: new Date().toISOString(), table: game.adapter.name, parts, rules: result.rules, dialog: result.dialog, known: { file: knownName, listed: compared.listed, fresh: compared.fresh, gone: compared.gone, worse: compared.worse, shorter: compared.shorter, notAsked: compared.notAsked } }, null, 1));

console.log(`\ntable check: ${game.adapter.name}`);
for (const part of parts) {
  const r = result[part];
  console.log(`  ${part} part: ${r.sittings} sittings in ${(r.ms / 1000).toFixed(1)} s; ${r.failures.length} failing lines`);
}

console.log(`\nrule   lines  what it asks`);
for (const rule of rules) {
  if (!rule.parts.some((p) => parts.includes(p))) continue;
  const n = failures.filter((f) => String(f.rule) === String(rule.n)).length;
  console.log(`${String(rule.n).padEnd(6)} ${rule.report ? '    -' : String(n).padStart(5)}  ${rule.asks}${rule.report ? ' (a report)' : ''}`);
}
if (notes.length) {
  console.log(`\nfigures (shown, never failed):`);
  for (const n of notes) console.log(`  rule ${n.rule}, ${n.where}: ${n.text}`);
}
if (unasked.length) console.log(`\n${unasked.length} more were met by chance by some made-up children, or could not be asked: figures, not lines (report.json has them).`);

console.log(`\nknown failures: ${compared.listed} listed for ${parts.join(' and ')}; ${failures.length} found in this run.`);
for (const line of core.comparedText(compared, knownName)) console.log(line);
// A listed line whose case this run did not come to: it has not passed, and it does not fail the run.
for (const line of core.notAskedText(compared)) console.log(line);
for (const f of compared.fresh) console.log(`         rule ${f.rule}: ${core.ruleWords(rules, f.rule)}`);
console.log(`report: ${join(OUT, 'report.json')}`);
const exact = core.isExact(compared);
const quiet = compared.notAsked.length ? ` ${compared.notAsked.length} listed line${compared.notAsked.length === 1 ? ' was' : 's were'} not asked this run.` : '';
console.log(exact ? (has('--write-known') ? 'The known list is as short as this run allows, and the run is exactly the list.' : 'The failures found are exactly the known list.') + quiet : `FAILED: ${compared.fresh.length} new, ${compared.worse.length} worse, ${compared.gone.length + compared.shorter.length} gone.` + quiet);
process.exit(exact ? 0 : 1);
