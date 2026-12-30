"""Measure every join between the shipped tiles: one number a join, about 1 when it cannot be seen.

usage: join_meter.py <public/assets/lantern/worlds>
Prints a line for each join, the left or upper tile first: "-2,1|-1,1 12.8". It measures and does not judge: always exit 0.

The number is that of seams.py: the mean colour step across the join line over the ordinary step between neighbouring lines
beside it. seams.py takes six steps beside the join; here all 14 that lie 2 to 8 lines from it count, so one odd line
weighs less. The two are close but not the same: do not compare a number from one with a number from the other.
"""
import sys
import numpy as np
import c3

NEAR = [k for k in range(-8, 9) if abs(k) >= 2]


def ratio(first: np.ndarray, second: np.ndarray, axis: str) -> float:
    """How far the join stands out; axis 'S' puts second below first, 'E' to its right, as in c3.check_join."""
    if axis == 'E':
        first, second = first.transpose(1, 0, 2), second.transpose(1, 0, 2)
    lines = np.concatenate([first[-9:], second[:9]]).astype(float)
    steps = np.abs(np.diff(lines, axis=0)).mean((1, 2))  # steps[8] is the one over the join
    return float(steps[8] / max(steps[[8 + k for k in NEAR]].mean(), 0.01))


def measure(tiles: dict, cols=None, rows=None) -> dict:
    """{((c, r), (c2, r2)): ratio} for every join between the given tiles (all of them by default)."""
    keep = lambda c, r: (cols is None or c in cols) and (rows is None or r in rows)
    return {((c, r), nb): ratio(img, tiles[nb], axis) for (c, r), img in sorted(tiles.items()) if keep(c, r)
            for axis, nb in (('E', (c + 1, r)), ('S', (c, r + 1))) if nb in tiles and keep(*nb)}


def main(argv):
    if len(argv) != 2:
        sys.exit(__doc__)
    for ((c, r), (c2, r2)), v in measure(c3.load(argv[1])).items():
        print(f'{c},{r}|{c2},{r2} {v:.1f}')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
