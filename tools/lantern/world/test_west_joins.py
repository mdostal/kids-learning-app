"""The painted west (ow-09): no join of its block, nor one to the closed land around it, may stand out on the shipped files.

run from the repo root: python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'
"""
import os, unittest
import c3, join_meter

WORLDS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/lantern/worlds')
LIMIT = 2.5  # design, section 4; the worst was 12.8 before
PIECE_LIMIT = 5  # the line across the mill gave 7.3 and was plain to see; the worst that is left gives 4.5 and is not


class WestJoins(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tiles = c3.load(WORLDS)

    def test_no_join_of_the_west_stands_out(self):
        found = join_meter.measure(self.tiles, cols=range(-3, 2), rows=range(-2, 4))
        west = {k: round(v, 2) for k, v in found.items() if any(c == -2 and -1 <= r <= 2 for c, r in k) or all(-2 <= c <= 1 and -1 <= r <= 2 for c, r in k)}
        self.assertEqual(len(west), 30)  # 24 inside the block, 4 to column -3, 2 above and below column -2
        self.assertEqual({k: v for k, v in west.items() if v > LIMIT}, {})

    def test_no_short_piece_of_an_open_join_stands_out(self):
        tiles, found = self.tiles, {}
        for c in range(-2, 2):
            for r in range(-1, 3):
                for axis, nb in (('E', (c + 1, r)), ('S', (c, r + 1))):
                    if nb[0] <= 1 and nb[1] <= 2:
                        found[((c, r), nb)] = join_meter.worst_piece(tiles[(c, r)], tiles[nb], axis)
        self.assertEqual(len(found), 24)
        self.assertEqual({k: v for k, v in found.items() if v[0] > PIECE_LIMIT}, {})
