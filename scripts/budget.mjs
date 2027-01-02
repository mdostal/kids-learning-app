/*
 * Install budget (PANT-2667, docs/plan/arrival-clip-and-exit-moments.md §3.3).
 *
 *   1. every file in the built service worker's precache list (dist/sw.js), added up once each,
 *      is at most 55 MB (57,671,680 bytes): what a new device downloads to play offline
 *   2. the arrival assets of each hub (assets/<hub>/arrival/*: clip, landing frame, Lite layers)
 *      are at most 2 MB together
 *   3. every map tile of open land, normal and large, is in the install or in its background pack
 *      (scripts/packs.mjs): never in both, never in neither. Large tiles of closed land are not in the repo
 *
 * Prints the first download by kind (voice, place pictures, map tiles, code...), biggest first, then
 * the exact total and the room left under the limit, so every build says where the size goes. Each
 * pack follows with its files and size: they arrive after the first download.
 * Runs after `vite build` in `npm run build`.
 *
 *   node scripts/budget.mjs [dist]     dist defaults to dist
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PACK_FOLDERS, PACK_ROOT, readPackList, tilesOf } from './packs.mjs';

export const BUDGET = {
  maxBytes: 55 * 1024 * 1024,
  maxArrivalBytesPerHub: 2 * 1024 * 1024,
};

const ARRIVAL_DIR = /^assets\/([^/]+)\/arrival\//;

/** The precache list's file names, in order and without repeats, from the text of a built sw.js. */
export function precacheUrls(sw) {
  return [...new Set([...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]))];
}

/**
 * What a file of the first download is, by where it lives: the first rule that fits. Anything else
 * (small art, critters, props, panels) is "other".
 */
const KIND_RULES = [
  ['voice', /^audio\/voice\//],
  ['music', /^audio\/music\//],
  ['place pictures', /^assets\/[^/]+\/places\//],
  ['map tiles', /^assets\/[^/]+\/worlds\//],
  ['plush', /^assets\/[^/]+\/plush\//],
  ['signs', /^assets\/[^/]+\/signs\//],
  ['sticker pages', /^assets\/[^/]+\/sticker-play\//],
  ['the fly-in', ARRIVAL_DIR],
  ['icons', /^icons\/|^favicon\.ico$/],
  ['code', /\.(js|css|html|webmanifest)$/],
];
/** Every kind the print-out can name. */
export const KINDS = [...KIND_RULES.map(([kind]) => kind), 'other'];

/** The kind of one file of the first download, by its path in the build. */
export function kindOf(url) {
  return KIND_RULES.find(([, re]) => re.test(url))?.[0] ?? 'other';
}

/** Totals for a list of `{ url, bytes }`: all of it, each kind (`{ files, bytes }`), and the arrival assets of each hub. */
export function tally(files) {
  const arrival = {};
  const kinds = {};
  let bytes = 0;
  for (const f of files) {
    bytes += f.bytes;
    const hub = ARRIVAL_DIR.exec(f.url)?.[1];
    if (hub) arrival[hub] = (arrival[hub] ?? 0) + f.bytes;
    const kind = (kinds[kindOf(f.url)] ??= { files: 0, bytes: 0 });
    kind.files++;
    kind.bytes += f.bytes;
  }
  return { files: files.length, bytes, arrival, kinds };
}

/** The print-out: one line a kind, biggest first, then the total and the room left under the limit. */
export function budgetReport(t) {
  const rows = Object.entries(t.kinds ?? {}).sort((a, b) => b[1].bytes - a[1].bytes);
  const room = BUDGET.maxBytes - t.bytes;
  return [
    'budget: the first download, by kind',
    ...rows.map(([kind, k]) => `budget:   ${kind.padEnd(14)} ${String(k.files).padStart(3)} ${k.files === 1 ? 'file ' : 'files'} ${mb(k.bytes).padStart(8)}`),
    `budget: total ${t.files} files, ${t.bytes} bytes (${mb(t.bytes)}) of ${mb(BUDGET.maxBytes)}`,
    room >= 0 ? `budget: room left ${mb(room)}` : `budget: over the limit by ${mb(-room)}`,
  ];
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

/** The background packs of a build: a line for each, and every file of theirs that is in the wrong place. */
function checkPacks(dist, urls) {
  const lines = [];
  const problems = [];
  const open = tilesOf('OPEN_BLOCK');
  // The village's tile is a picture of its own (worlds/winter-isometric-map.jpg).
  const core = tilesOf('CORE_BLOCK').filter((t) => t !== 'c0r0').map((t) => `${PACK_ROOT}${PACK_FOLDERS.land}/${t}.webp`);
  for (const { id, files } of readPackList()) {
    const bytes = files.reduce((n, f) => n + f.size, 0);
    lines.push(`budget: the pack "${id}", after the first download: ${files.length} files, ${mb(bytes)}`);
    const folder = `${PACK_ROOT}${PACK_FOLDERS[id]}/`;
    const onSite = readdirSync(join(dist, folder)).map((f) => folder + f);
    const inPack = new Set(files.map((f) => PACK_ROOT + f.path));
    for (const f of onSite) {
      if (inPack.has(f) && urls.includes(f)) problems.push(`${f} is in the install and in the pack "${id}"`);
      // The normal tiles of closed land are on the site for ?world=all only.
      const closed = id === 'land' && /^c-?\d+r-?\d+\.webp$/.test(f.slice(folder.length)) && !open.includes(f.slice(folder.length, -5));
      if (!inPack.has(f) && !urls.includes(f) && !closed) problems.push(`${f} is in neither the install nor the pack "${id}" (a large tile of land that is not open?)`);
    }
    for (const f of inPack) if (!onSite.includes(f)) problems.push(`${f} is in the pack "${id}" but not in the build`);
    if (id === 'land') for (const f of core) if (!onSite.includes(f)) problems.push(`${f} is a tile of the core but not in the build`);
  }
  return { lines, problems };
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
  for (const line of budgetReport(t)) console.log(line);
  console.log(`budget: arrival assets ${hubs.length ? hubs.join(', ') : 'none in the install yet'}`);
  const packs = checkPacks(dist, urls);
  for (const line of packs.lines) console.log(line);
  const problems = [...budgetProblems(t), ...packs.problems];
  if (problems.length) {
    for (const p of problems) console.error(`budget: fail: ${p}`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2] ?? 'dist');
