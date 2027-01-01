"""The painted west (ow-09) and the coast (ow-17): no join of the block, nor one to the closed land around it, may stand out on the shipped files.

run from the repo root: python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'
"""
import os, unittest
import c3, join_meter

WORLDS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/lantern/worlds')
OPEN = range(-2, 4)  # the columns painted to be walked on, rows -1..2
NEW = (-2, 2, 3)  # of these, the ones painted after the launch map; their joins to closed land count too
LIMIT = 2.5  # design, section 4; the worst was 12.8 before
# In levels of 255, on the small and on the large tiles. The line across the mill gave 7.3 on the small ones, the bench's shadow cut off flat 4.5 and
# 7.5. What is left at 4 to 5.6 is busy ground or a very faint step in grass: the number alone does not tell them apart, so look at the join sheet too.
PIECE_LIMIT = {'tiles': 5, 'tiles2x': 6}


class WestJoins(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tiles = c3.load(WORLDS)

    def test_no_join_of_the_west_stands_out(self):
        found = join_meter.measure(self.tiles, cols=range(-3, 5), rows=range(-2, 4))
        west = {k: round(v, 2) for k, v in found.items() if any(c in NEW and -1 <= r <= 2 for c, r in k) or all(c in OPEN and -1 <= r <= 2 for c, r in k)}
        self.assertEqual(len(west), 52)  # 38 inside the block, 4 to column -3, 4 to column 4, 6 above and below columns -2, 2 and 3
        self.assertEqual({k: v for k, v in west.items() if v > LIMIT}, {})

    def no_piece_stands_out(self, tiles, size, limit, cols=OPEN):
        found = {}
        for c in cols:
            for r in range(-1, 3):
                for axis, nb in (('E', (c + 1, r)), ('S', (c, r + 1))):
                    if nb[0] in cols and nb[1] <= 2:
                        found[((c, r), nb)] = join_meter.worst_piece(tiles[(c, r)], tiles[nb], axis, size)
        self.assertEqual(len(found), 7 * len(cols) - 4)
        self.assertEqual({k: v for k, v in found.items() if v[0] > limit}, {})

    def test_no_short_piece_of_an_open_join_stands_out(self):
        self.no_piece_stands_out(self.tiles, 86, PIECE_LIMIT['tiles'])

    def test_no_short_piece_of_the_coast_stands_out_against_the_land_still_closed(self):
        beside = [((c, -2), (c, -1), 'S') for c in (2, 3)] + [((c, 2), (c, 3), 'S') for c in (2, 3)] + [((3, r), (4, r), 'E') for r in range(-1, 3)]
        found = {(a, b): join_meter.worst_piece(self.tiles[a], self.tiles[b], axis, 86) for a, b, axis in beside}
        self.assertEqual({k: v for k, v in found.items() if v[0] > PIECE_LIMIT['tiles']}, {})

    def test_nor_on_the_large_tiles(self):
        cols = range(-2, 2)  # ow-18 opens the coast, brings its large tiles and makes this OPEN
        large = {(c, r): c3.rgb(f'{WORLDS}/tiles2x/c{c}r{r}.webp') for c in cols for r in range(-1, 3)}
        self.no_piece_stands_out(large, 172, PIECE_LIMIT['tiles2x'], cols)
