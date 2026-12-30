"""The column tool (ow-08, AC1 to AC4). No test here may reach the painter: it costs money.

run from the repo root: python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'

CONTRACT for the developer: a new file, tools/lantern/world/extend_col.py. extend_row.py stays as it is
(test_extend_row.py holds it). Take helpers such as rb.merge, er.along from the two older tools.

  Job(c0, r0, r1, out, plan, tw=1376, th=768)
      The block: columns c0 and c0 + 1, rows r0..r1. `out` is the folder for the work, `plan` the path of the paths file.
      The windows are 2 x 2 tiles, top to bottom: (c0, r0), (c0, r0 + 1) .. (c0, r1 - 1). As with the older tools the
      current folder holds tiles/<c>_<r>.png and restored2x/<c>_<r>.png (twice the size; a tile without one is scaled up).

  The paths file is that of extend_row.py with two more keys. All in block pixels at tile size, from the top left:
      {"paths": [{"name": "...", "points": [[x, y], ...], "width": 78}],
       "gaps": [[x0, y0, x1, y1], ...],     strips to cut out in pink. Only these: no join is cut out unasked
       "repairs": [[x0, y0, x1, y1], ...],  parts of a kept tile to take from the paint; they are not cut out
       "new": [[c, r], ...]}                the tiles that are new paint; every other tile is kept
      "gaps", "repairs", "paths" and "new" may each be missing.

  sketch(job)   writes <out>/before.png (the block as it is), <out>/sketch.png (strips in extend_row.PINK, then the paths
                over them as plain bands, brown on grass and grey on snow, the colours of extend_row.py),
                <out>/w<c>_<r>/source.png for each window, and <out>/mask.png: tile size, mode L, 0 = may not change. White are
                the new tiles, and strips, bands and repairs grown by at most GROW (a module constant, px at tile size,
                at most 16). A soft edge lies inside the mask.

  send(prompt_file, source, folder) -> path of the picture, or None
                The only door to the painter (gen.sh, gemini-3-pro-image, 4K). It waits for the picture; it may be called
                from threads. paint() looks it up in the module at each call, so that a test can replace it.

  paint(job, takes=3, limit=None, price=0.27, dry=False)
                Sketches first when a window has no source.png. Saves <out>/w<c>_<r>/take<n>.jpg, skips takes that are there.
                dry: writes the windows, sends nothing, needs no limit. Otherwise `limit` (dollars) must be given.
                Every picture sent counts at `price`, one that came back empty too, and the count is kept in <out>, so a
                second run goes on from it. A picture that would bring the sum over the limit is not sent: the ones
                before it are saved, then SystemExit with a message that names the limit. Exactly the limit is allowed.

  compose(job, picks)   picks: {row of the window: take}. Each take's colours are first moved by the median of (take - before.png),
                measured only where sketch.png and before.png are the same. Writes <out>/master.png (twice tile size) and every
                tile of the block to <out>/extended/ and <out>/extended2x/. Kept tile: outside the mask the bytes of tiles/ and
                restored2x/. New tile: the master whole, and the small file is the large one made smaller, with no old pixels.

  main(argv)    argv[0] is the program, as in c3.py:
                sketch | paint [takes] [--limit dollars] [--price dollars] [--dry] | compose <r=take>..
                C0, R0, R1, OUT and PATHS come from the environment, read when main runs.
"""
import fcntl, json, os, socket, subprocess, tempfile, threading, unittest
from pathlib import Path
from unittest import mock
import numpy as np
from PIL import Image
import extend_row as er
try:
    import extend_col as ec
except ModuleNotFoundError as e:
    if e.name != 'extend_col':
        raise
    ec = None

TW, TH = 232, 128  # made-up tiles, small enough to be quick
C0, R0, R1 = -2, -1, 2
KEPT = [(-1, r) for r in range(R0, R1 + 1)]
NEW = [(-2, r) for r in range(R0, R1 + 1)]
GAPS = [[222, 256, 242, 384], [0, 372, 232, 396]]  # the upright join of row 1, and a level join in the new column
REPAIR = [330, 150, 370, 180]                      # in kept tile -1,0
ROAD = {'name': 'road', 'points': [[60, 300], [230, 300], [400, 300]], 'width': 20}  # row 1, over the strip and into the kept tile
PLAN = {'paths': [ROAD], 'gaps': GAPS, 'repairs': [REPAIR], 'new': [list(c) for c in NEW]}


def ground(seed, w, h, low, high):
    """Soft ground with a fine grain, so that a picture made smaller and larger again is not the same picture."""
    rng = np.random.default_rng(seed)
    soft = Image.fromarray(np.uint8(rng.uniform(0, 255, (h // 24 + 2, w // 24 + 2)))).resize((w, h), Image.BICUBIC)
    a = np.array(low) + (np.asarray(soft, float) / 255)[..., None] * (np.array(high) - np.array(low))
    return np.uint8(np.clip(a + rng.uniform(-8, 8, (h, w, 1)), 0, 255))


def pixels(path):
    return np.asarray(Image.open(path).convert('RGB'), int)


def cell(c, r, size=1):
    """Where a tile lies in a block picture."""
    x, y = (c - C0) * TW * size, (r - R0) * TH * size
    return slice(y, y + TH * size), slice(x, x + TW * size)


def twice(a):
    return np.asarray(Image.fromarray(np.uint8(a)).resize((a.shape[1] * 2, a.shape[0] * 2), Image.BICUBIC), float)


def coarse(a, n=16):
    """Mean over n x n fields: what is left when compression noise and grain are taken out."""
    h, w = a.shape[0] // n * n, a.shape[1] // n * n
    return a[:h, :w].reshape(h // n, n, w // n, n, -1).mean((1, 3))


class Column(unittest.TestCase):
    def setUp(self):
        self.tries = []

        def refuse(*args, **kwargs):  # whatever the code under test does, nothing leaves this machine
            self.tries.append(args)
            raise AssertionError(f'a test tried to start a program or open a connection: {args}')
        for target, name in ((subprocess, 'Popen'), (os, 'system'), (os, 'posix_spawn'), (socket.socket, 'connect'), (socket, 'create_connection')):
            p = mock.patch.object(target, name, refuse)
            p.start()
            self.addCleanup(p.stop)
        self.addCleanup(lambda: self.assertEqual(self.tries, [], 'the code went round send()'))
        if ec is None:
            self.fail('tools/lantern/world/extend_col.py does not exist yet')
        self.sent = []
        self.empty = False
        self.reply = None  # another size for what the painter returns
        lock = threading.Lock()

        def send(prompt, source, folder):
            with lock:
                self.sent.append(str(source))
                n = len(self.sent)
            if self.empty:
                return None
            os.makedirs(folder, exist_ok=True)
            got = os.path.join(folder, f'faked-{n}.png')
            im = Image.open(source)  # as the painter does: the window's shape at master size
            im.resize((im.width * 2, im.height * 2) if self.reply is None else self.reply).save(got)
            return got
        self.real_send = ec.send
        p = mock.patch.object(ec, 'send', send)
        p.start()
        self.addCleanup(p.stop)
        old = os.getcwd()
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, old)
        os.chdir(folder.name)
        os.makedirs('tiles')
        os.makedirs('restored2x')
        h = TH * (R1 - R0 + 1)
        self.before = np.concatenate([ground(1, TW, h, (70, 110, 50), (120, 160, 80)),       # grass, the new column
                                      ground(2, TW, h, (184, 186, 190), (206, 210, 216))], 1)  # snow, the finished one
        for c, r in NEW + KEPT:
            Image.fromarray(self.before[cell(c, r)]).save(f'tiles/{c}_{r}.png')
        for i, (c, r) in enumerate(KEPT):  # the finished large tiles hold detail the small ones do not have
            grain = np.random.default_rng(50 + i).integers(-6, 7, (TH * 2, TW * 2, 1))
            Image.fromarray(np.uint8(np.clip(twice(self.before[cell(c, r)]) + grain, 0, 255))).save(f'restored2x/{c}_{r}.png')

    def job(self, **changes):
        with open('paths.json', 'w') as f:
            json.dump({**PLAN, **changes}, f)
        return ec.Job(C0, R0, R1, 'out/col', 'paths.json', tw=TW, th=TH)

    def painted(self):
        """A picture of the block at twice the size that differs from the old one nearly everywhere, but not in overall colour."""
        a = twice(self.before)
        y, x = np.mgrid[:a.shape[0], :a.shape[1]]
        return a + (16 * np.sin(x / 19) * np.cos(y / 17))[..., None]

    def put_takes(self, picture, shifts=((0, 0, 0),) * 3):
        for r, shift in zip(range(R0, R1), shifts):
            y = (r - R0) * TH * 2
            a = np.uint8(np.clip(picture[y:y + TH * 4] + np.array(shift) + .5, 0, 255))
            Image.fromarray(a).save(f'out/col/w{C0}_{r}/take1.jpg', quality=100, subsampling=0)

    def compose(self, picture, shifts=((0, 0, 0),) * 3, **changes):
        job = self.job(**changes)
        ec.sketch(job)
        self.put_takes(picture, shifts)
        ec.compose(job, {r: 1 for r in range(R0, R1)})


class Sketch(Column):  # AC1
    def test_named_strips_are_pink_and_nothing_else_changes(self):
        ec.sketch(self.job(paths=[]))
        got = pixels('out/col/sketch.png')
        self.assertEqual(got.shape, self.before.shape)
        rest = np.ones(got.shape[:2], bool)
        for x0, y0, x1, y1 in GAPS:
            self.assertTrue((got[y0:y1, x0:x1] == er.PINK).all(), 'a strip is not plain pink')
            rest[y0:y1 + 1, x0:x1 + 1] = False  # Pillow counts the last line in: either is right
        self.assertTrue((got[rest] == self.before[rest]).all(), 'something changed that was not named')
        self.assertTrue((pixels('out/col/before.png') == self.before).all())

    def test_no_strip_named_means_no_pink(self):
        ec.sketch(self.job(paths=[], gaps=[]))
        self.assertTrue((pixels('out/col/sketch.png') == self.before).all())

    def test_a_path_is_a_plain_band_brown_on_grass_and_grey_on_snow(self):
        ec.sketch(self.job())
        got = pixels('out/col/sketch.png')
        for name, xs, earth in (('grass', slice(80, 200), (150, 128, 84)), ('snow', slice(260, 380), (176, 176, 190))):
            band, was = got[298:303, xs], self.before[298:303, xs]
            self.assertLess(np.abs(band.mean((0, 1)) - earth).max(), 15, name)
            self.assertLess(band.std((0, 1)).max(), was.std((0, 1)).max() / 3, f'the band on {name} is not plain')
        crossing = got[298:303, 226:238].mean((0, 1))
        self.assertGreater(np.abs(crossing - er.PINK).max(), 80, 'the path must run on over the strip')
        far = np.r_[got[200:270, 260:], got[330:360, 260:]]
        self.assertTrue((far == np.r_[self.before[200:270, 260:], self.before[330:360, 260:]]).all())

    def test_the_windows_are_two_by_two_tiles_of_the_sketch_top_to_bottom(self):
        ec.sketch(self.job())
        whole = pixels('out/col/sketch.png')
        for r in range(R0, R1):
            y = (r - R0) * TH
            self.assertTrue(np.array_equal(pixels(f'out/col/w{C0}_{r}/source.png'), whole[y:y + 2 * TH]), r)
        self.assertEqual(sorted(d for d in os.listdir('out/col') if d.startswith('w')), ['w-2_-1', 'w-2_0', 'w-2_1'])

    def test_dry_writes_the_windows_and_sends_nothing(self):
        ec.paint(self.job(), takes=3, dry=True)
        self.assertEqual(self.sent, [])
        for r in range(R0, R1):
            self.assertEqual(pixels(f'out/col/w{C0}_{r}/source.png').shape, (2 * TH, 2 * TW, 3))
            self.assertFalse(os.path.exists(f'out/col/w{C0}_{r}/take1.jpg'))


class Compose(Column):  # AC2 and AC3
    def test_the_mask_is_no_larger_than_what_was_named(self):
        ec.sketch(self.job())
        self.assertLessEqual(ec.GROW, 16)
        mask = pixels('out/col/mask.png').max(2) > 0
        self.assertEqual(mask.shape, self.before.shape[:2])
        named, most = np.zeros_like(mask), np.zeros_like(mask)
        g = ec.GROW + 1
        half = ROAD['width'] // 2 + 6  # extend_row.py draws the band as ovals a little wider than `width`, with a soft edge
        for x0, y0, x1, y1 in GAPS + [REPAIR]:
            named[y0:y1, x0:x1] = True
            most[max(y0 - g, 0):y1 + g, max(x0 - g, 0):x1 + g] = True
        named[298:303, 60:400] = True
        most[300 - half - g:300 + half + g, 60 - half - g:400 + half + g] = True
        for c, r in KEPT:
            self.assertTrue(mask[cell(c, r)][named[cell(c, r)]].all(), f'{c},{r}: a named part is not in the mask')
            self.assertFalse(mask[cell(c, r)][~most[cell(c, r)]].any(), f'{c},{r}: the mask reaches past the named parts')
        for c, r in NEW:
            self.assertTrue(mask[cell(c, r)].all(), f'{c},{r} is new paint')

    def test_a_kept_tile_is_byte_for_byte_the_same_outside_its_mask(self):
        self.compose(self.painted(), shifts=((9, -6, 4), (-8, 5, 0), (3, 3, -9)))
        mask = pixels('out/col/mask.png').max(2) > 0
        for size, new, old in ((1, 'out/col/extended', 'tiles'), (2, 'out/col/extended2x', 'restored2x')):
            big = mask.repeat(size, 0).repeat(size, 1)
            for c, r in KEPT:
                out = ~big[cell(c, r, size)]
                self.assertGreater(out.mean(), .5)
                a, b = pixels(f'{new}/{c}_{r}.png'), pixels(f'{old}/{c}_{r}.png')
                self.assertEqual(a.shape, b.shape)
                self.assertTrue((a[out] == b[out]).all(), f'{new}/{c}_{r}.png changed outside its mask')

    def test_inside_the_mask_the_kept_tile_shows_the_paint(self):
        want = self.painted()
        y, x = slice(156 * 2, 174 * 2), slice(336 * 2, 364 * 2)  # the middle of the repair
        want[y, x] = (200, 60, 40)  # a red bench where there was snow
        self.compose(want)
        ty, tx = slice(y.start - TH * 2, y.stop - TH * 2), slice(x.start - TW * 2, x.stop - TW * 2)
        for size, folder in ((2, 'out/col/extended2x'), (1, 'out/col/extended')):
            k = 2 // size
            got = pixels(f'{folder}/-1_0.png')[ty.start // k:ty.stop // k, tx.start // k:tx.stop // k]
            self.assertLess(np.abs(got[3:-3, 3:-3].mean((0, 1)) - (200, 60, 40)).max(), 6, folder)

    def test_a_new_tile_is_taken_whole(self):
        want = self.painted()
        self.compose(want)
        master = pixels('out/col/master.png')
        for c, r in NEW:
            got = pixels(f'out/col/extended2x/{c}_{r}.png')
            self.assertTrue((got == master[cell(c, r, 2)]).all())
            self.assertLess(np.abs(coarse(got - want[cell(c, r, 2)])).max(), 4, f'{c},{r}: part of it is not the new paint')

    def test_a_new_tile_has_its_small_and_large_file_from_one_master(self):
        # a take that leaves the land as it was: the old small pixels would pass for paint here, and must not be used
        self.compose(twice(self.before), gaps=[], paths=[], repairs=[])
        inner = (slice(8, -8), slice(8, -8))  # at its border the result depends on whether one cuts or shrinks first
        for c, r in NEW:
            small = pixels(f'out/col/extended/{c}_{r}.png')
            shrunk = np.asarray(Image.open(f'out/col/extended2x/{c}_{r}.png').convert('RGB').resize((TW, TH), Image.LANCZOS), int)
            self.assertGreater(np.abs(shrunk - pixels(f'tiles/{c}_{r}.png'))[inner].mean(), 1, 'this test has lost its point')
            self.assertLessEqual(np.abs(small - shrunk)[inner].max(), 1, f'{c},{r}: small and large show different pictures')

    def test_only_the_tiles_marked_new_are_taken_whole(self):
        self.compose(self.painted(), gaps=[], paths=[], repairs=[], new=[[-2, 0]])
        for c, r in NEW + KEPT:
            same = np.array_equal(pixels(f'out/col/extended/{c}_{r}.png'), pixels(f'tiles/{c}_{r}.png'))
            self.assertEqual(same, (c, r) != (-2, 0), f'{c},{r}')

    def test_the_old_tiles_on_disk_are_not_touched(self):
        read = lambda: {p: Path(p).read_bytes() for d in ('tiles', 'restored2x') for p in (f'{d}/{f}' for f in sorted(os.listdir(d)))}
        was = read()
        self.compose(self.painted())
        self.assertEqual(read(), was)

    def test_colours_are_matched_against_the_picture_without_the_pink(self):
        # a third of each window is cut out, and white snow is painted there: neither the pink nor the new snow
        # may count. Each window is off by a colour of its own.
        gap = [100, 0, 232, TH * 4]
        want = self.painted()
        want[:, gap[0] * 2:gap[2] * 2] = (235, 238, 242)
        self.compose(want, shifts=((10, -7, 9), (-9, 6, -4), (5, 8, -10)), gaps=[gap], paths=[], repairs=[])
        for c, r in NEW:
            off = (pixels(f'out/col/extended2x/{c}_{r}.png') - want[cell(c, r, 2)])[:, :(gap[0] - 8) * 2]
            self.assertLess(np.abs(off.mean((0, 1))).max(), 2.5, f'{c},{r} is off in colour by {off.mean((0, 1)).round(1)}')


class Windows(Column):
    """Each window and each take in a colour of its own, so that a mixed-up one shows."""

    def test_every_row_comes_from_the_right_window_and_take(self):
        job = self.job(gaps=[], paths=[], repairs=[])
        ec.sketch(job)
        picks = {-1: 2, 0: 1, 1: 3}
        for r in range(R0, R1):
            y = (r - R0) * TH
            for t in (1, 2, 3):
                a = twice(self.before[y:y + 2 * TH])
                a[:, :40] = (0, 0, 200) if picks[r] != t else (60 + 60 * (r - R0), 0, 0)  # a mark at the left, too small to move the median
                Image.fromarray(np.uint8(np.clip(a, 0, 255))).save(f'out/col/w{C0}_{r}/take{t}.jpg', quality=100, subsampling=0)
        ec.compose(job, picks)
        got = pixels('out/col/master.png')[:, 4:30].mean(1)
        self.assertLess(got[:, 2].max(), 40, 'a take that was not picked is in the picture')
        for row, want in ((TH, 60), (5 * TH // 2 * 2 - TH, 120), (7 * TH, 180)):
            self.assertLess(abs(got[row, 0] - want), 12, f'line {row}')

    def test_the_fade_between_old_and_new_is_soft(self):
        want = twice(self.before)
        want[156 * 2 - 40:174 * 2 + 40, 336 * 2 - 40:364 * 2 + 40] -= 60
        self.compose(want)
        a = pixels('out/col/extended2x/-1_0.png') - pixels('restored2x/-1_0.png')
        line = a[(165 - TH) * 2 - 3:(165 - TH) * 2 + 3, (300 - TW) * 2:(345 - TW) * 2].mean((0, 2))
        self.assertLess(np.abs(np.diff(line)).max(), 20, 'a hard edge')


class Input(Column):
    def test_a_misspelt_key_is_refused(self):
        with self.assertRaises(SystemExit):
            self.job(repair=[REPAIR])

    def test_takes_are_never_put_under_another_sketch(self):
        ec.paint(self.job(), takes=1, limit=5)
        with self.assertRaises(SystemExit):
            ec.sketch(self.job(gaps=[]))
        with self.assertRaises(SystemExit):
            ec.compose(self.job(gaps=[]), {r: 1 for r in range(R0, R1)})


class Money(Column):  # AC4
    def takes(self):
        return sorted(f'{d}/{f}' for d in os.listdir('out/col') if d.startswith('w') for f in os.listdir(f'out/col/{d}') if f.startswith('take'))

    def test_the_picture_that_would_pass_the_limit_is_not_sent(self):
        with self.assertRaises(SystemExit) as stop:
            ec.paint(self.job(), takes=3, limit=1.20, price=.27)  # four cost 1.08, five 1.35
        self.assertIn('1.2', str(stop.exception))
        self.assertEqual(len(self.sent), 4)
        self.assertEqual(len(self.takes()), 4, 'what was paid for is kept')

    def test_exactly_the_limit_is_allowed(self):
        ec.paint(self.job(), takes=1, limit=.3, price=.1)  # as floats 3 x 0.1 is a hair over 0.3
        self.assertEqual(len(self.sent), 3)
        self.assertEqual(len(self.takes()), 3)

    def test_a_take_on_disk_is_not_paid_for_again(self):
        ec.paint(self.job(), takes=1, limit=5, price=.27)
        ec.paint(self.job(), takes=1, limit=5, price=.27)
        self.assertEqual(len(self.sent), 3)

    def test_a_second_run_goes_on_from_what_was_spent(self):
        ec.paint(self.job(), takes=1, limit=.81, price=.27)
        os.remove(f'out/col/w{C0}_0/take1.jpg')  # thrown away, to be painted once more
        with self.assertRaises(SystemExit):
            ec.paint(self.job(), takes=1, limit=.81, price=.27)
        self.assertEqual(len(self.sent), 3)

    def test_a_picture_that_came_back_empty_counts(self):
        self.empty = True
        with self.assertRaises(SystemExit):
            ec.paint(self.job(), takes=3, limit=.54, price=.27)
            ec.paint(self.job(), takes=3, limit=.54, price=.27)
        self.assertEqual(len(self.sent), 2)
        self.assertEqual(self.takes(), [])

    def test_without_a_limit_nothing_is_sent(self):
        with self.assertRaises(SystemExit):
            ec.paint(self.job(), takes=1)
        self.assertEqual(self.sent, [])

    def test_a_new_out_folder_is_not_new_money(self):
        ec.paint(self.job(), takes=1, limit=1.0, price=.27)
        other = ec.Job(C0, R0, R1, 'out/again', 'paths.json', tw=TW, th=TH)
        with self.assertRaises(SystemExit):
            ec.paint(other, takes=1, limit=1.0, price=.27)
        self.assertEqual(len(self.sent), 3)

    def test_a_picture_is_written_down_before_it_is_sent(self):
        seen = []
        fake = ec.send

        def look(*args):
            seen.append(ec.spent()['pictures'])
            return fake(*args)
        with mock.patch.object(ec, 'send', look):
            ec.paint(self.job(), takes=1, limit=5, price=.27)
        self.assertGreaterEqual(min(seen), 1)
        self.assertEqual(ec.spent(), {'pictures': 3, 'dollars': .81})

    def test_two_runs_at_once_are_refused(self):
        os.makedirs('out')
        with open(f'{ec.LEDGER}.lock', 'w') as held:
            fcntl.flock(held, fcntl.LOCK_EX)
            with self.assertRaises(SystemExit):
                ec.paint(self.job(), takes=1, limit=5)
        self.assertEqual(self.sent, [])

    def test_every_window_gets_a_first_take_before_any_gets_a_second(self):
        with self.assertRaises(SystemExit):
            ec.paint(self.job(), takes=3, limit=.81, price=.27)
        self.assertEqual(self.takes(), ['w-2_-1/take1.jpg', 'w-2_0/take1.jpg', 'w-2_1/take1.jpg'])

    def test_a_picture_of_the_wrong_size_or_shape_is_refused_and_counted(self):
        for size in ((TW * 4, TW * 4), (TW * 2, TH * 2)):
            self.reply = size
            with self.assertRaises(SystemExit):
                ec.paint(self.job(), takes=1, limit=5, price=.27)
        self.assertEqual(self.takes(), [])
        self.assertEqual(ec.spent()['pictures'], 6)

    def test_when_nothing_comes_the_rest_is_not_sent(self):
        self.empty = True
        with self.assertRaises(SystemExit):
            ec.paint(self.job(), takes=3, limit=5, price=.27)
        self.assertLessEqual(len(self.sent), 5)  # three at a time: at most two more were on their way

    def test_a_paid_picture_from_a_stopped_run_is_used_and_not_paid_for_again(self):
        job = self.job()
        ec.sketch(job)
        raw = f'out/col/w{C0}_0/raw7-1'
        os.makedirs(raw)
        with self.assertRaises(SystemExit) as stop:  # still on its way
            ec.paint(job, takes=1, limit=5)
        self.assertIn('raw7-1', str(stop.exception))
        self.assertEqual(self.sent, [])
        Image.new('RGB', (TW * 4, TH * 4)).save(f'{raw}/take-01-1.png')
        ec.paint(job, takes=1, limit=5)
        self.assertEqual(len(self.sent), 2)
        os.remove(f'out/col/w{C0}_0/take1.jpg')  # thrown away on purpose: that picture must not come back
        ec.paint(job, takes=1, limit=5)
        self.assertEqual(len(self.sent), 3)

    def test_send_is_the_call_to_the_paint_script(self):
        with open('prompt.txt', 'w') as f:
            f.write('words')
        Image.new('RGB', (16, 9)).save('source.png')
        try:
            self.real_send('prompt.txt', 'source.png', 'raw')
        except AssertionError:  # the guard in setUp: no program is started
            pass
        said = str(self.tries)
        self.assertEqual(len(self.tries), 1, 'one call, one picture')
        self.tries.clear()
        for word in ('gen.sh', 'gemini-3-pro-image', '4K', 'prompt.txt', 'source.png'):
            self.assertIn(word, said)


class CommandLine(Column):
    def test_dry_and_the_limit_from_the_command_line(self):
        for c, r in ((-2, -1), (-1, -1), (-2, 0), (-1, 0)):  # one window of full-size tiles
            Image.new('RGB', (1376, 768), (90, 140, 70)).save(f'tiles/{c}_{r}.png')
        with open('p.json', 'w') as f:
            json.dump({'gaps': [[1336, 0, 1416, 1536]], 'new': [[-2, -1], [-2, 0]]}, f)
        with mock.patch.dict(os.environ, {'C0': '-2', 'R0': '-1', 'R1': '0', 'OUT': 'out/cli', 'PATHS': 'p.json'}):
            ec.main(['extend_col.py', 'paint', '3', '--dry'])
            self.assertEqual(self.sent, [])
            self.assertTrue((pixels('out/cli/w-2_-1/source.png')[700, 1340:1410] == er.PINK).all())
            with self.assertRaises(SystemExit) as stop:
                ec.main(['extend_col.py', 'paint', '3', '--limit', '0.60', '--price', '0.27'])
        self.assertNotIn(stop.exception.code, (0, None))
        self.assertEqual(len(self.sent), 2)


if __name__ == '__main__':
    unittest.main()
