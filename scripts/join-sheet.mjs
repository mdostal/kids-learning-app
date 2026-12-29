#!/usr/bin/env node
/**
 * Close-ups of every inside join of the open block of the home map, for looking at.
 *
 *   node scripts/join-sheet.mjs [--target local|dev|prod|<url>] [--out <dir>]
 *
 * `local` (the default) reads public/; any other target reads the files that site serves, so the
 * sheet shows what a device gets. For each of the joins (17 in a block of 3 x 4) it writes one picture: both tiles side by
 * side at the large size, cut to a band 300 px either side of the join, along its whole length.
 * index.html shows them all. A script cannot tell a streak from a tree: someone has to look
 * (docs/dev.md, release rule). Why this exists: tools/lantern/world/README.md, "Restoring a block".
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { OPEN_BLOCK } from '../src/core/lantern/tileBlocks.ts';

const SITES = {
  dev: 'https://kids-learning-app-git-dev-mathew-dostals-projects.vercel.app',
  prod: 'https://kids-learning-app-jade.vercel.app',
};
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const target = arg('--target', 'local');
const out = arg('--out', process.env.JOIN_SHEET_DIR);
if (!out) {
  console.error('Say where the pictures go: --out <dir> (or JOIN_SHEET_DIR).');
  process.exit(2);
}
const base = target === 'local' ? null : (SITES[target] ?? target).replace(/\/$/, '');
const W = 2752;
const H = 1536;
const BAND = 300;

async function tile(col, row) {
  const path = `assets/lantern/worlds/tiles2x/c${col}r${row}.webp`;
  let bytes;
  if (!base) bytes = await readFile(join('public', path));
  else {
    const headers = process.env.VERCEL_AUTOMATION_BYPASS_SECRET ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET } : {};
    const res = await fetch(`${base}/${path}`, { headers });
    if (!res.ok) throw new Error(`${path}: ${res.status} from ${base}`);
    bytes = Buffer.from(await res.arrayBuffer());
  }
  const meta = await sharp(bytes).metadata();
  if (meta.width !== W || meta.height !== H) throw new Error(`${path} is ${meta.width} x ${meta.height}, not ${W} x ${H}`);
  return bytes;
}

await mkdir(out, { recursive: true });
const made = [];
const [firstCol, lastCol] = OPEN_BLOCK.cols;
const [firstRow, lastRow] = OPEN_BLOCK.rows;
for (let col = firstCol; col <= lastCol; col++) {
  for (let row = firstRow; row <= lastRow; row++) {
    // the join below this tile, and the join to its right
    if (row < lastRow) {
      const [a, b] = await Promise.all([tile(col, row), tile(col, row + 1)]);
      const top = await sharp(a).extract({ left: 0, top: H - BAND, width: W, height: BAND }).toBuffer();
      const bottom = await sharp(b).extract({ left: 0, top: 0, width: W, height: BAND }).toBuffer();
      const name = `below-c${col}r${row}.jpg`;
      await sharp({ create: { width: W, height: BAND * 2, channels: 3, background: '#fff' } })
        .composite([{ input: top, left: 0, top: 0 }, { input: bottom, left: 0, top: BAND }])
        .jpeg({ quality: 90 })
        .toFile(join(out, name));
      made.push({ name, what: `c${col}r${row} above c${col}r${row + 1}: the join runs across the middle` });
    }
    if (col < lastCol) {
      const [a, b] = await Promise.all([tile(col, row), tile(col + 1, row)]);
      const left = await sharp(a).extract({ left: W - BAND, top: 0, width: BAND, height: H }).toBuffer();
      const right = await sharp(b).extract({ left: 0, top: 0, width: BAND, height: H }).toBuffer();
      const name = `right-of-c${col}r${row}.jpg`;
      await sharp({ create: { width: BAND * 2, height: H, channels: 3, background: '#fff' } })
        .composite([{ input: left, left: 0, top: 0 }, { input: right, left: BAND, top: 0 }])
        .jpeg({ quality: 90 })
        .toFile(join(out, name));
      made.push({ name, what: `c${col}r${row} left of c${col + 1}r${row}: the join runs down the middle` });
    }
  }
}
const page = `<!doctype html><meta charset="utf-8"><title>Join close-ups (${target})</title>
<style>body{font:16px system-ui;margin:24px;background:#f4f1ea;color:#222}figure{margin:0 0 28px}img{max-width:100%;border:1px solid #ccc;background:#fff}figcaption{margin:6px 0}</style>
<h1>Join close-ups of the open block (${target})</h1>
<p>${made.length} joins, each at the large tile size. Look for streaks, doubled or sliced things, straight hazy lines and things cut off in a line.</p>
${made.map((m) => `<figure><figcaption>${m.what}</figcaption><img loading="lazy" src="${m.name}"></figure>`).join('\n')}`;
await writeFile(join(out, 'index.html'), page);
await writeFile(join(out, 'report.json'), JSON.stringify({ target, joins: made }, null, 2));
console.log(`${made.length} join close-ups in ${out} (open index.html and look at each)`);
if (made.length !== 12) process.exit(1);
