#!/usr/bin/env python3
"""Work out where the painted world is snowy, so snow only falls over snow.

    python3 tools/lantern/world/snow.py public/assets/lantern/worlds src/core/lantern/worldSnow.json

Every tile is listed below by eye as snow all over, no snow at all, or mixed.
Only a mixed tile is read from its picture: it is cut into 16 x 8 cells and
each cell holds how much of its ground is snow rather than sand, grass or
water. Colours alone are not reliable (pale rocks and surf look like snow,
lantern light looks like sand), which is why whole tiles are listed and why
small specks are dropped. The result is softened so the edge of the snow is
gradual. One digit a cell, 0 (none) to 9 (snowy ground), one string a row of
cells, north to south.

When tiles are added or repainted: look at each new tile, add it to SNOW or
MIXED (anything not listed has no snow), and run this again.
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image

CELLS_X, CELLS_Y = 16, 8
PX = 12  # pixels a cell is judged on, each way
HOME = 'winter-isometric-map.jpg'
# Looked at by eye, 2026-12-04 (the first 36 tiles) and 2026-12-05 (ring 1). (col, row); home is (0, 0).
# A tile in neither set has no snow. The winter village is snow all over although its warm lantern light reads as sand.
SNOW = {(-2, -2), (-1, -2), (-2, -1), (-1, -1), (-1, 0), (0, 0),
        # ring 1: the snowy hills with the huts and rope bridges, west of the old core
        (-5, -2), (-4, -2), (-3, -2), (-5, -1), (-4, -1), (-3, -1)}
# Parts of a mixed tile that are snow whatever the colours say, as (left, top, right, bottom) shares of the tile.
# A fir forest in snow reads as meadow (green trees) and water (blue shade).
SNOW_PARTS = {(0, -2): [(0.0, 0.0, 0.5, 1.0)]}
MIXED = {(0, -2), (0, -1), (1, -1), (-2, 0), (1, 0), (-1, 1), (0, 1), (1, 1), (-1, 2), (0, 2),
         # ring 1: where the snowy hills meet the pine woods and the lakes, and the snowy peaks by the fjord
         (-5, -3), (-4, -3), (-3, -3), (-2, -3), (-1, -3), (0, -3), (1, -3), (0, -5), (1, -5), (2, -5), (1, -4), (2, -4)}


def ground(h: int, s: int, v: int) -> str:
    """What kind of ground a pixel is (hue, colour and brightness, each 0 to 255), or '' for anything else."""
    if v >= 190 and s <= 60:
        return 'snow'  # bright and nearly colourless, blue shade included
    if 10 <= h <= 27 and s >= 50 and v >= 170:
        return 'sand'
    if 28 <= h <= 112 and s >= 85 and v >= 95:
        return 'grass'  # sunlit fir trees read as grass too, which is why a snowy forest is listed in SNOW_PARTS
    if 113 <= h <= 165 and s >= 70 and v >= 160:
        return 'water'
    return ''  # houses, trees, rocks, deep shade: they say nothing about the ground


def snow_cells(path: Path) -> list[list[float | None]]:
    """For each cell of one tile, the share of its ground that is snow (None when hardly any ground shows)."""
    # Shrink first, then read the colours: averaging hues would turn reds (which sit at both ends of the scale) into blue.
    small = Image.open(path).convert('RGB').resize((CELLS_X * PX, CELLS_Y * PX), Image.BOX).convert('HSV')
    px = small.load()
    out = []
    for cy in range(CELLS_Y):
        row = []
        for cx in range(CELLS_X):
            kinds = [ground(*px[x, y]) for y in range(cy * PX, cy * PX + PX) for x in range(cx * PX, cx * PX + PX)]
            seen = [k for k in kinds if k]
            row.append(seen.count('snow') / len(seen) if len(seen) >= len(kinds) * 0.15 else None)
        out.append(row)
    return out


def main() -> None:
    worlds, out = Path(sys.argv[1]), Path(sys.argv[2])
    tiles = {(0, 0): worlds / HOME}
    for f in sorted((worlds / 'tiles').glob('c*r*.webp')):
        m = re.fullmatch(r'c(-?\d+)r(-?\d+)', f.stem)
        if m:
            tiles[(int(m.group(1)), int(m.group(2)))] = f
    cols = list(range(min(c for c, _ in tiles), max(c for c, _ in tiles) + 1))
    rows = list(range(min(r for _, r in tiles), max(r for _, r in tiles) + 1))
    stray = (SNOW | MIXED | set(SNOW_PARTS)) - set(tiles)
    if stray:
        sys.exit(f'listed but not painted: {sorted(stray)}')
    width, height = len(cols) * CELLS_X, len(rows) * CELLS_Y
    grid: list[list[float | None]] = [[None] * width for _ in range(height)]
    for (c, r), f in tiles.items():
        if (c, r) in MIXED:
            cells = snow_cells(f)
            for left, top, right, bottom in SNOW_PARTS.get((c, r), []):
                for cy in range(CELLS_Y):
                    for cx in range(CELLS_X):
                        if left <= (cx + 0.5) / CELLS_X < right and top <= (cy + 0.5) / CELLS_Y < bottom:
                            cells[cy][cx] = 1.0
        else:
            cells = [[1.0 if (c, r) in SNOW else 0.0] * CELLS_X for _ in range(CELLS_Y)]
        for cy in range(CELLS_Y):
            for cx in range(CELLS_X):
                grid[(r - rows[0]) * CELLS_Y + cy][(c - cols[0]) * CELLS_X + cx] = cells[cy][cx]

    def around(src: list[list[float | None]], x: int, y: int, reach: int) -> list[float]:
        near = [src[j][i] for j in range(max(0, y - reach), min(height, y + reach + 1)) for i in range(max(0, x - reach), min(width, x + reach + 1))]
        return [v for v in near if v is not None]

    # Drop specks: a cell takes the middle value of the 5 x 5 cells round it, so a pale rock or a line of surf
    # goes and a snowfield stays. Cells with no ground to judge are left out.
    solid: list[list[float | None]] = [[None] * width for _ in range(height)]
    for y in range(height):
        for x in range(width):
            known = sorted(around(grid, x, y, 2))
            solid[y][x] = known[len(known) // 2] if known else 0.0

    # Soften: each cell becomes the mean of itself and its neighbours.
    soft = [[0.0] * width for _ in range(height)]
    for y in range(height):
        for x in range(width):
            known = around(solid, x, y, 1)
            soft[y][x] = sum(known) / len(known)

    data = {
        'col0': cols[0],
        'row0': rows[0],
        'cellsX': CELLS_X,
        'cellsY': CELLS_Y,
        'rows': [''.join(str(min(9, round(v * 9))) for v in row) for row in soft],
    }
    out.write_text(json.dumps(data, indent=2) + '\n')
    for row in data['rows']:
        print(row)


if __name__ == '__main__':
    main()
