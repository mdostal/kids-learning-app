import { HOME_MAP, type Pt } from './homeMap';
import data from './worldSnow.json';

/**
 * Where the painted world is snowy, so snow falls over the snow and not over
 * the sand or the meadow. `worldSnow.json` is made from the tiles themselves
 * by `tools/lantern/world/snow.py`: each tile is cut into cells and each cell
 * holds one digit, 0 (no snow) to 9 (snowy ground). Run the tool again when
 * tiles are added or repainted.
 */
export const SNOW_GRID: { col0: number; row0: number; cellsX: number; cellsY: number; rows: readonly string[] } = data;

const cellAt = (cx: number, cy: number): number => {
  const row = SNOW_GRID.rows[Math.max(0, Math.min(SNOW_GRID.rows.length - 1, cy))] ?? '';
  return Number(row[Math.max(0, Math.min(row.length - 1, cx))] ?? 0) / 9;
};

/** How snowy the ground is at a point of the world (painting pixels): 0 none, 1 snowy. Smooth between cells; the edge value carries on past the painted world. */
export function snowAt(p: Pt): number {
  // In cell units, measured from the middle of the first cell.
  const gx = ((p.x - SNOW_GRID.col0 * HOME_MAP.image.width) / HOME_MAP.image.width) * SNOW_GRID.cellsX - 0.5;
  const gy = ((p.y - SNOW_GRID.row0 * HOME_MAP.image.height) / HOME_MAP.image.height) * SNOW_GRID.cellsY - 0.5;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const top = cellAt(x0, y0) * (1 - fx) + cellAt(x0 + 1, y0) * fx;
  const bottom = cellAt(x0, y0 + 1) * (1 - fx) + cellAt(x0 + 1, y0 + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

/**
 * How strongly a snowflake shows over a point of the world: full over snowy
 * ground, nothing over sand, grass or sea, fading across the edge of the snow.
 * A snowy village is not all white (houses, trees, trails), so anything from
 * `full` up counts as snowy.
 */
export function snowfallAt(p: Pt, none = 0.3, full = 0.6): number {
  const t = Math.max(0, Math.min(1, (snowAt(p) - none) / (full - none)));
  return t * t * (3 - 2 * t);
}
