"""The join meter (ow-08, AC5).

run from the repo root: python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'

CONTRACT for the developer: a new file, tools/lantern/world/join_meter.py.

  ratio(first, second, axis) -> float
      Two neighbouring tiles as arrays (rows, columns, 3); axis as in c3.check_join: 'E' second is to the right of first,
      'S' it is below. The mean colour step over the join line, divided by the ordinary step beside it (never by less
      than 0.01, as in seams.py). The ordinary step is the mean over the 14 steps that lie 2 to 8 lines from the join,
      on both sides. NOTE: seams.py takes only six of them (2, 4 and 6 lines away). With those six today's tiles give
      12.4 and 4.7; the 12.8 and 5.2 of the story and the design come from all 14, and those numbers are the target of ow-09.

  measure(tiles, cols=None, rows=None) -> {((c, r), (c2, r2)): ratio}
      `tiles` as c3.load gives them; one entry for each join, the left or upper tile first. cols and rows narrow it as in c3.check.

  main(argv)    argv[0] is the program, argv[1] the worlds folder. Prints a line for each join: "-2,1|-1,1 12.8 4.1@688". Returns 0:
                it measures and does not judge.

The two real joins are kept here as 24 px strips cut from the tiles shipped on 2026-12-30 (12 px of each tile), because
ow-09 repaints those tiles.
"""
import contextlib, io, os, re, tempfile, unittest
import numpy as np
from PIL import Image
from test_c3 import scene
try:
    import join_meter as jm
except ModuleNotFoundError as e:
    if e.name != 'join_meter':
        raise
    jm = None

FIXTURES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')


def grainy(seed, h=200, w=512):
    return np.clip(scene(seed, h, w) + np.random.default_rng(seed + 9).normal(0, 4, (h, w, 3)), 0, 255)


class Meter(unittest.TestCase):
    def setUp(self):
        if jm is None:
            self.fail('tools/lantern/world/join_meter.py does not exist yet')

    def test_an_unbroken_pair_is_about_one(self):
        a = grainy(1)
        self.assertAlmostEqual(jm.ratio(a[:, :256], a[:, 256:], 'E'), 1, delta=.15)
        self.assertAlmostEqual(jm.ratio(a[:100], a[100:], 'S'), 1, delta=.15)

    def test_a_step_is_high_both_ways(self):
        a = grainy(2) * .6 + 20
        self.assertGreater(jm.ratio(a[:, :256], a[:, 256:] + 50, 'E'), 6)
        self.assertGreater(jm.ratio(a[:100], a[100:] + 50, 'S'), 6)

    def test_a_darker_second_tile_is_a_step_too_in_whole_numbers(self):
        a = np.uint8(grainy(3) * .6 + 60)  # uint8 must not wrap round
        lower = a[:, 256:] - 50
        self.assertAlmostEqual(jm.ratio(a[:, :256], lower, 'E'), jm.ratio(a[:, :256].astype(float), lower.astype(float), 'E'), places=3)

    def test_flat_tiles_do_not_divide_by_zero(self):
        a = np.full((64, 64, 3), 200.)
        self.assertEqual(jm.ratio(a, a, 'E'), 0)
        self.assertTrue(np.isfinite(jm.ratio(a, a - 30, 'S')))

    def test_the_two_worst_joins_of_the_west(self):
        for name, want in (('join-c-2r1-c-1r1.png', 12.8), ('join-c-2r0-c-1r0.png', 5.2)):
            strip = np.asarray(Image.open(os.path.join(FIXTURES, name)).convert('RGB'), float)
            self.assertAlmostEqual(jm.ratio(strip[:, :12], strip[:, 12:], 'E'), want, delta=.3, msg=name)

    def tiles(self):
        a = np.uint8(np.clip(grainy(4, 200, 512) * .6 + 40, 0, 255))
        a[100:, 256:] += 45  # the tile at the lower right does not fit either neighbour
        return {(c, r): a[r * 100:r * 100 + 100, c * 256:c * 256 + 256] for c in (0, 1) for r in (0, 1)}

    def test_one_number_for_each_join(self):
        got = jm.measure(self.tiles())
        self.assertEqual(set(got), {((0, 0), (1, 0)), ((0, 1), (1, 1)), ((0, 0), (0, 1)), ((1, 0), (1, 1))})
        for join, v in got.items():
            (self.assertGreater if (1, 1) in join else self.assertLess)(v, 3, join)
        self.assertEqual(set(jm.measure(self.tiles(), cols=[0])), {((0, 0), (0, 1))})
        self.assertEqual(set(jm.measure(self.tiles(), rows=[1])), {((0, 1), (1, 1))})

    def test_a_line_through_one_house_is_found_and_where(self):
        whole = grainy(4, 200, 1376)
        a, b = whole[:100], whole[100:].copy()
        before = jm.worst_piece(a, b, 'S')[0]
        b[:, 688:774] += 14
        far, at = jm.worst_piece(a, b, 'S')
        self.assertGreater(far, 5)
        self.assertGreater(far, before + 5)
        self.assertEqual(at, 688)
        self.assertEqual(jm.worst_piece(a.transpose(1, 0, 2), b.transpose(1, 0, 2), 'E'), (far, at))

    def test_the_command_reads_a_worlds_folder(self):
        tiles = self.tiles()
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(f'{d}/tiles')
            for (c, r), a in tiles.items():
                if (c, r) == (0, 0):
                    Image.fromarray(a).save(f'{d}/winter-isometric-map.jpg', quality=98)
                else:
                    Image.fromarray(a).save(f'{d}/tiles/c{c}r{r}.webp', lossless=True)
            said = io.StringIO()
            with contextlib.redirect_stdout(said):
                self.assertIn(jm.main(['join_meter.py', d]), (0, None))
        lines = re.findall(r'^(-?\d+,-?\d+\|-?\d+,-?\d+) (\d+\.\d) (?:-?\d+\.\d@\d+)$', said.getvalue(), re.M)
        self.assertEqual({j for j, _ in lines}, {'0,0|1,0', '0,1|1,1', '0,0|0,1', '1,0|1,1'})
        self.assertAlmostEqual(float(dict(lines)['0,1|1,1']), jm.ratio(tiles[0, 1], tiles[1, 1], 'E'), delta=.06)


if __name__ == '__main__':
    unittest.main()
