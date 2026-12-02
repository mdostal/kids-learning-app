/**
 * Daily spawns (plan section 4): where collection items lie is decided by a
 * seed made of the device's local date and the child's id. Same day, same
 * places; tomorrow, new ones. No server, no network.
 *
 * Child profiles come with K4 (PANT-1660); until then every child on the
 * device shares FIXED_CHILD_ID.
 */

import { seededRng, shuffle, type Rng } from '../rules';

export const FIXED_CHILD_ID = 'child-1';

/** The device's local calendar day, as YYYY-MM-DD (not UTC: a new day starts at the child's midnight). */
export function localDateKey(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A 32-bit seed (FNV-1a) from the day, the child and the activity, so each activity gets its own daily layout. */
export function spawnSeed(dateKey: string, childId: string, activity: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${dateKey}|${childId}|${activity}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** The random generator for one activity today. `activity` is its progress key, e.g. `christmas/ornament-hunt`. */
export function dailyRng(activity: string, date: Date = new Date(), childId: string = FIXED_CHILD_ID): Rng {
  return seededRng(spawnSeed(localDateKey(date), childId, activity));
}

export interface FieldPoint {
  x: number;
  y: number;
}

/**
 * The finds field inside the activity panel, in design pixels: the ground the
 * items lie on, left of the baskets. Plain numbers so tests can check them.
 */
export const FINDS_FIELD = { left: 70, top: 250, right: 870, bottom: 780 } as const;

/** Where Nubbin waits in the field before the first tap (its feet). */
export const FIELD_START: FieldPoint = { x: 115, y: 775 };

/** Items never lie closer than this to each other, so each one is easy to tap (and bigger than any item). */
export const MIN_FIND_GAP = 120;

/**
 * Spots an item may lie on: five across in four staggered rows. Neighbours are
 * at least 135 px apart, and every spot keeps clear of Nubbin's start.
 */
export const FIND_SPOTS: readonly FieldPoint[] = [0, 1, 2, 3].flatMap((row) => [0, 1, 2, 3, 4].map((col) => ({ x: 180 + col * 135 + (row % 2) * 65, y: 330 + row * 125 })));

/** Today's spots for `n` items: a seeded pick from FIND_SPOTS (at most FIND_SPOTS.length). */
export function pickSpots(rng: Rng, n: number, spots: readonly FieldPoint[] = FIND_SPOTS): FieldPoint[] {
  if (n > spots.length) throw new Error(`only ${spots.length} find spots, asked for ${n}`);
  return shuffle(rng, spots).slice(0, n);
}
