import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

// Check C2 on the shipped world tiles: no 8 x 8 blocks (playtest 2026-12-05, "blocky texturing like they were
// compressed"). The same measure as tools/lantern/world/c2.py; keep the two in step. Closeness to the painting
// (PSNR) is checked by tools/lantern/world/audit.py, since the paintings are not in this repo.
const TILES = 'public/assets/lantern/worlds/tiles';
const MAX_BLOCKS = 1.4; // whole tile
const MAX_BLOCKS_SQUARE = 1.6; // worst 128 x 128 square
const SQUARE = 128;
/** Squares a person looked at: a real painted edge on a grid line, not a block. */
const SEEN = JSON.parse(readFileSync('tools/lantern/world/c2-seen.json', 'utf8')) as Record<string, [number, number, string][]>;

/** Mean brightness step across the lines of an 8 x 8 grid over the mean step elsewhere (4-pixel lines left out). */
function ratio(steps: Float64Array, eps: number): number {
  let onSum = 0, on = 0, offSum = 0, off = 0;
  steps.forEach((s, i) => {
    const line = (i + 1) % 8; // steps[i] is the step from pixel i to pixel i + 1
    if (line === 0) { onSum += s; on++; } else if (line !== 4) { offSum += s; off++; }
  });
  return (onSum / on + eps) / (offSum / off + eps);
}

function blocks(y: Float64Array, w: number, x0: number, y0: number, bw: number, bh: number, eps: number): number {
  const across = new Float64Array(bw - 1), down = new Float64Array(bh - 1);
  for (let j = 0; j < bh; j++) {
    for (let i = 0; i < bw; i++) {
      const v = y[(y0 + j) * w + x0 + i];
      if (i < bw - 1) across[i] += Math.abs(y[(y0 + j) * w + x0 + i + 1] - v) / bh;
      if (j < bh - 1) down[j] += Math.abs(y[(y0 + j + 1) * w + x0 + i] - v) / bw;
    }
  }
  return (ratio(across, eps) + ratio(down, eps)) / 2;
}

async function scoreTile(path: string, seen: [number, number, string][] = []): Promise<{ blocks: number; square: number }> {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const y = new Float64Array(w * h);
  for (let p = 0; p < w * h; p++) y[p] = 0.299 * data[p * 3] + 0.587 * data[p * 3 + 1] + 0.114 * data[p * 3 + 2];
  let square = 0;
  for (let j = 0; j + SQUARE <= h; j += SQUARE)
    for (let i = 0; i + SQUARE <= w; i += SQUARE)
      if (!seen.some(([x, y0]) => x === i && y0 === j)) square = Math.max(square, blocks(y, w, i, j, SQUARE, SQUARE, 0.5));
  return { blocks: blocks(y, w, 0, 0, w, h, 0.1), square };
}

describe('world tiles (C2)', () => {
  const files = readdirSync(TILES).filter((f) => f.endsWith('.webp')).sort();

  it('ships tiles', () => expect(files.length).toBeGreaterThan(0));

  it('has no 8 x 8 blocks in any tile', async () => {
    const bad: string[] = [];
    for (const f of files) {
      const s = await scoreTile(join(TILES, f), SEEN[f.replace('.webp', '')]);
      if (s.blocks > MAX_BLOCKS || s.square > MAX_BLOCKS_SQUARE) bad.push(`${f} blocks ${s.blocks.toFixed(2)} square ${s.square.toFixed(2)}`);
    }
    expect(bad, 'blocky tiles: re-encode them from the paintings with tools/lantern/world/build.py').toEqual([]);
  }, 120_000);
});
