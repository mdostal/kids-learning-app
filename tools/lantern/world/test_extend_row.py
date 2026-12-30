"""extend_row.py must go on opening a row as it did for the south while the column tool is built (ow-08).
These tests pass before that story and after it. The painter is never called."""
import json, os, tempfile, unittest
from unittest import mock
import numpy as np
from PIL import Image
import extend_row as er
import restore_block as rb

TW, TH = 232, 128
ROAD = [[116, 60], [116, 200]]  # out of the finished row into the new one, in the first column
CELLS = [(c, r) for r in (1, 2) for c in (-1, 0, 1)]


def pixels(path):
    return np.asarray(Image.open(path).convert('RGB'), int)


class Row(unittest.TestCase):
    def setUp(self):
        old = os.getcwd()
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, old)
        os.chdir(folder.name)
        for p in (mock.patch.multiple(er, TW=TW, TH=TH, W=TW * 2, H=TH * 2, N=3, C0=-1, C1=1, ROW0=1, EDGE=60, GAP=(4, 8), OUT='out', PATHS='paths.json'),
                  mock.patch.object(rb, 'FEATHER', 3),  # the soft edge of a cut, brought down with the size of the tiles
                  mock.patch.object(rb.subprocess, 'Popen', side_effect=AssertionError('the painter was called'))):
            p.start()
            self.addCleanup(p.stop)
        for d in ('tiles', 'restored2x', 'out'):
            os.makedirs(d)
        with open('paths.json', 'w') as f:
            json.dump({'paths': [{'name': 'road', 'points': ROAD, 'width': 16}], 'gaps': [[454, 128, 474, 256]]}, f)
        rng = np.random.default_rng(7)
        self.before = np.uint8(np.array([95, 135, 65]) + rng.integers(-10, 11, (TH * 2, TW * 3, 1)))
        for c, r in CELLS:
            tile = Image.fromarray(self.before[(r - 1) * TH:r * TH, (c + 1) * TW:(c + 2) * TW])
            tile.save(f'tiles/{c}_{r}.png')
            tile.resize((TW * 2, TH * 2), Image.BICUBIC).save(f'restored2x/{c}_{r}.png')
        er.sketch()

    def test_the_sketch(self):
        got = pixels('out/sketch.png')
        self.assertTrue((got[TH - 4:TH + 8, 200:] == er.PINK).all(), 'the level join is cut out unasked')
        self.assertTrue((got[128:256, 454:474] == er.PINK).all(), 'the named strip')
        self.assertLess(np.abs(got[80:180, 114:119].mean((0, 1)) - (150, 128, 84)).max(), 15, 'the road is a plain band')
        self.assertTrue((got[:TH - 4, 200:] == self.before[:TH - 4, 200:]).all())
        for i, c in enumerate((-1, 0)):
            self.assertTrue(np.array_equal(pixels(f'out/w{c}_1/source.png'), got[:, i * TW:(i + 2) * TW]))

    def test_compose(self):
        want = np.asarray(Image.fromarray(self.before).resize((TW * 6, TH * 4), Image.BICUBIC), float)
        y, x = np.mgrid[:want.shape[0], :want.shape[1]]
        want = want + (24 * np.sin(x / 19) * np.cos(y / 17))[..., None]
        for i, c in enumerate((-1, 0)):
            Image.fromarray(np.uint8(want[:, i * TW * 2:(i + 2) * TW * 2] + 9)).save(f'out/w{c}_1/take1.jpg', quality=100, subsampling=0)
        er.compose({-1: 1, 0: 1}, [])
        for c, r in CELLS:
            self.assertEqual(pixels(f'extended/{c}_{r}.png').shape, (TH, TW, 3))
            self.assertEqual(pixels(f'extended2x/{c}_{r}.png').shape, (TH * 2, TW * 2, 3))
        for c in (0, 1):  # the upper half of the finished row has no path here: old pixels, in both sizes
            for size, new, old in ((1, 'extended', 'tiles'), (2, 'extended2x', 'restored2x')):
                h = TH * size // 2
                self.assertTrue((pixels(f'{new}/{c}_1.png')[:h] == pixels(f'{old}/{c}_1.png')[:h]).all(), f'{new}/{c}_1')
        self.assertTrue((pixels('extended2x/0_2.png')[-1] == pixels('restored2x/0_2.png')[-1]).all(), 'the outer edge is kept')
        middle = (slice(60, 180), slice(60, 400))  # the new row shows the paint, its colour matched
        off = pixels('extended2x/0_2.png')[middle] - want[TH * 2:, TW * 2:][middle]
        self.assertLess(np.abs(off).mean(), 3)


if __name__ == '__main__':
    unittest.main()
