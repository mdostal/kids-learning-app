"""The open block is written down in src/core/lantern/tileBlocks.ts; c3.py and picture.mjs hold copies (ow-08, AC6).
These tests keep the copies level. When a land opens, change all three."""
import os, re, unittest
import c3

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', '..')


def read(*parts):
    with open(os.path.join(*parts), encoding='utf-8') as f:
        return f.read()


def open_block():
    m = re.search(r'OPEN_BLOCK = \{ cols: \[(-?\d+), (-?\d+)\], rows: \[(-?\d+), (-?\d+)\] \}', read(ROOT, 'src/core/lantern/tileBlocks.ts'))
    assert m, 'OPEN_BLOCK is written differently now: mend this test'
    c0, c1, r0, r1 = map(int, m.groups())
    return (c0, c1), (r0, r1)


class OpenBlock(unittest.TestCase):
    def test_c3_checks_the_open_block(self):
        cols, rows = open_block()
        self.assertEqual((c3.OPEN_COLS[0], c3.OPEN_COLS[-1]), cols)
        self.assertEqual((c3.OPEN_ROWS[0], c3.OPEN_ROWS[-1]), rows)

    def test_picture_mjs_draws_the_open_block(self):
        text = read(ROOT, 'tools/devmap/picture.mjs')

        def find(pattern):
            m = re.search(pattern, text)
            self.assertTrue(m, f'picture.mjs is written differently now: mend this test ({pattern})')
            return m
        for (first, last), count, v, side, size, place in zip(open_block(), ('COLS', 'ROWS'), 'cr', 'xy', 'wh', ('left', 'top')):
            n = int(find(rf'const {count} = (\d+);')[1])
            self.assertEqual(n, last - first + 1, count)
            origin = find(rf'const ORIGIN = \{{.*?\b{side}: -(?:(\d+) \* )?TILE\.{size}')
            self.assertEqual(-int(origin[1] or 1), first, f'ORIGIN.{side}')
            loop = find(rf'let {v} = (-?\d+); {v} < {count} - (\d+);')
            self.assertEqual((int(loop[1]), n - int(loop[2]) - 1), (first, last), f'the loop over {count}')
            self.assertEqual(-int(find(rf'{place}: \({v} \+ (\d+)\) \* TILE\.{size}')[1]), first, place)


class Readme(unittest.TestCase):
    def test_both_tools_have_a_section(self):
        heads = [line for line in read(HERE, 'README.md').splitlines() if line.startswith('#')]
        for tool in ('extend_col.py', 'join_meter.py'):
            self.assertTrue(any(tool in h for h in heads), f'README.md has no section for {tool}')


if __name__ == '__main__':
    unittest.main()
