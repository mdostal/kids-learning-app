import { LETTER_AT } from '../../../core/activities/writing/geometry';

/*
 * Story K9 tap targets on Paper Porch (WR-18, WR-19, WR-20), kept apart from
 * the views (which pull in Phaser) so the layout tests can check them: every
 * target at least band C (64 px), 24 px between neighbours, inside the panel.
 */

/** WR-18: the word's picture frame, above the handwriting lines. */
export const WORD_PICTURE = { x: 590, y: 330, w: 240, h: 170 } as const;

/** WR-19 L1: the letter cards to find the name's first letter among. */
export const NAME_CARD = 150;
export const nameCardAt = (i: number, n: number): { x: number; y: number } => ({ x: Math.round(LETTER_AT.x + (i - (n - 1) / 2) * 200), y: LETTER_AT.y });

/** WR-20: the front cards to pick from, two rows of three. */
export const FRONT_CARD = { w: 240, h: 180 } as const;
export const frontCardAt = (i: number): { x: number; y: number } => ({ x: 320 + (i % 3) * 270, y: 420 + Math.floor(i / 3) * 220 });
/** WR-20: the word cards, two rows of two. */
export const WORD_CARD = { w: 300, h: 180 } as const;
export const wordCardAt = (i: number): { x: number; y: number } => ({ x: 420 + (i % 2) * 340, y: 430 + Math.floor(i / 2) * 220 });
/** WR-20 decorating: the card moves left and gets smaller; the stickers wait on the right, with the check below. */
export const CARD_DECORATE = { x: 420, y: 510, scale: 0.62 } as const;
export const STICKER_BUTTON = 100;
export const stickerButtonAt = (i: number): { x: number; y: number } => ({ x: 830 + (i % 2) * 140, y: 320 + Math.floor(i / 2) * 124 });
export const CARD_CHECK = { x: 900, y: 715, size: 106 } as const;
