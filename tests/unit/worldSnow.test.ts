import { describe, expect, it } from 'vitest';
import { HOME_DOORS, HOME_MAP, HOME_PLAYS, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { PAINTED_BLOCK, PAINTED_BOUNDS } from '../../src/core/lantern/worldMap';
import { SNOW_GRID, snowAt, snowfallAt } from '../../src/core/lantern/worldSnow';

describe('where it snows on the painted world', () => {
  it('the snow map covers the painted tiles exactly, one digit a cell', () => {
    const cols = PAINTED_BLOCK.cols[1] - PAINTED_BLOCK.cols[0] + 1;
    const rows = PAINTED_BLOCK.rows[1] - PAINTED_BLOCK.rows[0] + 1;
    expect(SNOW_GRID.col0).toBe(PAINTED_BLOCK.cols[0]);
    expect(SNOW_GRID.row0).toBe(PAINTED_BLOCK.rows[0]);
    expect(SNOW_GRID.rows).toHaveLength(rows * SNOW_GRID.cellsY);
    for (const row of SNOW_GRID.rows) expect(row).toMatch(new RegExp(`^[0-9]{${cols * SNOW_GRID.cellsX}}$`));
  });

  it('it snows all over the winter village', () => {
    for (const id of ['plaza', 'christmas', 'hanukkah', 'kwanzaa', 'sledHill', 'writing', 'calm'] as const) {
      expect(snowfallAt(TRAIL_NODES[id]), id).toBeGreaterThanOrEqual(0.9);
    }
    const { width, height } = HOME_MAP.image;
    for (let x = 100; x < width; x += 200) for (let y = 100; y < height; y += 150) expect(snowfallAt({ x, y }), `${x},${y}`).toBeGreaterThan(0.5);
  });

  /** Points spread over one tile, kept `inset` of the tile away from its edges (the snow fades across a join). */
  const over = (col: number, row: number, inset = 0.15, box = { left: 0, right: 1 }): { x: number; y: number }[] => {
    const { width, height } = HOME_MAP.image;
    const pts: { x: number; y: number }[] = [];
    for (let fx = box.left + inset; fx <= box.right - inset + 1e-9; fx += 0.1) for (let fy = inset; fy <= 1 - inset + 1e-9; fy += 0.1) pts.push({ x: (col + fx) * width, y: (row + fy) * height });
    return pts;
  };

  it('it snows over the other snowy tiles too: the book village, the hills, the frozen pond and the fir forest', () => {
    for (const [col, row] of [[-1, 0], [-1, -1], [-2, -1], [-2, -2], [-1, -2]] as const) {
      for (const p of over(col, row, 0.05)) expect(snowfallAt(p), `c${col}r${row} at ${Math.round(p.x)},${Math.round(p.y)}`).toBe(1);
    }
    // The west half of the forest tile is firs in snow (the east half is red rock).
    for (const p of over(0, -2, 0.1, { left: 0, right: 0.5 })) expect(snowfallAt(p), `forest at ${Math.round(p.x)},${Math.round(p.y)}`).toBe(1);
  });

  it('no snow falls anywhere over the desert, the sea, the far beach, the fields or the vineyard', () => {
    for (const [col, row] of [[2, -2], [3, -2], [2, -1], [3, -1], [2, 0], [3, 0], [2, 1], [3, 1], [2, 2], [3, 2], [-2, 3], [0, 3], [1, 3], [3, 3]] as const) {
      for (const p of over(col, row)) expect(snowfallAt(p), `c${col}r${row} at ${Math.round(p.x)},${Math.round(p.y)}`).toBe(0);
    }
  });

  it('no snow falls on the sand, the meadow farm or the market, and it thins out on the way there', () => {
    const shore = HOME_PLAYS.find((p) => p.placeId === 'shore')!;
    for (const g of shore.games) expect(snowfallAt(g.at), g.activityId).toBe(0);
    expect(snowfallAt(TRAIL_NODES.sands)).toBe(0);
    expect(snowfallAt(TRAIL_NODES.farm)).toBe(0);
    expect(snowfallAt(TRAIL_NODES.market)).toBeLessThan(0.2);
    // Along the walk east the snowfall never jumps: a step of a few pixels changes it only a little.
    let last = snowfallAt(TRAIL_NODES.shore);
    for (let x = TRAIL_NODES.shore.x; x <= TRAIL_NODES.sands.x; x += 8) {
      const now = snowfallAt({ x, y: TRAIL_NODES.shore.y + ((TRAIL_NODES.sands.y - TRAIL_NODES.shore.y) * (x - TRAIL_NODES.shore.x)) / (TRAIL_NODES.sands.x - TRAIL_NODES.shore.x) });
      expect(Math.abs(now - last), `at x=${x}`).toBeLessThan(0.2);
      last = now;
    }
  });

  it('no snow falls over the green painting orchard, and it still snows on the frozen lake north of it (ow-10)', () => {
    for (const d of HOME_DOORS) for (const p of [d.at, d.stand, d.thing]) expect(snowfallAt(p), d.activityId).toBe(0);
    for (const id of ['painting', 'orchardTable'] as const) expect(snowfallAt(TRAIL_NODES[id]), id).toBe(0);
    expect(snowfallAt(TRAIL_NODES.lakeShore)).toBe(1);
  });

  it('ring 1: it snows over the snowy hills with the huts and rope bridges west of the old core', () => {
    for (const [col, row] of [[-5, -2], [-4, -2], [-3, -2], [-5, -1], [-4, -1], [-3, -1]] as const) {
      for (const p of over(col, row, 0.15)) expect(snowfallAt(p), `c${col}r${row} at ${Math.round(p.x)},${Math.round(p.y)}`).toBe(1);
    }
  });

  it('ring 1: no snow over the far desert, the islands, the warm coast, the gardens, the river valleys or the farmland', () => {
    const none: [number, number][] = [];
    for (let col = 3; col <= 6; col++) for (let row = -4; row <= 6; row++) none.push([col, row]);
    for (let col = -5; col <= 6; col++) for (let row = 2; row <= 6; row++) if (!(col >= -1 && col <= 0 && row === 2)) none.push([col, row]);
    for (const [col, row] of none) {
      for (const p of over(col, row)) expect(snowfallAt(p), `c${col}r${row} at ${Math.round(p.x)},${Math.round(p.y)}`).toBe(0);
    }
  });

  it('every value is between none and snowy, and past the edge of the world the edge value carries on', () => {
    for (let x = PAINTED_BOUNDS.x - 500; x < PAINTED_BOUNDS.x + PAINTED_BOUNDS.width + 500; x += 333) {
      for (let y = PAINTED_BOUNDS.y - 500; y < PAINTED_BOUNDS.y + PAINTED_BOUNDS.height + 500; y += 277) {
        const v = snowAt({ x, y });
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        expect(Number.isFinite(snowfallAt({ x, y }))).toBe(true);
      }
    }
    expect(snowAt({ x: PAINTED_BOUNDS.x - 5000, y: PAINTED_BOUNDS.y - 5000 })).toBeCloseTo(snowAt({ x: PAINTED_BOUNDS.x + 1, y: PAINTED_BOUNDS.y + 1 }), 6);
  });
});
