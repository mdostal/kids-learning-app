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
  return { x: left + step * (col + 0.5), y: rows === 1 ? 540 : 410 + row * 230 };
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
