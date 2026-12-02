/**
 * The "My finds" shelf (plan section 1, Rewards: "found items go on a 'My finds'
 * shelf in the sticker book"). Every kind of thing a walk-and-collect activity
 * can put in its basket has a place on the shelf, one shelf per world. The
 * first time the child collects one, it shows there for good (saved with the
 * stars in Progress; the grown-up's reset clears it).
 */

export interface ShelfRow {
  worldId: string;
  /** Find ids in shelf order. */
  items: readonly string[];
}

export const SHELF: readonly ShelfRow[] = [
  {
    worldId: 'christmas',
    items: ['ornament-red', 'ornament-blue', 'ornament-yellow', 'ornament-purple', 'ornament-orange', 'pinecone', 'holly'],
  },
  {
    worldId: 'hanukkah',
    items: ['gelt', 'letter-nun', 'letter-gimel', 'letter-hei', 'letter-shin'],
  },
  {
    worldId: 'kwanzaa',
    items: ['apple', 'banana', 'carrot', 'greens', 'wheat', 'corn'],
  },
];

export const FIND_IDS: readonly string[] = SHELF.flatMap((r) => r.items);

export function isFindId(id: string): boolean {
  return FIND_IDS.includes(id);
}

/** The produce pictures' shelf items, in the order of their pictures (FindsViews PRODUCE_TEX). */
const PRODUCE_SHELF: Record<string, readonly string[]> = { fruit: ['apple', 'banana'], vegetable: ['carrot', 'greens'], grain: ['wheat'] };

/**
 * Which shelf item a find collected into a basket is, by activity, its kind and
 * which of its pictures it shows; null when it has none (a dreidel among the
 * gelt, fruit among the corn).
 */
export function shelfItem(activity: string, kind: string, look = 0): string | null {
  switch (activity) {
    case 'ornament-hunt':
      return `ornament-${kind}`;
    case 'wreath-walk':
      return kind;
    case 'gelt-hunt':
      return kind === 'gelt' ? 'gelt' : null;
    case 'dreidel-letters':
      return `letter-${kind}`;
    case 'harvest-walk': {
      const row = PRODUCE_SHELF[kind];
      return row ? row[look % row.length] : null;
    }
    case 'corn-for-each':
      return kind === 'corn' ? 'corn' : null;
    default:
      return null;
  }
}
