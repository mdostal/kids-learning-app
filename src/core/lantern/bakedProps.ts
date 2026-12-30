/**
 * Where the Dev Map Editor's bake (`npm run devmap:apply`) put the one-point world props: the cocoa
 * kettle, sled toys, secret spots, treasures and ambient creatures. The data modules pass their
 * hand-written spots through `bakedAt`/`bakedSpot`, so walks, tests and the scene all read the
 * same baked place. Multi-part props (the chime bridge, the acorn xylophone) are posed by the
 * scene itself (`propGroup.ts`); this file only ever moves a single point.
 */
import baked from './devMapBaked.json' with { type: 'json' };
import { nearestNode, TRAIL_NODES, type Pt, type TrailNode } from './homeMap';

interface BakedProp {
  readonly x: number;
  readonly y: number;
  readonly rotation?: number;
  readonly scale?: number;
}

const PROPS: Readonly<Record<string, BakedProp>> = (baked as { props?: Record<string, BakedProp> }).props ?? {};

/**
 * Past this far from its old junction (painting px), a moved prop's guide stop becomes the
 * nearest open junction instead: about the distance a prop stays in view of a guide standing there.
 */
export const KEEP_NODE_PX = 280;

/** The baked position for the prop the editor calls `devId`, or `at` if it was never moved. */
export function bakedAt(devId: string, at: Pt): Pt {
  const p = PROPS[devId];
  return p ? { x: p.x, y: p.y } : at;
}

/** The baked scale for `devId` (1 if never resized). */
export function bakedScale(devId: string): number {
  return PROPS[devId]?.scale ?? 1;
}

/**
 * A spot with its baked position. When the bake moved it far from its junction, the guide's
 * stop moves to the nearest open junction, so tapping it still walks to where it now stands.
 */
export function bakedSpot<T extends { readonly at: Pt; readonly node?: TrailNode }>(devId: string, spot: T): T {
  const at = bakedAt(devId, spot.at);
  if (at === spot.at || !spot.node) return at === spot.at ? spot : { ...spot, at };
  const home = TRAIL_NODES[spot.node];
  const node = Math.hypot(at.x - home.x, at.y - home.y) <= KEEP_NODE_PX ? spot.node : nearestNode(at);
  return { ...spot, at, node };
}
