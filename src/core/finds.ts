/**
 * The "My finds" shelf (plan section 1, Rewards: "found items go on a 'My finds'
 * shelf in the sticker book"). Every kind of thing a walk-and-collect activity
 * can put in its basket has a place on the shelf, one shelf per world. The
 * first time the child collects one, it shows there for good (saved with the
 * stars in Progress; the grown-up's reset clears it).
 */

import { critterSpots, DAILY_ITEMS, dailyFindId } from './activities/finds/everywhere';
import { HUNT_THINGS } from './activities/finds/shore';
import { leafOf } from './activities/finds/woods';
import { WORLDS } from './worlds';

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
  // Whisper Woods and Shell Shore (K14).
  {
    worldId: 'woods',
    items: ['leaf-round', 'leaf-pointy', 'leaf-three', 'firefly'],
  },
  {
    worldId: 'shore',
    items: ['shell-small', 'shell-medium', 'shell-large', 'starfish', 'crab', 'snail'],
  },
  {
    worldId: 'shore',
    items: ['toy-ball', 'toy-flag', 'toy-spade'],
  },
  // The learning walks (K15): one keepsake for each.
  {
    worldId: 'woods',
    items: ['letter-leaf', 'shape-sign', 'sound-basket', 'season-tree', 'checklist'],
  },
  {
    worldId: 'shore',
    items: ['rhyme-basket', 'treasure-chest'],
  },
];

/** The hub's daily finds, in the order of DAILY_ITEMS (a shelf page of their own). */
export const DAILY_SHELF: readonly string[] = DAILY_ITEMS.map(dailyFindId);

/** One critter per zone of every built world (the parade page, which doubles as the picture map of zones). */
export const CRITTER_SHELF: readonly string[] = critterSpots(WORLDS).map((c) => c.id);

export const FIND_IDS: readonly string[] = [...SHELF.flatMap((r) => r.items), ...DAILY_SHELF, ...CRITTER_SHELF];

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
    case 'firefly-numbers':
      return 'firefly';
    case 'leaf-sort':
      return `leaf-${leafOf(kind, look).shape}`;
    case 'shell-sort':
      // The row of five: the two smallest are small shells, the middle one medium, the two biggest large.
      return `shell-${{ s1: 'small', s2: 'small', s3: 'medium', s4: 'large', s5: 'large' }[kind] ?? kind}`;
    case 'tide-pool-count':
      return kind;
    case 'color-hunt':
      return `toy-${HUNT_THINGS[look % HUNT_THINGS.length]}`;
    // The learning walks (K15) keep one thing each, whatever went in the basket.
    case 'letter-leaves':
      return 'letter-leaf';
    case 'shape-hunt':
      return 'shape-sign';
    case 'first-sound-hunt':
      return 'sound-basket';
    case 'season-sort':
      return 'season-tree';
    case 'scavenger-list':
      return 'checklist';
    case 'rhyme-basket':
      return 'rhyme-basket';
    case 'treasure-map':
      return 'treasure-chest';
    default:
      return null;
  }
}
