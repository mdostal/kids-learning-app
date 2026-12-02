/**
 * Where things sit on the Counting Cove activity screens, in design pixels
 * (1180 x 820), inside the shared panel (ACTIVITY_AREA x 60-1120, y 230-790).
 * Plain numbers with no Phaser import, so the unit tests can check target
 * sizes (band A: at least 96 px, 24 px apart) and the end-to-end tests can
 * tap the same spots.
 */
import { SEATS_PER_ROW, seatAt } from '../../../core/activities/numbers/games';

export interface Pt {
  x: number;
  y: number;
}

export interface Box extends Pt {
  width: number;
  height: number;
}

/** Number buttons: up to four in a row along the bottom. */
export const CHOICE = { width: 150, height: 112 };
export const CHOICE_Y = 702;
export function choiceAt(i: number, n: number, y = CHOICE_Y): Pt {
  return { x: 590 + (i - (n - 1) / 2) * (CHOICE.width + 44), y };
}

// MA-01 Count and tap: crabs on a grid of 8 x 3 spots.
export const CRAB = { width: 104, height: 96 };
const CRAB_COLS = 8;
export function crabCell(cell: number): Pt {
  return { x: 130 + (cell % CRAB_COLS) * 132, y: 300 + Math.floor(cell / CRAB_COLS) * 120 };
}

// MA-02 Match the amount: buckets in a row, flags on the sand below.
export const BUCKET = { width: 200, height: 210 };
export function bucketAt(i: number, n: number): Pt {
  return { x: 590 + (i - (n - 1) / 2) * 250, y: 410 };
}
export const FLAG = { width: 130, height: 110 };
export function flagAt(i: number, n: number): Pt {
  return { x: 590 + (i - (n - 1) / 2) * 200, y: 690 };
}
/** Where shell k of n lies in a bucket (rows of up to five). */
export function shellAt(bucket: Pt, k: number, n: number): Pt {
  const perRow = n > 5 ? 5 : n;
  const rows = Math.ceil(n / perRow);
  const row = Math.floor(k / perRow);
  const inRow = row === rows - 1 ? n - row * perRow : perRow;
  const col = k % perRow;
  return { x: bucket.x + (col - (inRow - 1) / 2) * 34, y: bucket.y + 20 + (row - (rows - 1) / 2) * 36 };
}

// MA-04 Ten-frame boats: two rows of five seats.
export const SEAT = { width: 110, height: 110 };
export const BOAT: Pt = { x: 560, y: 450 };
export function seatPos(i: number): Pt {
  const { row, col } = seatAt(i);
  return { x: BOAT.x + (col - (SEATS_PER_ROW - 1) / 2) * 136, y: BOAT.y - 67 + row * 134 };
}
/** The sail: tap it to send the boat off. */
export const SAIL: Box = { x: 1010, y: 450, width: 150, height: 200 };
/** The flag showing how many to seat. */
export const ASK_FLAG: Pt = { x: 160, y: 450 };
/** Fill rounds: number buttons below the boat. */
export const FILL_CHOICE_Y = 712;

// MA-05 / MA-06 Hop in and fly away: up to 20 frogs on a log, birds on a wire.
export function critterAt(i: number, total: number): Pt {
  const perRow = 10;
  const rows = Math.ceil(total / perRow);
  const row = Math.floor(i / perRow);
  return { x: 185 + (i % perRow) * 90, y: rows === 1 ? 450 : 390 + row * 120 };
}
/** Where a frog waits before it hops on (and where a bird flies to). */
export const OFFSTAGE: Pt = { x: 1240, y: 300 };

// MA-10 More or less: two nets, and "the same" on L3.
export const NET = { width: 400, height: 340 };
export const NETS: Record<'left' | 'right', Pt> = { left: { x: 330, y: 450 }, right: { x: 850, y: 450 } };
export const SAME: Box = { x: 590, y: 715, width: 200, height: 112 };
/** Fish k of n in a net (rows of up to four). */
export function fishAt(net: Pt, k: number, n: number): Pt {
  const perRow = 4;
  const rows = Math.ceil(n / perRow);
  const row = Math.floor(k / perRow);
  const inRow = row === rows - 1 ? n - row * perRow : perRow;
  return { x: net.x + ((k % perRow) - (inRow - 1) / 2) * 82, y: net.y + 10 + (row - (rows - 1) / 2) * 70 };
}
/** The hint lines the fish up one to one: the left net's fish on one row, the right's just below. */
export function pairAt(side: 'left' | 'right', k: number): Pt {
  return { x: 170 + k * 84, y: side === 'left' ? 420 : 500 };
}
