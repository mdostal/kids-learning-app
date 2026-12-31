"""Check C3: no smeared streaks hanging off a tile join.

Playtest 2026-12-05: "the trees all the way across, what the fuck is that weird lining". Where a tree crosses
a join, the edge of the old tile was dragged into the new one in thin vertical streaks: window.py smears the
empty cells from the edge, and the seams.py heal adds the edge difference fading over 64 rows. A streak is a
column that keeps its colour down many rows while changing sharply side to side.

For each join, and each side of it, every column is followed away from the join: a row is a streak row when it
differs from the row before by at most MAX_DOWN and from the pixels 2 to the left and 2 to the right by at least
MIN_ACROSS. A column streaks when a run of streak rows starts within START rows of the join and lasts MIN_RUN
to MAX_RUN rows (a smear dies out; a trunk, post or wall edge runs on, so it is left alone). The same column on
the other side of the join must not streak (MIN_RUN // 2), otherwise the shape crosses the join and is real.
A join fails where COLUMNS or more such columns fall in one WINDOW-wide stretch; the strip reported reaches on
along the join over softer streak columns less than GAP px apart, so a repaint covers the whole smear.

Tuned on the shipped tiles (2026-12-07): it flags the five joins that are visibly smeared (home/c0r1 at
x 960, c0r-1/home, home/c1r0, c-4r1/c-4r2, c0r-3/c0r-2) and no other join. On cuts through the middle of
tiles, where there is no join, it still flags 8 of 576 (bamboo and birch trunks), so a fail is a strip to look
at, not proof. MIN_RUN 12 or MAX_RUN 30 lose c0r1, so the limits sit close to the founder's case.

usage: c3.py <public/assets/lantern/worlds> [--block] [--json out.json]
Prints the failing strips and exits 1 when there are any. --block checks the open block (4 x 4) only.
"""
import glob, json, os, sys
import numpy as np
from PIL import Image

MAX_DOWN = 10
MIN_ACROSS = 32
MIN_RUN, MAX_RUN = 10, 40
START = 12
DEPTH = 96
WINDOW = 32
COLUMNS = 3
GAP = 40
OPEN_COLS, OPEN_ROWS = range(-2, 2), range(-1, 3)  # OPEN_BLOCK in src/core/lantern/tileBlocks.ts
# Strips a person looked at and found to be real painted shapes, not smears: (tile, edge) and what it is.
# A flagged strip on one of these edges is printed as "seen" and does not fail the check.
SEEN = {
    ((-4, -2), 'bottom'): 'the planks of the rope bridge (looked at 2026-12-11)',
    ((-2, 5), 'bottom'): 'the grain of a hut wall board (looked at 2026-12-11)',
}


def rgb(path) -> np.ndarray:
    return np.asarray(Image.open(path).convert('RGB'), np.float64)


def load(worlds: str) -> dict:
    """{(col, row): rgb} for the shipped tiles, with the home picture at (0, 0)."""
    tiles = {}
    for p in glob.glob(os.path.join(worlds, 'tiles', 'c*r*.webp')):
        c, r = os.path.basename(p)[1:-5].split('r')
        tiles[(int(c), int(r))] = rgb(p)
    tiles[(0, 0)] = rgb(os.path.join(worlds, 'winter-isometric-map.jpg'))
    return tiles


def load_working(folder: str) -> dict:
    """{(col, row): rgb} from a working tiles folder (<col>_<row>.png, 0_0 is the home painting)."""
    tiles = {}
    for p in glob.glob(os.path.join(folder, '*_*.png')):
        c, r = os.path.basename(p)[:-4].split('_')
        tiles[(int(c), int(r))] = rgb(p)
    return tiles


def runs(band: np.ndarray, min_across: float = None) -> np.ndarray:
    """band[k, x] is the pixel k rows away from the join. Per column: the longest streak run starting within START rows."""
    b = band[:DEPTH]
    down = np.abs(np.diff(b, axis=0)).max(2)
    across = np.zeros(b.shape[:2])
    across[:, 2:-2] = np.minimum(np.abs(b[:, 2:-2] - b[:, :-4]).max(2), np.abs(b[:, 2:-2] - b[:, 4:]).max(2))
    streak = (down <= MAX_DOWN) & (across[1:] >= (min_across or MIN_ACROSS))
    best = np.zeros(b.shape[1], int)
    count = np.zeros(b.shape[1], int)
    for k in range(streak.shape[0]):
        count = np.where(streak[k], count + 1, 0)
        best = np.where((count > best) & (k - count + 1 < START), count, best)
    return best


def _side(own: np.ndarray, other: np.ndarray, soft: np.ndarray) -> list:
    """[(start, end)] along the join of each smeared strip on this side."""
    near = np.maximum.reduce([np.roll(other, k) for k in (-2, -1, 0, 1, 2)])
    cols = (own >= MIN_RUN) & (own <= MAX_RUN) & (near < MIN_RUN // 2)
    n = len(cols) // WINDOW * WINDOW
    wins = [int(w) * WINDOW for w in np.nonzero(cols[:n].reshape(-1, WINDOW).sum(1) >= COLUMNS)[0]]
    # a strip reaches on along the join over every softer streak column (half the step across, half the run) less
    # than GAP px apart
    loose = np.nonzero((soft >= MIN_RUN // 2) & (soft <= MAX_RUN) & (near < MIN_RUN // 2))[0]
    strips = []
    for w in wins:
        lo, hi = w, w + WINDOW
        while (m := loose[(loose >= lo - GAP) & (loose < lo)]).size:
            lo = int(m.min())
        while (m := loose[(loose >= hi) & (loose < hi + GAP)]).size:
            hi = int(m.max()) + 1
        if strips and lo <= strips[-1][1]:
            strips[-1] = (strips[-1][0], max(hi, strips[-1][1]))
        else:
            strips.append((lo, hi))
    return strips


def check_join(first: np.ndarray, second: np.ndarray, axis: str) -> list:
    """Smeared strips on the join between two neighbouring tiles; axis 'S' puts second below first, 'E' to its right.

    Returns [{'side': 'first'|'second', 'at': start along the join in px, 'width': length along the join}]."""
    if axis == 'E':
        first, second = first.transpose(1, 0, 2), second.transpose(1, 0, 2)
    a, b = runs(first[::-1]), runs(second)
    sa, sb = runs(first[::-1], MIN_ACROSS / 2), runs(second, MIN_ACROSS / 2)
    return [{'side': side, 'at': lo, 'width': hi - lo} for side, args in (('first', (a, b, sa)), ('second', (b, a, sb)))
            for lo, hi in _side(*args)]


def check(tiles: dict, cols=None, rows=None) -> list:
    """Every smeared strip on the joins between the given tiles (all of them by default)."""
    keep = lambda c, r: (cols is None or c in cols) and (rows is None or r in rows)
    bad = []
    for (c, r), img in sorted(tiles.items()):
        if not keep(c, r):
            continue
        for axis, nb in (('E', (c + 1, r)), ('S', (c, r + 1))):
            if nb in tiles and keep(*nb):
                for s in check_join(img, tiles[nb], axis):
                    tile = (c, r) if s['side'] == 'first' else nb
                    # the strip is in `tile`, along its edge facing the join
                    edge = {('E', 'first'): 'right', ('E', 'second'): 'left', ('S', 'first'): 'bottom', ('S', 'second'): 'top'}[axis, s['side']]
                    bad.append({'tile': list(tile), 'edge': edge, 'at': s['at'], 'width': s['width'], 'join': [[c, r], list(nb)]})
    return bad


def name(tile) -> str:
    c, r = tile
    return 'home' if (c, r) == (0, 0) else f'c{c}r{r}'


def main(argv):
    worlds = argv[1]
    block = '--block' in argv
    tiles = load(worlds)
    bad = check(tiles, OPEN_COLS, OPEN_ROWS) if block else check(tiles)
    found = bad
    bad = []
    for s in found:
        seen = SEEN.get((tuple(s['tile']), s['edge']))
        where = f"{name(s['tile'])} {s['edge']} edge, {s['at']}..{s['at'] + s['width']} px along it"
        if seen:
            print(f'seen {where}: {seen}')
        else:
            bad.append(s)
            print(f'FAIL {where}')
    if '--json' in argv:
        with open(argv[argv.index('--json') + 1], 'w') as f:
            json.dump(bad, f, indent=1)
    print(f'{len(bad)} smeared strips' if bad else 'C3 ok: no smeared tile joins')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
