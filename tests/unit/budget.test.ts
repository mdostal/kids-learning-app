import { describe, expect, it } from 'vitest';
import { BUDGET, budgetProblems, precacheUrls, tally } from '../../scripts/budget.mjs';

/**
 * The install budget (scripts/budget.mjs, PANT-2667): the precache list is read from the built
 * sw.js, added up once per file, and held to 55 MB, with each hub's arrival assets held to 2 MB.
 */
const MB = 1024 * 1024;

describe('install budget', () => {
  it('reads every precache url once from a built sw.js', () => {
    const sw = 'precacheAndRoute([{url:"index.html",revision:"a"},{url:"assets/index-x1.js",revision:null},{url:"index.html",revision:"a"}])';
    expect(precacheUrls(sw)).toEqual(['index.html', 'assets/index-x1.js']);
  });

  it('is exactly 55 MB and 2 MB per hub', () => {
    expect(BUDGET.maxBytes).toBe(57_671_680);
    expect(BUDGET.maxArrivalBytesPerHub).toBe(2 * MB);
  });

  it('adds up the arrival assets of each hub on their own', () => {
    const t = tally([
      { url: 'index.html', bytes: 1000 },
      { url: 'assets/lantern/arrival/lantern-hollow.mp4', bytes: 1_363_149 },
      { url: 'assets/lantern/arrival/landing.webp', bytes: 83_886 },
      { url: 'assets/lantern/worlds/tiles/c0r0.webp', bytes: 2 * MB },
    ]);
    expect(t.files).toBe(4);
    expect(t.bytes).toBe(1000 + 1_363_149 + 83_886 + 2 * MB);
    expect(t.arrival).toEqual({ lantern: 1_363_149 + 83_886 });
    expect(budgetProblems(t)).toEqual([]);
  });

  it('fails an empty precache list instead of passing it as a 0-byte install', () => {
    expect(budgetProblems(tally(precacheUrls('precacheAndRoute(self.__WB_MANIFEST)').map((url) => ({ url, bytes: 0 }))))).toEqual([
      'no precache urls found in sw.js',
    ]);
  });

  it('passes at the cap and fails one byte over it', () => {
    expect(budgetProblems({ files: 1, bytes: BUDGET.maxBytes, arrival: {} })).toEqual([]);
    expect(budgetProblems({ files: 1, bytes: BUDGET.maxBytes + 1, arrival: {} })).toHaveLength(1);
  });

  it('fails a hub whose arrival assets are over 2 MB, even with room left overall', () => {
    const problems = budgetProblems({ files: 3, bytes: 10 * MB, arrival: { lantern: 1.85 * MB, frost: 2.1 * MB } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('frost');
  });
});
