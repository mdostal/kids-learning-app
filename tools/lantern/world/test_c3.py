"""Check C3 on the 3 x 3 launch block, plus the detector on made-up joins.

run from the repo root: python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'
(needs numpy and Pillow, like the rest of tools/lantern/world)
"""
import os, unittest
import numpy as np
import c3

WORLDS = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'public', 'assets', 'lantern', 'worlds')


def scene(seed=0, h=200, w=256):
    """Soft painted-looking ground: smooth noise, no thin vertical lines."""
    rng = np.random.default_rng(seed)
    small = rng.uniform(60, 200, (h // 16 + 2, w // 16 + 2, 3))
    ys, xs = np.linspace(0, small.shape[0] - 1.001, h), np.linspace(0, small.shape[1] - 1.001, w)
    y0, x0 = ys.astype(int), xs.astype(int)
    fy, fx = (ys - y0)[:, None, None], (xs - x0)[None, :, None]
    s = small
    return (s[y0][:, x0] * (1 - fy) * (1 - fx) + s[y0 + 1][:, x0] * fy * (1 - fx)
            + s[y0][:, x0 + 1] * (1 - fy) * fx + s[y0 + 1][:, x0 + 1] * fy * fx)


class Detector(unittest.TestCase):
    def test_clean_join_passes(self):
        self.assertEqual(c3.check_join(scene(1), scene(2), 'S'), [])

    def test_smear_below_join_fails(self):
        top, bottom = scene(1), scene(2)
        # what the heal leaves: streaks hanging 20 rows down off the join
        stripes = np.where(np.arange(40) // 2 % 2 == 0, 230.0, 70.0)[:, None]  # 2-pixel stripes
        bottom[:20, 100:140] = stripes
        found = c3.check_join(top, bottom, 'S')
        self.assertTrue(found)
        self.assertTrue(all(s['side'] == 'second' and 64 <= s['at'] <= 128 for s in found), found)

    def test_smear_on_east_join_fails(self):
        left, right = scene(3), scene(4)
        stripes = np.where(np.arange(40) // 2 % 2 == 0, 230.0, 70.0)[:, None]  # 2-pixel stripes
        left[100:140, -20:] = stripes[:, :, None]  # rows striped, constant along x: streaks running left off the join
        self.assertTrue([s for s in c3.check_join(left, right, 'E') if s['side'] == 'first'])

    def test_shape_crossing_the_join_passes(self):
        top, bottom = scene(1), scene(2)
        stripes = np.where(np.arange(40) // 2 % 2 == 0, 230.0, 70.0)[:, None]  # 2-pixel stripes
        top[-20:, 100:140] = stripes
        bottom[:20, 100:140] = stripes  # a fence running across both tiles is drawn, not smeared
        self.assertEqual(c3.check_join(top, bottom, 'S'), [])

    def test_long_trunk_passes(self):
        top, bottom = scene(1), scene(2)
        bottom[:, 100:140] = np.where((np.arange(40) // 2 % 2 == 0)[:, None], 230.0, 70.0)  # runs the whole tile
        self.assertEqual(c3.check_join(top, bottom, 'S'), [])


class LaunchBlock(unittest.TestCase):
    def test_no_smeared_joins(self):
        tiles = c3.load(WORLDS)
        bad = c3.check(tiles, c3.LAUNCH_BLOCK, c3.LAUNCH_BLOCK)
        self.assertEqual([f"{c3.name(s['tile'])} {s['edge']} {s['at']}" for s in bad], [],
                         'smeared joins: repaint the strips (tools/lantern/world/repaint_strip.py)')


if __name__ == '__main__':
    unittest.main()
