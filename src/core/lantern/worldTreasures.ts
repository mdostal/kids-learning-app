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

import { bakedSpot } from './bakedProps';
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
export const WORLD_TREASURES: readonly WorldTreasure[] = ([] as WorldTreasure[]).concat([
  // South-east meadow & farm trail (1, 1) and (0, 1).
  { id: 'treasure-coin-market', kind: 'coin', at: { x: 1410, y: 1185 }, node: 'market' },
  { id: 'treasure-ring-market-mid', kind: 'ring', at: { x: 1235, y: 815 }, node: 'shore' },
  { id: 'treasure-star-meadow-path', kind: 'star', at: { x: 1795, y: 1235 }, node: 'meadowPath' },
  { id: 'treasure-coin-meadow-turn', kind: 'coin', at: { x: 1805, y: 905 }, node: 'meadowTurn' },
  { id: 'treasure-ring-farm', kind: 'ring', at: { x: 1965, y: 1415 }, node: 'farm' },
  // East Shell Shore coast path (1, 0).
  { id: 'treasure-ring-coast-gate', kind: 'ring', at: { x: 1445, y: 755 }, node: 'shore' },
  { id: 'treasure-star-beach-path', kind: 'star', at: { x: 1995, y: 745 }, node: 'beachPath' },
  { id: 'treasure-coin-coast', kind: 'coin', at: { x: 2255, y: 765 }, node: 'sands' },
  // Center plaza (0, 0).
  { id: 'treasure-star-plaza-s', kind: 'star', at: { x: 685, y: 710 }, node: 'plazaS' },
  // South & South-west meadow yards (0, 1) and (-1, 1).
  { id: 'treasure-ring-numbers', kind: 'ring', at: { x: 390, y: 1245 }, node: 'numbers' },
  { id: 'treasure-star-letters', kind: 'star', at: { x: -65, y: 1185 }, node: 'letters' },
  { id: 'treasure-coin-sw-meadow', kind: 'coin', at: { x: -895, y: 1130 }, node: 'swMeadow' },
  // West Town trail (-1, 0).
  { id: 'treasure-coin-writing', kind: 'coin', at: { x: -725, y: 310 }, node: 's35p10' },
  { id: 'treasure-star-west-meadow', kind: 'star', at: { x: -985, y: 865 }, node: 's8p2' },
  // North Whisper Woods, NW Pine Forest & NE Headlands ((0, -1), (-1, -1), (1, -1)).
  { id: 'treasure-ring-woods', kind: 'ring', at: { x: 435, y: -345 }, node: 'woods' },
  { id: 'treasure-ring-north-trail', kind: 'ring', at: { x: 755, y: -185 }, node: 'northTrail' },
  { id: 'treasure-coin-nw-pines', kind: 'coin', at: { x: -420, y: -225 }, node: 'nwClearing' },
  { id: 'treasure-star-ne-coast', kind: 'star', at: { x: 1995, y: -335 }, node: 'neCoast' },
  // The far shores (ow-23): each island has one, and the hamlet.
  { id: 'treasure-coin-first-island', kind: 'coin', at: { x: 8745, y: 740 }, node: 'southTip' },
  { id: 'treasure-star-second-island', kind: 'star', at: { x: 9147, y: -20 }, node: 'islandTwo' },
  { id: 'treasure-ring-hamlet', kind: 'ring', at: { x: 7618, y: -457 }, node: 's66p19' },
]).map((t) => bakedSpot(`treasure-${t.id}`, t));

export const TREASURE_IDS: readonly string[] = WORLD_TREASURES.map((t) => t.id);

export function isTreasureId(id: string): boolean {
  return TREASURE_IDS.includes(id);
}

export function findTreasure(id: string): WorldTreasure | undefined {
  return WORLD_TREASURES.find((t) => t.id === id);
}
