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
