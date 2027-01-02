import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAP_SHEET_PX, mapSheets, mapStops, nearestStop, nextStop, type MapStop } from '../../src/core/lantern/mapStops';
import { MAP_ARROW_ART } from '../../src/core/lantern/mapArrows';
import { blockCells, OPEN_BLOCK, tileId, type TileBlock } from '../../src/core/lantern/worldMap';

const four = { cols: [-2, 1], rows: [-1, 2] } as const satisfies TileBlock;
const six = { cols: [-2, 3], rows: [-1, 2] } as const satisfies TileBlock;
const nine = { cols: [-4, 4], rows: [-4, 4] } as const satisfies TileBlock;
const TILE = { width: 1376, height: 768 };
const middleOf = (col: number, row: number) => ({ x: (col + 0.5) * TILE.width, y: (row + 0.5) * TILE.height });
const colsOf = (stops: readonly MapStop[]) => [...new Set(stops.map((s) => s.cols.join('..')))];

describe('the picture map shows 4 x 4 tiles at a time, in fixed stops (ow-16)', () => {
  it.each([['4', four, ['-2..1']], ['6', six, ['-2..1', '0..3']], ['9', nine, ['-4..-1', '-2..1', '1..4']]] as const)('a block %s columns wide: every open tile is on a stop, and each stop is 4 x 4', (_n, block, cols) => {
    const stops = mapStops(block);
    expect(colsOf(stops)).toEqual(cols);
    for (const s of stops) {
      expect(s.cols[1] - s.cols[0]).toBe(3);
      expect(s.rows[1] - s.rows[0]).toBe(3);
    }
    for (const { col, row } of blockCells(block)) {
      expect(stops.some((s) => col >= s.cols[0] && col <= s.cols[1] && row >= s.rows[0] && row <= s.rows[1]), `${col},${row}`).toBe(true);
    }
  });

  it('a block smaller than a stop has one stop, no bigger than the block', () => {
    expect(mapStops({ cols: [-1, 1], rows: [-1, 1] })).toEqual([{ id: 'c-1r-1', cols: [-1, 1], rows: [-1, 1] }]);
  });

  it('opens on the stop whose middle is nearest the child', () => {
    const stops = mapStops(six);
    expect(nearestStop(stops, middleOf(0, 0)).cols).toEqual([-2, 1]);
    expect(nearestStop(stops, middleOf(-2, 2)).cols).toEqual([-2, 1]);
    expect(nearestStop(stops, middleOf(1, 0)).cols).toEqual([0, 3]);
    expect(nearestStop(stops, middleOf(3, 1)).cols).toEqual([0, 3]);
  });

  it('from the village the coast is one stop to the right, and there is nothing further', () => {
    const stops = mapStops(six);
    const village = nearestStop(stops, middleOf(0, 0));
    const coast = nextStop(stops, village, 'right')!;
    expect(coast.cols).toEqual([0, 3]);
    expect(nextStop(stops, coast, 'left')).toBe(village);
    for (const [stop, side] of [[village, 'left'], [village, 'up'], [village, 'down'], [coast, 'right']] as const) expect(nextStop(stops, stop, side)).toBeNull();
  });

  it('on 9 x 9 tiles the middle stop has a neighbour on each side', () => {
    const stops = mapStops(nine);
    const middle = nearestStop(stops, middleOf(-1, 0));
    expect((['left', 'right', 'up', 'down'] as const).map((side) => nextStop(stops, middle, side)?.id)).toEqual(['c-4r-2', 'c1r-2', 'c-2r-4', 'c-2r1']);
  });

  it('today there are three stops: the lake and the village, the village and the coast, the coast\'s edge and the islands (ow-22)', () => {
    const stops = mapStops(OPEN_BLOCK);
    expect(stops.map((s) => s.cols)).toEqual([[-2, 1], [0, 3], [3, 6]]);
    // Neighbours share a column at least, so a child sees where the land goes on, and the islands are two taps from the village.
    for (const [i, s] of stops.slice(1).entries()) expect(stops[i]!.cols[1]).toBeGreaterThanOrEqual(s.cols[0]);
    const village = nearestStop(stops, middleOf(0, 0));
    expect(nextStop(stops, nextStop(stops, village, 'right')!, 'right')).toBe(stops[2]);
  });
});

describe('the sheets the picture map is drawn from (ow-16)', () => {
  const ROOT = 'public/assets/lantern/';
  const record = JSON.parse(readFileSync('tools/lantern/world/map_sheets.json', 'utf8')) as Record<string, { tiles: Record<string, string>; sheet: string }>;
  const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);

  it('one sheet for each 4 x 4 tiles, and only open tiles on it', () => {
    const sheets = mapSheets(six);
    expect(sheets.map((s) => [s.file, s.cols, s.rows])).toEqual([
      ['worlds/map/c-2r-1.webp', [-2, 1], [-1, 2]],
      ['worlds/map/c2r-1.webp', [2, 3], [-1, 2]],
    ]);
    // Every open tile is on exactly one sheet, on any block.
    for (const block of [four, six, nine]) {
      const cells = mapSheets(block).flatMap((s) => blockCells(s));
      expect(cells.map((c) => tileId(c.col, c.row)).sort()).toEqual(blockCells(block).map((c) => tileId(c.col, c.row)).sort());
    }
  });

  it('two whole sheets and the arrows take at most 25 MB decoded', () => {
    const MB = 1024 * 1024;
    expect((2 * 16 * MAP_SHEET_PX.width * MAP_SHEET_PX.height + MAP_ARROW_ART.frame.frameWidth * 3 * MAP_ARROW_ART.frame.frameHeight * 3) * 4).toBeLessThanOrEqual(25 * MB);
  });

  it('the folder holds the sheets of the open land and nothing else', () => {
    expect(readdirSync(`${ROOT}worlds/map`).map((f) => `worlds/map/${f}`).sort()).toEqual(mapSheets(OPEN_BLOCK).map((s) => s.file).sort());
  });

  it('no tile is newer than its sheet: run `npm run map-sheets` after a tile is painted', () => {
    for (const s of mapSheets(OPEN_BLOCK)) {
      const made = record[s.file];
      expect(made, s.file).toBeDefined();
      expect(existsSync(ROOT + s.file)).toBe(true);
      expect(hash(ROOT + s.file), `${s.file} is not the one the script wrote`).toBe(made!.sheet);
      const now = Object.fromEntries(blockCells(s).map(({ col, row }) => [tileId(col, row), hash(col === 0 && row === 0 ? `${ROOT}worlds/winter-isometric-map.jpg` : `${ROOT}worlds/tiles/${tileId(col, row)}.webp`)]));
      expect(made!.tiles, `${s.file} was made from other tiles`).toEqual(now);
    }
  });
});
