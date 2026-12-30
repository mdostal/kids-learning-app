"""The painted west (ow-09): no join of its block, nor one to the closed land around it, may stand out on the shipped files.

run from the repo root: python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'
"""
import os, unittest
import c3, join_meter

WORLDS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/lantern/worlds')
LIMIT = 2.5  # design, section 4; the worst was 12.8 before


class WestJoins(unittest.TestCase):
    def test_no_join_of_the_west_stands_out(self):
        found = join_meter.measure(c3.load(WORLDS), cols=range(-3, 2), rows=range(-2, 4))
        west = {k: round(v, 2) for k, v in found.items() if any(c == -2 and -1 <= r <= 2 for c, r in k) or all(-2 <= c <= 1 and -1 <= r <= 2 for c, r in k)}
        self.assertEqual(len(west), 30)  # 24 inside the block, 4 to column -3, 2 above and below column -2
        self.assertEqual({k: v for k, v in west.items() if v > LIMIT}, {})
