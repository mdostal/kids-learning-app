/**
 * Outer-ring cultural towns on the painted Lantern world map (PANT-2480).
 *
 * Pure data and maths (no Phaser). Each W20 cultural village has:
 * - a 1-to-1 link to its real-world map country (`geoId`) and scene (`sceneKey`),
 * - a dedicated multi-tile town boundary inside `PAINTED_BLOCK` and strictly
 *   outside `OPEN_BLOCK`, buffered by at least one full tile from launch and
 *   from every other cultural town so no two towns crowd each other,
 * - a "slightly off" non-grid painting-pixel anchor inside its boundary, and
 * - a clear travel link (`walk`, `sail`, or `bridge`) from a gate on the edge
 *   of the open block to the town anchor.
 */

import { HOME_MAP, type Pt } from './homeMap';
import { inBlock, OPEN_BLOCK, PAINTED_BLOCK, type TileBlock } from './tileBlocks';
import { tileAt, type TileRect } from './worldMap';
import { SceneKey } from '../worlds';

export type CulturalTravelMode = 'walk' | 'sail' | 'bridge';
export type CompassDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface CulturalTown {
  /** Village id matching REAL_PLACES[].village. */
  readonly id: string;
  /** Country id matching REAL_PLACES[].id. */
  readonly geoId: string;
  /** Phaser scene key for the village. */
  readonly sceneKey: SceneKey;
  /** Compass sector from the open block. */
  readonly direction: CompassDirection;
  /** How a child travels from the launch ring to this outer-ring town. */
  readonly mode: CulturalTravelMode;
  /** Dedicated outer-ring tile boundary inside PAINTED_BLOCK. */
  readonly boundary: TileBlock;
  /** Staggered ("slightly off") painting-pixel town centre inside boundary. */
  readonly anchor: Pt;
  /** Departure gate on the outer edge of OPEN_BLOCK (painting pixels). */
  readonly launchGate: Pt;
  /** Accent colour representing this cultural town on portals and badges. */
  readonly themeColor: number;
}

const TILE_W = HOME_MAP.image.width;
const TILE_H = HOME_MAP.image.height;

function tilePt(col: number, row: number, dx: number, dy: number): Pt {
  return { x: col * TILE_W + dx, y: row * TILE_H + dy };
}

/**
 * All 8 W20 cultural towns arranged around the outer compass rings of PAINTED_BLOCK
 * (cols [-5..6], rows [-5..6]), each separated by at least one full buffer tile from
 * OPEN_BLOCK ([-2..6] x [-1..2]) and from every neighbour.
 */
export const CULTURAL_TOWNS: readonly CulturalTown[] = [
  {
    id: 'norway',
    geoId: 'norway',
    sceneKey: SceneKey.Norway,
    direction: 'NW',
    mode: 'sail',
    boundary: { cols: [-5, -3], rows: [-5, -3] },
    anchor: tilePt(-4, -4, 590, 415),
    launchGate: tilePt(-1, -1, 215, 185),
    themeColor: 0x2b6cb0,
  },
  {
    id: 'finland',
    geoId: 'finland',
    sceneKey: SceneKey.Finland,
    direction: 'N',
    mode: 'bridge',
    boundary: { cols: [-1, 1], rows: [-5, -3] },
    anchor: tilePt(0, -4, 815, 335),
    launchGate: tilePt(0, -1, 745, 130),
    themeColor: 0x3b82f6,
  },
  {
    id: 'japan',
    geoId: 'japan',
    sceneKey: SceneKey.Japan,
    direction: 'NE',
    mode: 'sail',
    boundary: { cols: [3, 5], rows: [-5, -3] },
    anchor: tilePt(4, -4, 625, 435),
    launchGate: tilePt(3, -1, 1125, 195),
    themeColor: 0xe879a8,
  },
  {
    id: 'korea',
    geoId: 'korea',
    sceneKey: SceneKey.Korea,
    direction: 'E',
    mode: 'bridge',
    // Below the islands since they opened (ow-22). Its direction stays: the towns have eight different ones.
    boundary: { cols: [5, 6], rows: [4, 6] },
    anchor: tilePt(5, 5, 535, 460),
    launchGate: tilePt(6, 2, 210, 590),
    themeColor: 0x0ea5e9,
  },
  {
    id: 'china',
    geoId: 'china',
    sceneKey: SceneKey.China,
    direction: 'SE',
    mode: 'walk',
    boundary: { cols: [3, 3], rows: [4, 5] },
    anchor: tilePt(3, 4, 765, 610),
    launchGate: tilePt(3, 2, 1140, 590),
    themeColor: 0xd9463e,
  },
  {
    id: 'diwali',
    geoId: 'india',
    sceneKey: SceneKey.Diwali,
    direction: 'S',
    mode: 'walk',
    boundary: { cols: [-1, 1], rows: [4, 6] },
    anchor: tilePt(0, 5, 515, 395),
    launchGate: tilePt(0, 1, 640, 645),
    themeColor: 0xf59e0b,
  },
  {
    id: 'greece',
    geoId: 'greece',
    sceneKey: SceneKey.Greece,
    direction: 'SW',
    mode: 'sail',
    boundary: { cols: [-5, -4], rows: [3, 5] },
    anchor: tilePt(-4, 4, 795, 445),
    launchGate: tilePt(-2, 2, 240, 585),
    themeColor: 0x0284c7,
  },
  {
    id: 'italy',
    geoId: 'italy',
    sceneKey: SceneKey.Italy,
    direction: 'W',
    mode: 'bridge',
    boundary: { cols: [-5, -4], rows: [-1, 1] },
    anchor: tilePt(-4, 0, 675, 290),
    launchGate: tilePt(-2, 0, 165, 395),
    themeColor: 0x16a34a,
  },
];

const BY_ID = new Map(CULTURAL_TOWNS.map((t) => [t.id, t]));
const BY_GEO = new Map(CULTURAL_TOWNS.map((t) => [t.geoId, t]));
const BY_SCENE = new Map(CULTURAL_TOWNS.map((t) => [t.sceneKey, t]));

/** Look up a cultural town by its village id (e.g. "diwali", "japan"). */
export function culturalTownById(id: string | null | undefined): CulturalTown | undefined {
  return id ? BY_ID.get(id) : undefined;
}

/** Look up a cultural town by its real-world geography country id (e.g. "india", "japan"). */
export function culturalTownByGeoId(geoId: string | null | undefined): CulturalTown | undefined {
  return geoId ? BY_GEO.get(geoId) : undefined;
}

/** Look up a cultural town by its Phaser scene key. */
export function culturalTownByScene(sceneKey: SceneKey): CulturalTown | undefined {
  return BY_SCENE.get(sceneKey);
}

/** Painting-pixel bounding rectangle of a cultural town's tile block. */
export function culturalTownBounds(town: CulturalTown): TileRect {
  const { cols, rows } = town.boundary;
  return {
    x: cols[0] * TILE_W || 0,
    y: rows[0] * TILE_H || 0,
    width: (cols[1] - cols[0] + 1) * TILE_W,
    height: (rows[1] - rows[0] + 1) * TILE_H,
  };
}

/** Which cultural town boundary contains a painting-pixel world point, or null. */
export function culturalTownAt(pt: Pt): CulturalTown | null {
  const cell = tileAt(pt);
  for (const town of CULTURAL_TOWNS) {
    if (inBlock(town.boundary, cell.col, cell.row)) return town;
  }
  return null;
}

/**
 * Ordered travel waypoints (painting pixels) from the launch-ring departure gate
 * across the outer ring to the cultural town anchor, with a gentle mid-route curve
 * so routes read naturally rather than ruler-straight.
 */
export function culturalTownRoute(town: CulturalTown): readonly Pt[] {
  const { launchGate: start, anchor: end } = town;
  const mx = (start.x + end.x) / 2;
  const my = (start.y + end.y) / 2;
  // Slight perpendicular bend (~6% of segment length) for an organic path.
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const mid: Pt = {
    x: Math.round(mx - dy * 0.06),
    y: Math.round(my + dx * 0.06),
  };
  return [start, mid, end];
}

/** Minimum Chebyshev tile gap between two TileBlocks (0 if touching/overlapping, >= 1 if separated by a buffer tile). */
export function tileBlocksGap(a: TileBlock, b: TileBlock): number {
  const colGap = Math.max(0, a.cols[0] - b.cols[1] - 1, b.cols[0] - a.cols[1] - 1);
  const rowGap = Math.max(0, a.rows[0] - b.rows[1] - 1, b.rows[0] - a.rows[1] - 1);
  const overlapsCol = a.cols[0] <= b.cols[1] && b.cols[0] <= a.cols[1];
  const overlapsRow = a.rows[0] <= b.rows[1] && b.rows[0] <= a.rows[1];
  if (overlapsCol && overlapsRow) return 0;
  return Math.max(colGap, rowGap);
}

/** Whether every cell of `inner` lies inside `outer`. */
export function blockWithin(inner: TileBlock, outer: TileBlock): boolean {
  return (
    inner.cols[0] >= outer.cols[0] &&
    inner.cols[1] <= outer.cols[1] &&
    inner.rows[0] >= outer.rows[0] &&
    inner.rows[1] <= outer.rows[1]
  );
}

/** Nearest cultural town to a painting-pixel world position. */
export function nearestCulturalTown(pt: Pt): { town: CulturalTown; distance: number } {
  let best = CULTURAL_TOWNS[0]!;
  let bestDist = Infinity;
  for (const town of CULTURAL_TOWNS) {
    const d = Math.hypot(town.anchor.x - pt.x, town.anchor.y - pt.y);
    if (d < bestDist) {
      best = town;
      bestDist = d;
    }
  }
  return { town: best, distance: bestDist };
}

/** Convenience sanity check exports for tests. */
export const CULTURAL_WORLD_RINGS = {
  launch: OPEN_BLOCK,
  painted: PAINTED_BLOCK,
  minBufferTiles: 1,
} as const;
