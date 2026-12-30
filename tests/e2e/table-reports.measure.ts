import { mkdirSync, writeFileSync } from 'node:fs';
import { SCALE, test, waitFor } from './test';
import { nameSheet, runFingerPart, type FingerResult } from '../../tools/table/core/fingerPart';
import { fingerTable, STARTS } from '../../tools/table/train/finger';

/*
 * The two reports of the train table's finger check (docs/dev.md "The table check"). They are
 * shown and cannot fail, so they are not part of the test run: a measuring tool.
 *
 *   E2E_MEASURE=1 E2E_MEASURE_OUT=<folder> npx playwright test table-reports.measure.ts
 *
 * The small form (844 by 390, a phone on its side): the same real touches as the finger part, in
 * each state, with what they find written out (<folder>/844x390-<state>.json and the test's own
 * notes). The table is not laid out for this size yet, so the lines are for reading, not for the
 * known list.
 *
 * Name it (report 24): a picture of every button with a number and no name, in each state at
 * 1180 by 820 (<folder>/name-it/<state>/sheet.html, key.json), for a reader who is not told them.
 */
const OUT = process.env.E2E_MEASURE_OUT ?? 'test-results/table-reports';
const SMALL = { width: 844, height: 390 };
const MAIN = { width: 1180, height: 820 };
const sizeOf = (v: { width: number; height: number }) => `${v.width}x${v.height}`;

test.describe(`the train table under real fingers at ${sizeOf(SMALL)}: a report`, () => {
  test.use({ viewport: SMALL });
  for (const start of STARTS) {
    test(`${start.id}: what the small form does`, async ({ page }, info) => {
      test.setTimeout(waitFor(600_000));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      let result: FingerResult | { where: string; stopped: string };
      try {
        result = await runFingerPart(page, fingerTable, start.id, { size: sizeOf(SMALL), patience: SCALE, errors: () => errors });
      } catch (e) {
        result = { where: `${sizeOf(SMALL)} ${start.id}`, stopped: String((e as Error)?.message ?? e).slice(0, 400) };
      }
      mkdirSync(OUT, { recursive: true });
      writeFileSync(`${OUT}/${sizeOf(SMALL)}-${start.id}.json`, JSON.stringify(result, null, 2) + '\n');
      const said = 'failures' in result ? `${result.failures.length} failing line(s)\n${result.failures.map((f) => `  rule ${f.rule} | ${f.who} | ${f.what ?? ''}${f.things ? ' (' + f.things.join(', ') + ')' : ''}\n      ${f.found}`).join('\n')}` : `the run stopped: ${result.stopped}`;
      info.annotations.push({ type: 'report', description: said });
      console.log(`[table check] ${result.where} (a report): ${said}`);
    });
  }
});

test.describe('name it: a sheet of every button', () => {
  test.use({ viewport: MAIN });
  test('each state, with the words under the pictures left off', async ({ page }) => {
    test.setTimeout(waitFor(300_000));
    for (const [i, start] of STARTS.entries()) {
      if (i === 0) await fingerTable.open(page, start.id);
      else await fingerTable.again(page, start.id);
      await nameSheet(page, fingerTable, `${OUT}/name-it/${start.id}`);
    }
  });
});
