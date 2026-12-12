/**
 * Where the decorating activities' buttons sit (story K2), in design pixels
 * (1180 x 820). Plain numbers with no Phaser import, so the unit tests can
 * check every touch target is at least 64 px (README: big targets) and the
 * end-to-end tests can tap the same spots the scenes draw.
 */
import { WINDOW, type MenorahLook } from '../../../core/activities/maker/levels';
import { BALL_SIZES, type BallSize } from '../../../core/activities/maker/steps';
import { HOLDERS } from '../../../core/hanukkah/menorah';
import { holderTap, MENORAH, SHAMASH_TAP, type Pt } from '../layout';

// The decorate engine (DecorateEngine.ts) ----------------------------------------

/**
 * The tray to the right of the scene: two columns of three pieces a page,
 * 96 px cards 24 px apart (story K16), the page arrows under them and done
 * at the bottom.
 */
export const TRAY = { left: 890, right: 1110, top: 240, bottom: 690, cols: [940, 1060], rows: [290, 410, 530] } as const;
/** The tray's card runs this far below `TRAY.bottom`, round the done button, and ends inside the panel. */
export const TRAY_FOOT = 100;
/** A tray card, and its tap area. */
export const TRAY_CARD = 96;
export const DONE_AT = { x: 1000, y: 742 } as const;
export const PAGE_AT = { prev: { x: 940, y: 638 }, next: { x: 1060, y: 638 } } as const;
export const PAGE_TAP = 70;
/** Toolbar in the panel's top bar: after Easy, Hard and Play (ACTIVITY_BAR), before close. */
export const TOOLS = { undo: 526, camera: 614, pictures: 702, shrink: 790, grow: 878, turn: 966, y: 178 } as const;
/** The tool and done buttons are 88 px art (docs/art); the pictures frame is 130 x 120 shown at 0.68. */
export const TOOL_SIZE = 88;
export const PICTURES_SCALE = 0.68;

// BD-02 gingerbread house ----------------------------------------------------------

/** Where the shape buttons sit while building (in the tray column). */
export function shapeAt(i: number): Pt {
  return { x: TRAY.cols[i % 2], y: 355 + Math.floor(i / 2) * 105 };
}
export const SHAPE_BUTTON = 100;

// BD-03 Hanukkah window ------------------------------------------------------------

/**
 * The menorah stands on the sill at 0.8 of its size in the menorah activity,
 * so its holders stay 64 px apart (the smallest touch target).
 */
export const WINDOW_MENORAH = { x: 470, bottom: WINDOW.sill - 68, scale: 0.8 } as const;
const MENORAH_Y = WINDOW_MENORAH.bottom - (300 * WINDOW_MENORAH.scale) / 2;

/** A point of the menorah activity's layout, moved onto the window sill. */
export function onSill(x: number, y: number): Pt {
  return { x: WINDOW_MENORAH.x + (x - MENORAH.x) * WINDOW_MENORAH.scale, y: MENORAH_Y + (y - MENORAH.y) * WINDOW_MENORAH.scale };
}

/** Where to tap a holder or the shamash on the sill, and how big. */
export const windowHolderTap = (h: number): Pt => onSill(holderTap(h).x, holderTap(h).y - 10);
export const WINDOW_SHAMASH_TAP = onSill(SHAMASH_TAP.x, SHAMASH_TAP.y - 10);
export const WINDOW_TAP_SIZE = { width: 80 * WINDOW_MENORAH.scale, height: 200 * WINDOW_MENORAH.scale } as const;
export const WINDOW_HOLDERS = HOLDERS;

/** The two menorah buttons, in the tray column. */
export const LOOK_AT: Readonly<Record<MenorahLook, Pt>> = {
  gold: { x: (TRAY.left + TRAY.right) / 2, y: 360 },
  silver: { x: (TRAY.left + TRAY.right) / 2, y: 540 },
};
export const LOOK_SIZE = { width: 200, height: 150 } as const;

// BD-04 Kwanzaa table --------------------------------------------------------------

/** The symbol buttons while Nubbin names them (L3), in the tray column. */
export function symbolAt(i: number): Pt {
  return { x: TRAY.cols[i % 2], y: TRAY.rows[0] + Math.floor(i / 2) * 105 };
}
export const SYMBOL_BUTTON = 96;

// BD-05 sticker scene --------------------------------------------------------------

/** The four place buttons, one above the other in the tray column. */
export const BACKDROP_AT = (i: number): Pt => ({ x: (TRAY.left + TRAY.right) / 2, y: 300 + i * 112 });
export const BACKDROP_SIZE = { width: 190, height: 104 } as const;
/** The talking button (an idea for the story; nothing is recorded), bottom left of the scene. */
export const TELL_AT = { x: 130, y: 720 } as const;
export const TELL_SIZE = 96;

// BD-08 snow friend ----------------------------------------------------------------

/** Where a snowball waits on the ground: slots one above the other in the tray column. */
export const groundAt = (slot: number): Pt => ({ x: (TRAY.left + TRAY.right) / 2, y: 330 + slot * 140 });
export const GROUND_TAP = 120;
/** L3: the tap area over each friend when asked which is taller. */
export const FRIEND_TAP_WIDTH = 220;

/** Snowball radius on the stack. */
export const BALL_R: Readonly<Record<BallSize, number>> = { big: 90, middle: 66, small: 46 };
/** On the ground (in the tray column) the balls are shown smaller, still in size order. */
export const GROUND_SCALE = 0.6;
export const SNOW_GROUND = 735;
/** Balls overlap a little where they sit on each other. */
const SQUASH = 16;

/** Where friend f stands (one friend in the middle, two side by side). */
export const friendX = (f: number, friends: number): number => (friends === 1 ? 470 : f === 0 ? 300 : 640);

/** The centre of the ball at height i (0 = bottom) on a stack. */
export function stackY(i: number): number {
  let y = SNOW_GROUND;
  for (let k = 0; k <= i; k++) {
    const r = BALL_R[BALL_SIZES[k]];
    y -= k === 0 ? r : r + BALL_R[BALL_SIZES[k - 1]] - SQUASH;
  }
  return y;
}

// Story K16 ------------------------------------------------------------------------
// Band A targets (96 px, 24 px apart) on every level: these activities start at age A.

/** The K16 touch target and the gap between targets. */
export const K16_TARGET = 96;
export const K16_GAP = 24;

/** BD-06: the four shape blocks, one above the other in the tray column. */
export const blockAt = (i: number): Pt => ({ x: (TRAY.left + TRAY.right) / 2, y: 300 + i * 120 });

/** BD-06 L3: where each slot of the built house is (BLOCK_HOUSE: wall 270-570, top 500, base 720). */
export const SLOT_AT = {
  'roof-top': { x: 520, y: 405 },
  'round-window': { x: 420, y: 545 },
  'under-round': { x: 420, y: 670 },
  'left-wall': { x: 300, y: 640 },
  'right-wall': { x: 540, y: 640 },
  'beside-house': { x: 720, y: 640 },
} as const satisfies Record<string, Pt>;

/**
 * BD-09: the quilt's squares step down through the bands as the quilt grows
 * (L1 4 x 4 at 96 px, L2 4 x 4 at 80, L3 6 x 6 at 64), always 24 px apart.
 * L2's card row sits above the quilt.
 */
export const QUILT_TARGET = [96, 80, 64] as const;
export interface QuiltGrid {
  size: number;
  cell: number;
  pitch: number;
  left: number;
  top: number;
}
export function quiltGrid(level: number, size: number): QuiltGrid {
  const cell = QUILT_TARGET[level];
  const pitch = cell + K16_GAP;
  const span = size * pitch - K16_GAP;
  const top = level === 1 ? 370 : 240 + (540 - span) / 2;
  return { size, cell, pitch, left: 470 - span / 2, top };
}
/** The centre of quilt square i. */
export function quiltSquareAt(g: QuiltGrid, i: number): Pt {
  return { x: g.left + (i % g.size) * g.pitch + g.cell / 2, y: g.top + Math.floor(i / g.size) * g.pitch + g.cell / 2 };
}
/** L2: the card row (smaller squares, not tappable). */
export const QUILT_CARD = { y: 300, cell: 56, gap: 12 } as const;
