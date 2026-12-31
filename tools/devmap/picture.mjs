#!/usr/bin/env node
/**
 * Draw the home map's walk graph over the painted world: every trail junction and edge, the
 * signs, games and friends, and (optionally) the paths drawn in a Dev Mode export.
 *
 *   npm run devmap:picture -- --out shot.png [--export content/devmap/exports/2026-12-19.json]
 *                              [--crop x,y,w,h] [--scale 0.5] [--ground]
 *
 * `--crop` is in painting px (the home painting's own pixels; tile c0r0 covers 0..1376 x 0..768).
 * The open block (4 x 4 tiles, c-2r-1 to c1r2) is stitched from public/assets/lantern/worlds.
 * Edges are cyan, junctions white dots, signs orange squares, games blue rings (second doors with their thing, dashed), friends purple,
 * drawn strokes red and comment pins orange circles. `--ground` outlines, dashed yellow, the painted
 * ground no trail may cross (src/core/lantern/paintedGround.ts: buildings, the pine stand, logs, rocks, water).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { loadLayout, ROOT } from './load.mjs';

const sharp = createRequire(join(ROOT, 'package.json'))('sharp');
const TILE = { w: 1376, h: 768 };
/** Tiles across and down: OPEN_BLOCK in src/core/lantern/tileBlocks.ts. */
const COLS = 4;
const ROWS = 4;
const ORIGIN = { x: -2 * TILE.w, y: -TILE.h };

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) out[a.slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
  }
  return out;
}

async function world() {
  const dir = join(ROOT, 'public/assets/lantern/worlds');
  const comps = [];
  for (let r = -1; r < ROWS - 1; r++) {
    for (let c = -2; c < COLS - 2; c++) {
      const file = c === 0 && r === 0 ? join(dir, 'winter-isometric-map.jpg') : join(dir, `tiles/c${c}r${r}.webp`);
      comps.push({ input: await sharp(file).resize(TILE.w, TILE.h, { fit: 'fill' }).toBuffer(), left: (c + 2) * TILE.w, top: (r + 1) * TILE.h });
    }
  }
  return sharp({ create: { width: TILE.w * COLS, height: TILE.h * ROWS, channels: 3, background: '#8894a8' } }).composite(comps).png().toBuffer();
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function overlaySvg(layout, exp, opts = {}) {
  const W = TILE.w * COLS;
  const H = TILE.h * ROWS;
  const X = (p) => (p.x - ORIGIN.x).toFixed(1);
  const Y = (p) => (p.y - ORIGIN.y).toFixed(1);
  const parts = [];
  const label = opts.labels !== false;
  if (opts.ground) {
    for (const g of layout.ground ?? []) {
      parts.push(`<polygon fill="#ffd400" fill-opacity="0.12" stroke="#ffd400" stroke-width="3" stroke-dasharray="10 6" points="${g.outline.map((p) => `${X(p)},${Y(p)}`).join(' ')}"/>`);
    }
  }
  if (exp?.strokes) {
    for (const s of exp.strokes) {
      parts.push(`<polyline fill="none" stroke="#ff2d3a" stroke-opacity="0.85" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" points="${s.points.map((p) => `${X(p)},${Y(p)}`).join(' ')}"/>`);
    }
  }
  for (const [a, b] of layout.edges) {
    const A = layout.nodes[a];
    const B = layout.nodes[b];
    if (!A || !B) continue;
    parts.push(`<line x1="${X(A)}" y1="${Y(A)}" x2="${X(B)}" y2="${Y(B)}" stroke="#0a1830" stroke-width="9" stroke-opacity="0.55"/>`);
    parts.push(`<line x1="${X(A)}" y1="${Y(A)}" x2="${X(B)}" y2="${Y(B)}" stroke="#00e5ff" stroke-width="5"/>`);
  }
  for (const [a, b] of layout.hidden ?? []) {
    const A = layout.nodes[a];
    const B = layout.nodes[b];
    if (A && B) parts.push(`<line x1="${X(A)}" y1="${Y(A)}" x2="${X(B)}" y2="${Y(B)}" stroke="#ffe066" stroke-width="4" stroke-dasharray="12 8"/>`);
  }
  for (const [id, p] of Object.entries(layout.nodes)) {
    const named = !/^(s\d+p\d+|x\d+n\d+|custom\d+)$/.test(id);
    parts.push(`<circle cx="${X(p)}" cy="${Y(p)}" r="${named ? 10 : 6}" fill="${named ? '#ffffff' : '#c8f6ff'}" stroke="#0a1830" stroke-width="3"/>`);
    if (label && named) parts.push(`<text x="${X(p)}" y="${(p.y - ORIGIN.y - 16).toFixed(1)}" font-size="22" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#fff" stroke="#0a1830" stroke-width="5" paint-order="stroke">${esc(id)}</text>`);
  }
  for (const s of layout.spots) {
    parts.push(`<rect x="${(s.sign.x - ORIGIN.x - 14).toFixed(1)}" y="${(s.sign.y - ORIGIN.y - 14).toFixed(1)}" width="28" height="28" fill="#ff9f1a" stroke="#3a1d00" stroke-width="3"/>`);
    if (label) parts.push(`<text x="${X(s.sign)}" y="${(s.sign.y - ORIGIN.y + 40).toFixed(1)}" font-size="22" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#ffd38a" stroke="#3a1d00" stroke-width="5" paint-order="stroke">sign ${esc(s.id)}</text>`);
  }
  for (const p of layout.plays) {
    for (const g of p.games) {
      parts.push(`<circle cx="${X(g.at)}" cy="${Y(g.at)}" r="20" fill="none" stroke="#3d8bff" stroke-width="6"/>`);
      parts.push(`<line x1="${X(g.at)}" y1="${Y(g.at)}" x2="${X(g.stand)}" y2="${Y(g.stand)}" stroke="#3d8bff" stroke-width="3" stroke-dasharray="6 4"/>`);
    }
  }
  for (const d of layout.doors ?? []) {
    parts.push(`<rect x="${(d.thing.x - ORIGIN.x - d.thing.width / 2).toFixed(1)}" y="${(d.thing.y - ORIGIN.y - d.thing.height / 2).toFixed(1)}" width="${d.thing.width}" height="${d.thing.height}" fill="none" stroke="#3d8bff" stroke-width="3" stroke-dasharray="6 4"/>`);
    parts.push(`<circle cx="${X(d.at)}" cy="${Y(d.at)}" r="40" fill="none" stroke="#3d8bff" stroke-width="6"/>`);
    parts.push(`<line x1="${X(d.at)}" y1="${Y(d.at)}" x2="${X(d.stand)}" y2="${Y(d.stand)}" stroke="#3d8bff" stroke-width="3" stroke-dasharray="6 4"/>`);
  }
  for (const f of layout.friends ?? []) parts.push(`<circle cx="${X(f.at)}" cy="${Y(f.at)}" r="13" fill="#b26bff" stroke="#22073f" stroke-width="3"/>`);
  for (const c of exp?.comments ?? []) {
    parts.push(`<circle cx="${X(c)}" cy="${Y(c)}" r="22" fill="#ff8c2b" stroke="#fff" stroke-width="4"/>`);
    parts.push(`<text x="${X(c)}" y="${(c.y - ORIGIN.y + 8).toFixed(1)}" font-size="24" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="#182238">${c.number}</text>`);
  }
  if (opts.title) parts.push(`<text x="30" y="60" font-size="44" font-family="sans-serif" font-weight="800" fill="#fff" stroke="#0a1830" stroke-width="7" paint-order="stroke">${esc(opts.title)}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${parts.join('')}</svg>`;
}

/** Render a picture of `layout` (as loadLayout gives it) with an export's strokes and pins. */
export async function renderPicture({ layout, exp, out, crop, scale = 1, title, ground = false }) {
  const base = await world();
  let img = sharp(base).composite([{ input: Buffer.from(overlaySvg(layout, exp, { title: crop ? undefined : title, ground })) }]);
  let buf = await img.png().toBuffer();
  if (crop) {
    const meta = await sharp(buf).metadata();
    // Clamp the crop to the painting, so a box hanging off an edge still draws.
    const left = Math.max(0, Math.round(crop[0] - ORIGIN.x));
    const top = Math.max(0, Math.round(crop[1] - ORIGIN.y));
    const w = Math.min(meta.width - left, Math.round(crop[2] - Math.max(0, ORIGIN.x - crop[0])));
    const h = Math.min(meta.height - top, Math.round(crop[3] - Math.max(0, ORIGIN.y - crop[1])));
    buf = await sharp(buf).extract({ left, top, width: w, height: h }).png().toBuffer();
    if (title) {
      const t = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="70"><text x="20" y="48" font-size="36" font-family="sans-serif" font-weight="800" fill="#fff" stroke="#0a1830" stroke-width="6" paint-order="stroke">${esc(title)}</text></svg>`;
      buf = await sharp(buf).composite([{ input: Buffer.from(t), left: 0, top: 0 }]).png().toBuffer();
    }
  }
  img = sharp(buf);
  if (scale !== 1) {
    const meta = await img.metadata();
    img = img.resize(Math.round(meta.width * scale));
  }
  await img.toFile(out);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(process.argv.slice(2));
  if (!a.out) {
    console.error('usage: npm run devmap:picture -- --out shot.png [--export file.json] [--crop x,y,w,h] [--scale 0.5] [--title text] [--ground]');
    process.exit(2);
  }
  const layout = await loadLayout();
  const exp = a.export ? JSON.parse(readFileSync(a.export, 'utf8')) : null;
  const crop = a.crop ? a.crop.split(',').map(Number) : undefined;
  await renderPicture({ layout, exp, out: a.out, crop, scale: a.scale ? Number(a.scale) : 1, title: typeof a.title === 'string' ? a.title : undefined, ground: Boolean(a.ground) });
  console.log(`wrote ${a.out}`);
}
