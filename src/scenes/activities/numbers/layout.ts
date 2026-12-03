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

// Number sense (story K12). Band B targets are at least 80 px, band C at least 64 px, 24 px apart.

// MA-03 Quick look: the turtle in the middle, number buttons below.
export const TURTLE: Box = { x: 590, y: 420, width: 460, height: 322 };
/** The middle of the shell, and how many pixels one shell unit is across and down. */
export const SHELL: Pt & { sx: number; sy: number } = { x: 613, y: 406, sx: 120, sy: 90 };
export const QUICK_DOT_R = 10;
export function shellDot(d: Pt): Pt {
  return { x: SHELL.x + d.x * SHELL.sx, y: SHELL.y + d.y * SHELL.sy };
}

// MA-07 Make five, make ten: the whole on the left pan, two baskets on the right pan, apples on the sand below.
export const BASKET = { width: 150, height: 110 };
export const WHOLE_BASKET: Pt = { x: 330, y: 430 };
export const HAVE_BASKET: Pt = { x: 770, y: 430 };
export const EMPTY_BASKET: Pt = { x: 930, y: 430 };
export const BEAM_Y = 300;
/** How far a pan moves for each apple of difference (at most LEAN_MAX apples' worth). */
export const LEAN_PX = 12;
export const LEAN_MAX = 3;
export const PILE_APPLE = { width: 80, height: 80 };
export const PILE_SPOTS = 12;
export function pileAt(i: number): Pt {
  return { x: 590 + ((i % 6) - 2.5) * 104, y: 640 + Math.floor(i / 6) * 104 };
}
/** Apple k of n in a basket: rows of five, small. */
export function basketApple(basket: Pt, k: number, n: number): Pt {
  const perRow = 5;
  const rows = Math.ceil(n / perRow);
  const row = Math.floor(k / perRow);
  const inRow = row === rows - 1 ? n - row * perRow : perRow;
  return { x: basket.x + ((k % perRow) - (inRow - 1) / 2) * 27, y: basket.y - 2 + (row - (rows - 1) / 2) * 30 };
}

// MA-08 Number line jumps: ten planks along the pier, the frog above, the jump card on top.
export const PLANK = { width: 80, height: 130 };
export const PLANK_Y = 560;
export function plankAt(i: number): Pt {
  return { x: 122 + i * 104, y: PLANK_Y };
}
export const PIER_FROG = { width: 96, height: 96, dy: -112 };
export const JUMP_CARD: Box = { x: 590, y: 310, width: 300, height: 110 };

// MA-09 Missing numbers: a run of numbered planks, buoys on the water below.
export const RUN_PLANK = { width: 130, height: 130 };
export function runPlankAt(i: number, n: number): Pt {
  return { x: 590 + (i - (n - 1) / 2) * 160, y: 420 };
}
export const BUOY = { width: 120, height: 120 };
export function buoyAt(i: number, n: number): Pt {
  return { x: 590 + (i - (n - 1) / 2) * 170, y: 670 };
}

// MA-11 Bigger number: two number cards and the fish between them.
export const FISH_CARD = { width: 260, height: 220 };
export const FISH_CARDS: Record<'left' | 'right', Pt> = { left: { x: 300, y: 450 }, right: { x: 880, y: 450 } };
export const HUNGRY_FISH: Box = { x: 590, y: 450, width: 216, height: 156 };

// MA-12 Small to big: seals hold balls along the top; the row goes along the bottom.
export const BALL = { width: 130, height: 130 };
export function ballAt(i: number, n: number): Pt {
  return { x: 590 + (i - (n - 1) / 2) * 190, y: 310 };
}
export const SEAL = { width: 130, height: 122, dy: 120 };
export function slotAt(i: number, n: number): Pt {
  return { x: 590 + (i - (n - 1) / 2) * 190, y: 670 };
}

// MA-16 Skip counting: stepping stones in a 6 x 2 grid across the water; the frog starts on the left bank.
export const STONE = { width: 120, height: 100 };
export function stoneAt(i: number): Pt {
  return { x: 630 + ((i % 6) - 2.5) * 160, y: 400 + Math.floor(i / 6) * 200 };
}
export const BANK_FROG: Box = { x: 115, y: 500, width: 90, height: 90 };
export const FAR_BANK: Pt = { x: 1085, y: 500 };
