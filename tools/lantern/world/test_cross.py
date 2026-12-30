"""cross.py (ow-09): a retouch taken along a drawn line.

run from the repo root: python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'
"""
import unittest
import numpy as np
from PIL import Image
import cross
from test_c3 import scene

BOX = [[(200, 100), (400, 100), (400, 300), (200, 300)]]


def pictures():
    old = np.uint8(np.clip(scene(4, 400, 600), 20, 230))
    new = old.astype(int) + 7  # the painter gives everything back a little lighter
    new[180:220, 280:320] = (200, 30, 30)  # and mends one thing
    return old, np.uint8(np.clip(new, 0, 255))


class Cross(unittest.TestCase):
    def setUp(self):
        self.old, self.new = pictures()
        self.out = np.asarray(cross.cross(Image.fromarray(self.old), Image.fromarray(self.new), BOX, 5))

    def test_everything_outside_the_line_and_its_fade_stays_byte_for_byte(self):
        same = (self.out == self.old).all(2)
        same[75:326, 175:426] = True
        self.assertTrue(same.all())

    def test_the_mended_thing_is_taken(self):
        self.assertGreater(int(self.out[200, 300, 0]), 180)
        self.assertLess(int(self.out[200, 300, 1]), 50)

    def test_the_lighter_colour_of_the_picture_is_taken_out(self):
        d = np.abs(self.out[110:290, 205:260].astype(int) - self.old[110:290, 205:260].astype(int)).mean()
        self.assertLess(d, 2.0)


if __name__ == '__main__':
    unittest.main()
