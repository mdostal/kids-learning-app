import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * The game stays wide (backlog t-125, docs/dev.md "The game stays wide"): on a turned page the browser's own
 * places, rectangles and window units count from the glass. Code asks src/ui/stayWide.ts and styles use --vw,
 * --vh, --dvh and --safe-*. This fails for a new place that does not.
 */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).map((f) => join('src', f).replaceAll('\\', '/'));
const read = (f: string): string => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
/** Never on a turned page: the developers' two text pages, and an exported report that is a page of its own. */
const APART = ['src/ui/soundAuditStudio.ts', 'src/ui/voiceStudio/voiceStudioPage.ts', 'src/core/feedback.ts'];

function found(list: string[], what: RegExp): string[] {
  return list.flatMap((f) =>
    read(f)
      .split('\n')
      .flatMap((l, i) => (!/^\s*(\/\/|\*)/.test(l) && what.test(l) ? [`${f}:${i + 1} ${l.trim().slice(0, 110)}`] : [])),
  );
}

describe('nothing reads the glass behind the turned page', () => {
  it('places and rectangles come from src/ui/stayWide.ts', () => {
    const code = files.filter((f) => f.endsWith('.ts') && !APART.includes(f) && !/src\/(ui|core)\/stayWide\.ts$/.test(f));
    const raw = found(code, /\.(clientX|clientY|pageX|pageY)\b|getBoundingClientRect|elementFromPoint|\binner(Width|Height)\b|visualViewport/);
    // The size a feedback note reports is the window's own.
    expect(raw.filter((l) => !l.startsWith('src/ui/feedbackCapture.ts'))).toEqual([]);
  });

  it('styles use the page\'s units', () => {
    const styles = files.filter((f) => /\.(css|ts)$/.test(f) && !APART.includes(f) && f !== 'src/style.css');
    expect(found(styles, /\d(vw|vh|dvh|svh|lvh|vmin|vmax)\b|env\(safe-area/)).toEqual([]);
    const main = read('src/style.css');
    const after = main.slice(main.indexOf('#parent {'));
    expect(after.match(/\d(vw|vh|dvh|svh|lvh|vmin|vmax)\b|env\(safe-area/g)).toBeNull();
  });

  it('a media query about width or height says what it means on a turned page', () => {
    const queries = files.filter((f) => f.endsWith('.css')).flatMap((f) => [...read(f).matchAll(/@media[^{]*(width|height)[^{]*\{/g)].map((m) => `${f}: ${m[0]}`));
    expect(queries.length).toBeGreaterThan(4);
    expect(queries.filter((q) => !q.includes('(orientation: portrait) and (pointer: coarse)'))).toEqual([]);
  });

  it('no picture asks to turn the tablet', () => {
    expect(readFileSync('index.html', 'utf8')).not.toContain('id="rotate"');
  });
});
