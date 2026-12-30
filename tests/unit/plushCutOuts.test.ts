import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { PLUSH_HAT_ANCHORS } from '../../src/core/lantern/plushAnchors';
import { PLUSH_CELL, PLUSH_FRAME, type PlushFrameName } from '../../src/core/lantern/plushSprites';

/*
 * The plush cut-outs (tools/lantern/plush/build_plush_atlases.py), checked in the shipped atlases.
 *
 * The 12-21 survey of all 23 looks found small faults the matting left behind:
 *  - studio paper in the tip of a notch, where two parts of a figure meet: a cream speck on the inner edge of each
 *    Lantern Kin hand, a white pocket between each of Nubbin's ears and the neck, a white wedge between ear and
 *    body in Nubbin's winter look, a pocket between Bramble's boot cuffs, a speck where Ember's ear meets the horn;
 *  - a sliver of floor shadow sticking out beside a sole (Nubbin, Plum, Sprout, Puff), a grey speck by Pip's foot;
 *  - the Dress-up hat sitting about 6 px lower in the blink frame than in idle, so it jumped at every blink.
 *
 * Three checks, one per fault class. Each fails on the 12-21 atlases (the counts are in the comments).
 */

const ROOT = 'public/assets/lantern/plush';
const { width: CW, height: CH } = PLUSH_CELL;

type Cell = Uint8Array;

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
      out.push(rgba);
    }
  }
  return out;
}

const alpha = (cell: Cell, x: number, y: number) => (x < 0 || y < 0 || x >= CW || y >= CH ? 0 : cell[(y * CW + x) * 4 + 3]!);

/** The skins this test reads: every key of the hat anchor table is one standing atlas. */
const SKINS = Object.keys(PLUSH_HAT_ANCHORS);

// ---------------------------------------------------------------------------------------------------------------
// 1. Paper in the tip of a notch
// ---------------------------------------------------------------------------------------------------------------

/** Paper is white, tinted cream by the fur beside it: opaque, and at least this bright in its darkest channel.
 *  The fur, yarn, boot cuffs and horn round the spots below stay under 125; the paper left in them was 140 to 255. */
const PAPER_MIN = 140;
const OPAQUE = 200;

type Box = readonly [skin: string, frame: PlushFrameName, x0: number, y0: number, x1: number, y1: number];
const hands = (skin: string, left: boolean): Box[] => [
  [skin, 'idle', 188, 245, 197, 256],
  [skin, 'blink', 188, 245, 197, 256],
  ...(left ? ([[skin, 'idle', 59, 245, 68, 255], [skin, 'blink', 59, 245, 68, 255]] as Box[]) : []),
];
/** Where the 12-21 atlases kept paper (2 to 131 paper pixels in each box). Cell px, x1 and y1 exclusive. */
const POCKETS: Box[] = [
  // The inner edge of each hand (Wick and Glim are built from one sheet, with the speck on the right hand only)
  ...hands('lantern', true),
  ...hands('pipkin', true),
  ...hands('wick', false),
  ...hands('glim', false),
  // Between each ear and the neck; the winter look's wedge between the right ear and the body
  ['nubbin', 'idle', 73, 149, 81, 158],
  ['nubbin', 'idle', 173, 148, 182, 166],
  ['nubbin-mittens', 'idle', 73, 149, 81, 158],
  ['nubbin-mittens', 'idle', 173, 148, 183, 168],
  ['nubbin-winter', 'idle', 73, 152, 82, 162],
  ['nubbin-winter', 'idle', 174, 160, 190, 194],
  // Between the boot cuffs
  ['bramble-boots', 'idle', 123, 261, 132, 272],
  ['bramble-boots', 'talk', 123, 261, 132, 272],
  ['bramble-boots', 'blink', 123, 261, 132, 272],
  // Where the right ear meets the horn
  ['ember', 'idle', 173, 77, 181, 85],
];

function paperIn(cell: Cell, [, , x0, y0, x1, y1]: Box): number {
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * CW + x) * 4;
      if (cell[i + 3]! >= OPAQUE && Math.min(cell[i]!, cell[i + 1]!, cell[i + 2]!) >= PAPER_MIN) n++;
    }
  }
  return n;
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Slivers of floor shadow beside a sole
// ---------------------------------------------------------------------------------------------------------------

/** The feet band: from here down to the bottom of the cell (the soles stand on footY 308). */
const FEET_TOP = 290;
/** A sliver is a line of solid pixels (this opaque)... */
const SOLID = 128;
/** ...with clear floor (under this) straight above and below it... */
const CLEAR = 96;
/** ...at most this tall... */
const SLIVER_TALL = 3;
/** ...and at least this long. */
const SLIVER_LONG = 3;

/** Thin pieces in the feet band: how many, and where the first one is. Fur, soles and boots are thicker. */
function slivers(cell: Cell): { count: number; at: string } {
  const thin = new Uint8Array(CW * CH);
  for (let y = FEET_TOP; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      if (alpha(cell, x, y) < SOLID) continue;
      let top = y;
      while (y - top <= SLIVER_TALL && alpha(cell, x, top - 1) >= CLEAR) top--;
      let bottom = y;
      while (bottom - y <= SLIVER_TALL && alpha(cell, x, bottom + 1) >= CLEAR) bottom++;
      if (bottom - top + 1 <= SLIVER_TALL) thin[y * CW + x] = 1;
    }
  }
  let count = 0;
  let at = '';
  const seen = new Uint8Array(CW * CH);
  for (let p = FEET_TOP * CW; p < CW * CH; p++) {
    if (!thin[p] || seen[p]) continue;
    let x0: number = CW;
    let x1 = 0;
    const stack = [p];
    seen[p] = 1;
    while (stack.length) {
      const q = stack.pop()!;
      const [qx, qy] = [q % CW, Math.floor(q / CW)];
      x0 = Math.min(x0, qx);
      x1 = Math.max(x1, qx);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [qx + dx, qy + dy];
          if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue;
          const n = ny * CW + nx;
          if (thin[n] && !seen[n]) {
            seen[n] = 1;
            stack.push(n);
          }
        }
      }
    }
    if (x1 - x0 + 1 >= SLIVER_LONG) {
      count++;
      at ||= `x ${x0} to ${x1}, y ${Math.floor(p / CW)}`;
    }
  }
  return { count, at };
}

/** Thin pieces that are part of the painting: the pad of a lifted foot seen edge-on, tan like the other pads. */
const PADS_EDGE_ON = new Set(['nubbin walkA', 'puff-mittens walkB', 'puff-winter walkB', 'sprout-winter walkB']);

/** The grey speck beside Pip's left foot (winter look, idle): faint, so it is counted by its alpha. The foot's
 *  own soft edge in the box sums to about 170; with the speck it was 794. */
const PIP_SPECK: Box = ['pip-winter', 'idle', 125, 296, 133, 303];
const PIP_SPECK_MAX_ALPHA = 400;

// ---------------------------------------------------------------------------------------------------------------
// 3. The hat on a blink
// ---------------------------------------------------------------------------------------------------------------

/** Where the head is: its top (the median top row over the middle columns, so antennae, ear tips, horns and tufts
 *  do not count) and the middle of the solid pixels in a band below it. */
function headAt(cell: Cell): { x: number; y: number } {
  const tops: number[] = [];
  for (let x = 108; x <= 148; x++) {
    for (let y = 0; y < CH; y++) {
      if (alpha(cell, x, y) >= SOLID) {
        tops.push(y);
        break;
      }
    }
  }
  tops.sort((m, n) => m - n);
  const y = tops[tops.length >> 1]!;
  let sum = 0;
  let n = 0;
  for (let row = y + 20; row < y + 60; row++) {
    for (let x = 0; x < CW; x++) {
      if (alpha(cell, x, row) >= SOLID) {
        sum += x;
        n++;
      }
    }
  }
  return { x: sum / n, y };
}
/** The tool holds the hat where the head moves no more than this between idle and blink (hat_fit.py HOLD_PX). */
const HOLD = 2;
/** A head that moves no more than this is holding still by any measure. */
const STILL = 1;

describe('the plush cut-outs', () => {
  it('leave no studio paper in the notches (hands, ears, boot cuffs, horn)', async () => {
    const atlas = new Map<string, Cell[]>();
    for (const box of POCKETS) {
      const [skin, frame, x0, y0] = box;
      if (!atlas.has(skin)) atlas.set(skin, await cells(`${skin}.webp`));
      expect(paperIn(atlas.get(skin)![PLUSH_FRAME[frame]]!, box), `${skin} ${frame} at (${x0},${y0})`).toBe(0);
    }
  });

  it('leave no sliver of floor shadow beside a sole', async () => {
    // The 12-21 atlases: 13 slivers (Nubbin's mittens and winter looks, Plum, Puff, Sprout's winter look).
    for (const skin of SKINS) {
      const frames = await cells(`${skin}.webp`);
      for (const [name, f] of Object.entries(PLUSH_FRAME)) {
        if (PADS_EDGE_ON.has(`${skin} ${name}`)) continue;
        const found = slivers(frames[f]!);
        expect(found.count, `${skin} ${name}: ${found.at}`).toBe(0);
      }
    }
    const [skin, frame, x0, y0, x1, y1] = PIP_SPECK;
    const cell = (await cells(`${skin}.webp`))[PLUSH_FRAME[frame]]!;
    let sum = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += alpha(cell, x, y);
    expect(sum, 'the speck beside Pip’s foot').toBeLessThanOrEqual(PIP_SPECK_MAX_ALPHA);
  });

  it('keep the hat still on a blink: the blink frame wears idle’s hat', async () => {
    // The 12-21 anchors: 6 px lower in blink on the four Lantern Kin, 1 to 7 px off on most other skins.
    for (const skin of SKINS) {
      const anchors = PLUSH_HAT_ANCHORS[skin]!;
      const [idle, blink] = [anchors[PLUSH_FRAME.idle]!, anchors[PLUSH_FRAME.blink]!];
      const frames = await cells(`${skin}.webp`);
      const [a, b] = [headAt(frames[PLUSH_FRAME.idle]!), headAt(frames[PLUSH_FRAME.blink]!)];
      // The same hat, the same way up the head
      expect(blink.width, `${skin} width`).toBe(idle.width);
      expect(blink.y - blink.skullTop, `${skin} brim below the skull top`).toBe(idle.y - idle.skullTop);
      expect(blink.skullTop - blink.eyeTop, `${skin} eyes below the skull top`).toBe(idle.skullTop - idle.eyeTop);
      // Where the head holds still (the four Lantern Kin and most others), so does the hat, to the pixel
      if (Math.abs(b.x - a.x) <= STILL) expect(blink.x, `${skin} x`).toBe(idle.x);
      if (Math.abs(b.y - a.y) <= STILL) expect(blink.y, `${skin} y`).toBe(idle.y);
      // Where the head itself moves in the blink painting (Puff's, Plum's), the hat goes with it
      expect(Math.abs(blink.x - idle.x - (b.x - a.x)), `${skin} x follows the head`).toBeLessThanOrEqual(HOLD + 1);
      expect(Math.abs(blink.y - idle.y - (b.y - a.y)), `${skin} y follows the head`).toBeLessThanOrEqual(HOLD + 1);
    }
  });
});
