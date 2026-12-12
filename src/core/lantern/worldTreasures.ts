/**
 * Treasures to pick up while walking the Lantern home world (W12, PANT-1781).
 *
 * Founder ask (2026-12-02): "Across the whole world: coins, rings and stars to
 * pick up." A treasure lies on the ground beside a trail; the child taps it, the
 * guide walks over, and it is kept on the device for good (Progress.treasures).
 * Found treasures stand on a "Treasures" page of the sticker book.
 *
 * This is the first W12 slice: gathering across the open map, reusing the
 * walk-and-collect idea (K1). Holiday decorating per area (K2) comes next.
 *
 * Pure data and maths (no Phaser), like `worldThings.ts`. Points are in the
 * painting's own pixels; the scene scales them with `toScreen`.
 */

import { type Pt, type TrailNode } from './homeMap';

export type TreasureKind = 'coin' | 'ring' | 'star';
export const TREASURE_KINDS: readonly TreasureKind[] = ['coin', 'ring', 'star'];

export interface WorldTreasure {
  /** Unique id, saved in the child's record once picked up. */
  id: string;
  kind: TreasureKind;
  /** Middle of the treasure in the painting. */
  at: Pt;
  /** The trail junction the guide stands on to see it. */
  node: TrailNode;
}

/** How big a treasure is drawn on the map (screen px), and its square touch area (a small finger). */
export const TREASURE_SIZE = 56;
export const TREASURE_TOUCH = 96;

/**
 * Coins, rings and stars scattered across the walkable launch world: the village
 * outskirts, the meadow trail and the coast. Each lies beside a trail junction,
 * clear of signposts, houses, games and the tappable world things.
 */
export const WORLD_TREASURES: readonly WorldTreasure[] = [
  // The meadow trail, south of the village.
  { id: 'treasure-coin-market', kind: 'coin', at: { x: 1350, y: 980 }, node: 'market' },
  { id: 'treasure-ring-market-mid', kind: 'ring', at: { x: 1000, y: 1200 }, node: 'marketMid' },
  { id: 'treasure-star-meadow-path', kind: 'star', at: { x: 1780, y: 1120 }, node: 'meadowPath' },
  { id: 'treasure-coin-meadow-turn', kind: 'coin', at: { x: 1560, y: 880 }, node: 'meadowTurn' },
  // The coast path, east of the village.
  { id: 'treasure-ring-coast-gate', kind: 'ring', at: { x: 1450, y: 700 }, node: 'coastGate' },
  { id: 'treasure-star-beach-path', kind: 'star', at: { x: 1850, y: 620 }, node: 'beachPath' },
  { id: 'treasure-coin-coast', kind: 'coin', at: { x: 2000, y: 700 }, node: 'coast' },
  // The village outskirts.
  { id: 'treasure-ring-numbers', kind: 'ring', at: { x: 820, y: 810 }, node: 'numbers' },
  { id: 'treasure-star-letters', kind: 'star', at: { x: 430, y: 810 }, node: 'letters' },
  { id: 'treasure-coin-writing', kind: 'coin', at: { x: 300, y: 700 }, node: 'writing' },
  { id: 'treasure-ring-farm', kind: 'ring', at: { x: 1950, y: 1230 }, node: 'farm' },
  { id: 'treasure-star-plaza-s', kind: 'star', at: { x: 700, y: 700 }, node: 'plazaS' },
];

export const TREASURE_IDS: readonly string[] = WORLD_TREASURES.map((t) => t.id);

export function isTreasureId(id: string): boolean {
  return TREASURE_IDS.includes(id);
}

export function findTreasure(id: string): WorldTreasure | undefined {
  return WORLD_TREASURES.find((t) => t.id === id);
}
