/**
 * The Lantern home world as a grid of painted tiles.
 *
 * Pure data and maths (no Phaser). World coordinates are the home painting's
 * own pixel coordinates, extended in every direction. The home painting is tile
 * (0, 0); tile (col, row) covers [col * 1376, (col + 1) * 1376) in x and
 * [row * 768, (row + 1) * 768) in y. Columns and rows may be negative as the
 * world grows west and north, so every existing point in `homeMap.ts` and
 * every saved position stays valid.
 *
 * Only the home tile and a small blurred backdrop are preloaded. Other tiles
 * load at run time as the guide enters their 3x3 neighbourhood and drop once
 * their middle is more than `keep` tiles from the guide. A child walking back
 * and forth over a join therefore keeps the tiles behind them, and about
 * sixteen tiles are held at most, the village among them (each is about 4 MB once decoded).
 */

import { HOME_MAP, type Pt } from './homeMap';
import { inBlock, OPEN_BLOCK, PAINTED_BLOCK, type TileBlock } from './tileBlocks';

export interface TileCell {
  readonly col: number;
  readonly row: number;
}

export interface WorldTile extends TileCell {
  readonly id: string;
  /** Path under public/assets/lantern/. */
  readonly file: string;
  readonly texture: string;
}

export interface TileRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TilePlan {
  /** Tiles to load, ordered nearest cell to the guide first. */
  readonly load: WorldTile[];
  /** Shown tile ids far enough away to unload. */
  readonly drop: string[];
}

/** The home tile: preloaded, so the first frame has no pop-in. Far from the village it is let go like any other (ow-22: on the islands it was a seventeenth tile nobody saw). */
export const HOME_TILE_ID = 'home';

/** A tile's id from its cell: `c1r0` is one tile east of home, `c-1r-2` one west and two north. */
export function tileId(col: number, row: number): string {
  return `c${col}r${row}`;
}

export { inBlock, OPEN_BLOCK, PAINTED_BLOCK, type TileBlock } from './tileBlocks';

/**
 * The block this launch shows: `?world=all` in the address shows every painted
 * tile, for building and reviewing the map; anything else shows OPEN_BLOCK.
 * Not remembered, so a child's device always opens on the open block.
 */
export function shownBlock(search: string): TileBlock {
  return new URLSearchParams(search).get('world') === 'all' ? PAINTED_BLOCK : OPEN_BLOCK;
}

/** The block shown in this launch (OPEN_BLOCK outside a browser, so tests see what a child sees). */
export const SHOWN_BLOCK: TileBlock = shownBlock(typeof location === 'undefined' ? '' : location.search);

/** Every cell in a block, row by row. */
export function blockCells(block: TileBlock): TileCell[] {
  const cells: TileCell[] = [];
  for (let row = block.rows[0]; row <= block.rows[1]; row++) {
    for (let col = block.cols[0]; col <= block.cols[1]; col++) cells.push({ col, row });
  }
  return cells;
}

/** The tiles of a block: the home painting at (0, 0) and a webp file for every other cell. */
export function blockTiles(block: TileBlock): WorldTile[] {
  const tiles: WorldTile[] = [{ id: HOME_TILE_ID, col: 0, row: 0, file: 'worlds/winter-isometric-map.jpg', texture: HOME_MAP.texture }];
  for (let row: number = block.rows[0]; row <= block.rows[1]; row++) {
    for (let col: number = block.cols[0]; col <= block.cols[1]; col++) {
      if (col === 0 && row === 0) continue;
      const id = tileId(col, row);
      tiles.push({ id, col, row, file: `worlds/tiles/${id}.webp`, texture: `lantern.world.tile.${id}` });
    }
  }
  return tiles;
}

/** Every tile in this launch's world (SHOWN_BLOCK). A new painted tile needs its file, a manifest.json record and a fresh backdrop. */
export const WORLD_TILES: readonly WorldTile[] = blockTiles(SHOWN_BLOCK);

/** How many times the tile size a large tile is, each way. */
export const LARGE_TILE_SCALE = 2;

/**
 * The same tile painted at twice the size, for screens where the small one would be stretched.
 * Only the open block has them. The small tile is always shown first and stays the fallback.
 */
export function largeTile(tile: TileCell): { readonly file: string; readonly texture: string } | null {
  if (!inBlock(OPEN_BLOCK, tile.col, tile.row)) return null;
  const id = tileId(tile.col, tile.row);
  return { file: `worlds/tiles2x/${id}.webp`, texture: `lantern.world.tile2x.${id}` };
}

export interface ScreenFacts {
  /** Screen pixels one painting pixel covers on the home map. */
  readonly pxPerPaintingPx: number;
  /** `navigator.deviceMemory` in GB, where the browser tells. */
  readonly deviceMemory?: number;
  /** The largest picture the renderer takes, where there is a limit. */
  readonly maxTexture?: number;
  /** The address's query: `?tiles=small` or `?tiles=large` decides, for tests and for looking. */
  readonly search?: string;
}

/**
 * Whether to draw large tiles: when the small ones would be stretched (more than 1.1 screen pixels
 * to a painting pixel), the device is not short of memory and the renderer takes a picture that size.
 */
export function wantLargeTiles(f: ScreenFacts): boolean {
  const asked = new URLSearchParams(f.search ?? '').get('tiles');
  if (asked === 'small') return false;
  if (asked === 'large') return true;
  if (f.deviceMemory !== undefined && f.deviceMemory < 4) return false;
  if (f.maxTexture !== undefined && f.maxTexture < HOME_MAP.image.width * LARGE_TILE_SCALE) return false;
  return f.pxPerPaintingPx > 1.1;
}

/**
 * The most large pictures held at once while `held` normal tiles are. One large picture is about 17 MB decoded, a
 * normal one 4: with the west open up to sixteen normal ones are held (on a long walk; the picture map's sheets count too), and one large picture less keeps the
 * total where it was with twelve and four (ow-10).
 */
export function sharpLimit(held: number): number {
  return held <= 12 ? 4 : 3;
}

/** One sheet of the picture map weighs as much decoded as this many normal tiles (11 MB). A sheet stays in memory once the map has shown it (ow-16; before that the map drew every open tile). */
export const MAP_SHEET_TILES = 3;

/** Said to the home map when the picture map opens over it: it is about to load its sheets. */
export const MAP_OPENS = 'picture-map-opens';

/** The tiles a rectangle of the painting touches, the rectangle grown by `margin` painting pixels each way. */
export function tilesTouching(view: TileRect, margin: number, tiles: readonly WorldTile[] = WORLD_TILES): WorldTile[] {
  const { width, height } = HOME_MAP.image;
  const c0 = Math.floor((view.x - margin) / width);
  const c1 = Math.floor((view.x + view.width + margin - 1) / width);
  const r0 = Math.floor((view.y - margin) / height);
  const r1 = Math.floor((view.y + view.height + margin - 1) / height);
  return tiles.filter((t) => t.col >= c0 && t.col <= c1 && t.row >= r0 && t.row <= r1);
}

/** Small blurred picture of the whole world, stretched under the tiles so unloaded cells never show a hole. */
export const WORLD_BACKDROP = {
  texture: 'lantern.world.backdrop',
  file: 'worlds/backdrop.webp',
} as const;

/** The tile cell (col, row) containing a painting-pixel point. */
export function tileAt(p: Pt): TileCell {
  return {
    col: Math.floor(p.x / HOME_MAP.image.width) || 0,
    row: Math.floor(p.y / HOME_MAP.image.height) || 0,
  };
}

/** The painting-pixel rectangle covered by a tile cell. */
export function tileRect(tile: TileCell): TileRect {
  const { width, height } = HOME_MAP.image;
  return {
    x: tile.col * width || 0,
    y: tile.row * height || 0,
    width,
    height,
  };
}

/** Look up the tile at (col, row), if one exists. */
export function findTile(col: number, row: number, tiles: readonly WorldTile[] = WORLD_TILES): WorldTile | undefined {
  return tiles.find((t) => t.col === col && t.row === row);
}

/** Bounding box of a set of tiles in painting pixels. */
export function worldBounds(tiles: readonly TileCell[] = WORLD_TILES): TileRect {
  if (tiles.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const { width, height } = HOME_MAP.image;
  let minCol = Infinity;
  let maxCol = -Infinity;
  let minRow = Infinity;
  let maxRow = -Infinity;
  for (const t of tiles) {
    if (t.col < minCol) minCol = t.col;
    if (t.col > maxCol) maxCol = t.col;
    if (t.row < minRow) minRow = t.row;
    if (t.row > maxRow) maxRow = t.row;
  }
  return {
    x: minCol * width || 0,
    y: minRow * height || 0,
    width: (maxCol - minCol + 1) * width,
    height: (maxRow - minRow + 1) * height,
  };
}

/** Bounding box of all world tiles in painting pixels: where the camera and the guide may go. */
export const WORLD_BOUNDS: TileRect = worldBounds(WORLD_TILES);

/** Bounding box of the whole painted block: where the backdrop picture (made from every painted tile) is stretched. */
export const PAINTED_BOUNDS: TileRect = worldBounds(blockCells(PAINTED_BLOCK));

/** Convert painting-pixel world bounds to screen pixels (scaled by HOME_MAP.scale). */
export function worldScreenBounds(bounds: TileRect = WORLD_BOUNDS): TileRect {
  const s = HOME_MAP.scale;
  return {
    x: bounds.x * s || 0,
    y: bounds.y * s || 0,
    width: bounds.width * s,
    height: bounds.height * s,
  };
}

function chebyshev(a: TileCell, b: TileCell): number {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
}

function cellDistSq(a: TileCell, b: TileCell): number {
  const dc = a.col - b.col;
  const dr = a.row - b.row;
  return dc * dc + dr * dr;
}

/**
 * Decide which tiles to load and which to unload for a guide standing at `p`
 * (painting pixels).
 *
 * `load`: tiles inside the (2 * reach + 1) square block centred on `tileAt(p)`
 * that are not yet in `shown`, nearest cell first.
 * `drop`: ids in `shown` whose middle is more than `keep` tiles from `p`,
 * across or up and down.
 */
export function tilePlan(
  p: Pt,
  shown: ReadonlySet<string>,
  reach = 1,
  keep = 2,
  tiles: readonly WorldTile[] = WORLD_TILES,
): TilePlan {
  const center = tileAt(p);
  const load = tiles
    .filter((t) => !shown.has(t.id) && chebyshev(t, center) <= reach)
    .sort((a, b) => {
      const byCell = cellDistSq(a, center) - cellDistSq(b, center);
      if (byCell !== 0) return byCell;
      const ra = tileRect(a);
      const rb = tileRect(b);
      const da = Math.hypot(ra.x + ra.width / 2 - p.x, ra.y + ra.height / 2 - p.y);
      const db = Math.hypot(rb.x + rb.width / 2 - p.x, rb.y + rb.height / 2 - p.y);
      return da - db || a.id.localeCompare(b.id);
    });

  const byId = new Map(tiles.map((t) => [t.id, t]));
  const drop: string[] = [];
  for (const id of shown) {
    const tile = byId.get(id);
    if (!tile) continue;
    const rect = tileRect(tile);
    const away = Math.max(Math.abs(rect.x + rect.width / 2 - p.x) / rect.width, Math.abs(rect.y + rect.height / 2 - p.y) / rect.height);
    if (away > keep) drop.push(id);
  }

  return { load, drop };
}
