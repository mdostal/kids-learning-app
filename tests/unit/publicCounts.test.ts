import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allActivities, WORLDS } from '../../src/core/worlds';

// The README, the site and the press feed state the same counts, taken from the code.
// Dated build-history stories (stories.html, the feed's timeline) keep the numbers of their day.
const PAGES = ['README.md', 'website/index.html', 'website/press.html', 'website/engineering.html'];
const FEED = JSON.parse(readFileSync('website/data/ramble-hollow.json', 'utf8')) as { metrics: Record<string, number> };

const activities = WORLDS.reduce((n, w) => n + allActivities(w).length, 0);
const spokenLines = readdirSync('content/lines')
  .filter((f) => f.endsWith('.json'))
  .reduce((n, f) => n + Object.keys((JSON.parse(readFileSync(`content/lines/${f}`, 'utf8')) as { lines?: object }).lines ?? {}).length, 0);

describe('public counts', () => {
  it('the feed matches the code', () => {
    expect(FEED.metrics.worlds).toBe(WORLDS.length);
    expect(FEED.metrics.activities).toBe(activities);
    expect(FEED.metrics.spokenLines).toBe(spokenLines);
  });

  it('every page names the same number of worlds and activities', () => {
    for (const page of PAGES) {
      const text = readFileSync(page, 'utf8');
      const named = [...text.matchAll(/(\d[\d,]*) (?:voice-guided )?(?:learning )?(?:activities|games)\b/gi)]
        .map((m) => Number(m[1].replace(/,/g, '')))
        // "19 games" in one world's card is a per-world count, not the total.
        .filter((n) => n > 50);
      expect(named.length, page).toBeGreaterThan(0);
      for (const n of named) expect(n, page).toBe(activities);
      for (const m of text.matchAll(/(\d+) (?:painted )?worlds\b/gi)) expect(Number(m[1]), page).toBe(WORLDS.length);
    }
  });

  it('spoken-line claims do not overstate the lines on file', () => {
    for (const page of PAGES) {
      for (const m of readFileSync(page, 'utf8').matchAll(/(\d[\d,]*)\+? (?:offline )?spoken lines/gi)) {
        const n = Number(m[1].replace(/,/g, ''));
        expect(n, page).toBeLessThanOrEqual(spokenLines);
        expect(n, page).toBeGreaterThan(spokenLines * 0.9);
      }
    }
  });
});
