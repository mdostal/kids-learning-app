import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { PLUSH_CELL, PLUSH_SKINS } from '../../src/core/lantern/plushSprites';

/*
 * The recoloured scarves of Wick, Glim and Pipkin (tools/lantern/plush/build_plush_atlases.py), checked cell by cell
 * in the shipped atlases.
 *
 * The three skins are the Lantern's teal-scarf sheets with the scarf recoloured. The recolour picked the teal yarn by
 * hue and missed the scarf's soft edge, where yarn blends into golden fur and into the shadow line under the scarf:
 * an olive grey that stayed as a thin teal outline all round the plum, green or purple scarf (seen on the live dev
 * site, 12-21), and as a green underside on the scarf tail that flutters in walkB.
 *
 * Two checks, on the pixels beside the scarf:
 *  - Wick and Pipkin: none holds as much green as red. Golden fur, a plum or purple scarf and any mix of the two hold
 *    clearly less green than red; teal yarn and its olive blend with fur do not.
 *  - All three: none kept the sheet's own colour. Wick and Glim are built from one sheet, Pipkin and the Lantern
 *    from another, so their cells line up pixel for pixel, and a cool pixel beside the scarf that is the same colour
 *    in both skins was left out of the recolour. (Glim's scarf is green, and old teal beside it is a grey-green that
 *    no colour rule tells from green yarn in one atlas alone; the pair does.)
 */

const ROOT = 'public/assets/lantern';
const { width: CW, height: CH } = PLUSH_CELL;

/** The scarf of each recoloured skin: its hue window (degrees), and the skin built from the same sheet. */
const SCARVES = {
  wick: { hue: [335, 360], twin: 'glim' },
  glim: { hue: [118, 160], twin: 'wick' },
  pipkin: { hue: [270, 315], twin: 'lantern' },
} as const;
type Hue = readonly [number, number];

/** Yarn is at least this opaque... */
const YARN_MIN_ALPHA = 200;
/** ...and this saturated (HSV), inside the skin's hue window. */
const YARN_MIN_SAT = 0.2;
/** Beside the scarf: within this many px of solid yarn (a yarn pixel whose 8 neighbours are yarn)... */
const BESIDE = 5;
/** ...and at least this opaque (a faint fringe does not show). */
const BESIDE_MIN_ALPHA = 128;
/** A cool pixel holds at least this share of its red in green (golden fur: 0.75 to 0.87; the old olive rim: 0.95 up). */
const COOL = 0.95;
/** Two skins hold the same colour at a pixel when no channel differs by more than this (lossy WebP noise is under it). */
const SAME = 8;
/** Cool pixels a cell may keep beside a plum or purple scarf (the 12-21 atlases kept 39 to 529; the fix leaves 0). */
const MAX_TEAL_RIM = 12;
/** Cool pixels beside the scarf a cell may share with its twin (the 12-21 atlases shared 27 to 342; the fix leaves 0 to 7). */
const MAX_KEPT = 14;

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

/** Yarn of the scarf: opaque, saturated, inside the hue window. */
function yarn({ rgba }: Cell, [lo, hi]: Hue): Uint8Array {
  const out = new Uint8Array(CW * CH);
  for (let p = 0; p < CW * CH; p++) {
    const [r, g, b, a] = [rgba[p * 4]!, rgba[p * 4 + 1]!, rgba[p * 4 + 2]!, rgba[p * 4 + 3]!];
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (a < YARN_MIN_ALPHA || d === 0 || d / max < YARN_MIN_SAT) continue;
    let hue = max === r ? ((g - b) / d) * 60 : max === g ? ((b - r) / d) * 60 + 120 : ((r - g) / d) * 60 + 240;
    if (hue < 0) hue += 360;
    if (hue >= lo && hue <= hi) out[p] = 1;
  }
  return out;
}

/** A (2r+1) square pass over a mask: every pixel in it set (erode) or any (grow). */
function square(mask: Uint8Array, r: number, erode: boolean): Uint8Array {
  const pass = (src: Uint8Array, step: number, len: number, lines: number, lineStep: number) => {
    const out = new Uint8Array(CW * CH);
    for (let l = 0; l < lines; l++) {
      for (let i = 0; i < len; i++) {
        let hit = erode ? 1 : 0;
        for (let d = -r; d <= r; d++) {
          const j = i + d;
          const v = j >= 0 && j < len ? src[l * lineStep + j * step]! : 0;
          if (erode ? !v : v) {
            hit = erode ? 0 : 1;
            break;
          }
        }
        out[l * lineStep + i * step] = hit;
      }
    }
    return out;
  };
  return pass(pass(mask, 1, CW, CH, CW), CW, CH, CW, 1);
}

/** The pixels beside the scarf: near solid yarn, not yarn themselves, and opaque enough to show. */
function besideScarf(cell: Cell, hue: Hue): { beside: Uint8Array; solidYarn: number } {
  const y = yarn(cell, hue);
  const solid = square(y, 1, true);
  const near = square(solid, BESIDE, false);
  const beside = new Uint8Array(CW * CH);
  for (let p = 0; p < CW * CH; p++) beside[p] = near[p] && !y[p] && cell.rgba[p * 4 + 3]! >= BESIDE_MIN_ALPHA ? 1 : 0;
  return { beside, solidYarn: solid.reduce((n, v) => n + v, 0) };
}

const cool = (rgba: Uint8Array, p: number) => rgba[p * 4 + 1]! >= COOL * rgba[p * 4]!;

/** Cool pixels beside the scarf: teal yarn, or its olive blend with fur, left round a plum or purple scarf. */
function tealRim(cell: Cell, hue: Hue): number {
  const { beside } = besideScarf(cell, hue);
  let n = 0;
  for (let p = 0; p < CW * CH; p++) if (beside[p] && cool(cell.rgba, p)) n++;
  return n;
}

/** Cool pixels beside the scarf that are the same colour in the twin skin: the recolour left them as the sheet had them. */
function keptSheetColour(cell: Cell, twin: Cell, hue: Hue): number {
  const { beside } = besideScarf(cell, hue);
  let n = 0;
  for (let p = 0; p < CW * CH; p++) {
    if (!beside[p] || !cool(cell.rgba, p)) continue;
    const i = p * 4;
    const diff = Math.max(
      Math.abs(cell.rgba[i]! - twin.rgba[i]!),
      Math.abs(cell.rgba[i + 1]! - twin.rgba[i + 1]!),
      Math.abs(cell.rgba[i + 2]! - twin.rgba[i + 2]!),
    );
    if (diff <= SAME) n++;
  }
  return n;
}

/** Pixels whose alpha differs between two cells: 0 when both skins were cut from the same sheet. */
function shapeDiff(a: Cell, b: Cell): number {
  let n = 0;
  for (let p = 0; p < CW * CH; p++) if (Math.abs(a.rgba[p * 4 + 3]! - b.rgba[p * 4 + 3]!) > 24) n++;
  return n;
}

const fileOf = (skin: string) => PLUSH_SKINS.find((s) => s.skin === skin)!.file;

describe('recoloured scarves: no teal rim left round the new colour', () => {
  it.each(Object.entries(SCARVES))('%s', async (skin, { hue, twin }) => {
    const mine = await cells(fileOf(skin));
    const theirs = await cells(fileOf(twin));
    expect(mine).toHaveLength(8);
    // The scarf is found in every cell (a hue window that misses it would pass everything)
    const found = mine.map((c) => [c.index, besideScarf(c, hue).solidYarn]).filter(([, n]) => n! < 1500);
    expect(found, 'frame index and solid yarn pixels found').toEqual([]);
    if (skin !== 'glim') {
      const rims = mine.map((c) => [c.index, tealRim(c, hue)]).filter(([, n]) => n! > MAX_TEAL_RIM);
      expect(rims, 'frame index and teal or grey-green pixels beside the scarf').toEqual([]);
    }
    const shapes = mine.map((c, i) => [c.index, shapeDiff(c, theirs[i]!)]).filter(([, n]) => n! > 0);
    expect(shapes, `frame index and pixels whose outline differs from ${twin} (no longer the same sheet?)`).toEqual([]);
    const kept = mine.map((c, i) => [c.index, keptSheetColour(c, theirs[i]!, hue)]).filter(([, n]) => n! > MAX_KEPT);
    expect(kept, `frame index and pixels beside the scarf left in the sheet's colour (the same as in ${twin})`).toEqual([]);
  });
});

describe('the scarf edge check itself', () => {
  const FUR: [number, number, number] = [200, 158, 96];
  const TEAL: [number, number, number] = [75, 122, 116];
  const PLUM: [number, number, number] = [137, 69, 81];
  const GREEN: [number, number, number] = [66, 108, 76];
  const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
    a.map((v, i) => Math.round(v * t + b[i]! * (1 - t))) as [number, number, number];

  /** A golden body with a scarf band across it, and a 3 px edge of `rim` (yarn share 0.75, 0.5, 0.25) above and below. */
  function scarfed(scarf: [number, number, number], rimYarn: [number, number, number]): Cell {
    const rgba = new Uint8Array(CW * CH * 4);
    for (let y = 40; y <= 308; y++) {
      for (let x = 60; x < 196; x++) {
        const off = y < 150 ? 150 - y : y > 189 ? y - 189 : 0;
        const px = off === 0 ? scarf : off <= 3 ? mix(rimYarn, FUR, 1 - off / 4) : FUR;
        rgba.set([...px, 255], (y * CW + x) * 4);
      }
    }
    return { rgba, index: 0 };
  }

  it('fails a teal edge round a plum scarf and passes a plum one', () => {
    const hue = SCARVES.wick.hue;
    expect(besideScarf(scarfed(PLUM, PLUM), hue).solidYarn).toBeGreaterThan(1500);
    expect(tealRim(scarfed(PLUM, TEAL), hue)).toBeGreaterThan(MAX_TEAL_RIM);
    expect(tealRim(scarfed(PLUM, PLUM), hue)).toBe(0);
  });

  it('fails an edge two skins share and passes one recoloured in each', () => {
    const plumLeft = scarfed(PLUM, TEAL);
    const greenLeft = scarfed(GREEN, TEAL);
    expect(keptSheetColour(greenLeft, plumLeft, SCARVES.glim.hue)).toBeGreaterThan(MAX_KEPT);
    expect(keptSheetColour(plumLeft, greenLeft, SCARVES.wick.hue)).toBeGreaterThan(MAX_KEPT);
    expect(keptSheetColour(scarfed(GREEN, GREEN), scarfed(PLUM, PLUM), SCARVES.glim.hue)).toBe(0);
    expect(keptSheetColour(scarfed(PLUM, PLUM), scarfed(GREEN, GREEN), SCARVES.wick.hue)).toBe(0);
  });

  it('does not count golden fur, which both skins share', () => {
    const fur = scarfed(PLUM, PLUM);
    expect(keptSheetColour(fur, fur, SCARVES.wick.hue)).toBe(0);
    expect(shapeDiff(fur, scarfed(GREEN, GREEN))).toBe(0);
  });
});
