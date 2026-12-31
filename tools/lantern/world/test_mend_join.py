"""mend_join.py compose, without the painter: a scene with a line through it, and the same scene whole as the painter's take."""
import contextlib, io, os, tempfile, unittest
import numpy as np
from PIL import Image
import join_meter, mend_join as mj
from test_c3 import scene


class Mend(unittest.TestCase):
    def mend(self, axis):
        h, w = (1536, 1600) if axis == 'S' else (900, 2752)
        whole = np.uint8(np.clip(scene(5, h, w), 0, 235))
        cut = h // 2 if axis == 'S' else w // 2
        a, b = (whole[:cut], whole[cut:].copy()) if axis == 'S' else (whole[:, :cut], whole[:, cut:].copy())
        band = (slice(0, 20), slice(300, 700)) if axis == 'S' else (slice(300, 700), slice(0, 20))
        b[band] += 18  # the line: one side is lighter over a piece of the join
        x, y = mj.corner(axis, cut, 100)
        with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
            Image.fromarray(a).save(f'{d}/a.png'); Image.fromarray(b).save(f'{d}/b.png')
            Image.fromarray(np.uint8(np.clip(whole[y:y + mj.BH, x:x + mj.BW] + 6.0, 0, 255))).save(f'{d}/take1.png')  # the painter's colours are a little off
            mj.main(['mend_join.py', 'compose', f'{d}/a.png', f'{d}/b.png', axis, '100', d, '1', '200', '800'])
            first, second = (np.asarray(Image.open(f'{d}/{n}.png')) for n in ('first', 'second'))
        return a, b, first, second, band

    def test_the_line_goes_and_nothing_else_changes(self):
        for axis in ('S', 'E'):
            with self.subTest(axis=axis):
                a, b, first, second, band = self.mend(axis)
                self.assertGreater(join_meter.worst_piece(a, b, axis)[0], 5)
                self.assertLess(join_meter.worst_piece(first, second, axis)[0], 5)
                far = (slice(80, None), slice(None)) if axis == 'S' else (slice(None), slice(80, None))
                np.testing.assert_array_equal(second[far], b[far])
                beside = (slice(None), slice(800, None)) if axis == 'S' else (slice(800, None), slice(None))
                np.testing.assert_array_equal(first[beside], a[beside])
                np.testing.assert_array_equal(second[beside], b[beside])


if __name__ == '__main__':
    unittest.main()
