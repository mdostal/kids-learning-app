import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOME_CARD, HOME_HOUSES, HOME_MAP, HOME_MAP_WIDTH, HOME_PLAYS, HOME_SPOTS, placeCard, TRAIL_EDGES, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { blockTiles, findTile, HOME_TILE_ID, OPEN_BLOCK, PAINTED_BLOCK, PAINTED_BOUNDS, SHOWN_BLOCK, shownBlock, tileAt, tileId, tilePlan, tileRect, WORLD_BACKDROP, WORLD_BOUNDS, WORLD_TILES, worldBounds, worldScreenBounds, type WorldTile } from '../../src/core/lantern/worldMap';
import { GAME_WIDTH } from '../../src/core/layout';

const ROOT = 'public/assets/lantern';

function inSomeTile(p: Pt): boolean {
  const cell = tileAt(p);
  return findTile(cell.col, cell.row) !== undefined;
}

/** Build a synthetic grid of tiles centred on (0, 0) for multi-ring plan tests. */
function makeGrid(radius: number): WorldTile[] {
  const tiles: WorldTile[] = [];
  for (let row = -radius; row <= radius; row++) {
    for (let col = -radius; col <= radius; col++) {
      const id = col === 0 && row === 0 ? HOME_TILE_ID : `t_${col}_${row}`;
      tiles.push({ id, col, row, file: `worlds/tiles/${id}.webp`, texture: `lantern.world.tile.${id}` });
    }
  }
  return tiles;
}

describe('world tiles (src/core/lantern/worldMap.ts)', () => {
  it('tiles have unique ids, unique cells, and files on disk', () => {
    expect(WORLD_TILES.length).toBeGreaterThanOrEqual(2);
    const ids = WORLD_TILES.map((t) => t.id);
    const cells = WORLD_TILES.map((t) => `${t.col},${t.row}`);
    expect(new Set(ids).size).toBe(WORLD_TILES.length);
    expect(new Set(cells).size).toBe(WORLD_TILES.length);
    expect(findTile(0, 0)?.id).toBe(HOME_TILE_ID);
    expect(findTile(1, 0)?.id).toBe(tileId(1, 0));
    expect(tileId(-1, -2)).toBe('c-1r-2');
    // The shown block has no holes: the camera never shows a cell that only the backdrop fills.
    const [c0, c1] = SHOWN_BLOCK.cols;
    const [r0, r1] = SHOWN_BLOCK.rows;
    expect(WORLD_TILES).toHaveLength((c1 - c0 + 1) * (r1 - r0 + 1));
    for (let col = c0; col <= c1; col++) for (let row = r0; row <= r1; row++) expect(findTile(col, row), `${col},${row}`).toBeDefined();
    expect(findTile(99, 99)).toBeUndefined();

    // Every painted tile has its file, shown at launch or not.
    for (const tile of blockTiles(PAINTED_BLOCK)) {
      expect(existsSync(join(ROOT, tile.file)), tile.file).toBe(true);
    }
    expect(existsSync(join(ROOT, WORLD_BACKDROP.file)), WORLD_BACKDROP.file).toBe(true);
  });

  it('neighbouring tiles join with no gap or overlap, including negative cells', () => {
    const { width, height } = HOME_MAP.image;
    const home = tileRect({ col: 0, row: 0 });
    const east = tileRect({ col: 1, row: 0 });
    const west = tileRect({ col: -1, row: 0 });
    const north = tileRect({ col: 0, row: -1 });
    const south = tileRect({ col: 0, row: 1 });

    // Adjacent cells share an edge with no gap and no overlap.
    expect(home.x + home.width).toBe(east.x);
    expect(home.y).toBe(east.y);
    expect(west.x + west.width).toBe(home.x);
    expect(west.y).toBe(home.y);
    expect(north.y + north.height).toBe(home.y);
    expect(north.x).toBe(home.x);
    expect(home.y + home.height).toBe(south.y);
    expect(home.x).toBe(south.x);

    // Every pair of real tiles has zero overlap.
    for (let i = 0; i < WORLD_TILES.length; i++) {
      const a = tileRect(WORLD_TILES[i]!);
      for (let j = i + 1; j < WORLD_TILES.length; j++) {
        const b = tileRect(WORLD_TILES[j]!);
        const ox = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
        const oy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
        expect(ox * oy, `${WORLD_TILES[i]!.id} and ${WORLD_TILES[j]!.id} overlap`).toBe(0);
      }
    }

    // tileAt matches [col*W, (col+1)*W) x [row*H, (row+1)*H) including negative coords.
    expect(tileAt({ x: 0, y: 0 })).toEqual({ col: 0, row: 0 });
    expect(tileAt({ x: width - 0.01, y: height - 0.01 })).toEqual({ col: 0, row: 0 });
    expect(tileAt({ x: width, y: 0 })).toEqual({ col: 1, row: 0 });
    expect(tileAt({ x: -0.01, y: 0 })).toEqual({ col: -1, row: 0 });
    expect(tileAt({ x: -width, y: -height })).toEqual({ col: -1, row: -1 });
    expect(tileAt({ x: -width - 1, y: height })).toEqual({ col: -2, row: 1 });
  });

  it('every trail junction, sign, house, game sign, stand spot and critter lies inside some tile', () => {
    for (const [id, pt] of Object.entries(TRAIL_NODES)) {
      expect(inSomeTile(pt), `trail node ${id}`).toBe(true);
    }
    for (const spot of HOME_SPOTS) {
      expect(inSomeTile(spot.sign), `sign ${spot.id}`).toBe(true);
    }
    for (const house of HOME_HOUSES) {
      const hw = house.width / 2;
      const hh = house.height / 2;
      const corners: Pt[] = [
        { x: house.x - hw, y: house.y - hh },
        { x: house.x + hw, y: house.y - hh },
        { x: house.x - hw, y: house.y + hh },
        { x: house.x + hw, y: house.y + hh },
      ];
      for (const c of corners) expect(inSomeTile(c), `house ${house.id}`).toBe(true);
    }
    for (const play of HOME_PLAYS) {
      for (const c of play.critters) expect(inSomeTile(c), `critter ${play.placeId}`).toBe(true);
      for (const g of play.games) {
        expect(inSomeTile(g.at), `game ${play.placeId}/${g.activityId} sign`).toBe(true);
        expect(inSomeTile(g.stand), `game ${play.placeId}/${g.activityId} stand`).toBe(true);
      }
    }
  });

  it('every trail edge joins nodes in the same tile or in edge-sharing tiles', () => {
    for (const [a, b] of TRAIL_EDGES) {
      const ca = tileAt(TRAIL_NODES[a]);
      const cb = tileAt(TRAIL_NODES[b]);
      const manhattan = Math.abs(ca.col - cb.col) + Math.abs(ca.row - cb.row);
      expect(manhattan, `edge ${a} -> ${b}`).toBeLessThanOrEqual(1);
    }
  });

  it('WORLD_BOUNDS is the bounding box of all tiles, and worldScreenBounds scales it', () => {
    const { width, height } = HOME_MAP.image;
    const [c0, c1] = SHOWN_BLOCK.cols;
    const [r0, r1] = SHOWN_BLOCK.rows;
    expect(WORLD_BOUNDS).toEqual({ x: c0 * width, y: r0 * height, width: (c1 - c0 + 1) * width, height: (r1 - r0 + 1) * height });

    const screen = worldScreenBounds();
    expect(screen.x).toBeCloseTo(c0 * width * HOME_MAP.scale, 6);
    expect(screen.y).toBeCloseTo(r0 * height * HOME_MAP.scale, 6);
    expect(screen.width).toBeCloseTo((c1 - c0 + 1) * width * HOME_MAP.scale, 6);
    expect(screen.height).toBeCloseTo((r1 - r0 + 1) * height * HOME_MAP.scale, 6);

    // Works when tiles extend into negative columns and rows.
    const expanded = worldBounds([
      { col: -1, row: -1 },
      { col: 0, row: 0 },
      { col: 2, row: 0 },
    ]);
    expect(expanded).toEqual({ x: -width, y: -height, width: width * 4, height: height * 2 });
  });
});

describe('tilePlan', () => {
  const { width, height } = HOME_MAP.image;
  const centerOf = (col: number, row: number): Pt => ({ x: (col + 0.5) * width, y: (row + 0.5) * height });

  it('loads the 3x3 block nearest cell first and never lists a shown tile', () => {
    const grid = makeGrid(3);
    const p = centerOf(0, 0);

    // With nothing shown: own cell (0,0) first, then the 4 orthogonal neighbours, then the 4 diagonals.
    const all = tilePlan(p, new Set(), 1, 2, grid);
    expect(all.load).toHaveLength(9);
    expect(all.load[0]!.id).toBe(HOME_TILE_ID);
    const distSq = all.load.map((t) => t.col * t.col + t.row * t.row);
    expect(distSq).toEqual([0, 1, 1, 1, 1, 2, 2, 2, 2]);
    expect(all.drop).toEqual([]);

    // Tiles already shown are never returned in load.
    const shown = new Set([HOME_TILE_ID, 't_1_0', 't_-1_-1']);
    const rest = tilePlan(p, shown, 1, 2, grid);
    expect(rest.load).toHaveLength(6);
    for (const tile of rest.load) expect(shown.has(tile.id)).toBe(false);
  });

  it('drops only tiles whose middle is more than keep tiles from the guide, the village too (ow-22)', () => {
    const grid = makeGrid(3);
    // The guide stands in the middle of (3, 0). Middles of (1, 0) and (1, 2) are exactly 2 tiles away: kept.
    // Home, (0, 1), (-1, 0) and (2, 3) are 3 or more away: dropped.
    const shown = new Set([HOME_TILE_ID, 't_2_0', 't_1_0', 't_1_2', 't_0_1', 't_-1_0', 't_2_3']);
    const plan = tilePlan(centerOf(3, 0), shown, 1, 2, grid);

    expect(plan.drop.sort()).toEqual([HOME_TILE_ID, 't_-1_0', 't_0_1', 't_2_3']);
    expect(plan.drop).not.toContain('t_1_0');
    expect(plan.drop).not.toContain('t_1_2');
  });

  it('a child walking back and forth over a join keeps the tiles behind, and never holds more than sixteen', () => {
    const grid = makeGrid(4);
    const shown = new Set<string>();
    const step = (p: Pt): void => {
      const plan = tilePlan(p, shown, 1, 2, grid);
      for (const tile of plan.load) shown.add(tile.id);
      for (const id of plan.drop) shown.delete(id);
      expect(shown.size).toBeLessThanOrEqual(16);
    };
    const justWest = { x: width * 2 - 1, y: height * 0.5 };
    const justEast = { x: width * 2 + 1, y: height * 0.5 };
    step(justWest);
    const before = [...shown].sort();
    step(justEast);
    // Nothing loaded on the west side was let go by one step over the join.
    for (const id of before) expect(shown.has(id), id).toBe(true);
    step(justWest);
    for (const id of before) expect(shown.has(id), id).toBe(true);
    // Walking a long way lets the far tiles go.
    for (let x = width * 2; x > -width * 3; x -= width / 3) step({ x, y: height * 0.5 });
    expect(shown.has('t_3_0')).toBe(false);
  });

  it('plans loads on the real world: the eight tiles round the village first, then on as the guide walks', () => {
    const fromHome = tilePlan(TRAIL_NODES.plaza, new Set([HOME_TILE_ID]));
    expect(fromHome.load.map((t) => t.id).sort()).toEqual([-1, 0, 1].flatMap((row) => [-1, 0, 1].filter((col) => col !== 0 || row !== 0).map((col) => tileId(col, row))).sort());
    expect(fromHome.drop).toEqual([]);

    // At Shell Shore the column beyond it comes in (ow-18).
    const round = new Set([HOME_TILE_ID, ...fromHome.load.map((t) => t.id)]);
    const fromCoast = tilePlan(TRAIL_NODES.coast, round);
    expect(fromCoast.load.map((t) => t.id).sort()).toEqual([tileId(2, -1), tileId(2, 0), tileId(2, 1)].sort());
    expect(fromCoast.drop).toEqual([]);

    // The houses of the last island stand at the east edge of the open land: nothing past it loads. South of Shell Shore the closed land shows with every painted tile (?world=all).
    const open = new Set(blockTiles(OPEN_BLOCK).map((t) => t.id));
    expect(tilePlan(TRAIL_NODES.islandHouses, open).load).toEqual([]);
    const north = tilePlan(TRAIL_NODES.hamlet, open, 1, 2, blockTiles(PAINTED_BLOCK)).load.map((t) => t.id).sort();
    const { col } = tileAt(TRAIL_NODES.hamlet);
    expect(north).toEqual([tileId(col - 1, -2), tileId(col, -2), tileId(col + 1, -2)].sort());
  });
});

describe('placeCard with non-zero minimum scroll', () => {
  const GUIDE_HALF = 130;

  it('keeps the guide clear and the card on screen when the world extends west of x = 0', () => {
    const minScroll = -HOME_MAP_WIDTH;
    const maxScroll = HOME_MAP_WIDTH - GAME_WIDTH;

    for (let x = minScroll + 60; x <= maxScroll + GAME_WIDTH - 60; x += 40) {
      const scroll = Math.min(maxScroll, Math.max(minScroll, x - GAME_WIDTH / 2));
      const placed = placeCard(x, scroll, GAME_WIDTH, minScroll, maxScroll);
      expect(placed.clear, `guide at ${x}`).toBeGreaterThanOrEqual(GUIDE_HALF);
      expect(placed.guideX).toBeGreaterThanOrEqual(60);
      expect(placed.guideX).toBeLessThanOrEqual(GAME_WIDTH - 60);
      expect(placed.cardX - HOME_CARD.width / 2 - HOME_CARD.frame).toBeGreaterThan(0);
      expect(placed.cardX + HOME_CARD.width / 2 + HOME_CARD.frame).toBeLessThan(GAME_WIDTH);
    }

    // Far west end forces the card to the right; far east end forces it to the left.
    expect(placeCard(minScroll + 200, minScroll, GAME_WIDTH, minScroll, maxScroll).side).toBe('right');
    expect(placeCard(maxScroll + GAME_WIDTH - 200, maxScroll, GAME_WIDTH, minScroll, maxScroll).side).toBe('left');
  });

  it('works with a positive minimum scroll too', () => {
    const minScroll = 1000;
    const maxScroll = 3000;
    expect(placeCard(1200, minScroll, GAME_WIDTH, minScroll, maxScroll).side).toBe('right');
    expect(placeCard(maxScroll + GAME_WIDTH - 200, maxScroll, GAME_WIDTH, minScroll, maxScroll).side).toBe('left');
  });
});

describe('launch block', () => {
  it('a normal launch shows the village and the open tiles round it; ?world=all shows every painted tile', () => {
    expect(OPEN_BLOCK).toEqual({ cols: [-2, 6], rows: [-1, 2] });
    expect(shownBlock('')).toBe(OPEN_BLOCK);
    expect(shownBlock('?look=lantern')).toBe(OPEN_BLOCK);
    expect(shownBlock('?look=lantern&world=all')).toBe(PAINTED_BLOCK);
    expect(shownBlock('?world=everything')).toBe(OPEN_BLOCK);
    // Outside a browser (these tests) the launch block is shown.
    expect(SHOWN_BLOCK).toBe(OPEN_BLOCK);
    expect(WORLD_TILES.map((t) => t.id).sort()).toEqual(['c-1r-1', 'c-1r0', 'c-1r1', 'c0r-1', 'c0r1', 'c1r-1', 'c1r0', 'c1r1', 'c-1r2', 'c0r2', 'c1r2', 'c-2r-1', 'c-2r0', 'c-2r1', 'c-2r2', 'c2r-1', 'c2r0', 'c2r1', 'c2r2', 'c3r-1', 'c3r0', 'c3r1', 'c3r2', 'c4r-1', 'c4r0', 'c4r1', 'c4r2', 'c5r-1', 'c5r0', 'c5r1', 'c5r2', 'c6r-1', 'c6r0', 'c6r1', 'c6r2', 'home'].sort());
  });

  it('the backdrop still covers the whole painted block while only the launch block is shown', () => {
    const { width, height } = HOME_MAP.image;
    const [c0, c1] = PAINTED_BLOCK.cols;
    const [r0, r1] = PAINTED_BLOCK.rows;
    expect(PAINTED_BOUNDS).toEqual({ x: c0 * width, y: r0 * height, width: (c1 - c0 + 1) * width, height: (r1 - r0 + 1) * height });
    expect(PAINTED_BOUNDS.width).toBeGreaterThan(WORLD_BOUNDS.width);
  });
});

describe('large tiles (twice the size, for screens that would stretch the small ones)', () => {
  it('every launch tile has a large file on disk at twice the size, and tiles outside the block have none', async () => {
    const { largeTile } = await import('../../src/core/lantern/worldMap');
    const { existsSync, readFileSync } = await import('node:fs');
    for (const t of blockTiles(OPEN_BLOCK)) {
      const large = largeTile(t);
      expect(large, t.id).not.toBeNull();
      const file = `public/assets/lantern/${large!.file}`;
      expect(existsSync(file), file).toBe(true);
      // WebP (VP8 lossy): the size is in the frame header, 14 bits each, at bytes 26 to 29
      const b = readFileSync(file);
      expect(b.readUInt16LE(26) & 0x3fff, file).toBe(2752);
      expect(b.readUInt16LE(28) & 0x3fff, file).toBe(1536);
    }
    expect(largeTile({ col: 7, row: 0 })).toBeNull();
    expect(largeTile({ col: 0, row: 0 })?.file).toBe('worlds/tiles2x/c0r0.webp');
  });

  it('are used when the small tile would be stretched, unless the device is short of memory or cannot take the picture', async () => {
    const { wantLargeTiles } = await import('../../src/core/lantern/worldMap');
    expect(wantLargeTiles({ pxPerPaintingPx: 2.48 })).toBe(true); // a tablet at pixel ratio 2
    expect(wantLargeTiles({ pxPerPaintingPx: 1.24 })).toBe(true); // a desktop window at pixel ratio 1
    expect(wantLargeTiles({ pxPerPaintingPx: 1.0 })).toBe(false);
    expect(wantLargeTiles({ pxPerPaintingPx: 2.48, deviceMemory: 2 })).toBe(false);
    expect(wantLargeTiles({ pxPerPaintingPx: 2.48, deviceMemory: 8 })).toBe(true);
    expect(wantLargeTiles({ pxPerPaintingPx: 2.48, maxTexture: 2048 })).toBe(false);
    expect(wantLargeTiles({ pxPerPaintingPx: 2.48, maxTexture: 4096 })).toBe(true);
    expect(wantLargeTiles({ pxPerPaintingPx: 2.48, search: '?tiles=small' })).toBe(false);
    expect(wantLargeTiles({ pxPerPaintingPx: 1.0, search: '?tiles=large' })).toBe(true);
  });

  it('tilesTouching: the game view (952 x 661 painting px) touches one tile inside it, two on an edge, four at a corner, never more', async () => {
    const { tilesTouching } = await import('../../src/core/lantern/worldMap');
    const tiles = blockTiles(OPEN_BLOCK);
    const ids = (x: number, y: number, margin = 0): string[] => tilesTouching({ x, y, width: 952, height: 661 }, margin, tiles).map((t) => t.id).sort();
    expect(ids(200, 50)).toEqual(['home']);
    expect(ids(200, 50, 55)).toEqual(['c0r-1', 'home'].sort());
    expect(ids(1000, 50)).toEqual(['c1r0', 'home'].sort());
    expect(ids(1000, 400)).toEqual(['c0r1', 'c1r0', 'c1r1', 'home'].sort());
    expect(ids(-5000, -5000, 160)).toEqual([]);
    // wherever the view sits in the block it never needs more than four large pictures
    for (let x = -1376; x <= 1376 * 2 - 952; x += 97) for (let y = -768; y <= 768 * 2 - 661; y += 53) expect(ids(x, y).length, `${x},${y}`).toBeLessThanOrEqual(4);
  });
});
