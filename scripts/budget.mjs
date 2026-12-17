/*
 * Install budget (PANT-2667, docs/plan/arrival-clip-and-exit-moments.md §3.3).
 *
 *   1. every file in the built service worker's precache list (dist/sw.js), added up once each,
 *      is at most 55 MB (57,671,680 bytes): what a new device downloads to play offline
 *   2. the arrival assets of each hub (assets/<hub>/arrival/*: clip, landing frame, Lite layers)
 *      are at most 2 MB together
 *
 * Prints the exact totals, since the headroom is thin. Runs after `vite build` in `npm run build`.
 *
 *   node scripts/budget.mjs [dist]     dist defaults to dist
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BUDGET = {
  maxBytes: 55 * 1024 * 1024,
  maxArrivalBytesPerHub: 2 * 1024 * 1024,
};

const ARRIVAL_DIR = /^assets\/([^/]+)\/arrival\//;

/** The precache list's file names, in order and without repeats, from the text of a built sw.js. */
export function precacheUrls(sw) {
  return [...new Set([...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]))];
}

/** Totals for a list of `{ url, bytes }`: all of it, and the arrival assets of each hub. */
export function tally(files) {
  const arrival = {};
  let bytes = 0;
  for (const f of files) {
    bytes += f.bytes;
    const hub = ARRIVAL_DIR.exec(f.url)?.[1];
    if (hub) arrival[hub] = (arrival[hub] ?? 0) + f.bytes;
  }
  return { files: files.length, bytes, arrival };
}

/** What is over the budget; empty when it passes. */
export function budgetProblems(t) {
  const out = [];
  // An empty list means sw.js was not read right (say, a new Workbox output format), not a 0-byte install.
  if (t.files === 0) out.push('no precache urls found in sw.js');
  if (t.bytes > BUDGET.maxBytes) out.push(`install ${mb(t.bytes)}, want <= ${mb(BUDGET.maxBytes)}`);
  for (const [hub, bytes] of Object.entries(t.arrival)) {
    if (bytes > BUDGET.maxArrivalBytesPerHub) out.push(`${hub} arrival ${mb(bytes)}, want <= ${mb(BUDGET.maxArrivalBytesPerHub)}`);
  }
  return out;
}

export const mb = (bytes) => `${(bytes / 1048576).toFixed(2)} MB`;

function main(dist) {
  const swPath = join(dist, 'sw.js');
  if (!existsSync(swPath)) {
    console.error(`budget: ${swPath} not found; run vite build first`);
    process.exit(1);
  }
  const urls = precacheUrls(readFileSync(swPath, 'utf8'));
  const t = tally(urls.map((url) => ({ url, bytes: statSync(join(dist, url)).size })));
  const hubs = Object.entries(t.arrival).map(([hub, bytes]) => `${hub} ${bytes} bytes (${mb(bytes)})`);
  console.log(`budget: install ${t.files} files, ${t.bytes} bytes (${mb(t.bytes)}) of ${mb(BUDGET.maxBytes)}; headroom ${mb(BUDGET.maxBytes - t.bytes)}`);
  console.log(`budget: arrival assets ${hubs.length ? hubs.join(', ') : 'none in the install yet'}`);
  const problems = budgetProblems(t);
  if (problems.length) {
    for (const p of problems) console.error(`budget: fail: ${p}`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2] ?? 'dist');
