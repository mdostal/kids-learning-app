import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ALL_PLUSH_FILES, PLUSH_CELL, PLUSH_FRAME, PLUSH_WALK_STRIPS } from '../../src/core/lantern/plushSprites';

/*
 * The shipped plush atlases (tools/lantern/plush/build_plush_atlases.py), checked cell by cell.
 *
 * Founder, 12-20: "there's a bleed over from prior ... the bleed over between their legs needs transparency".
 * The studio paper between two striding legs was sealed off by the contact shadow between the feet, so the
 * matte kept it: an opaque cream wedge between the legs that changed shape at every step. These checks fail
 * on that wedge (and on the grey floor shadow pooled under the feet), and on any pixel that reaches the edge
 * of its cell, where it would bleed into the neighbouring frame when the atlas is filtered.
 */

const ROOT = 'public/assets/lantern';
const { width: CW, height: CH } = PLUSH_CELL;

/** Every frame must leave this many fully transparent pixels at each edge of its cell. */
const PAD = 2;
/** The leg zone: the lowest share of the figure's height (feet up to the hips). */
const LEG_ZONE = 0.35;
/** Erosion radius (px) that a patch of paper must survive: a 1-2 px blend line between two fur colours does not. */
const CORE_RADIUS = 2;
/** Pixels of paper left after erosion that count as a gap (the leg gaps in the 12-19 atlases left 23 to 577). */
const MAX_PAPER_CORE = 10;

type Cell = { rgba: Uint8Array; index: number };

async function cells(file: string): Promise<Cell[]> {
  const { data, info } = await sharp(`${ROOT}/${file}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cols = Math.floor(info.width / CW);
  const rows = Math.floor(info.height / CH);
  const out: Cell[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rgba = new Uint8Array(CW * CH * 4);
      for (let y = 0; y < CH; y++) {
        const from = ((r * CH + y) * info.width + c * CW) * 4;
        rgba.set(data.subarray(from, from + CW * 4), y * CW * 4);
      }
      out.push({ rgba, index: r * cols + c });
    }
  }
  return out;
}

/** Opaque pixels within PAD of the cell edge. */
function edgePixels({ rgba }: Cell): number {
  let n = 0;
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const edge = x < PAD || y < PAD || x >= CW - PAD || y >= CH - PAD;
      if (edge && rgba[(y * CW + x) * 4 + 3] > 0) n++;
    }
  }
  return n;
}

/**
 * Opaque studio-paper pixels in the leg zone that survive a CORE_RADIUS erosion. Paper is a near-neutral
 * light grey (the cool studio sheets and their floor shadow: chroma <= 14, luma >= 140) or a pale warm
 * cream (the warm Lantern Kin sheet: chroma <= 26, luma >= 215). Fur close to those colours (a cream belly
 * edge, a pom-pom) only shows up as thin blend lines down here, which the erosion removes.
 */
function paperCore({ rgba }: Cell): number {
  let top = -1;
  let bot = -1;
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      if (rgba[(y * CW + x) * 4 + 3] > 128) {
        if (top < 0) top = y;
        bot = y;
        break;
      }
    }
  }
  if (top < 0) return 0;
  const y0 = Math.floor(bot - LEG_ZONE * (bot - top));
  const paper = new Uint8Array(CW * CH);
  for (let y = y0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const i = (y * CW + x) * 4;
      const [r, g, b, a] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, rgba[i + 3]!];
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (a >= 200 && ((chroma <= 14 && luma >= 140) || (chroma <= 26 && luma >= 215))) paper[y * CW + x] = 1;
    }
  }
  // Erode: a pixel stays when its whole (2r+1) square is paper (separable: rows, then columns).
  const across = new Uint8Array(CW * CH);
  for (let y = 0; y < CH; y++) {
    for (let x = CORE_RADIUS; x < CW - CORE_RADIUS; x++) {
      let all = 1;
      for (let d = -CORE_RADIUS; d <= CORE_RADIUS && all; d++) all = paper[y * CW + x + d]!;
      across[y * CW + x] = all;
    }
  }
  let core = 0;
  for (let y = CORE_RADIUS; y < CH - CORE_RADIUS; y++) {
    for (let x = 0; x < CW; x++) {
      let all = 1;
      for (let d = -CORE_RADIUS; d <= CORE_RADIUS && all; d++) all = across[(y + d) * CW + x]!;
      core += all;
    }
  }
  return core;
}

const WALK_FRAMES: readonly number[] = [PLUSH_FRAME.walkA, PLUSH_FRAME.walkB, PLUSH_FRAME.walkBack];

describe('plush atlases: walk frames have clear leg gaps and clean cell edges', () => {
  it.each(ALL_PLUSH_FILES.map((f) => f.file))('%s', async (file) => {
    const all = await cells(file);
    expect(all).toHaveLength(8);
    const edges = all.map((c) => [c.index, edgePixels(c)]).filter(([, n]) => n! > 0);
    expect(edges, 'frame index and opaque pixels touching the cell edge').toEqual([]);
    const gaps = all
      .filter((c) => WALK_FRAMES.includes(c.index))
      .map((c) => [c.index, paperCore(c)])
      .filter(([, n]) => n! > MAX_PAPER_CORE);
    expect(gaps, 'walk frame index and opaque studio-paper pixels between the legs').toEqual([]);
  });

  it.each(PLUSH_WALK_STRIPS.map((s) => s.file))('walk strip %s', async (file) => {
    const all = await cells(file);
    expect(all.length).toBeGreaterThan(0);
    expect(all.map((c) => [c.index, edgePixels(c)]).filter(([, n]) => n! > 0)).toEqual([]);
    expect(all.map((c) => [c.index, paperCore(c)]).filter(([, n]) => n! > MAX_PAPER_CORE)).toEqual([]);
  });
});

describe('the paper check itself', () => {
  /** A 256x320 cell: a brown body with two legs, and `fill` painted into the gap between them. */
  function legs(fill: [number, number, number, number]): Cell {
    const rgba = new Uint8Array(CW * CH * 4);
    for (let y = 40; y <= 308; y++) {
      for (let x = 70; x < 186; x++) {
        const inGap = y > 250 && x >= 110 && x < 146;
        const px: [number, number, number, number] = inGap ? fill : [150, 100, 50, 255];
        if (inGap && fill[3] === 0) continue;
        rgba.set(px, (y * CW + x) * 4);
      }
    }
    return { rgba, index: PLUSH_FRAME.walkA };
  }

  it('fails a cream paper wedge and a grey shadow between the legs', () => {
    expect(paperCore(legs([246, 240, 230, 255]))).toBeGreaterThan(MAX_PAPER_CORE);
    expect(paperCore(legs([190, 190, 184, 255]))).toBeGreaterThan(MAX_PAPER_CORE);
  });

  it('passes a clear gap and fur-coloured legs', () => {
    expect(paperCore(legs([0, 0, 0, 0]))).toBe(0);
    expect(paperCore(legs([150, 100, 50, 255]))).toBe(0);
  });

  it('finds a pixel on the cell edge', () => {
    const cell = legs([0, 0, 0, 0]);
    expect(edgePixels(cell)).toBe(0);
    cell.rgba[(10 * CW + CW - 1) * 4 + 3] = 40;
    expect(edgePixels(cell)).toBe(1);
  });
});
