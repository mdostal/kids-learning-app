#!/usr/bin/env node
/*
 * Capture the story shot list from a running site and add it to the build story.
 *
 *   npm run story:capture -- --label <name> [--url <url>] [--era <era-id>] [--title <text>] [--what <text>]
 *                            [--bypass-file <path>] [--date YYYY-MM-DD] [--slow <factor>] [--only 01-first-load,02-home]
 *                            [--target production|preview|local]
 *                            [--dry-run]
 *
 * - Opens the site in Chromium as the tablet: 1180x820, 2x, touch, service worker blocked.
 * - Shots: first load, home with the top bar, map, a place (from the map), sticker book, one game; and on
 *   builds that have them, a place's card, today's path and the grown-ups' gate.
 *   A screen an old or changed build does not have is skipped and noted in the entry.
 * - Saves JPGs (about 1280 wide, at most 250 KB) to docs/story/shots/<date>-<label>/ and adds a
 *   `capture` entry to docs/story/timeline.json. With --dry-run the JPGs are still saved, but the
 *   timeline is left alone and the entry is printed instead.
 * - The default URL is production. One run makes about three page loads; do not loop it.
 * - A protected Vercel preview: pass --bypass-file <file holding the protection bypass secret>
 *   (or set VERCEL_AUTOMATION_BYPASS_SECRET). It is sent as a header and never printed or written.
 *   The preview's address is not written to the timeline either; it is recorded as "preview".
 */
import { readFileSync } from 'node:fs';
import { writePage } from './page.mjs';
import { addEntry, captureToStory, eraForDate, isoDay, parseArgs, PRODUCTION_URL, readTimeline, targetOf, writeTimeline } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
if (!args.label || args.label === true || args.help) {
  console.error('usage: npm run story:capture -- --label <name> [--url <url>] [--era <id>] [--bypass-file <path>] [--dry-run]');
  process.exit(args.help ? 0 : 2);
}

const url = typeof args.url === 'string' ? args.url : PRODUCTION_URL;
const date = typeof args.date === 'string' ? args.date : isoDay(new Date());
const slow = Number(args.slow ?? 1) || 1;
const only = typeof args.only === 'string' ? args.only.split(',') : null;

let headers;
const secret = typeof args['bypass-file'] === 'string' ? readFileSync(args['bypass-file'], 'utf8').trim() : process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
if (secret) headers = { 'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' };

const timeline = readTimeline();
const era = typeof args.era === 'string' ? args.era : eraForDate(timeline, date);

console.log(`story capture: ${targetOf(url) === 'production' ? url : `the ${targetOf(url)} site given by --url`} -> shots/${date}-${args.label}/ (era ${era})`);
const { entry, result } = await captureToStory({
  url,
  label: String(args.label),
  date,
  era,
  title: typeof args.title === 'string' ? args.title : undefined,
  what: typeof args.what === 'string' ? args.what : undefined,
  headers,
  slow,
  only,
});

// --target production|preview|local: say what the site is when the host alone does not (another app's production).
if (['production', 'preview', 'local'].includes(String(args.target))) entry.target = String(args.target);

if (!entry.pictures.length) {
  console.error('no screen was captured; the timeline is unchanged');
  process.exit(1);
}
if (args['dry-run']) {
  console.log(JSON.stringify(entry, null, 2));
} else {
  writeTimeline(addEntry(readTimeline(), entry));
  writePage();
  console.log(`added ${entry.id} to docs/story/timeline.json (${result.taken.length} shots, ${result.skipped.length} skipped); page updated`);
}
