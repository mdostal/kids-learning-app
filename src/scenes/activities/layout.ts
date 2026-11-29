/**
 * Where things sit on the activity screens, in design pixels (1180 x 820).
 * Plain numbers with no Phaser import, so the end-to-end tests can tap the
 * same spots the scenes draw.
 */
import { HOLDERS } from '../../core/hanukkah/menorah';
import type { Move } from '../../core/hanukkah/dreidel';
import { CRAYONS, type Crayon } from '../../core/hanukkah/coloring';
import type { ActivityGame } from '../../core/worlds';

export interface Pt {
  x: number;
  y: number;
}

/** The card the activity is drawn on (the HUD row stays visible above it). */
export const PANEL = { x: 30, y: 116, width: 1120, height: 684 };
/** Close button, top right of the panel. */
export const CLOSE: Pt = { x: 1100, y: 166 };
/** Nubbin, small, bottom left: tap to hear the instruction again. */
export const GUIDE: Pt = { x: 92, y: 790 };
/** Where the star appears when the activity is done. */
export const STAR_AT: Readonly<Record<ActivityGame, Pt>> = {
  menorah: { x: 590, y: 200 },
  dreidel: { x: 700, y: 620 },
  latkes: { x: 860, y: 470 },
  coloring: { x: 990, y: 740 },
};

// Menorah (docs/art/menorah.svg is 760 x 300; cup centres at x = 60 + 80 * slot, the shamash in slot 4).
export const MENORAH: Pt = { x: 590, y: 500 };
const MENORAH_LEFT = MENORAH.x - 380;
const MENORAH_TOP = MENORAH.y - 150;
/** Top of a candle cup: candles stand here. */
export const CUP_Y = MENORAH_TOP + 150;
export const SHAMASH_CUP_Y = MENORAH_TOP + 90;
export const SHAMASH_X = MENORAH_LEFT + 60 + 80 * 4;
export const CANDLE_HEIGHT = 110;

/** Holder 0 is the leftmost cup; the shamash sits between holders 3 and 4. */
export function holderX(h: number): number {
  const slot = h < HOLDERS / 2 ? h : h + 1;
  return MENORAH_LEFT + 60 + 80 * slot;
}
/** Where to tap a holder (on its candle, or where its candle goes). */
export function holderTap(h: number): Pt {
  return { x: holderX(h), y: CUP_Y - 50 };
}
export const SHAMASH_TAP: Pt = { x: SHAMASH_X, y: SHAMASH_CUP_Y - 50 };
/** The night dots, top left: one per night, filled up to tonight. */
export function nightDot(i: number): Pt {
  return { x: 110 + i * 40, y: 180 };
}

// Dreidel game.
export const DREIDEL: Pt = { x: 290, y: 390 };
/** The middle of the dreidel's blank front face (docs/art/dreidel.svg: 100, 132 of 200 x 270). */
export const DREIDEL_FACE: Pt = { x: DREIDEL.x, y: DREIDEL.y - 3 };
export const POT: Pt = { x: 790, y: 330 };
export const CARD = { width: 190, height: 160 };
/** The picture cards to choose from, in a row under the pot. */
export function cardAt(i: number, n: number): Pt {
  return { x: 700 + (i - (n - 1) / 2) * 210, y: 620 };
}
export function cardFor(move: Move, choices: readonly Move[]): Pt {
  return cardAt(choices.indexOf(move), choices.length);
}
/** The child's own coins, a row along the bottom. */
export function myCoin(i: number): Pt {
  return { x: 190 + (i % 12) * 40, y: 770 - Math.floor(i / 12) * 26 };
}

// Latke kitchen.
export const POTATO: Pt = { x: 200, y: 330 };
export const BOWL: Pt = { x: 430, y: 340 };
export const SPOON: Pt = { x: 650, y: 330 };
export const PAN: Pt = { x: 620, y: 640 };
export const APPLESAUCE: Pt = { x: 1040, y: 330 };
export const SOUR_CREAM: Pt = { x: 1040, y: 640 };
/** Latke spots inside the pan (docs/art/pan.svg: inner ellipse centred at 250, 100 of 620 x 200). */
export function latkeAt(i: number, n: number): Pt {
  const cx = PAN.x - 310 + 250;
  const cy = PAN.y;
  if (n <= 3) return { x: cx + (i - (n - 1) / 2) * 130, y: cy };
  const row = i < 3 ? 0 : 1;
  const inRow = row === 0 ? 3 : n - 3;
  const col = row === 0 ? i : i - 3;
  return { x: cx + (col - (inRow - 1) / 2) * 125, y: cy - 36 + row * 72 };
}

// Coloring page.
export const PAGE_ORIGIN: Pt = { x: 110, y: 190 };
export const CRAYON_SIZE = { width: 150, height: 56 };
export function crayonAt(c: Crayon): Pt {
  return { x: 990, y: 230 + CRAYONS.indexOf(c) * 86 };
}
/** A page point (from src/core/hanukkah/coloring.ts) on the screen. */
export function pagePoint(x: number, y: number): Pt {
  return { x: PAGE_ORIGIN.x + x, y: PAGE_ORIGIN.y + y };
}
