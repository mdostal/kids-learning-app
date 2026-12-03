import type { CardFront } from '../../../core/activities/writing/words';
import type { PaletteHex } from '../../../core/palette';
import { badgeTex, Tex } from '../../textures';

/*
 * How a greeting card (WR-20) looks: shared by the card view and the grown-up
 * page that prints or saves a copy, so both draw the same card.
 *
 * A saved card is in card space: the origin at the card's centre, at full
 * size (CARD_SIZE wide by its saved height). Its writing is the child's own
 * ink, so the card never stores the word as text (nor the child's name).
 */

/** The card's height; its width fits the word (cardWidth). */
export const CARD_H = 380;
/** How thick the coloured border is. */
export const CARD_BORDER = 26;

/** The card is wide enough for the word and its lines, inside the panel. */
export function cardWidth(lines: { left: number; right: number } | undefined): number {
  const need = lines ? lines.right - lines.left + 40 : 0;
  return Math.round(Math.min(1040, Math.max(900, need)));
}

/** Each front's border colour and the picture in its corner ("badge" is the child's own animal). */
export const FRONT_LOOK: Record<CardFront, { color: keyof typeof PaletteHex; icon: string | 'badge' }> = {
  winter: { color: 'winterSky', icon: Tex.Snowman },
  flowers: { color: 'lilac', icon: Tex.Flower },
  animals: { color: 'grassLight', icon: 'badge' },
  christmas: { color: 'fir', icon: Tex.FirTree },
  hanukkah: { color: 'blue', icon: Tex.Menorah },
  kwanzaa: { color: 'kwanzaaGreen', icon: Tex.Kinara },
};

/** The corner picture's texture for a front. */
export const frontIcon = (front: CardFront, badge: string): string => {
  const icon = FRONT_LOOK[front].icon;
  return icon === 'badge' ? badgeTex(badge) : icon;
};

/** The stickers a card can have. */
export const CARD_STICKER_KINDS = [Tex.Star, Tex.Flower, Tex.Bee, Tex.Kite, Tex.Rainbow, Tex.TwoHearts] as const;
/** A sticker's size on the card, in card space. */
export const CARD_STICKER_SIZE = 110;

/** Where the stickers go, in turn, in card space: in the corners and at the sides, beside the writing. */
export function cardStickerSpot(i: number, w: number): { x: number; y: number } {
  const x = w / 2 - 85;
  const y = CARD_H / 2 - 70;
  const spots = [
    { x, y: -y },
    { x: -x, y },
    { x, y },
    { x: -x, y: 0 },
    { x, y: 0 },
    { x: 0, y: y + 20 },
  ];
  return spots[i % spots.length];
}

/** Where the corner picture sits, in card space. */
export const cardIconSpot = (w: number): { x: number; y: number } => ({ x: -w / 2 + 80, y: -CARD_H / 2 + 75 });
