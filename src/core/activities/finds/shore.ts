/**
 * Shell Shore finds (plan 5.4, CO-12, CO-13 and CO-18, story K14): what lies on
 * the sand or in the pools and what the buckets want, level by level.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';
import type { CollectSetup, FindSetup } from './collect';
import type { FieldPoint } from './daily';

// CO-12 Shell sizes: sort shells into small, medium and large buckets; L3 lines five up smallest to largest.
export const SHELL_SIZES = ['small', 'medium', 'large'] as const;
export type ShellSize = (typeof SHELL_SIZES)[number];
/** L3's five shells, smallest first. */
export const SHELL_ORDER = ['s1', 's2', 's3', 's4', 's5'] as const;
export type ShellKind = ShellSize | (typeof SHELL_ORDER)[number];

export const SHELL_LEVELS = [
  { sizes: ['small', 'large'], each: 3, order: false },
  { sizes: ['small', 'medium', 'large'], each: 2, order: false },
  { sizes: [], each: 1, order: true },
] as const;

/** How big a shell is drawn, as a share of a full-size item (a size bucket, or a place in the row of five). */
export function shellScale(kind: ShellKind): number {
  const i = SHELL_ORDER.indexOf(kind as (typeof SHELL_ORDER)[number]);
  if (i >= 0) return 0.45 + i * 0.14;
  return { small: 0.5, medium: 0.75, large: 1 }[kind as ShellSize];
}

export function shellSetup(level: number): CollectSetup<ShellKind> {
  const l = SHELL_LEVELS[level];
  if (l.order) return { style: 'in-turn', bins: SHELL_ORDER.map((kind) => ({ kind, need: 1 })), finds: SHELL_ORDER.map((kind) => ({ kind })) };
  const bins = l.sizes.map((kind) => ({ kind: kind as ShellKind, need: l.each }));
  const finds = bins.flatMap((b) => Array.from({ length: b.need }, (): FindSetup<ShellKind> => ({ kind: b.kind })));
  return { style: 'sort', bins, finds };
}

// CO-13 Tide pool count: spot the creatures in three pools; each one spotted is a photo in the field book.
export const TIDE_KINDS = ['starfish', 'crab', 'snail'] as const;
export type TideKind = (typeof TIDE_KINDS)[number];

/**
 * How big each pool is drawn (design pixels): the water, and the pale rim
 * around it (`rim` wider and taller, set `rimDrop` lower so it reads as a lip).
 * Three of them, rims and all, fit side by side inside the play field.
 */
export const TIDE_POOL = { w: 232, h: 290, rim: 18, rimDrop: 8 } as const;
/** The three pools in the field (design pixels): their middles, left to right. */
export const TIDE_POOLS: readonly FieldPoint[] = [
  { x: 205, y: 500 },
  { x: 470, y: 470 },
  { x: 735, y: 500 },
];
/** Room for four creatures in each pool, 120 px apart or more so each is easy to tap. */
export const POOL_SPOTS = [
  { dx: -60, dy: -64 },
  { dx: 60, dy: -64 },
  { dx: -60, dy: 66 },
  { dx: 60, dy: 66 },
] as const;
export const POOL_ROOM = POOL_SPOTS.length;

export const TIDE_LEVELS = [
  { kinds: 1, min: 3, max: 5, most: false },
  { kinds: 2, min: 2, max: 4, most: false },
  // Then "which pool had the most?"
  { kinds: 3, min: 2, max: 3, most: true },
] as const;

/** Which pool a spot is in (the nearest middle). */
export function poolOf(at: FieldPoint): number {
  let best = 0;
  TIDE_POOLS.forEach((p, i) => {
    if (Math.hypot(at.x - p.x, at.y - p.y) < Math.hypot(at.x - TIDE_POOLS[best].x, at.y - TIDE_POOLS[best].y)) best = i;
  });
  return best;
}

/** How many creatures each pool holds. */
export function poolCounts(finds: readonly { at?: FieldPoint }[]): number[] {
  const counts = TIDE_POOLS.map(() => 0);
  for (const f of finds) if (f.at) counts[poolOf(f.at)]++;
  return counts;
}

/**
 * One round: which creatures to count (in turn, one kind after another) and
 * where each one sits. On the "most" level one pool always holds more than
 * the others, so the question has one answer.
 */
export function tideSetup(level: number, rng: Rng): CollectSetup<TideKind> & { most: boolean } {
  const l = TIDE_LEVELS[level];
  const kinds = shuffle(rng, TIDE_KINDS).slice(0, l.kinds);
  const bins = kinds.map((kind) => ({ kind, need: randInt(rng, l.min, l.max) }));
  const total = bins.reduce((n, b) => n + b.need, 0);
  // How many go in each pool: deal them out, then (on the "most" level) make sure one pool wins.
  let perPool: number[];
  for (;;) {
    perPool = TIDE_POOLS.map(() => 0);
    for (let i = 0; i < total; i++) {
      const open = perPool.map((n, p) => (n < POOL_ROOM ? p : -1)).filter((p) => p >= 0);
      perPool[open[randInt(rng, 0, open.length - 1)]]++;
    }
    const top = Math.max(...perPool);
    if (!l.most || perPool.filter((n) => n === top).length === 1) break;
  }
  const spots = perPool.flatMap((n, p) => shuffle(rng, POOL_SPOTS).slice(0, n).map((s) => ({ x: TIDE_POOLS[p].x + s.dx, y: TIDE_POOLS[p].y + s.dy })));
  const order = shuffle(rng, spots);
  const finds = bins.flatMap((b) => Array.from({ length: b.need }, () => b.kind)).map((kind, i): FindSetup<TideKind> => ({ kind, at: order[i] }));
  return { style: 'in-turn', bins, finds, most: l.most };
}

/** "Which pool had the most?": tap the pool with the most creatures in it. */
export class MostPool extends Activity {
  readonly answer: number;

  constructor(mode: Mode, readonly counts: readonly number[]) {
    super(mode);
    this.answer = counts.indexOf(Math.max(...counts));
  }

  pick(pool: number): Outcome {
    if (this.done || pool < 0 || pool >= this.counts.length) return IGNORED;
    return pool === this.answer ? this.right(true, true) : this.wrong();
  }
}

// CO-18 Color hunt: everything of one color goes in the bucket. Each color also has its own pattern mark.
export const PRIMARY_COLORS = ['red', 'blue', 'yellow'] as const;
export const SECONDARY_COLORS = ['green', 'orange', 'purple'] as const;
export const HUNT_COLORS = [...PRIMARY_COLORS, ...SECONDARY_COLORS] as const;
export type HuntColor = (typeof HUNT_COLORS)[number];
/** The white mark every item (and the bucket) of a color carries, for children who see colors differently. */
export const COLOR_MARK: Record<HuntColor, 'dot' | 'triangle' | 'square' | 'cross' | 'diamond' | 'star'> = {
  red: 'dot',
  blue: 'triangle',
  yellow: 'square',
  green: 'cross',
  orange: 'diamond',
  purple: 'star',
};
/** The things lying on the sand (looks): a ball, a flag and a spade. */
export const HUNT_THINGS = ['ball', 'flag', 'spade'] as const;

export const HUNT_LEVELS = [
  { pool: 'primary', colors: 1, need: 4, others: 4 },
  { pool: 'secondary', colors: 1, need: 4, others: 4 },
  // Sorting: every toy has a bucket. A toy with none could be picked up and never put anywhere.
  { pool: 'all', colors: 2, need: 3, others: 0 },
] as const;

export function huntSetup(level: number, rng: Rng): CollectSetup<HuntColor> {
  const l = HUNT_LEVELS[level];
  const from = l.pool === 'primary' ? PRIMARY_COLORS : l.pool === 'secondary' ? SECONDARY_COLORS : HUNT_COLORS;
  const want = shuffle(rng, from).slice(0, l.colors);
  const other = shuffle(
    rng,
    HUNT_COLORS.filter((c) => !want.includes(c)),
  );
  const bins = want.map((kind) => ({ kind, need: l.need }));
  let k = 0;
  const thing = (kind: HuntColor): FindSetup<HuntColor> => ({ kind, look: k++ % HUNT_THINGS.length });
  const finds = [...bins.flatMap((b) => Array.from({ length: b.need }, () => thing(b.kind))), ...Array.from({ length: l.others }, (_, i) => thing(other[i % other.length]))];
  return { style: l.colors === 1 ? 'in-turn' : 'sort', bins, finds };
}
