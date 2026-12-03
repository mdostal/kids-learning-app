/**
 * Finds that are not in an activity panel (plan 5.4, CO-07 and CO-08, story K14):
 *
 * - **Daily finds**: three new things lie about the hub each day, picked by a
 *   seed of the device's local date and the child's id (same day, same things;
 *   no network). Each one found goes on the "My finds" shelf; finding all of a
 *   day's three earns the magnifier sticker the first time.
 * - **Peek-a-boo critters**: one shy critter peeks out somewhere in every zone
 *   of every world. Tapping it puts it in the parade on the shelf; when every
 *   critter of the worlds built so far is found, the critter-parade sticker.
 *   A new world adds critters, but a star once earned is never taken away.
 */

import type { Mode } from '../../progress';
import { zonesOf, type StickerSlot, type WorldDef } from '../../worlds';
import { Activity, IGNORED, seededRng, shuffle, type Outcome } from '../rules';
import { spawnSeed, type FieldPoint } from './daily';

/** The progress keys of the two hub stars (they live in the hub, not in a world). */
export const HUB_ID = 'hub';
export const DAILY_ID = 'daily-finds';
export const PEEKABOO_ID = 'peekaboo';

/** The hub's seasonal tree (BD-10): its activity id, and one season badge per season decorated. */
export const SEASON_TREE_ID = 'season-tree';

/** The hub's stickers (the sticker book's last row; not world activities, so not in stickerSlots). */
export const HUB_STICKERS = [
  { worldId: HUB_ID, activityId: DAILY_ID, art: 'magnifier' },
  { worldId: HUB_ID, activityId: PEEKABOO_ID, art: 'critter-parade' },
  // seasonBadgeId(season) for each season (src/core/activities/maker/season.ts).
  { worldId: HUB_ID, activityId: 'season-tree-winter', art: 'season-badge' },
  { worldId: HUB_ID, activityId: 'season-tree-spring', art: 'season-badge' },
  { worldId: HUB_ID, activityId: 'season-tree-summer', art: 'season-badge' },
  { worldId: HUB_ID, activityId: 'season-tree-autumn', art: 'season-badge' },
] as const satisfies readonly StickerSlot[];

/** The 30 things that can turn up in the hub (each a picture in docs/art). */
export const DAILY_ITEMS = [
  'butterfly',
  'pebble',
  'feather',
  'acorn',
  'mushroom',
  'bee',
  'sea-glass',
  'dandelion',
  'berries',
  'clover',
  'button',
  'marble',
  'shell',
  'ladybug',
  'bird',
  'frog',
  'flower',
  'pinecone',
  'apple',
  'kite',
  'crab',
  'star',
  'carrot',
  'banana',
  'wheat',
  'corn',
  'holly',
  'starfish',
  'snail',
  'firefly',
] as const;
export type DailyItem = (typeof DAILY_ITEMS)[number];
export const DAILY_PER_DAY = 3;

/** A daily item's place on the shelf (prefixed, so a daily apple is not the harvest walk's apple). */
export function dailyFindId(item: DailyItem): string {
  return `daily-${item}`;
}

/**
 * Where things can lie in the hub (hub coordinates, the item's middle): on the
 * grass in front of the doors, on both lanes, clear of where Nubbin starts.
 */
export const HUB_FIND_SPOTS: readonly FieldPoint[] = [
  { x: 150, y: 720 },
  { x: 520, y: 705 },
  { x: 760, y: 740 },
  { x: 900, y: 700 },
  { x: 1150, y: 740 },
  { x: 1330, y: 705 },
  { x: 1720, y: 740 },
  { x: 1860, y: 700 },
  { x: 2110, y: 740 },
  { x: 2250, y: 705 },
];

/** L1 everything in plain sight; L2 one tucked behind a bush; L3 all tucked away, with a picture clue of where. */
export const DAILY_LEVELS = [
  { hidden: 0, clue: false },
  { hidden: 1, clue: false },
  { hidden: DAILY_PER_DAY, clue: true },
] as const;

export interface DailyFind {
  item: DailyItem;
  at: FieldPoint;
  /** Tucked behind a bush (only a corner of it shows). */
  hidden: boolean;
}

/** Today's three things for this child, and where they lie: the same all day, new tomorrow. */
export function dailyFinds(dateKey: string, childId: string, level = 0): DailyFind[] {
  const rng = seededRng(spawnSeed(dateKey, childId, `${HUB_ID}/${DAILY_ID}`));
  const items = shuffle(rng, DAILY_ITEMS).slice(0, DAILY_PER_DAY);
  const spots = shuffle(rng, HUB_FIND_SPOTS).slice(0, DAILY_PER_DAY);
  const { hidden } = DAILY_LEVELS[level];
  return items.map((item, i) => ({ item, at: spots[i], hidden: i < hidden }));
}

/**
 * One day's hunt. Things already on the shelf (found on an earlier day) count
 * as found; tapping a thing finds it (right), and the last one of the day is
 * done. Tapping a thing that is not today's, or one found already, is ignored:
 * there is nothing wrong to tap in the hub.
 */
export class DailyHunt extends Activity {
  private readonly found = new Set<DailyItem>();

  constructor(
    mode: Mode,
    readonly today: readonly DailyFind[],
    already: (item: DailyItem) => boolean = () => false,
  ) {
    super(mode);
    for (const f of today) if (already(f.item)) this.found.add(f.item);
    this.done = this.left.length === 0;
  }

  /** Today's things still to find. */
  get left(): DailyFind[] {
    return this.today.filter((f) => !this.found.has(f.item));
  }

  isFound(item: DailyItem): boolean {
    return this.found.has(item);
  }

  find(item: DailyItem): Outcome {
    if (this.done || this.found.has(item) || !this.today.some((f) => f.item === item)) return IGNORED;
    this.found.add(item);
    return this.right(true, this.left.length === 0);
  }
}

// Peek-a-boo critters ----------------------------------------------------------

/** The critter pictures, handed out zone by zone in turn. */
export const CRITTERS = ['mouse', 'beetle', 'chick', 'mole', 'caterpillar', 'owlet', 'lizard', 'bat'] as const;
export type Critter = (typeof CRITTERS)[number];

export interface CritterSpot {
  /** Shelf id: critter-<world>-<zone>. */
  id: string;
  worldId: string;
  zoneId: string;
  art: Critter;
  at: FieldPoint;
}

/**
 * Places a critter may peek out in a zone (the zone's own coordinates): beside
 * the path, inside the area every tap target keeps to (worlds.test), never
 * near the bottom corners where the signs and doors stand.
 */
export const CRITTER_SPOTS: readonly FieldPoint[] = [
  { x: 200, y: 520 },
  { x: 330, y: 600 },
  { x: 560, y: 520 },
  { x: 680, y: 600 },
  { x: 900, y: 520 },
  { x: 960, y: 690 },
  { x: 250, y: 700 },
  { x: 450, y: 560 },
  { x: 800, y: 560 },
  { x: 600, y: 700 },
  // Up by the hills, for crowded zones.
  { x: 400, y: 450 },
  { x: 670, y: 450 },
  { x: 890, y: 440 },
];
/**
 * Spots tried only when no spot above clears a zone's stars (a zone packed
 * with six activities, like the Letter Garden's Picture Pond). Kept apart so
 * adding one never moves a critter that already has its place.
 */
export const CRITTER_SPOTS_SPARE: readonly FieldPoint[] = [
  { x: 1000, y: 520 },
  { x: 430, y: 400 },
];
/** A critter keeps at least this far from every activity star and the place Nubbin stands to start it. */
export const CRITTER_GAP = 130;

export function critterId(worldId: string, zoneId: string): string {
  return `critter-${worldId}-${zoneId}`;
}

/** Every critter of these worlds, zone by zone: who it is and where it peeks out (the same every day). */
export function critterSpots(worlds: readonly WorldDef[]): CritterSpot[] {
  let n = 0;
  return worlds.flatMap((w) =>
    zonesOf(w).map((z) => {
      const id = critterId(w.id, z.id);
      const busy = z.activities.flatMap((a) => [{ x: a.x, y: a.y }, a.standAt]);
      const start = spawnSeed('', '', id) % CRITTER_SPOTS.length;
      const order = [...CRITTER_SPOTS.slice(start), ...CRITTER_SPOTS.slice(0, start)];
      const clear = (p: FieldPoint) => busy.every((b) => Math.hypot(p.x - b.x, p.y - b.y) >= CRITTER_GAP);
      const at = order.find(clear) ?? CRITTER_SPOTS_SPARE.find(clear) ?? order[0];
      return { id, worldId: w.id, zoneId: z.id, art: CRITTERS[n++ % CRITTERS.length], at };
    }),
  );
}

/**
 * The parade: tapping a critter finds it (right); the last one still hiding
 * is done. Critters found before count as found.
 */
export class Peekaboo extends Activity {
  private readonly found = new Set<string>();

  constructor(
    mode: Mode,
    readonly critters: readonly CritterSpot[],
    already: (id: string) => boolean = () => false,
  ) {
    super(mode);
    for (const c of critters) if (already(c.id)) this.found.add(c.id);
    this.done = this.left.length === 0;
  }

  get left(): CritterSpot[] {
    return this.critters.filter((c) => !this.found.has(c.id));
  }

  isFound(id: string): boolean {
    return this.found.has(id);
  }

  find(id: string): Outcome {
    if (this.done || this.found.has(id) || !this.critters.some((c) => c.id === id)) return IGNORED;
    this.found.add(id);
    return this.right(true, this.left.length === 0);
  }
}
