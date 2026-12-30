/**
 * The Cozy Shop's catalog (PANT-2640 plan section 3), read from
 * content/shop/catalog.json so prices are content, not code. Every item is
 * paid in one kind of token (hearts or stars), 1 to 5 of them, so a price
 * bubble is always one row of one icon and never needs a numeral.
 *
 * Plain TypeScript, no Phaser.
 */

import raw from '../../../content/shop/catalog.json' with { type: 'json' };

export const SHOP_SLOTS = ['hat', 'scarf', 'ribbon', 'topping', 'decor', 'treat', 'chime'] as const;
export type ShopSlot = (typeof SHOP_SLOTS)[number];
/** Slots where one owned item is picked at a time (the sled delivery reads these). */
export const EQUIP_SLOTS = ['ribbon', 'topping', 'chime'] as const;
export type EquipSlot = (typeof EQUIP_SLOTS)[number];
export type Pay = 'hearts' | 'stars';

export const MIN_PRICE = 1;
export const MAX_PRICE = 5;

export interface ShopItem {
  id: string;
  slot: ShopSlot;
  pay: Pay;
  /** 1 to 5 tokens of `pay`. */
  price: number;
  /** Texture key of the card picture. */
  art: string;
  /** Wool or paint colour, "0xrrggbb" (scarves, hats, ribbons). */
  color?: string;
  /** Decor only: the My room piece it adds to the tray. */
  room?: string;
}

const TINT_RE = /^0x[0-9a-f]{6}$/;

/** Throws on a catalog that breaks the rules above, so a bad edit fails the unit tests, not a child's shop. */
export function checkCatalog(items: readonly ShopItem[]): ShopItem[] {
  const seen = new Set<string>();
  for (const it of items) {
    if (!/^[a-z0-9-]+$/.test(it.id) || seen.has(it.id)) throw new Error(`Shop item id "${it.id}" is bad or used twice`);
    seen.add(it.id);
    if (!SHOP_SLOTS.includes(it.slot)) throw new Error(`Shop item "${it.id}" has unknown slot "${it.slot}"`);
    if (it.pay !== 'hearts' && it.pay !== 'stars') throw new Error(`Shop item "${it.id}" pays in "${it.pay}"`);
    if (!Number.isInteger(it.price) || it.price < MIN_PRICE || it.price > MAX_PRICE) throw new Error(`Shop item "${it.id}" costs ${it.price}`);
    if (it.color !== undefined && !TINT_RE.test(it.color)) throw new Error(`Shop item "${it.id}" has color "${it.color}"`);
    if ((it.slot === 'decor') !== (it.room !== undefined)) throw new Error(`Shop item "${it.id}": only decor has a room piece`);
  }
  return [...items];
}

export const CATALOG: readonly ShopItem[] = checkCatalog((raw as { items: ShopItem[] }).items);

const byId = new Map(CATALOG.map((it) => [it.id, it]));

export function shopItem(id: string): ShopItem | undefined {
  return byId.get(id);
}

export function isShopItemId(id: unknown): id is string {
  return typeof id === 'string' && byId.has(id);
}

/** The items on one shelf tab, in catalog order. */
export function itemsIn(slot: ShopSlot): ShopItem[] {
  return CATALOG.filter((it) => it.slot === slot);
}

/** The owned item whose color is `color` in `slot`, if any (outfit colors may only come from owned things). */
export function ownedColor(slot: 'hat' | 'scarf', color: unknown, owned: readonly string[]): string | undefined {
  if (typeof color !== 'string') return undefined;
  return owned.some((id) => byId.get(id)?.slot === slot && byId.get(id)?.color === color) ? color : undefined;
}

/** What a grown-up would call each shelf of the shop. */
const SLOT_WORDS: Record<ShopSlot, string> = { hat: 'hats', scarf: 'scarves', ribbon: 'sled ribbons', topping: 'cocoa toppings', decor: 'things for My room', treat: 'treats', chime: 'sled chimes' };

/** What hearts buy and what stars buy, in words, from the shop's own list (for tokensExplained in earn.ts). */
export function shopBuys(items: readonly ShopItem[] = CATALOG): { hearts: string[]; stars: string[] } {
  const of = (pay: Pay): string[] => SHOP_SLOTS.filter((slot) => items.some((i) => i.slot === slot && i.pay === pay)).map((slot) => SLOT_WORDS[slot]);
  return { hearts: of('hearts'), stars: of('stars') };
}
