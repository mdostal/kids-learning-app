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

// CA-02 Free draw: brushes and tools in two columns, the paper on the right, clear and done on the top bar.
export const BRUSH_AT = (i: number): Pt => ({ x: 110, y: 300 + i * PITCH });
export const TOOL_AT = { color: { x: 230, y: 300 }, size: { x: 230, y: 420 }, stamps: { x: 230, y: 540 }, undo: { x: 230, y: 660 } } as const;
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
