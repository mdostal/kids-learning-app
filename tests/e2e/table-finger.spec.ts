import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, SCALE, test, waitFor, type Page } from './test';
import { runFingerPart, type FingerResult } from '../../tools/table/core/fingerPart';
import { compare, knownText, rewritten, type KnownFile } from '../../tools/table/core/known';
import { keyOf, type Failure } from '../../tools/table/core/types';
import { fingerTable, fromTheSign, STARTS } from '../../tools/table/train/finger';

/*
 * The finger part of the table check (docs/dev.md "The table check"): the train table in a real
 * browser, pressed with real touches. A one-frame tap, presses held 30, 150 and 800 ms, slides of
 * 20, 60 and 300 px, a double tap and two fingers at once, in each of its four states, at the two
 * tablet sizes. What it finds must be exactly the finger lines of tools/table/known/train.json:
 * a failure that is not listed fails, and so does a listed line that now passes.
 *
 *   TABLE_WRITE_KNOWN=1   write what was found into the list instead of comparing
 *   TABLE_OUT=<folder>    where the reports and the name-it sheets go (default: the test's own folder)
 *
 * The small form (844 by 390) runs the same touches as a report: it prints what it finds and
 * cannot fail.
 */
const KNOWN = 'tools/table/known/train.json';
const TABLETS = [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
];
const SMALL = { width: 844, height: 390 };
const sizeOf = (v: { width: number; height: number }) => `${v.width}x${v.height}`;
const SIGN = 'from the sign';

const known = (): KnownFile => JSON.parse(readFileSync(KNOWN, 'utf8')) as KnownFile;
const lines = (list: readonly Failure[]) => list.map((f) => `  rule ${f.rule} | ${f.who} | ${f.where} | ${f.what ?? ''}\n      ${f.found}`).join('\n');

/** Hold what one state found against its lines of the list (or write them, when asked). */
function settle(where: string, found: readonly Failure[]) {
  const mine = (line: Failure) => line.part === 'finger' && line.where === where;
  const file = known();
  if (process.env.TABLE_WRITE_KNOWN) {
    writeFileSync(KNOWN, knownText(file.about, rewritten(file.failures, found, mine)));
    return;
  }
  const { fresh, gone } = compare(found, file.failures, mine);
  expect(fresh, `NEW: the table fails these and the known list does not have them. Fix the table; do not add the lines.\n${lines(fresh)}\n`).toEqual([]);
  expect(gone, `GONE: these lines of the known list pass now. Take them out of ${KNOWN} (TABLE_WRITE_KNOWN=1 does it).\n${lines(gone)}\n`).toEqual([]);
}

function report(folder: string, name: string, result: unknown) {
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/${name}.json`, JSON.stringify(result, null, 2) + '\n');
}

// Each test opens its own page and keeps to its own lines of the list, so they can run side by side;
// when the list is being written they take turns.
test.describe.configure({ mode: process.env.TABLE_WRITE_KNOWN ? 'default' : 'parallel' });

const errorsOf = (page: Page): (() => string[]) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return () => errors;
};

for (const size of TABLETS) {
  test.describe(`the train table under real fingers at ${sizeOf(size)}`, () => {
    test.use({ viewport: size });

    test('rule 1: it opens from its sign under a press held 800 ms', async ({ page }, info) => {
      test.setTimeout(waitFor(180_000));
      const where = `${sizeOf(size)} ${SIGN}`;
      const opened = await fromTheSign(page);
      const found: Failure[] = opened ? [] : [{ part: 'finger', rule: 1, who: 'finger', where, found: 'the sign was pressed for 800 ms and the table did not open' }];
      report(process.env.TABLE_OUT ?? info.outputDir, `${sizeOf(size)}-sign`, { where, failures: found });
      settle(where, found);
    });

    for (const start of STARTS) {
      test(`${start.id}: taps, held presses, slides, two fingers, and the way home`, async ({ page }, info) => {
        test.setTimeout(waitFor(600_000));
        const out = process.env.TABLE_OUT ?? info.outputDir;
        const result = await runFingerPart(page, fingerTable, start.id, { size: sizeOf(size), patience: SCALE, errors: errorsOf(page), sheet: `${out}/name-it/${sizeOf(size)}-${start.id}` });
        report(out, `${sizeOf(size)}-${start.id}`, result);
        for (const n of result.notes) info.annotations.push({ type: `rule ${n.rule}`, description: n.text });
        settle(result.where, result.failures);
      });
    }
  });
}

test.describe(`the train table under real fingers at ${sizeOf(SMALL)}: a report, it cannot fail`, () => {
  test.use({ viewport: SMALL });
  for (const start of STARTS) {
    test(`${start.id}: what the small form does`, async ({ page }, info) => {
      test.setTimeout(waitFor(600_000));
      const out = process.env.TABLE_OUT ?? info.outputDir;
      let result: FingerResult | { where: string; stopped: string };
      try {
        result = await runFingerPart(page, fingerTable, start.id, { size: sizeOf(SMALL), patience: SCALE, errors: errorsOf(page) });
      } catch (e) {
        result = { where: `${sizeOf(SMALL)} ${start.id}`, stopped: String((e as Error)?.message ?? e).slice(0, 400) };
      }
      report(out, `${sizeOf(SMALL)}-${start.id}`, result);
      const said = 'failures' in result ? `${result.failures.length} failing line(s)\n${lines(result.failures)}` : `the run stopped: ${result.stopped}`;
      info.annotations.push({ type: 'report', description: said });
      console.log(`[table check] ${result.where} (a report): ${said}`);
    });
  }
});

test('every finger line of the known list is for a size and a state this file asks', () => {
  const asked = new Set(TABLETS.flatMap((size) => [SIGN, ...STARTS.map((s) => s.id)].map((state) => `${sizeOf(size)} ${state}`)));
  const strays = known().failures.filter((f) => f.part === 'finger' && !asked.has(f.where));
  expect(strays.map(keyOf)).toEqual([]);
});
