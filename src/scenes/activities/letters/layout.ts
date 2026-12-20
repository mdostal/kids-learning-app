/**
 * Where things sit on the Letter Garden activity screens, in design pixels
 * (1180 x 820), inside the shared panel and below its top bar. Plain numbers
 * with no Phaser import, so the end-to-end tests can tap the same spots.
 */
import { ALPHABET } from '../../../core/activities/letters/words';

export interface Pt {
  x: number;
  y: number;
}

/** The points counter, in the top bar between Hard and close. */
export const POINTS: Pt = { x: 930, y: 178 };

// Find the letter.
export const SIGN: Pt = { x: 200, y: 470 };
/** Where flower i of n grows (n is 3, 4 or 6); with Nubbin's sign the flowers move right. */
export function flowerAt(i: number, n: number, sign: boolean): Pt {
  const left = sign ? 420 : 160;
  const right = 1040;
  const perRow = n > 4 ? 3 : n;
  const row = Math.floor(i / perRow);
  const col = i % perRow;
  const step = (right - left) / perRow;
  const rows = Math.ceil(n / perRow);
  return {
    x: left + step * (col + 0.5),
    y: rows === 1 ? 540 : 410 + row * 230,
  };
}
export const FLOWER_R = 62;

// Spin the blocks (and holiday words).
export const PICTURE: Pt = { x: 290, y: 410 };
export const PICTURE_BOX = { width: 300, height: 250 };
export const WORD_SIGN: Pt = { x: 790, y: 410 };
export const BLOCK_Y = 655;
/** Block size for a word of n letters. */
export function blockSize(n: number): number {
  return Math.min(130, (1000 - (n - 1) * 20) / n);
}
export function blockAt(i: number, n: number): Pt {
  const size = blockSize(n);
  return { x: 590 + (i - (n - 1) / 2) * (size + 20), y: BLOCK_Y };
}

// Letter wheel: the whole alphabet in two rings, the word's blocks under the picture.
export const WHEEL: Pt = { x: 800, y: 512 };
export const WHEEL_LETTER_R = 37;
const OUTER = 16;
export function wheelAt(letter: string): Pt {
  const i = ALPHABET.indexOf(letter);
  const outer = i < OUTER;
  const n = outer ? OUTER : ALPHABET.length - OUTER;
  const j = outer ? i : i - OUTER;
  const r = outer ? 238 : 148;
  const a = -Math.PI / 2 + (j * 2 * Math.PI) / n;
  return { x: WHEEL.x + r * Math.cos(a), y: WHEEL.y + r * Math.sin(a) };
}
export const WHEEL_PICTURE: Pt = { x: 290, y: 400 };
export function slotAt(i: number, n: number): Pt {
  return { x: 290 + (i - (n - 1) / 2) * 112, y: 680 };
}

// Picture and word.
export function pictureAt(i: number): Pt {
  return { x: 250 + i * 340, y: 390 };
}
export function cardAt(i: number): Pt {
  return { x: 250 + i * 340, y: 690 };
}
/** Where a card sits once it found its picture. */
export function placedAt(i: number): Pt {
  return { x: 250 + i * 340, y: 545 };
}
export const CARD = { width: 250, height: 110 };

// Missing letter.
export const MISSING_PICTURE: Pt = { x: 280, y: 420 };
export const MISSING_WORD: Pt = { x: 790, y: 420 };
export function bubbleAt(i: number, n: number): Pt {
  return { x: 790 + (i - (n - 1) / 2) * 220, y: 660 };
}
export const BUBBLE_R = 64;

/** n things in a row centred on x = 590, `step` apart. */
function rowAt(i: number, n: number, step: number, y: number): Pt {
  return { x: 590 + (i - (n - 1) / 2) * step, y };
}

// Letter pairs: the seed at the top, the pots in a row.
export const SEED: Pt = { x: 590, y: 330 };
export const SEED_R = 62;
export function potAt(i: number, n: number): Pt {
  return rowAt(i, n, n > 3 ? 230 : 280, 620);
}
export const POT = { width: 180, height: 170 };

// Letter sounds: the bee on the left, the letters to the right.
export const BEE: Pt = { x: 230, y: 470 };
export function soundCardAt(i: number, n: number): Pt {
  return { x: 720 + (i - (n - 1) / 2) * 220, y: 490 };
}
export const SOUND_CARD = { width: 180, height: 180 };

// First sound: the picture on a lily pad on the left, letter stones to the right.
export const PAD: Pt = { x: 290, y: 470 };
export function stoneAt(i: number, n: number): Pt {
  if (n <= 3) return { x: 790 + (i - (n - 1) / 2) * 200, y: 490 };
  return { x: 690 + (i % 2) * 200, y: 380 + Math.floor(i / 2) * 210 };
}
export const STONE_R = 78;

// ABC train: the engine on the left, then the cars; the loose letters below.
export function carAt(i: number, n: number): Pt {
  return { x: 650 + (i - (n - 1) / 2) * 140, y: 460 };
}
export function engineAt(n: number): Pt {
  return { x: carAt(0, n).x - 150, y: 440 };
}
export const CAR = { width: 120, height: 110 };
export function looseAt(i: number, n: number): Pt {
  return rowAt(i, n, 150, 680);
}
export const LOOSE_R = 56;

// Rhyme time: Nubbin's word at the top, the pictures to pick in a row.
export const RHYME_PROMPT: Pt = { x: 590, y: 340 };
export function rhymeChoiceAt(i: number, n: number): Pt {
  return rowAt(i, n, n > 2 ? 330 : 380, 620);
}
export const RHYME_CARD = { width: 280, height: 220 };

// Syllable clap: the picture, a row of beat dots, the drum.
export const CLAP_PICTURE: Pt = { x: 590, y: 330 };
export function beatDotAt(i: number, n: number): Pt {
  return rowAt(i, n, 70, 480);
}
export const DRUM: Pt = { x: 590, y: 650 };
export const DRUM_SIZE = 240;

// Blend it: the robot on the left, the pictures to the right.
export const ROBOT: Pt = { x: 220, y: 480 };
export function blendChoiceAt(i: number, n: number): Pt {
  return { x: 780 + (i - (n - 1) / 2) * 290, y: 490 };
}
export const BLEND_CARD = { width: 260, height: 240 };

// Word families (story K11): the tree on the left, the word's blocks on the right under the asked-for word's picture.
export const FAMILY_TREE: Pt = { x: 300, y: 500 };
export const FAMILY_TREE_SIZE = 440;
/** Where the tree's fruit hang, one per word made (up to five). */
export const FRUIT: readonly Pt[] = [
  { x: 230, y: 400 },
  { x: 360, y: 380 },
  { x: 290, y: 460 },
  { x: 400, y: 470 },
  { x: 200, y: 490 },
];
export const FRUIT_R = 26;
export const FAMILY_PICTURE: Pt = { x: 790, y: 380 };
export const FAMILY_PICTURE_BOX = { width: 240, height: 200 };
export const FAMILY_BLOCK = 140;
export function familyBlockAt(i: number, n: number): Pt {
  return { x: 790 + (i - (n - 1) / 2) * (FAMILY_BLOCK + 24), y: 640 };
}

// Sight word pop: bubbles in a row that drift a little around their spot (the tap area covers the drift).
export const SIGHT_BUBBLE_R = 100;
export const SIGHT_DRIFT = 26;
export function sightBubbleAt(i: number, n: number): Pt {
  return rowAt(i, n, n > 2 ? 250 : 380, 560);
}

// Sight word memory: 8 cards in 4 x 2, or 12 in 6 x 2.
export function memoryCard(n: number): { width: number; height: number } {
  return n > 8 ? { width: 150, height: 210 } : { width: 190, height: 220 };
}
export function memoryCardAt(i: number, n: number): Pt {
  const cols = n / 2;
  const { width, height } = memoryCard(n);
  return {
    x: 590 + ((i % cols) - (cols - 1) / 2) * (width + 24),
    y: 510 + (Math.floor(i / cols) - 0.5) * (height + 30),
  };
}

// Word puzzles: the first half on the left, the gap for the second half, the joined word's picture; pieces below.
export const COMPOUND_FIRST: Pt = { x: 280, y: 400 };
export const COMPOUND_SLOT: Pt = { x: 540, y: 400 };
export const COMPOUND_RESULT: Pt = { x: 890, y: 400 };
export const COMPOUND_PIECE = { width: 230, height: 200 };
export function compoundPieceAt(i: number, n: number): Pt {
  return rowAt(i, n, 280, 670);
}

/** Story K9 targets: at least band C (64 px), with 24 px between neighbours. */
export const K9_GAP = 24;

// Sentence builder (SP-14): the picture at the top, the slots for the sentence, the word tiles below.
export const SENTENCE_PICTURE: Pt = { x: 590, y: 330 };
export const SENTENCE_PICTURE_BOX = { width: 320, height: 170 };
export const SENTENCE_SLOT_Y = 500;
export const SENTENCE_TILE_Y = 670;
export const SENTENCE_TILE_H = 100;
/** How wide a tile (and a slot) is when a row holds n of them. */
export function sentenceTileW(n: number): number {
  return Math.min(190, Math.floor((1040 - (n - 1) * K9_GAP) / n));
}
export function sentenceSlotAt(i: number, n: number): Pt {
  return rowAt(i, n, sentenceTileW(n) + K9_GAP, SENTENCE_SLOT_Y);
}
export function sentenceTileAt(i: number, n: number): Pt {
  return rowAt(i, n, sentenceTileW(n) + K9_GAP, SENTENCE_TILE_Y);
}

// Spelling bee (SP-18): the bee and the word's blanks at the top, the letter board below (up to three rows of nine).
export const BEE_SPOT: Pt = { x: 200, y: 320 };
export const BEE_BLANKS_Y = 320;
export const BEE_KEY = 88;
export const BEE_ROW_Y: readonly number[] = [470, 582, 694];
/** Key i of a row of n, in board row `row` of `rows` (a one-row board sits in the middle row). */
export function beeKeyAt(i: number, n: number, row: number, rows: number): Pt {
  const y = rows === 1 ? BEE_ROW_Y[1] : BEE_ROW_Y[row];
  return rowAt(i, n, BEE_KEY + K9_GAP, y);
}
/** Where letter i of an n letter word is written, right of the bee. */
export function beeBlankAt(i: number, n: number): Pt {
  return { x: 680 + (i - (n - 1) / 2) * 110, y: BEE_BLANKS_Y };
}

// Letter tiles (SP-22): the word's picture at the top, its empty slots in a tray, the tiles below.
export const TILES_PICTURE: Pt = { x: 590, y: 340 };
export const TILES_PICTURE_BOX = { width: 300, height: 210 };
export const TILES_SLOT_Y = 520;
export const TILES_TILE_Y = 690;
/** How wide a tile (and a slot) is when a row holds n of them. */
export function tileW(n: number): number {
  return Math.min(124, Math.floor((1040 - (n - 1) * K9_GAP) / n));
}
export function tileSlotAt(i: number, n: number): Pt {
  return rowAt(i, n, tileW(n) + K9_GAP, TILES_SLOT_Y);
}
export function tileAt(i: number, n: number): Pt {
  return rowAt(i, n, tileW(n) + K9_GAP, TILES_TILE_Y);
}

// Look and find (SP-24): one busy meadow on the left, the picture checklist in the corner on the right.
/** The painted meadow (design pixels): sky above, grass below, things lie on both. */
export const LOOK_MEADOW = { left: 70, top: 240, right: 850, bottom: 780 } as const;
/** The picture checklist card in the corner: one small picture per thing, ticked when found. */
export const LOOK_LIST = { left: 880, top: 240, right: 1110, bottom: 780 } as const;
/** Where a checklist picture sits: two columns, up to four rows. */
export function lookListAt(i: number, n: number): Pt {
  const rows = Math.ceil(n / 2);
  const rowH = (LOOK_LIST.bottom - LOOK_LIST.top - 30) / rows;
  return {
    x: LOOK_LIST.left + (LOOK_LIST.right - LOOK_LIST.left) * (i % 2 ? 0.7 : 0.3),
    y: LOOK_LIST.top + 15 + rowH * (Math.floor(i / 2) + 0.5),
  };
}
/**
 * Spots a thing may lie on in the meadow: four across in two staggered rows.
 * Neighbours are 180 px apart in a row and over 200 px between rows, so even
 * a band A target (96 px) keeps more than 24 px of air on every side.
 */
export const LOOK_SPOTS: readonly Pt[] = [0, 1].flatMap((row) => [0, 1, 2, 3].map((col) => ({ x: 160 + col * 180 + row * 90, y: 350 + row * 300 })));

// Letter dice (SP-23): the dice land on a table; with Nubbin's sign they move right, like the flowers.
/** A die's side, in design px (bigger than band A's 96 px tap target). */
export const DIE = 130;
/** The table the dice land on, centred on the game's panel (at x 600 it sat 10 px right; layout sweep, t-016). */
export const DICE_TABLE = { x: 590, y: 760, width: 1000, height: 60 };
/** Where die i of n lands (n is 3, 4 or 6): one row, or two rows of three. */
export function dieAt(i: number, n: number, sign: boolean): Pt {
  const left = sign ? 420 : 160;
  const right = 1040;
  const perRow = n > 4 ? 3 : n;
  const row = Math.floor(i / perRow);
  const col = i % perRow;
  const step = (right - left) / perRow;
  const rows = Math.ceil(n / perRow);
  return {
    x: left + step * (col + 0.5),
    y: rows === 1 ? 560 : 440 + row * 210,
  };
}

// Reading Cabin (PANT-2636). Every tap target here is at least 112 px.
/** Sound Bench: the plush mouth card on the left (tap it to hear the sound again); the find tiles are soundCardAt. */
export const MOUTH: Pt = { x: 230, y: 470 };
export const MOUTH_CARD = { width: 240, height: 240 };
/** A slide track: tile i of n, centred on x = cx. Word sounds use SLIDE_TILE; sentence words use SENTENCE_TILE. */
export const SLIDE_TILE = { width: 130, height: 130, step: 150 };
export const SENTENCE_TILE = { width: 180, height: 130, step: 200 };
export function slideTileAt(i: number, n: number, cx: number, y: number, step: number = SLIDE_TILE.step): Pt {
  return { x: cx + (i - (n - 1) / 2) * step, y };
}
/** Slide Sled (and the bench's blend step): the track on top, the pictures under it. */
export const SLED_TRACK_Y = 340;
export const SLED_CX = 590;
export const BENCH_CX = 720;
export function sledChoiceAt(i: number, n: number, cx: number = SLED_CX): Pt {
  return { x: cx + (i - (n - 1) / 2) * 290, y: 620 };
}
export const SLED_CARD = { width: 260, height: 220 };

// Reading path word stones (pathWordsView.ts): the word to read above its picture choices, and tricky word cards.
export const PATH_WORD: Pt = { x: SLED_CX, y: 330 };
export const PATH_WORD_CARD = { width: 380, height: 150 };
export const PATH_TRICKY_Y = 500;
export const PATH_TRICKY_CARD = { width: 300, height: 170, step: 340 };
export function pathTrickyAt(i: number, n: number): Pt {
  return { x: SLED_CX + (i - (n - 1) / 2) * PATH_TRICKY_CARD.step, y: PATH_TRICKY_Y };
}
/** Story Book: the picture that paints in on top, the word to read under it. */
export const BOOK_PICTURE: Pt = { x: 590, y: 420 };
export const BOOK_PICTURE_BOX = { width: 320, height: 240 };
export const BOOK_TRACK_Y = 680;
