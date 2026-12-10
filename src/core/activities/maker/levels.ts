/**
 * The six decorating activities of story K2 (plan 5.5: BD-01 to BD-05,
 * BD-08): where pieces may go, what is in the tray, and the gentle goals of
 * each level. Easy starts at L1 and Hard at the last level (plan section 1);
 * the levels between are there for the adapting difficulty that comes with K4.
 *
 * Positions are game design pixels inside the activity panel: the scene
 * (STAGE) on the left, the tray on the right.
 */

import type { Mode } from '../../progress';
import { randInt, shuffle, XMAS_COLORS, type Rng, type XmasColor } from '../rules';
import { hasPiece, rectArea, triangleArea, type Area, type Goal, type Piece } from './board';
import { SNOW_LEVELS, type SnowLevel } from './steps';

/** The level a mode starts at (0-based): Easy the first, Hard the last. */
export function levelFor(mode: Mode, levels: number): number {
  return mode === 'hard' ? levels - 1 : 0;
}

/** The scene part of the panel; the tray is to its right. */
export const STAGE = { left: 70, top: 240, right: 870, bottom: 780 } as const;
export const stageArea: Area = rectArea(STAGE.left + 20, STAGE.top + 20, STAGE.right - 20, STAGE.bottom - 20);

// BD-01 Trim the big tree ------------------------------------------------------

export const TREE = { cx: 470, top: 262, bottom: 700, half: 300 } as const;
/** Pieces snap only to the tree: the triangle of branches (and a little room above the tip for the topper). */
export const treeArea: Area = (x, y) => triangleArea(TREE.cx, TREE.top, TREE.bottom, TREE.half)(x, y) || (Math.abs(x - TREE.cx) <= 60 && y >= TREE.top - 30 && y <= TREE.top + 40);
/** The garlands drape across the tree at these heights (L3 makes a pattern along one). */
export const GARLANDS = [440, 560, 660] as const;

export const ornamentKind = (c: XmasColor): string => `ornament-${c}`;
export const TREE_EXTRAS = ['topper-star', 'topper-bow', 'light', 'candy-cane', 'snowflake'] as const;

/** Ornaments the child collected in the ornament hunt (CO-01) come first in the tray. */
export function treeTray(collected: (c: XmasColor) => boolean): { kind: string; collected: boolean }[] {
  const colors = [...XMAS_COLORS].sort((a, b) => Number(collected(b)) - Number(collected(a)));
  return [...colors.map((c) => ({ kind: ornamentKind(c), collected: collected(c) })), ...TREE_EXTRAS.map((kind) => ({ kind, collected: false }))];
}

const isOrnament = (k: string): boolean => k.startsWith('ornament-');

/**
 * L3: at least four ornaments along one garland, left to right, taking turns
 * between two colors (red, blue, red, blue).
 */
export function garlandPattern(pieces: readonly Piece[]): boolean {
  return GARLANDS.some((gy) => {
    const row = pieces.filter((p) => isOrnament(p.kind) && Math.abs(p.y - gy) <= 45).sort((a, b) => a.x - b.x);
    for (let start = 0; start + 4 <= row.length; start++) {
      let run = 1;
      for (let i = start + 1; i < row.length; i++) {
        const a = row[start].kind;
        const b = row[start + 1].kind;
        if (a === b) break;
        if (row[i].kind !== ((i - start) % 2 === 0 ? a : b)) break;
        run++;
        if (run >= 4) return true;
      }
    }
    return false;
  });
}

export const TREE_LEVELS: readonly (readonly Goal[])[] = [
  [],
  [
    { id: 'star-top', met: (ps) => hasPiece(ps, 'topper-star', (p) => p.y <= TREE.top + 70) },
    { id: 'red-bottom', met: (ps) => hasPiece(ps, ornamentKind('red'), (p) => p.y >= TREE.bottom - 130) },
  ],
  [{ id: 'pattern', met: garlandPattern }],
];

// BD-02 Gingerbread house ------------------------------------------------------

export const HOUSE = { cx: 470, base: 720, wall: 300, roof: 170 } as const;
/** Sweets go on the walls and the roof. */
export const houseArea: Area = (x, y) => {
  const left = HOUSE.cx - HOUSE.wall / 2 - 20;
  const right = HOUSE.cx + HOUSE.wall / 2 + 20;
  const wallTop = HOUSE.base - HOUSE.wall;
  if (x >= left && x <= right && y >= wallTop && y <= HOUSE.base) return true;
  // The roof triangle above the walls.
  return triangleArea(HOUSE.cx, wallTop - HOUSE.roof, wallTop, HOUSE.wall / 2 + 50)(x, y);
};
export const SWEETS = ['icing', 'gumdrop-red', 'gumdrop-green', 'gumdrop-yellow', 'peppermint', 'candy-cane', 'cookie-star', 'sweet-heart'] as const;
export type Sweet = (typeof SWEETS)[number];

export interface HouseLevel {
  /** Build the house from shapes first (L2, L3). */
  build: boolean;
  /** A picture card of sweets to copy (L3). */
  card: number;
}
export const HOUSE_LEVELS: readonly HouseLevel[] = [
  { build: false, card: 0 },
  { build: true, card: 0 },
  { build: true, card: 3 },
];

/** L3's picture card: three different sweets to put on the house. */
export function houseCard(level: HouseLevel, rng: Rng): Sweet[] {
  return shuffle(rng, SWEETS.filter((s) => s !== 'icing')).slice(0, level.card);
}

export function cardGoal(card: readonly Sweet[]): Goal[] {
  return card.length ? [{ id: 'card', met: (ps) => card.every((k) => hasPiece(ps, k)) }] : [];
}

// BD-03 Hanukkah window --------------------------------------------------------

export const WINDOW = { left: 170, top: 270, right: 770, bottom: 610, sill: 680 } as const;
/** Decorations go on the window glass (the menorah stands on the sill). */
export const windowArea: Area = rectArea(WINDOW.left, WINDOW.top, WINDOW.right, WINDOW.bottom);
/** Only Hanukkah things: no decorations from other holidays (plan BD-03 accept). */
export const WINDOW_PIECES = ['dreidel', 'gelt', 'chain-blue', 'chain-white', 'star-blue', 'star-white', 'light-blue'] as const;
export const MENORAH_LOOKS = ['gold', 'silver'] as const;
export type MenorahLook = (typeof MENORAH_LOOKS)[number];

export interface WindowLevel {
  /** Set tonight's candles before decorating. */
  candles: boolean;
  /** Candles in from the right and lit from the left, as in the menorah activity. */
  ordered: boolean;
  nights: readonly [number, number];
}
export const WINDOW_LEVELS: readonly WindowLevel[] = [
  { candles: false, ordered: false, nights: [1, 8] },
  { candles: true, ordered: false, nights: [2, 5] },
  { candles: true, ordered: true, nights: [4, 8] },
];

export function windowNight(level: WindowLevel, rng: Rng): number {
  return randInt(rng, level.nights[0], level.nights[1]);
}

// BD-04 Kwanzaa table ----------------------------------------------------------

export const TABLE = { left: 110, top: 430, right: 830, bottom: 760 } as const;
export const tableArea: Area = rectArea(TABLE.left, TABLE.top, TABLE.right, TABLE.bottom);
/** Cloth patterns of our own (stripes and blocks in the Kwanzaa colors), not copied from real kente. */
export const TABLE_DECOR = ['cloth-stripes', 'cloth-blocks'] as const;

export interface TableLevel {
  goals: readonly Goal[];
  /** Nubbin names each symbol and the child picks it (L3). */
  named: boolean;
}
export const TABLE_LEVELS: readonly TableLevel[] = [
  { goals: [], named: false },
  { goals: [{ id: 'unity-cup', met: (ps) => hasPiece(ps, 'kikombe') }], named: false },
  { goals: [], named: true },
];

// BD-05 Sticker scene ----------------------------------------------------------

/** A sticker placed on a scene is drawn this many px across at scale 1. */
export const STICKER_BOX = 90;
export const BACKDROPS = ['snow', 'beach', 'woods', 'space'] as const;
export type Backdrop = (typeof BACKDROPS)[number];
/** The "tell it" prompts (nothing is ever recorded). */
export const SCENE_PROMPTS = ['who', 'next', 'name', 'weather'] as const;
/** Pieces for a child with no stickers yet: stars and other little shapes to place. */
export const SCENE_STARTERS = ['topper-star', 'star-blue', 'star-white', 'snowflake', 'light'] as const;
/** The scene tray: the stickers the child earned (each once), or the starters while there are none. */
export function sceneTray(earned: readonly string[]): { kinds: string[]; earned: boolean } {
  const kinds = [...new Set(earned)];
  return kinds.length ? { kinds, earned: true } : { kinds: [...SCENE_STARTERS], earned: false };
}

// BD-08 Snow friend ------------------------------------------------------------

export const SNOW_PIECES = ['hat', 'scarf', 'carrot', 'pebble', 'stick-arm', 'mitten', 'earmuffs', 'button-red'] as const;
export const snowLevel = (level: number): SnowLevel => SNOW_LEVELS[level];
