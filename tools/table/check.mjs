#!/usr/bin/env node
/*
 * The table check: does the train table hold up when a small child plays it? (docs/dev.md "The table check")
 *
 * Made-up children (the table tapper, the row layer, the coverer, the blind child) play the table in
 * three parts. This command runs the first two; the third is a browser test.
 *
 *   rules    300 of each child on the rules alone (src/core/lantern/train.ts), in a few seconds
 *   dialog   the same children by clicks on the real dialog in a bare page, on a clock that only moves
 *            when told: what is said and how often, whether every press is answered
 *   finger   real touches in a browser: `npx playwright test tests/e2e/table-finger.spec.ts`
 *
 * It exits 0 only when the failures found are exactly the lines of tools/table/known/train.json for
 * the parts it ran: a new failure fails it, and so does a listed line that now passes.
 * Output (default /pantheon/scratch/kids-learning-app/table-check/<date-time>/): report.json; a short table is printed.
 *
 * Run:   npm run table:check -- [--only rules|dialog] [--children <n>] [--dialog-children <n>] [--seed <n>]
 *                               [--out <dir>] [--write-known]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTs } from '../guess/load.mjs';
import { barePage } from './core/barePage.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const KNOWN = join(ROOT, 'tools/table/known/train.json');
const args = process.argv.slice(2);
const flag = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const has = (name) => args.includes(name);

if (has('--help') || has('-h')) {
  console.log(`table check: made-up children play the train table; 27 rules and two more; an exact list of known failures.

  --only <part>          rules or dialog: only that part (the list is then compared for that part only)
  --children <n>         children of each kind on the rules (default 300; the known list is made with 300)
  --dialog-children <n>  children of each kind on the dialog (default 3; the known list is made with 3)
  --seed <n>             the run's seed (default 1); the same seed gives the same children
  --out <dir>            where report.json goes (default /pantheon/scratch/kids-learning-app/table-check/<stamp>)
  --write-known          write what was found to tools/table/known/train.json (the finger part's lines are kept)

The finger part is a browser test: npx playwright test tests/e2e/table-finger.spec.ts
`);
  process.exit(0);
}

const only = flag('--only', '');
if (only && !['rules', 'dialog'].includes(only)) {
  console.error(`--only takes rules or dialog, not "${only}". The finger part is a browser test (see --help).`);
  process.exit(2);
}
const parts = only ? [only] : ['rules', 'dialog'];
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const OUT = resolve(flag('--out', `/pantheon/scratch/kids-learning-app/table-check/${stamp}`));
const number = (name) => (flag(name, '') ? Number(flag(name, '')) : undefined);

const closePage = barePage();
const { load, close } = await loadTs(ROOT);
let result, check;
try {
  check = await load('/tools/table/train/index.ts');
  result = check.runTrainCheck({ parts, children: number('--children'), dialogChildren: number('--dialog-children'), seed: number('--seed') });
} finally {
  await close();
  closePage();
}

const file = JSON.parse(readFileSync(KNOWN, 'utf8'));
const known = file.failures;
const { failures } = result;
// With --write-known the list is about to say what was found: there is nothing to compare.
const compared = has('--write-known') ? { fresh: [], gone: [] } : check.againstKnown(failures, known, parts);
if (has('--write-known')) {
  const all = check.rewritten(known, failures, (line) => parts.includes(line.part));
  writeFileSync(KNOWN, check.knownText(file.about, all));
  console.log(`Wrote ${all.length} lines to tools/table/known/train.json (${failures.length} from this run).`);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ when: new Date().toISOString(), parts, rules: result.rules, dialog: result.dialog, known: { listed: known.length, fresh: compared.fresh, gone: compared.gone } }, null, 1));

const line = (f) => `${f.part} rule ${f.rule}, ${f.who}, ${f.where}${f.what ? `, ${f.what}` : ''}`;
console.log(`\ntable check: the train table`);
for (const part of parts) {
  const r = result[part];
  console.log(`  ${part} part: ${r.sittings} sittings in ${(r.ms / 1000).toFixed(1)} s; ${r.failures.length} failing lines`);
}
if (result.rules && result.rules.ms > 30_000) console.log(`  (the rules part is meant to take under 30 seconds: the machine is busy, or the rules got slow)`);

console.log(`\nrule   lines  what it asks`);
for (const rule of check.RULES) {
  if (!rule.parts.some((p) => parts.includes(p))) continue;
  const n = failures.filter((f) => String(f.rule) === String(rule.n)).length;
  console.log(`${String(rule.n).padEnd(6)} ${rule.report ? '    -' : String(n).padStart(5)}  ${rule.asks}${rule.report ? ' (a report)' : ''}`);
}
const notes = [...(result.rules?.notes ?? []), ...(result.dialog?.notes ?? [])];
if (notes.length) {
  console.log(`\nfigures (shown, never failed):`);
  for (const n of notes) console.log(`  rule ${n.rule}, ${n.where}: ${n.text}`);
}

const listed = known.filter((f) => parts.includes(f.part)).length;
console.log(`\nknown failures: ${listed} listed for ${parts.join(' and ')}; ${failures.length} found in this run.`);
for (const f of compared.fresh) console.log(`  NEW   ${line(f)}: ${f.found}\n        (${check.ruleWords(f.rule)})`);
for (const f of compared.gone) console.log(`  GONE  ${line(f)}: it passes now; take the line off tools/table/known/train.json`);
console.log(`report: ${join(OUT, 'report.json')}`);
const bad = compared.fresh.length + compared.gone.length;
console.log(bad ? `FAILED: ${compared.fresh.length} new, ${compared.gone.length} gone.` : has('--write-known') ? 'The known list now says what was found.' : 'The failures found are exactly the known list.');
process.exit(bad ? 1 : 0);
