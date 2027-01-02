/**
 * Which blocks of world tiles exist and which one a child walks. This file imports
 * nothing, so the build settings (vite.config.ts) can read it too.
 */

/** First and last column, first and last row of a block of tiles. */
export interface TileBlock {
  readonly cols: readonly [number, number];
  readonly rows: readonly [number, number];
}

/** The painted block round the village (first and last column, first and last row). It grows land by land. */
export const PAINTED_BLOCK = { cols: [-5, 6], rows: [-5, 6] } as const satisfies TileBlock;

/**
 * The block that is open: what a child walks, and what has large tiles. The village and
 * the eight tiles round it (founder, 2026-12-05), the south: the school, the farm shop and the duck pond
 * (ow-04), the west: the frozen lake, the mill and the painting orchard (ow-10), the coast: the beach huts, the
 * sandbar and the oasis (ow-18), and the islands: the white houses, Number Pier and the ring of stones round the bay
 * (ow-22). It ends in the open sea. The rest of the painted world keeps being improved behind it and opens land by land.
 */
export const OPEN_BLOCK = { cols: [-2, 6], rows: [-1, 2] } as const satisfies TileBlock;

/**
 * The part of the open block whose tiles are in the first download: the village, the south, the west and the shore.
 * It stays this size. Every other open tile is in the background pack `land` (scripts/packs.mjs), and until it is on
 * the device the map draws it from the picture map's sheet (ow-25).
 */
export const CORE_BLOCK = { cols: [-2, 2], rows: [-1, 2] } as const satisfies TileBlock;

/** Whether a tile is inside a block. */
export function inBlock(block: TileBlock, col: number, row: number): boolean {
  return col >= block.cols[0] && col <= block.cols[1] && row >= block.rows[0] && row <= block.rows[1];
}

const TILE_FILE = /^c(-?\d+)r(-?\d+)\.webp$/;

/** Of the files in a tiles folder, the tiles outside a block. A file that is not a tile is not named. */
export function tilesOutside(block: TileBlock, files: readonly string[]): string[] {
  return files.filter((f) => {
    const m = TILE_FILE.exec(f);
    return m !== null && !inBlock(block, Number(m[1]), Number(m[2]));
  });
}
