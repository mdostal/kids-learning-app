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
/** A shell in a bucket, and how far apart shells lie. */
export const BUCKET_SHELL = { width: 28, height: 26, dx: 31, dy: 32 } as const;
/**
 * The bucket's blue side, where shells lie, measured from the bucket's middle
 * (the picture is drawn at its own 200 px): under the rim, above the bottom,
 * and narrowing on the way down.
 */
export const BUCKET_SIDE = {
  top: -21,
  bottom: 85,
  halfWidthAt(dy: number): number {
    return 77 - (20 * (dy + 40)) / 128;
  },
} as const;
/** Where shell k of n lies in a bucket: rows of up to four, the short row last, so every shell is on the bucket's side. */
export function shellAt(bucket: Pt, k: number, n: number): Pt {
  const perRow = 4;
  const rows = Math.ceil(n / perRow);
  const row = Math.floor(k / perRow);
  const inRow = row === rows - 1 ? n - row * perRow : perRow;
  const col = k % perRow;
  return { x: bucket.x + (col - (inRow - 1) / 2) * BUCKET_SHELL.dx, y: bucket.y + 26 + (row - (rows - 1) / 2) * BUCKET_SHELL.dy };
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
/** The boat's hull, centred on BOAT. */
export const HULL = { width: 690, height: 330 } as const;
/**
 * The card showing what to seat and how many: a friend's picture over the
 * number and its dots ("this many friends"). Left of the hull and clear of it
 * (it used to sit on the hull's rim). `friend` and `number` are measured from
 * the card's middle.
 */
export const ASK_FLAG = { x: 136, y: 450, width: 130, height: 250, friend: { y: -80, size: 64 }, number: { y: 34, height: 180 } } as const;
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
/**
 * The stand under the beam: a post down from the beam and a foot across its
 * end. The foot stops above the loose apples so none of them sits on it.
 */
export const STAND = { post: { x: 575, width: 30, height: 260 }, foot: { x: 500, y: BEAM_Y + 250, width: 180, height: 26 } } as const;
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
/**
 * The two banks and the river between them, mirrored about the game's middle (x 590), and the stones centred on
 * the river (layout sweep, t-016: the banks were 60..180 and 1030..1140, the river 15 px right of the middle and
 * the stones 40 px right, the last ones on the far bank).
 */
export const BANKS = { near: { x: 50, width: 120 }, far: { x: 1010, width: 120 }, y: 280, height: 440 };
export const RIVER = { x: 160, y: 290, width: 860, height: 420 };
const STONE_STEP = 148; // six stones fill the river: 5 x 148 + 120 = 860, 28 px apart.
export function stoneAt(i: number): Pt {
  return { x: RIVER.x + RIVER.width / 2 + ((i % 6) - 2.5) * STONE_STEP, y: 400 + Math.floor(i / 6) * 200 };
}
export const BANK_FROG: Box = { x: 110, y: 500, width: 90, height: 90 };
export const FAR_BANK: Pt = { x: 1070, y: 500 };

// Shape Shop (story K13). Band A targets are at least 96 px, band B 80 px, band C 64 px, 24 px apart.

/** A row of n things centred on the screen, `gap` apart. */
function rowAt(i: number, n: number, gap: number, y: number): Pt {
  return { x: 590 + (i - (n - 1) / 2) * gap, y };
}

// MA-13 Find the shape: the asked shape on a sign, the shop shelf below.
export const SHAPE_SIGN: Box = { x: 590, y: 305, width: 170, height: 120 };
export const SHELF_ITEM = { width: 190, height: 190 };
export const SHELF_Y = 530;
export const shelfAt = (i: number, n: number): Pt => rowAt(i, n, 240, SHELF_Y);

// MA-14 Shape sorting: the sorter box's holes on top, blocks on the floor.
export const HOLE = { width: 180, height: 180 };
export const holeAt = (i: number, n: number): Pt => rowAt(i, n, 236, 400);
export const BLOCK = { width: 128, height: 128 };
export const blockAt = (i: number, n: number): Pt => rowAt(i, n, 160, 680);

// MA-15 What comes next: the bead string, the beads to pick below.
export const BEAD_STRING_Y = 400;
export const BEAD_SIZE = 84;
export const beadAt = (i: number, n: number): Pt => rowAt(i, n, Math.min(116, 960 / n), BEAD_STRING_Y);
/** L3's string beads replay their sound when tapped: as wide as fits with 24 px between them. */
export const beadTapWidth = (n: number): number => Math.min(BEAD_SIZE + 20, Math.min(116, 960 / n) - 24);
export const BEAD_CHOICE = { width: 150, height: 150 };
export const beadChoiceAt = (i: number, n: number): Pt => rowAt(i, n, 200, 660);

// MA-17 Play coins: the toy and its price tag, the counter, the coin tray.
export const PRICE_TAG: Box = { x: 210, y: 420, width: 220, height: 250 };
export const COUNTER: Box = { x: 720, y: 420, width: 700, height: 250 };
export const COIN_TAP = { width: 140, height: 140 };
export const trayAt = (i: number, n: number): Pt => rowAt(i, n, 200, 690);
/** Where paid coin k lies on the counter: rows of eight, a little overlapped. */
export function paidAt(k: number): Pt {
  return { x: COUNTER.x - 280 + (k % 8) * 80, y: COUNTER.y - 50 + Math.floor(k / 8) * 34 };
}

// MA-18 Shopkeeper: the customer on the left, two things with prices, number buttons below.
export const CUSTOMER: Box = { x: 170, y: 430, width: 170, height: 170 };
export const SHOP_THING = { width: 150, height: 150 };
export const SHOP_THINGS: Pt[] = [
  { x: 440, y: 400 },
  { x: 700, y: 400 },
];
export const PAID_COIN: Pt = { x: 980, y: 420 };

// MA-19 Measuring: two ribbons, three plants, or one ribbon with blocks.
export const RIBBON = { unit: 80, height: 90, left: 200 };
export const ribbonY = (i: number): number => (i === 0 ? 380 : 560);
/** A ribbon's tap box: as long as the ribbon, at least two units. */
export function ribbonBox(i: number, length: number): Box {
  const width = Math.max(2, length) * RIBBON.unit;
  return { x: RIBBON.left + width / 2, y: ribbonY(i), width, height: 120 };
}
export const PLANT = { width: 170, unit: 44, base: 760 };
export function plantBox(i: number, n: number, length: number): Box {
  const height = Math.max(110, length * PLANT.unit + 40);
  return { x: 590 + (i - (n - 1) / 2) * 260, y: PLANT.base - height / 2, width: PLANT.width, height };
}
export const MEASURE_RIBBON = { left: 170, y: 380, unit: 88, height: 70 };
export const measureSlot = (k: number): Pt => ({ x: MEASURE_RIBBON.left + MEASURE_RIBBON.unit * (k + 0.5), y: MEASURE_RIBBON.y - 80 });
export const BLOCK_PILE: Box = { x: 170, y: 580, width: 160, height: 140 };
export const MEASURE_CHOICE_Y = 690;

// MA-20 Heavier or lighter: the balance (the same stand as MA-07), things or weights on the pans.
export const BALANCE_BEAM_Y = 300;
export const PANS: Record<'left' | 'right', Pt> = { left: { x: 330, y: 470 }, right: { x: 850, y: 470 } };
export const PAN_THING = { width: 180, height: 180 };
export const orderThingAt = (i: number): Pt => rowAt(i, 3, 300, 520);
export const WEIGHT = { width: 110, height: 96 };
export const WEIGHT_CHOICE_Y = 702;

/**
 * Measuring's picture of what is asked, on a card under the name plate (where
 * the counting games have their "how many?" note): for longer or shorter, a
 * short bar beside a long bar with a hand over the one to find; for the
 * plants, three bars from short to tall numbered 1, 2, 3. The two bars stand
 * side by side on purpose: the ribbons on screen lie one over the other in a
 * random order, so a stacked picture could be read as "the top one".
 */
export const MEASURE_ASK = {
  /** Each bar's middle (from the card's middle) and length; `dy` is their shared middle line. */
  bars: { short: { x: -60, w: 40 }, long: { x: 34, w: 100 }, thick: 18, dy: 24 },
  /** The hand points down at its bar: `size` is its length, `wide` its width, `dy` its middle. */
  hand: { dy: -11, size: 40, wide: 28 },
  /** The block in the "block = ?" note, as a share of the note's picture box, so its outline stays inside. */
  block: { w: 0.82, h: 0.58 },
  plants: { xs: [-44, 0, 44], heights: [14, 26, 38], width: 18, base: 32, number: 13 },
} as const;

/**
 * More or less: what is asked, on a card under the name plate (as measuring
 * does it). A pile of two dots beside a pile of five on one line; the pile to
 * find is gold, with a hand pointing down at it. The nets look the same
 * whether more or fewer is wanted, so without this only the spoken words said
 * which. `x` is each pile's middle from the card's middle, `n` its dots.
 */
export const MORE_ASK = {
  piles: { few: { x: -66, n: 2 }, many: { x: 40, n: 5 } },
  dot: { r: 9, gap: 5 },
  dy: 24,
  hand: { dy: -11, size: 40, wide: 28 },
} as const;

/** The width of a pile of `n` dots on the more-or-less card. */
export const morePileWidth = (n: number): number => n * MORE_ASK.dot.r * 2 + (n - 1) * MORE_ASK.dot.gap;

/**
 * Heavier or lighter: a small tipped balance on the card under the name
 * plate. The pan to find (the low one for heavier, the high one for lighter)
 * is gold, with a hand pointing down at it. Offsets are from the card's middle.
 * The little balance is always tipped the same way (balanceAskPans).
 */
export const BALANCE_ASK = {
  /** Each pan's middle: the low pan sits `low` below the card's middle, the high one at `high`. */
  pan: { x: 54, low: 26, high: 6, w: 44, thick: 8 },
  /** The post rises from `foot` to the beam's middle. */
  post: { foot: 36, w: 6 },
  /** The hand's tip stops `gap` above its pan. */
  hand: { size: 30, wide: 21, gap: 2 },
} as const;

/**
 * The two pans of the little balance, from the card's middle: the low one on the left, the high one
 * on the right, in every round. The card says which KIND of pan is wanted (the one that sank, or the
 * one that rose), never which side. It used to be tipped the way the big balance was, so its hand sat
 * over the answer's side and the first level could be played by tapping under the hand (games deep
 * dive, story 04). It takes nothing, so it cannot follow a round.
 */
export function balanceAskPans(): { low: Pt; high: Pt } {
  const { x, low, high } = BALANCE_ASK.pan;
  return { low: { x: -x, y: low }, high: { x, y: high } };
}
