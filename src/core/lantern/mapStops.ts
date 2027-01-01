/**
 * The picture map's stops and sheets (ow-16). The open land is wider than the map's paper can show with pins a
 * child can press, so the map shows 4 x 4 tiles at a time and always rests on one of a few fixed stops. What it
 * draws is one small picture for each 4 x 4 tiles (a sheet, `npm run map-sheets`), not the tiles themselves.
 *
 * Pure data and maths (no Phaser).
 */

import { HOME_MAP, type Pt } from './homeMap';
import type { TileBlock } from './tileBlocks';
import { tileId } from './worldMap';

/** A stop, and a sheet, is this many tiles wide and high (or as many as are open). */
const SPAN = 4;

/** One place the map rests on. Its id is its first tile's. */
export interface MapStop extends TileBlock {
  readonly id: string;
}

/** One picture of up to 4 x 4 open tiles. */
export interface MapSheet extends MapStop {
  /** Path under public/assets/lantern/. */
  readonly file: string;
  readonly texture: string;
}

export type MapSide = 'left' | 'right' | 'up' | 'down';

/** The first tile of each stop along one side of the land: as few stops as leave no tile out, spread evenly. */
function starts([first, last]: readonly [number, number]): number[] {
  const room = last - first + 1 - SPAN;
  if (room <= 0) return [first];
  const steps = Math.ceil(room / (SPAN - 1));
  return Array.from({ length: steps + 1 }, (_, i) => first + Math.floor((room * i) / steps));
}

/** The stops of a block of open land, row by row. */
export function mapStops(block: TileBlock): MapStop[] {
  const end = (from: number, last: number): number => Math.min(from + SPAN - 1, last);
  return starts(block.rows).flatMap((r) =>
    starts(block.cols).map((c): MapStop => ({ id: tileId(c, r), cols: [c, end(c, block.cols[1])], rows: [r, end(r, block.rows[1])] })),
  );
}

/** The stop whose middle is nearest a point of the painting: where the map opens for a child who stands there. */
export function nearestStop(stops: readonly MapStop[], at: Pt): MapStop {
  const { width, height } = HOME_MAP.image;
  const away = (s: MapStop): number => Math.hypot(((s.cols[0] + s.cols[1] + 1) / 2) * width - at.x, ((s.rows[0] + s.rows[1] + 1) / 2) * height - at.y);
  return stops.reduce((best, s) => (away(s) < away(best) ? s : best));
}

/** The next stop on one side, or null at the end of the open land. */
export function nextStop(stops: readonly MapStop[], from: MapStop, side: MapSide): MapStop | null {
  const along = side === 'left' || side === 'right' ? 'cols' : 'rows';
  const across = along === 'cols' ? 'rows' : 'cols';
  const way = side === 'left' || side === 'up' ? -1 : 1;
  const ahead = stops.filter((s) => s[across][0] === from[across][0] && (s[along][0] - from[along][0]) * way > 0);
  return ahead.reduce<MapStop | null>((near, s) => (near && Math.abs(near[along][0] - from[along][0]) <= Math.abs(s[along][0] - from[along][0]) ? near : s), null);
}

/** One tile on a sheet, in the sheet's own px: twice the size it has on the map, for a tablet with two pixels to a point. */
export const MAP_SHEET_PX = { width: 564, height: 315 } as const;

/** Sheets are cut on this grid, so land that opens adds or grows a sheet and moves none. */
const ORIGIN = { col: -2, row: -1 } as const;

/** The sheets of a block of open land, row by row. A tile that is not open is on none. */
export function mapSheets(block: TileBlock): MapSheet[] {
  const cuts = ([first, last]: readonly [number, number], origin: number): [number, number][] => {
    const out: [number, number][] = [];
    for (let at = origin + Math.floor((first - origin) / SPAN) * SPAN; at <= last; at += SPAN) out.push([Math.max(at, first), Math.min(at + SPAN - 1, last)]);
    return out;
  };
  return cuts(block.rows, ORIGIN.row).flatMap((rows) =>
    cuts(block.cols, ORIGIN.col).map((cols): MapSheet => {
      const id = tileId(cols[0], rows[0]);
      return { id, cols, rows, file: `worlds/map/${id}.webp`, texture: `lantern.world.map.${id}` };
    }),
  );
}
