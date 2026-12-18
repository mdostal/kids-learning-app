/**
 * The Cozy Shop's rules and layout (PANT-2640 plan section 3), drawn by
 * src/scenes/ShopScene.ts. Prices are one row of heart or star icons with no
 * numerals: the ones the child has are filled, the rest hollow. Buying takes
 * two taps (a card, then the jar), so a sibling mashing one spot never buys.
 *
 * Plain TypeScript, no Phaser.
 */

import { ACTIVITY_PANEL } from '../layout';
import { readKnit } from '../lantern/millinery';
import type { WornLayers } from '../lantern/outfits';
import { JARS, type Jars } from './earn';
import { itemsIn, SHOP_SLOTS, type Pay, type ShopItem, type ShopSlot } from './catalog';

/** A jar tap this soon after picking a card is ignored (a double tap never buys). */
export const TWO_TAP_MS = 400;

export const CARD = { width: 160, height: 184, gap: 24, columns: 4, rows: 2 } as const;
/** A card's picture fits this square; the whole card is the tap box. */
export const CARD_PICTURE = 112;
export const PICKED_TOKEN = 112;
export const PRICE_ICON = 28;
export const PRICE_GAP = 2;
export const TAB_SIZE = 96;
export const JAR_SIZE = 128;
export const BACK_SIZE = 96;

const P = ACTIVITY_PANEL;

/** Where everything sits, in design pixels (centres). The shelf is on the left, Pip's counter on the right. */
export const SHOP_LAYOUT = {
  close: { x: P.x + P.width - 65, y: 178 },
  tabs: SHOP_SLOTS.map((slot, i) => ({ slot, x: P.x + 72 + i * (TAB_SIZE + 16), y: 184 })),
  shelf: { left: P.x + 40, top: 256 },
  counter: { left: 832, top: 256, right: P.x + P.width - 20, bottom: P.y + P.height - 20 },
  picked: { x: 976, y: 350 },
  pickedPrice: { x: P.x + 40 + 356, y: 724 },
  jar: { x: 976, y: 580 },
  back: { x: 976, y: 716 },
} as const;

/** The centre of shelf card `i` (row by row, 4 a row, 2 rows). */
export function cardAt(i: number): { x: number; y: number } {
  const col = i % CARD.columns;
  const row = Math.floor(i / CARD.columns) % CARD.rows;
  return {
    x: SHOP_LAYOUT.shelf.left + CARD.width / 2 + col * (CARD.width + CARD.gap),
    y: SHOP_LAYOUT.shelf.top + CARD.height / 2 + row * (CARD.height + CARD.gap),
  };
}

/** The x of each price icon for a price of `n`, centred on `x`. */
export function priceRow(n: number, x: number, size = PRICE_ICON): number[] {
  const step = size + (size === PRICE_ICON ? PRICE_GAP : 32);
  return Array.from({ length: n }, (_, i) => x + (i - (n - 1) / 2) * step);
}

/** What the child has towards `pay` (with one jar, every token counts). */
export function haveFor(pay: Pay, hearts: number, starJar: number, jars: Jars = JARS): number {
  if (jars === 'one') return hearts + starJar;
  return pay === 'hearts' ? hearts : starJar;
}

/** One flag per price icon: true is filled (the child has it), false is a hollow outline. */
export function priceIcons(item: ShopItem, have: number): boolean[] {
  return Array.from({ length: item.price }, (_, i) => i < have);
}

/** How many more tokens `item` needs (0 when it can be bought). */
export function shortBy(item: ShopItem, have: number): number {
  return Math.max(0, item.price - have);
}

/** Item names, said when a card hops onto the counter (content/lines/shop.json). */
export const itemLine = (id: string): string => `shop.item.${id}`;
/** "Three hearts": the price counted out loud. */
export const countLine = (pay: Pay, n: number): string => `shop.count.${pay}.${n}`;
/** "Two more hearts! Taking cocoa to a friend gives hearts." */
export const shortLine = (pay: Pay, n: number): string => `shop.short.${pay}.${Math.min(5, Math.max(1, n))}`;
/** Where a bought thing went (worn, on the sled, in the room, in the pocket). */
export const boughtLine = (slot: ShopSlot): string => `shop.bought.${slot}`;

/** The shelf a child sees first: the first tab with something they can buy, else scarves (hearts come first). */
export function firstSlot(canBuy: (id: string) => boolean): ShopSlot {
  return SHOP_SLOTS.find((slot) => itemsIn(slot).some((it) => canBuy(it.id))) ?? 'scarf';
}

/** A bought or picked hat or scarf: that layer goes on, in its colour. */
export function wearItem(worn: WornLayers, item: ShopItem): WornLayers {
  if ((item.slot !== 'hat' && item.slot !== 'scarf') || !item.color) return worn;
  const next = { ...worn, [item.slot]: true, color: { ...worn.color, [item.slot]: item.color } };
  if (item.slot === 'hat') { delete next.fabric; delete next.preferFabric; }
  if (worn.knit) {
    const keep = readKnit(item.slot === 'hat' ? { stripes: worn.knit.stripes, trims: [] } : { ...worn.knit, stripes: [] });
    if (keep) next.knit = keep;
    else delete next.knit;
  }
  return next;
}

/** Is `item` the colour worn on its layer now? */
export function isWorn(worn: WornLayers, item: ShopItem): boolean {
  return (item.slot === 'hat' || item.slot === 'scarf') && worn[item.slot] && worn.color?.[item.slot] === item.color;
}

/** The e2e snapshot: `markState('shop', shopState(...))`. */
export function shopState(slot: ShopSlot, picked: string | null, jarHearts: number, jarStars: number): string {
  return JSON.stringify({ slot, picked, jarHearts, jarStars });
}
