import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { expect, SCALE, test, waitFor, type Page } from './test';
import { runFingerPart, runReach } from '../../tools/table/core/fingerPart';
import { comparedText, readKnown, settleKnown, stageFirstList, takeStagedFirstList } from '../../tools/table/core/known';
import { keyOf, type Failure } from '../../tools/table/core/types';
import { fingerTable, fromTheSign, STARTS } from '../../tools/table/train/finger';
import { ABOUT } from '../../tools/table/train/starts';

/*
 * The finger part of the table check (docs/dev.md "The table check"): the train table in a real
 * browser, pressed with real touches. At 1180 by 820, in each of its four states: a one-frame tap
 * and a press that slides 20 px on every button and a few squares, presses held 30, 150 and 800 ms
 * once for each sort of thing, slides of 60 and 300 px, a double tap, two fingers at once, the
 * button that leaves pressed in the wait after a lesson and during a ride, and a blind child's
 * sixty presses. At 1024 by 768 only what depends on the size is asked again: that the table
 * opens, and that every square and button can be reached and is big enough (rules 1, 4 and 5).
 *
 * What it finds must be exactly tools/table/known/train-finger.json: a failure that is not listed
 * fails, so does a listed line that now passes, and so does a button that fails and is not named
 * on its line.
 *
 *   TABLE_OUT=<folder>         where the reports go (default: the test's own folder)
 *   TABLE_WRITE_KNOWN=1        make the list shorter: take off the lines and the names that pass
 *                              now. It never adds one; a new failure still fails.
 *   TABLE_TAKE_FIRST_LIST=1    TAKE THE FIRST LIST: write what is found as the list. Done once.
 *                              It refuses when the list is already there.
 *
 * The small form (844 by 390) and the name-it sheets are reports and are not part of this run:
 * tests/e2e/table-reports.measure.ts.
 */
const KNOWN = 'tools/table/known/train-finger.json';
const MAIN = { width: 1180, height: 820 };
const SECOND = { width: 1024, height: 768 };
const sizeOf = (v: { width: number; height: number }) => `${v.width}x${v.height}`;
const SIGN = 'from the sign';
const FIRST = !!process.env.TABLE_TAKE_FIRST_LIST;
const SHRINK = !!process.env.TABLE_WRITE_KNOWN;
/** Where the pieces of a first list wait until every test has put its own down. */
const STAGE = `${process.env.TABLE_OUT ?? 'test-results/table-finger'}/first-list`;
/** Every size and state this file asks: a line of the list is for one of them. */
const ASKED = [MAIN, SECOND].flatMap((size) => [SIGN, ...STARTS.map((s) => s.id)].map((state) => `${sizeOf(size)} ${state}`));

/** Hold what one state found against its lines of the list (or put it by, when the first list is being taken). */
function settle(where: string, found: readonly Failure[]) {
  if (FIRST) return stageFirstList(STAGE, where, found);
  const compared = settleKnown(KNOWN, found, (line) => line.where === where, { shrink: SHRINK });
  const said = comparedText(compared, KNOWN).join('\n');
  expect(said, `The finger lines found for ${where} are not exactly the known list.\nNEW or WORSE: fix the table; a line is never added to the list.\nGONE: it passes now; TABLE_WRITE_KNOWN=1 takes it off.\n${said}\n`).toBe('');
}

function report(folder: string, name: string, result: unknown) {
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/${name}.json`, JSON.stringify(result, null, 2) + '\n');
}

// Each test opens its own page and keeps to its own lines of the list, so they can run side by side;
// when the list is being written they take turns.
test.describe.configure({ mode: FIRST || SHRINK ? 'default' : 'parallel' });

const errorsOf = (page: Page): (() => string[]) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return () => errors;
};

if (FIRST) {
  test('TAKE THE FIRST LIST: only when there is none', () => {
    expect(existsSync(KNOWN), `REFUSED: ${KNOWN} is already there. A first list is taken once. A failure that is not on the list is fixed in the table, not added to the list.`).toBe(false);
    rmSync(STAGE, { recursive: true, force: true });
  });
}

function opensFromItsSign(size: { width: number; height: number }) {
  test('rule 1: it opens from its sign under a press held 800 ms', async ({ page }, info) => {
    test.setTimeout(waitFor(180_000));
    const where = `${sizeOf(size)} ${SIGN}`;
    const opened = await fromTheSign(page);
    const found: Failure[] = opened ? [] : [{ part: 'finger', rule: 1, who: 'finger', where, found: 'the sign was pressed for 800 ms and the table did not open' }];
    report(process.env.TABLE_OUT ?? info.outputDir, `${sizeOf(size)}-sign`, { where, failures: found });
    settle(where, found);
  });
}

test.describe(`the train table under real fingers at ${sizeOf(MAIN)}`, () => {
  test.use({ viewport: MAIN });
  opensFromItsSign(MAIN);

  for (const start of STARTS) {
    test(`${start.id}: taps, held presses, slides, two fingers, and the ways home`, async ({ page }, info) => {
      test.setTimeout(waitFor(300_000));
      const result = await runFingerPart(page, fingerTable, start.id, { size: sizeOf(MAIN), patience: SCALE, errors: errorsOf(page) });
      report(process.env.TABLE_OUT ?? info.outputDir, `${sizeOf(MAIN)}-${start.id}`, result);
      for (const n of result.notes) info.annotations.push({ type: `rule ${n.rule}`, description: n.text });
      settle(result.where, result.failures);
    });
  }
});

test.describe(`the train table at ${sizeOf(SECOND)}: only what depends on the size`, () => {
  test.use({ viewport: SECOND });
  opensFromItsSign(SECOND);

  test('rules 4 and 5 in every state: every square and button can be reached and is big enough', async ({ page }, info) => {
    test.setTimeout(waitFor(180_000));
    const results = await runReach(page, fingerTable, STARTS.map((s) => s.id), { size: sizeOf(SECOND) });
    report(process.env.TABLE_OUT ?? info.outputDir, `${sizeOf(SECOND)}-reach`, results);
    for (const result of results) settle(result.where, result.failures);
  });
});

if (FIRST) {
  test('TAKE THE FIRST LIST: write it, when every state has been asked', () => {
    const missing = ASKED.filter((where) => !existsSync(`${STAGE}/${where.replace(/[^\w.-]+/g, '_')}.json`));
    expect(missing, 'these states were not asked (their test failed): no list is written').toEqual([]);
    const lines = takeStagedFirstList(STAGE, KNOWN, ABOUT, new Date().toISOString().slice(0, 10));
    console.log(`\nTHE FIRST LIST IS TAKEN: ${lines} lines written to ${KNOWN}. From now on the list only gets shorter.`);
  });
} else {
  test('every line of the finger list is a finger line, for a size and a state this file asks', () => {
    const strays = readKnown(KNOWN).failures.filter((f) => f.part !== 'finger' || !ASKED.includes(f.where));
    expect(strays.map(keyOf)).toEqual([]);
  });
}
