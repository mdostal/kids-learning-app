import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ALL_PLUSH_FILES, PLUSH_CELL, PLUSH_FRAME, PLUSH_SEAT_ATLASES, PLUSH_WALK_STRIPS } from '../../src/core/lantern/plushSprites';

/*
 * The shipped plush atlases (tools/lantern/plush/build_plush_atlases.py), checked cell by cell.
 *
 * Founder, 12-20: "there's a bleed over from prior ... the bleed over between their legs needs transparency".
 * The studio paper between two striding legs was sealed off by the contact shadow between the feet, so the
 * matte kept it: an opaque cream wedge between the legs that changed shape at every step. These checks fail
 * on that wedge (and on the grey floor shadow pooled under the feet), and on any pixel that reaches the edge
 * of its cell, where it would bleed into the neighbouring frame when the atlas is filtered.
 *
 * Founder, 12-20 (second pass, verifier sheets c3-feet-2x, c3-lantern-feet-zoom, c5-walk-feet-2x): the standing
 * frames still kept paper too. A sealed patch of paper between the Lantern Kin's standing legs, a pale ring of
 * floor round the soles and pale slivers of floor shadow under Pip's and Nubbin's walking feet, in every frame
 * and atlas: the 8 frames of every look, the Lantern's walk strip and the sled seats. So every cell of every
 * plush atlas is checked for paper between the legs and for a pale rim round the feet.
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

/** The feet: the lowest share of the figure's height. */
const FEET_ZONE = 0.12;
/** A pale rim pixel lies within this many px of a fully clear pixel... */
const RIM_NEAR = 3;
/** ...is at least this opaque (a faint fringe does not show)... */
const RIM_MIN_ALPHA = 64;
/** ...has no more colour than paper or its shadow... */
const RIM_MAX_CHROMA = 48;
/** ...and is this much lighter (luma) than the median of the solid fur in the leg zone. */
const RIM_LIFT = 45;
/** Pale rim pixels a standing cell may keep round its feet: a lit toe, pad or tail tip on the outline (Nubbin's cream
 * tail and pads on the sled: 19). The 12-20 atlases kept 22 to 245 in the cells the verifier flagged. */
const MAX_PALE_RIM = 24;
/** Warm studio paper (the Lantern Kin sheet's): light and a little cream, up to this chroma... */
const WARM_PAPER_CHROMA = 60;
/** ...and this luma. */
const WARM_PAPER_LUMA = 210;
/** The feet band for the sealed patch of warm paper between standing legs: this lowest share of the figure. */
const POCKET_ZONE = 0.15;
/**
 * Looks whose cream and pink paw pads are as pale as paper (the Dress-up cast's Puff, Sprout and Plum): the pale-rim and
 * warm-paper checks would count paint there, so only the paper-core check runs on them.
 */
const PALE_PADS = ['puff', 'sprout', 'plum'];

/**
 * Pale pixels on the outline of the feet: paper, a pale ring of floor or a sliver of floor shadow left on the
 * figure's edge (soft, light and without colour against the fur of the legs). Only standing cells: a held-up
 * plush has no floor under it and its lowest part can be a pale tail tip (Bramble's dangle).
 */
function paleRim({ rgba }: Cell): number {
  let top = -1;
  let bot = -1;
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      if (rgba[(y * CW + x) * 4 + 3]! > 128) {
        if (top < 0) top = y;
        bot = y;
        break;
      }
    }
  }
  if (top < 0) return 0;
  const legsY = Math.floor(bot - LEG_ZONE * (bot - top));
  const feetY = Math.floor(bot - FEET_ZONE * (bot - top));
  const luma = (i: number) => 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
  const solid: number[] = [];
  for (let y = legsY; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const i = (y * CW + x) * 4;
      if (rgba[i + 3]! >= 250) solid.push(luma(i));
    }
  }
  if (solid.length < 50) return 0;
  solid.sort((a, b) => a - b);
  const mid = solid.length >> 1;
  const ref = solid.length % 2 ? solid[mid]! : (solid[mid - 1]! + solid[mid]!) / 2;
  let n = 0;
  for (let y = feetY; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const i = (y * CW + x) * 4;
      if (rgba[i + 3]! < RIM_MIN_ALPHA) continue;
      const chroma = Math.max(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!) - Math.min(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
      if (chroma > RIM_MAX_CHROMA || luma(i) < ref + RIM_LIFT) continue;
      let near = false;
      for (let dy = -RIM_NEAR; dy <= RIM_NEAR && !near; dy++) {
        for (let dx = -RIM_NEAR; dx <= RIM_NEAR && !near; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          near = yy >= 0 && yy < CH && xx >= 0 && xx < CW && rgba[(yy * CW + xx) * 4 + 3] === 0;
        }
      }
      if (near) n++;
    }
  }
  return n;
}

/**
 * Warm paper left in the feet band: opaque pixels as light as the Lantern Kin sheet's paper that survive a CORE_RADIUS
 * erosion. The patch sealed between the Lantern Kin's standing legs (12-20 verifier, c3-lantern-feet-zoom) is warm
 * cream, too coloured for paperCore; the fur down there (golden, brown, black, pink) is far darker.
 */
function warmPaperPocket({ rgba }: Cell): number {
  let top = -1;
  let bot = -1;
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      if (rgba[(y * CW + x) * 4 + 3]! > 128) {
        if (top < 0) top = y;
        bot = y;
        break;
      }
    }
  }
  if (top < 0) return 0;
  const y0 = Math.floor(bot - POCKET_ZONE * (bot - top));
  const paper = (x: number, y: number) => {
    if (x < 0 || y < y0 || x >= CW || y >= CH) return false;
    const i = (y * CW + x) * 4;
    const chroma = Math.max(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!) - Math.min(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
    return rgba[i + 3]! >= 200 && chroma <= WARM_PAPER_CHROMA && 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]! >= WARM_PAPER_LUMA;
  };
  let n = 0;
  for (let y = y0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      let all = true;
      for (let dy = -CORE_RADIUS; dy <= CORE_RADIUS && all; dy++) {
        for (let dx = -CORE_RADIUS; dx <= CORE_RADIUS && all; dx++) all = paper(x + dx, y + dy);
      }
      if (all) n++;
    }
  }
  return n;
}

const STRIDES: readonly number[] = [PLUSH_FRAME.walkA, PLUSH_FRAME.walkB];

/** Cells off the ground: a hop and a held-up plush, with no floor under the feet. */
const AIRBORNE: readonly number[] = [PLUSH_FRAME.cheer, PLUSH_FRAME.dangle];

/** Every plush atlas: the 8 frames of every look, the walk strips and the sled seats. */
const ALL_ATLASES: readonly { file: string; airborne: readonly number[] }[] = [
  ...ALL_PLUSH_FILES.map((f) => ({ file: f.file, airborne: AIRBORNE })),
  ...PLUSH_WALK_STRIPS.map((s) => ({ file: s.file, airborne: [] })),
  ...PLUSH_SEAT_ATLASES.map((s) => ({ file: s.file, airborne: [] })),
];
const palePads = (file: string) => PALE_PADS.some((id) => file.startsWith(`plush/${id}-`) || file === `plush/${id}.webp`);

describe('plush atlases: every frame has clear leg gaps, clean feet and clean cell edges', () => {
  it.each(ALL_PLUSH_FILES.map((f) => f.file))('%s has 8 frames', async (file) => {
    expect(await cells(file)).toHaveLength(8);
  });

  it.each(ALL_ATLASES.map((a) => [a.file, a.airborne] as const))('%s', async (file, airborne) => {
    const all = await cells(file);
    expect(all.length).toBeGreaterThan(0);
    const edges = all.map((c) => [c.index, edgePixels(c)]).filter(([, n]) => n! > 0);
    expect(edges, 'frame index and opaque pixels touching the cell edge').toEqual([]);
    // Sprout's mint belly and Puff's cream pom-pom tail (seen from behind) reach down into the leg zone as pale as
    // paper: on those looks the paper core is checked in the side-on strides, where the legs part.
    const gaps = all
      .filter((c) => !palePads(file) || (all.length === 8 && STRIDES.includes(c.index)))
      .map((c) => [c.index, paperCore(c)])
      .filter(([, n]) => n! > MAX_PAPER_CORE);
    expect(gaps, 'frame index and opaque studio-paper pixels between the legs').toEqual([]);
    if (palePads(file)) return;
    const pockets = all.map((c) => [c.index, warmPaperPocket(c)]).filter(([, n]) => n! > 0);
    expect(pockets, 'frame index and warm paper pixels sealed between the feet').toEqual([]);
    const rims = all
      .filter((c) => !airborne.includes(c.index))
      .map((c) => [c.index, paleRim(c)])
      .filter(([, n]) => n! > MAX_PALE_RIM);
    expect(rims, 'frame index and pale paper pixels on the outline of the feet').toEqual([]);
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

  it('fails a pale sliver of floor under the feet and passes clean feet', () => {
    const clean = legs([0, 0, 0, 0]);
    expect(paleRim(clean)).toBe(0);
    const sliver = legs([0, 0, 0, 0]);
    for (let x = 60; x < 110; x++) sliver.rgba.set([236, 232, 224, 255], (308 * CW + x) * 4);
    expect(paleRim(sliver)).toBeGreaterThan(MAX_PALE_RIM);
  });

  it('fails warm paper sealed between standing legs and passes fur there', () => {
    expect(warmPaperPocket(legs([250, 232, 215, 255]))).toBeGreaterThan(0);
    expect(warmPaperPocket(legs([150, 100, 50, 255]))).toBe(0);
    expect(warmPaperPocket(legs([0, 0, 0, 0]))).toBe(0);
  });

  it('finds a pixel on the cell edge', () => {
    const cell = legs([0, 0, 0, 0]);
    expect(edgePixels(cell)).toBe(0);
    cell.rgba[(10 * CW + CW - 1) * 4 + 3] = 40;
    expect(edgePixels(cell)).toBe(1);
  });
});
