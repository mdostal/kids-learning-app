/**
 * Where things sit on the Cloud Meadow activity screens, in design pixels
 * (1180 x 820), inside the shared panel (ACTIVITY_AREA x 60-1120, y 230-790).
 * Plain numbers with no Phaser import, so the unit tests can check target
 * sizes (band A: at least 96 px, 24 px apart) and the end-to-end tests can
 * tap the same spots.
 */
import { ACTIVITY_AREA } from '../../../core/layout';
import { DOT_FRAME } from '../../../core/activities/calm/dots';
import { PAGE } from '../../../core/activities/calm/pages';
import type { Cell } from '../../../core/activities/maze';

export interface Pt {
  x: number;
  y: number;
}

/** Band A buttons: 96 px, on a 120 px grid (24 px apart). */
export const BUTTON = 96;
const PITCH = 120;
const CENTER = { x: (ACTIVITY_AREA.left + ACTIVITY_AREA.right) / 2, y: (ACTIVITY_AREA.top + ACTIVITY_AREA.bottom) / 2 };

/** The tray on the left: three columns, four rows of buttons. */
export function trayAt(i: number, cols = 3): Pt {
  return { x: 110 + (i % cols) * PITCH, y: 300 + Math.floor(i / cols) * PITCH };
}

// CA-01 Tap to color: the page on the right, ten crayons and the page-turn buttons in the tray.
export const PAGE_AT: Pt = { x: 450, y: 260 };
export const PAGE_SIZE = PAGE;
export const crayonAt = (i: number): Pt => trayAt(i);
export const PAGE_PREV = trayAt(10);
export const PAGE_NEXT = trayAt(11);

/** Page coordinates to the screen and back. */
export const pageToScreen = (p: Pt): Pt => ({ x: PAGE_AT.x + p.x, y: PAGE_AT.y + p.y });
export const screenToPage = (p: Pt): Pt => ({ x: p.x - PAGE_AT.x, y: p.y - PAGE_AT.y });

// CA-02 Free draw. The color sits on top in its own wide panel, so it reads as "the color of what
// you draw with" and not as one more shape to pick. Under a divider: the four brushes, then size
// and stamps. The paper is on the right; undo, clear and done are page actions on the top bar.
export const COLOR_PANEL = { x: 170, y: 300, w: 216, h: BUTTON } as const;
export const TOOL_DIVIDER_Y = 366;
export const BRUSH_AT = (i: number): Pt => ({ x: 110 + (i % 2) * PITCH, y: 432 + Math.floor(i / 2) * PITCH });
export const TOOL_AT = { color: { x: COLOR_PANEL.x, y: COLOR_PANEL.y }, size: { x: 110, y: 672 }, stamps: { x: 230, y: 672 }, undo: { x: 760, y: 178 } } as const;
export const CLEAR_AT: Pt = { x: 620, y: 178 };
export const DONE_AT: Pt = { x: 900, y: 178 };
export const PAPER = { left: 330, top: 240, right: 1110, bottom: 785 } as const;
/** The color and stamp trays open over the paper. */
export function swatchAt(i: number, cols = 5): Pt {
  return { x: 480 + (i % cols) * PITCH, y: 400 + Math.floor(i / cols) * PITCH };
}
/** "Are you sure?": keep the drawing (left) or clear it (right). */
export const CLEAR_NO: Pt = { x: 600, y: 520 };
export const CLEAR_YES: Pt = { x: 840, y: 520 };
export const CLEAR_BUTTON = 160;

// CA-03 Mazes: the grid in the middle of the panel.
export function mazeOrigin(cols: number, rows: number, cell: number): Pt {
  return { x: Math.round(CENTER.x - (cols * cell) / 2), y: Math.round(CENTER.y - (rows * cell) / 2) };
}
export function cellCenter(c: Cell, origin: Pt, cell: number): Pt {
  return { x: origin.x + c.col * cell + cell / 2, y: origin.y + c.row * cell + cell / 2 };
}
export function cellAt(p: Pt, origin: Pt, cell: number): Cell {
  return { col: Math.floor((p.x - origin.x) / cell), row: Math.floor((p.y - origin.y) / cell) };
}

// CA-04 Dot to dot: the picture frame in the middle of the panel.
export const DOT_AT: Pt = { x: Math.round(CENTER.x - DOT_FRAME.w / 2), y: Math.round(CENTER.y - DOT_FRAME.h / 2) };
export const dotToScreen = (p: Pt): Pt => ({ x: DOT_AT.x + p.x, y: DOT_AT.y + p.y });

// CA-09 Memory match: a grid of cards in the middle of the panel.
export function cardSize(cols: number, rows: number): { width: number; height: number } {
  return { width: Math.min(170, Math.floor(1040 / cols)) - 24, height: Math.min(250, Math.floor(540 / rows)) - 24 };
}
export function cardAt(i: number, cols: number, rows: number): Pt {
  const s = cardSize(cols, rows);
  const px = s.width + 24;
  const py = s.height + 24;
  return { x: CENTER.x + ((i % cols) - (cols - 1) / 2) * px, y: CENTER.y + (Math.floor(i / cols) - (rows - 1) / 2) * py };
}

// Music Pond (story K18). Every tap target is at least BUTTON wide, 24 px from the next.

/** CA-05 Rainbow xylophone: eight bars, low (long, left) to high (short, right), and the listen button above. */
export const XYLO = { width: BUTTON, y: 580, tallest: 400, step: 20 } as const;
export const barAt = (i: number): Pt => ({ x: 170 + i * PITCH, y: XYLO.y });
export const barHeight = (i: number): number => XYLO.tallest - i * XYLO.step;
export const XYLO_LISTEN: Pt = { x: CENTER.x, y: 290 };

/** CA-06 Sound match: the speaker (tap to hear again) and its caption, then the pictures in a row. */
export const SPEAKER_AT: Pt = { x: 470, y: 330 };
export const SPEAKER = 128;
export const CAPTION_AT: Pt = { x: 560, y: 330 };
export const CHOICE = 200;
export const choiceAt = (i: number, n: number): Pt => ({ x: CENTER.x + (i - (n - 1) / 2) * (CHOICE + 40), y: 600 });

/** CA-07 Rhythm drums: the big drum, the frog that bounces on the beat, the beat dots and the listen button. */
export const DRUM_AT: Pt = { x: 660, y: 590 };
export const DRUM_R = 150;
export const FROG_AT: Pt = { x: 300, y: 620 };
export const RHYTHM_LISTEN: Pt = { x: 1000, y: 300 };
/** Beat dots across the top: a long beat leaves a double gap after it. */
export function beatDotAt(start: number, total: number): Pt {
  return { x: CENTER.x - 120 + (start - (total - 1) / 2) * 70, y: 300 };
}

/** CA-08 Breathing buddy: Nubbin, the balloon (it grows and shrinks between two sizes) and one dot per breath. */
export const NUBBIN_AT: Pt = { x: 330, y: 620 };
export const BALLOON_AT: Pt = { x: 720, y: 480 };
export const BALLOON = { small: 70, big: 170 } as const;
export const breathDotAt = (i: number, n: number): Pt => ({ x: CENTER.x + (i - (n - 1) / 2) * 44, y: 750 });
