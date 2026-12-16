#!/usr/bin/env node
/**
 * The 4 Lite arrival layers (PANT-2665, plan §4) from render.py's PNGs to precached WebP:
 *   1 sky and far ridge  1180x820, no alpha, q70
 *   2 back pines         1180x820, alpha
 *   3 the village        1180x820, alpha
 *   4 foreground bokeh   590x410 (drawn at 2x), alpha
 * Fails when the four together pass 350 KB.
 *
 *   node tools/arrival/lite-export.mjs build/arrival/lite public/assets/lantern/arrival
 */
import { statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error('usage: lite-export.mjs <render lite dir> <public arrival dir>');
const BUDGET = 350 * 1024;
const LAYERS = [
  { src: '1-sky.png', out: 'lite-1-sky.webp', alpha: false, half: false, quality: 70 },
  { src: '2-pines.png', out: 'lite-2-pines.webp', alpha: true, half: false, quality: 75 },
  { src: '3-village.png', out: 'lite-3-village.webp', alpha: true, half: false, quality: 80 },
  { src: '4-bokeh.png', out: 'lite-4-bokeh.webp', alpha: true, half: true, quality: 70 },
];

let total = 0;
for (const l of LAYERS) {
  let img = sharp(join(from, l.src));
  if (l.half) img = img.resize(590, 410);
  if (!l.alpha) img = img.removeAlpha();
  const file = join(to, l.out);
  await img.webp({ quality: l.quality, alphaQuality: 80, effort: 6 }).toFile(file);
  const size = statSync(file).size;
  total += size;
  console.log(`${l.out}  ${(size / 1024).toFixed(0)} KB`);
}
console.log(`total ${(total / 1024).toFixed(0)} KB (budget 350 KB)`);
if (total > BUDGET) process.exitCode = 1;
