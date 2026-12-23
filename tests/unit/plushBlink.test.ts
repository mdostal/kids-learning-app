import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  PLUSH_HAT_ANCHORS,
  PLUSH_OVER_HAT_FILE,
  PLUSH_SEAT_HAT_ANCHORS,
  PLUSH_WALK_HAT_ANCHORS,
  type PlushHatAnchor,
} from '../../src/core/lantern/plushAnchors';
import { ALL_PLUSH_FILES, PLUSH_CELL, PLUSH_FRAME, PLUSH_SKINS } from '../../src/core/lantern/plushSprites';

/*
 * Two faults the release check of 12-22 found on the deployed site, checked in the shipped atlases.
 *
 *  1. A walker turned into a different drawing for the length of a blink: each sheet paints its blink cell as a
 *     figure of its own (Puff's head 7 px to the left with its mouth open, Pip's arms on its tummy, a strap on
 *     Rocket Panda, and on every skin another outline). The blink cell is now the idle cell with only the eyes
 *     shut (tools/lantern/plush/blink_eyes.py).
 *  2. With the Dress-up hat on, head fur lay over the hat: a strip of Ember's crown between its horns, a patch of
 *     Bramble's head under one ear. An over-hat piece now holds the ear, horn or antenna and nothing of the head
 *     (tools/lantern/plush/hat_fit.py, over_hat_piece).
 *
 * Both checks fail on the atlases of 12-21 (the counts are in the comments).
 */

const ROOT = 'public/assets/lantern';
const { width: CW, height: CH, footY: FOOT_Y } = PLUSH_CELL;

interface Raw {
  readonly data: Buffer;
  readonly width: number;
}

async function raw(file: string): Promise<Raw> {
  const { data, info } = await sharp(`${ROOT}/${file}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width };
}

// ---------------------------------------------------------------------------------------------------------------
// 1. A blink changes the eyes and nothing else
// ---------------------------------------------------------------------------------------------------------------

/** How far apart a pixel is in the idle and blink cells: the most of its four channels, colour weighed by alpha
 *  (what shows on screen). */
function apart(atlas: Raw, x: number, y: number): number {
  const a = (y * atlas.width + x) * 4;
  const b = ((y + CH) * atlas.width + x + 3 * CW) * 4; // blink is frame 7: the fourth cell of the second row
  const [aa, ba] = [atlas.data[a + 3]!, atlas.data[b + 3]!];
  let most = Math.abs(aa - ba);
  for (let c = 0; c < 3; c++) most = Math.max(most, Math.abs((atlas.data[a + c]! * aa - atlas.data[b + c]! * ba) / 255));
  return most;
}

/** A pixel of an eye that shut: a dark pupil, a white rim or a highlight turned to fur, or fur to a lid line. */
const SHUT = 96;
/** Two eyes that shut change more px than this. */
const SHUT_MIN = 60;
/** The two shut eyes lie in one small box: this much round the pixels that shut, and no bigger than this
 *  (the largest, Plum's and Nubbin's: 94 x 37 px; a cell is 256 x 320). In the 12-21 atlases what changed
 *  spanned the whole figure, 172 to 213 px wide and 251 to 302 px tall. */
const BOX_GROW = 8;
const BOX_MAX = { width: 110, height: 48 };
/** Outside the box the two cells are the same pixels before encoding. Each is then encoded on its own, lossy, in
 *  another corner of the atlas: the most that leaves them apart is 15 (Rocket Panda, Puff). */
const SAME = 32;

// ---------------------------------------------------------------------------------------------------------------
// 2. Only ears, horns and antennae come over the hat
// ---------------------------------------------------------------------------------------------------------------

/** A pixel of an over-hat piece that shows (the cut fades over about a pixel). */
const SHOWS = 128;
/** The middle of the crown, between the ears or horns: this share of the head's width either side of its centre
 *  line. Nothing stands there but the top of the head (and a tuft or a bobble, which stay under the hat). The
 *  12-21 pieces held 88 to 174 px there in eight of Ember's nine cells, 133 in Puff's back view, 35 in Plum's
 *  dangle and 1 to 33 in fifteen of the Lantern Kin's cells. */
const CROWN = 0.1;
/** Inside the head: the dome under the hat (a half ellipse from the brim to the skull top, as wide as the head),
 *  shrunk to this share, so an ear that sits low against the head's side is outside it. */
const CORE = 0.8;
/** Head fur: within this of the skin's own crown colour (RGB distance; the crown's median in its idle cell).
 *  Rocket Panda's dark ear lies over the back of its cream head when it walks away, 190 from the crown's colour:
 *  that is an ear inside the head's outline, and it belongs over the hat. Ember's cream horns are within 46 of
 *  its golden crown, so for Ember every pixel inside the head counts. */
const HEAD_FUR = 80;
/** The most head-fur px of a piece inside that core (there are none; Bramble's patches of 12-21 were 11 to 40). */
const CORE_MAX = 5;

interface HatCell {
  readonly cell: string;
  readonly skin: string;
  readonly anchor: PlushHatAnchor;
}

function hatCells(): HatCell[] {
  const out: HatCell[] = [];
  const tables = { frame: PLUSH_HAT_ANCHORS, seat: PLUSH_SEAT_HAT_ANCHORS, walk: PLUSH_WALK_HAT_ANCHORS };
  for (const [kind, table] of Object.entries(tables)) {
    for (const [skin, row] of Object.entries(table)) {
      row.forEach((anchor, i) => {
        if (anchor) out.push({ cell: `${skin} ${kind} ${i}`, skin, anchor });
      });
    }
  }
  return out;
}

/** The colour of a skin's crown: the median of its idle cell between the skull top and the brim, in the middle
 *  CROWN of the head. */
async function crownColour(skin: string): Promise<[number, number, number]> {
  const spec = PLUSH_SKINS.find((s) => s.skin === skin)!;
  const atlas = await raw(spec.file);
  const anchor = spec.hatAnchor[PLUSH_FRAME.idle]!;
  const channels: [number[], number[], number[]] = [[], [], []];
  for (let y = anchor.skullTop + 4 + FOOT_Y; y < anchor.y + FOOT_Y; y++) {
    for (let x = Math.ceil(anchor.x + CW / 2 - CROWN * anchor.width); x < anchor.x + CW / 2 + CROWN * anchor.width; x++) {
      const i = (y * atlas.width + x) * 4;
      if (atlas.data[i + 3]! < 250) continue;
      for (let c = 0; c < 3; c++) channels[c]!.push(atlas.data[i + c]!);
    }
  }
  const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]!;
  return [median(channels[0]), median(channels[1]), median(channels[2])];
}

describe('a plush blink', () => {
  it('changes the eyes and nothing else, in every look', async () => {
    expect(ALL_PLUSH_FILES).toHaveLength(23);
    const faults: string[] = [];
    for (const { file } of ALL_PLUSH_FILES) {
      const atlas = await raw(file);
      let x0: number = CW;
      let y0: number = CH;
      let [x1, y1, shut] = [-1, -1, 0];
      for (let y = 0; y < CH; y++) {
        for (let x = 0; x < CW; x++) {
          if (apart(atlas, x, y) < SHUT) continue;
          shut++;
          [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
        }
      }
      // The eyes do shut...
      if (shut <= SHUT_MIN) faults.push(`${file}: only ${shut} px shut`);
      // ...in one small box in the head...
      [x0, y0, x1, y1] = [x0 - BOX_GROW, y0 - BOX_GROW, x1 + BOX_GROW, y1 + BOX_GROW];
      const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
      if (w > BOX_MAX.width || h > BOX_MAX.height || y1 >= FOOT_Y - 120) {
        faults.push(`${file}: what changes spans ${w} x ${h} px, down to ${FOOT_Y - y1} px above the feet`);
        continue;
      }
      // ...and nothing else moves: not the mouth, the cheeks, the arms, the ears, the scarf or the outline
      let moved = 0;
      let alpha = 0;
      for (let y = 0; y < CH; y++) {
        for (let x = 0; x < CW; x++) {
          if (atlas.data[(y * atlas.width + x) * 4 + 3] !== atlas.data[((y + CH) * atlas.width + x + 3 * CW) * 4 + 3]) alpha++;
          if ((x < x0 || x > x1 || y < y0 || y > y1) && apart(atlas, x, y) > SAME) moved++;
        }
      }
      if (moved || alpha) faults.push(`${file}: ${moved} px differ outside the eyes, the outline differs in ${alpha} px`);
    }
    expect(faults, 'looks whose blink cell is not the idle cell with the eyes shut').toEqual([]);
  });

  it('wears idle’s hat and idle’s over-hat piece', () => {
    expect(PLUSH_FRAME.blink).toBe(7);
    for (const [skin, row] of Object.entries(PLUSH_HAT_ANCHORS)) {
      expect(row[PLUSH_FRAME.blink], skin).toEqual(row[PLUSH_FRAME.idle]);
    }
  });
});

describe('an over-hat piece', () => {
  it('holds only the ear, horn or antenna: nothing from the middle of the crown, no head fur', async () => {
    const over = await raw(PLUSH_OVER_HAT_FILE);
    const cells = hatCells();
    expect(cells.length).toBeGreaterThanOrEqual(12 * 9);
    const crowns = new Map<string, [number, number, number]>();
    for (const skin of Object.keys(PLUSH_HAT_ANCHORS)) crowns.set(skin, await crownColour(skin));
    const faults: string[] = [];
    let pieces = 0;
    for (const { cell, skin, anchor } of cells) {
      const p = anchor.over;
      if (!p) continue;
      pieces++;
      const fur = crowns.get(skin)!;
      const dome = anchor.y - anchor.skullTop + 2;
      let [crown, core, shown] = [0, 0, 0];
      for (let py = 0; py < p.h; py++) {
        for (let px = 0; px < p.w; px++) {
          const i = ((p.ay + py) * over.width + p.ax + px) * 4;
          if (over.data[i + 3]! <= SHOWS) continue;
          shown++;
          // The pixel's middle, from the head's centre line (in head widths) and from the brim (px, up is negative)
          const dx = (p.x + px + 0.5 - anchor.x) / anchor.width;
          const dy = p.y + py + 0.5 - anchor.y;
          if (Math.abs(dx) < CROWN) crown++;
          const inCore = (dx / (0.5 * CORE)) ** 2 + (dy / (dome * CORE)) ** 2 <= 1;
          if (inCore && Math.hypot(over.data[i]! - fur[0], over.data[i + 1]! - fur[1], over.data[i + 2]! - fur[2]) < HEAD_FUR) core++;
        }
      }
      if (!shown) faults.push(`${cell}: the piece shows nothing`);
      if (crown || core > CORE_MAX) faults.push(`${cell}: ${crown} px in the middle of the crown, ${core} px of head fur inside the head`);
    }
    expect(pieces).toBeGreaterThanOrEqual(80);
    expect(faults, 'over-hat pieces that hold part of the head').toEqual([]);
  });
});
