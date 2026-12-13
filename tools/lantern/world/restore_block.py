"""Restore a 3 x 3 block of finished tiles: the painter repaints it in four 2 x 2 windows, and one master is composed.

usage (from the working folder that holds tiles/<col>_<row>.png):
  restore_block.py paint [takes]        paint every window `takes` times (default 3) into out/restore/w<c>_<r>/take<n>.jpg
  restore_block.py review               drift of every take and an overview picture of each, in out/restore/review/
  restore_block.py compose <c,r=take>.. compose the master from one take per window, e.g. -1,-1=2 0,-1=1 -1,0=3 0,0=1
                                        writes out/restore/master.png (twice the tile size), cuts.jpg, changed/ and
                                        the working tiles restored/<col>_<row>.png (small) and restored2x/ (large)
                                        keep=<c,r>@<x>,<y> (any number): at that spot (block pixels at tile size, from
                                        the block's top-left) use that window's paint, when one take mended it better

Why: pasting a new window over finished tiles and blending the difference on the join line left streaks and ghosts
(playtest 2026-12-12). Here every inside join of the block lies inside a window, so the painter paints across it.
The windows overlap on whole tiles; in an overlap the two pictures are cut where they agree best, through the middle
of tiles and never along a join. Each window comes back at 4K, twice the tile size, so the master is sharper too.

BLOCK_C0 / BLOCK_R0 (default -1, -1) name the block's top-left cell.
"""
import os, subprocess, sys
import numpy as np
from PIL import Image

TW, TH = 1376, 768
S = 2  # the master is this many times the tile size
C0, R0 = int(os.environ.get('BLOCK_C0', '-1')), int(os.environ.get('BLOCK_R0', '-1'))
WINDOWS = [(C0, R0), (C0 + 1, R0), (C0, R0 + 1), (C0 + 1, R0 + 1)]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = 'out/restore'
FEATHER = 12       # px in the master, either side of a cut
DRIFT_LIMIT = 6    # px at tile size; signs and paths are placed in painting pixels
PROMPT = """This is part of one large isometric painting of a toy-like miniature world for a children's game, seen from above.

It was assembled from separate pieces and the places where pieces meet are damaged. Restore it into one clean, continuous painting.

Fix every one of these defects wherever it appears:
- thin vertical or horizontal streaks, as if wet paint was dragged (on trees, rocks, snow, sand)
- trees, benches or rocks that look doubled, ghosted, sliced into bands or half transparent
- straight hazy lines, faint rectangles and misty bands across snow, sand, grass or water
- blurry, foggy transitions between snow, grass and sand: make each a crisp natural edge of snow lying on the ground
- any object cut off in a straight line: complete it

Keep everything else exactly as it is: every building, sign post, tree, path of footprints and stepping stones, fence, stall and rock stays at exactly the same position and the same size. Same camera, same soft warm light, same clay and felt toy style, same colours. Do not add or remove buildings or paths. No writing, no letters, no people, no animals, no borders.
Render it sharp and richly detailed: crisp edges on roofs, planks, stones, fruit and branches, fine felt and clay texture.
"""


def tile(c, r):
    return Image.open(f'tiles/{c}_{r}.png').convert('RGB')


def window(c0, r0):
    im = Image.new('RGB', (TW * 2, TH * 2))
    for i in (0, 1):
        for j in (0, 1):
            im.paste(tile(c0 + i, r0 + j), (i * TW, j * TH))
    return im


def wdir(c0, r0):
    return f'{OUT}/w{c0}_{r0}'


def paint(takes):
    os.makedirs(OUT, exist_ok=True)
    open(f'{OUT}/prompt.txt', 'w').write(PROMPT)
    jobs = []
    for c0, r0 in WINDOWS:
        d = wdir(c0, r0)
        os.makedirs(d, exist_ok=True)
        if not os.path.exists(f'{d}/source.png'):  # the takes on disk were painted from this picture: never swap it under them
            window(c0, r0).save(f'{d}/source.png')
        for t in range(1, takes + 1):
            if os.path.exists(f'{d}/take{t}.jpg'):
                continue
            jobs.append((d, t, subprocess.Popen(['sh', os.path.join(HERE, 'gen.sh'), 'gemini-3-pro-image', f'{OUT}/prompt.txt', '4K',
                                                 f'{d}/raw{t}', 'take', f'{d}/source.png'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)))
    for d, t, p in jobs:
        p.wait()
        got = next((f'{d}/raw{t}/take-01.{e}' for e in ('jpg', 'png') if os.path.exists(f'{d}/raw{t}/take-01.{e}')), None)
        if got:
            Image.open(got).convert('RGB').save(f'{d}/take{t}.jpg', quality=97)
        print(d, 'take', t, 'ok' if got else 'the painter returned nothing')


def drift(a, b, block=256):
    """Shift in px of each block of b against a (grey float arrays of one size), by phase correlation."""
    out = []
    for y in range(0, a.shape[0] - block + 1, block):
        for x in range(0, a.shape[1] - block + 1, block):
            f = np.fft.fft2(a[y:y + block, x:x + block]) * np.conj(np.fft.fft2(b[y:y + block, x:x + block]))
            f /= np.abs(f) + 1e-6
            i = np.unravel_index(np.fft.ifft2(f).real.argmax(), (block, block))
            out.append(float(np.hypot(*[(v if v < block // 2 else v - block) for v in i])))
    return np.array(out)


def grey(im):
    return np.asarray(im.convert('L'), np.float32)


def review():
    os.makedirs(f'{OUT}/review', exist_ok=True)
    for c0, r0 in WINDOWS:
        d = wdir(c0, r0)
        src = Image.open(f'{d}/source.png')
        t = 1
        while os.path.exists(f'{d}/take{t}.jpg'):
            im = Image.open(f'{d}/take{t}.jpg')
            m = drift(grey(src), grey(im.resize(src.size, Image.LANCZOS)))
            print(f'window {c0},{r0} take {t}: {im.size}, drift median {np.median(m):.1f} max {m.max():.1f} px',
                  'REJECT' if m.max() >= DRIFT_LIMIT else 'ok')
            im.resize((TW, TH), Image.LANCZOS).save(f'{OUT}/review/w{c0}_{r0}-take{t}.jpg', quality=88)
            t += 1
        src.resize((TW, TH), Image.LANCZOS).save(f'{OUT}/review/w{c0}_{r0}-source.jpg', quality=88)


def path(err):
    """Least-error path across err (length, width): one position per step along, moving at most one sideways."""
    L, W = err.shape
    acc = err.astype(np.float64)
    back = np.zeros((L, W), np.int8)
    for i in range(1, L):
        p = acc[i - 1]
        cand = np.stack([np.r_[np.inf, p[:-1]], p, np.r_[p[1:], np.inf]])  # from w-1, w, w+1
        k = cand.argmin(0)
        acc[i] += cand[k, np.arange(W)]
        back[i] = k - 1
    w = np.zeros(L, int)
    w[-1] = int(acc[-1].argmin())
    for i in range(L - 1, 0, -1):
        w[i - 1] = np.clip(w[i] + back[i, w[i]], 0, W - 1)
    return w


def smooth(e, n=15):
    k = np.ones(n, np.float32) / n
    e = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 0, e)
    return np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 1, e)


def merge(a, b, lo, hi, cuts, offset, keep=()):
    """a and b: float pictures of one size that both hold the columns lo..hi. Left of the cut a, right of it b.
    The cut stays in the middle 90% of lo..hi. `keep` lists (row, column, 'a' or 'b'): the cut must leave that
    spot, and 120 px around it, in the named picture. Returns the merged picture; records the cut in `cuts`."""
    q = (hi - lo) // 20
    x0, x1 = lo + q, hi - q
    err = smooth(np.abs(a[:, x0:x1] - b[:, x0:x1]).sum(2)) + 1.0
    R = 120 * S
    for row, col, side in keep:
        rows = slice(max(row - R, 0), row + R)
        if side == 'a':
            err[rows, :min(max(col + R - x0, 0), err.shape[1] - 1)] = 1e6   # the cut must run right of the spot
        else:
            err[rows, max(col - R - x0, 1):] = 1e6   # the cut must run left of it
    cut = path(err) + x0
    for row, col, side in keep:  # a hint the cut could not honour is an error, not a quiet miss
        near = cut[max(row - R, 0):row + R]
        ok = near.min() > col if side == 'a' else near.max() < col
        if not ok:
            sys.exit(f'keep hint at row {row}, column {col} (picture {side}) was not honoured: the cut crosses it. Move the hint or pick another take.')
    x = np.arange(a.shape[1])[None, :]
    alpha = np.clip((x - cut[:, None]) / FEATHER * 0.5 + 0.5, 0, 1)[..., None]
    cuts.append((offset, cut))
    return a * (1 - alpha) + b * alpha


def load_take(c0, r0, t):
    d = wdir(c0, r0)
    im = Image.open(f'{d}/take{t}.jpg').convert('RGB')
    if im.size != (TW * 2 * S, TH * 2 * S):
        im = im.resize((TW * 2 * S, TH * 2 * S), Image.LANCZOS)
    a = np.asarray(im, np.float32)
    src = np.asarray(Image.open(f'{d}/source.png').resize(im.size, Image.BICUBIC), np.float32)
    return a - (a - src).reshape(-1, 3).mean(0)  # the painter shifts colour a little; match the source overall


def compose(picks, keep=()):
    """keep: (window cell, x, y) in block pixels at tile size: use that window's paint at that spot."""
    W, H = TW * S, TH * S
    spots = [(w, x * S, y * S) for w, x, y in keep]
    for w, x, y in spots:  # the spot must lie where its window overlaps the others it is merged with
        wx, wy = (w[0] - C0) * W, (w[1] - R0) * H
        assert wx <= x < wx + 2 * W and wy <= y < wy + 2 * H, f'{w} does not cover the spot'
    left_col, top_row = {WINDOWS[0], WINDOWS[2]}, {WINDOWS[0], WINDOWS[1]}
    A, B, C, D = (load_take(c, r, picks[(c, r)]) for c, r in WINDOWS)
    cuts_v, cuts_h = [], []
    # a row of windows: left one covers columns 0..2W, right one W..3W of the block; both hold W..2W
    def row(left, right, y, cells):
        la = np.zeros((2 * H, 3 * W, 3), np.float32); la[:, :2 * W] = left; la[:, 2 * W:] = right[:, W:]
        rb = np.zeros((2 * H, 3 * W, 3), np.float32); rb[:, W:] = right; rb[:, :W] = left[:, :W]
        k = [(py - y, px, 'a' if w in left_col else 'b') for w, px, py in spots if w in cells and W <= px < 2 * W]
        return merge(la, rb, W, 2 * W, cuts_v, y, k)
    top, bottom = row(A, B, 0, top_row), row(C, D, H, set(WINDOWS) - top_row)
    ta = np.zeros((3 * H, 3 * W, 3), np.float32); ta[:2 * H] = top; ta[2 * H:] = bottom[H:]
    bb = np.zeros((3 * H, 3 * W, 3), np.float32); bb[H:] = bottom; bb[:H] = top[:H]
    k = [(px, py, 'a' if w in top_row else 'b') for w, px, py in spots if H <= py < 2 * H]
    m = merge(ta.transpose(1, 0, 2), bb.transpose(1, 0, 2), H, 2 * H, cuts_h, 0, k).transpose(1, 0, 2)
    master = Image.fromarray(np.uint8(np.clip(m, 0, 255) + 0.5))
    master.save(f'{OUT}/master.png')
    # the cuts, drawn on a small copy
    k = 4
    small = np.asarray(master.resize((3 * W // k, 3 * H // k), Image.LANCZOS)).copy()
    for y, cut in cuts_v:
        for i, x in enumerate(cut):
            small[min((y + i) // k, small.shape[0] - 1), max(x // k - 1, 0):x // k + 2] = (255, 0, 255)
    for _, cut in cuts_h:
        for i, y in enumerate(cut):
            small[max(y // k - 1, 0):y // k + 2, min(i // k, small.shape[1] - 1)] = (0, 255, 255)
    for j in (1, 2):
        small[j * H // k, ::6] = (255, 255, 0); small[::6, j * W // k] = (255, 255, 0)
    Image.fromarray(small).save(f'{OUT}/cuts.jpg', quality=90)
    # gates against the source tiles
    source = Image.new('RGB', (3 * TW, 3 * TH))
    for i in range(3):
        for j in range(3):
            source.paste(tile(C0 + i, R0 + j), (i * TW, j * TH))
    low = master.resize(source.size, Image.LANCZOS)
    d = drift(grey(source), grey(low))
    failed = d.max() >= DRIFT_LIMIT
    print(f'drift against the source: median {np.median(d):.1f}, max {d.max():.1f} px;', 'FAIL' if failed else 'ok')
    from PIL import ImageFilter
    blur = lambda im: np.asarray(im.filter(ImageFilter.GaussianBlur(6)), np.float32)
    diff = np.abs(blur(source) - blur(low)).sum(2)
    n = 64
    blocks = sorted(((float(diff[y:y + n, x:x + n].mean()), x, y) for y in range(0, 3 * TH - n + 1, n) for x in range(0, 3 * TW - n + 1, n)), reverse=True)
    os.makedirs(f'{OUT}/changed', exist_ok=True)
    seen = []
    for v, x, y in blocks:
        if any(abs(x - sx) < 320 and abs(y - sy) < 240 for sx, sy in seen):
            continue
        seen.append((x, y))
        box = (max(x - 288, 0), max(y - 208, 0), min(x + 352, 3 * TW), min(y + 272, 3 * TH))
        pair = Image.new('RGB', ((box[2] - box[0]) * 2 + 8, box[3] - box[1]), 'white')
        pair.paste(source.crop(box), (0, 0)); pair.paste(low.crop(box), (box[2] - box[0] + 8, 0))
        pair.save(f'{OUT}/changed/{len(seen):02d}-x{x}-y{y}.jpg', quality=90)
        if len(seen) == 20:
            break
    print('the 20 most changed spots (source left, restored right):', f'{OUT}/changed/')
    if failed:
        sys.exit(f'things moved by {DRIFT_LIMIT} px or more: no tiles written. Look at {OUT}/changed/ and pick other takes.')
    for size, folder in ((1, 'restored'), (S, 'restored2x')):
        os.makedirs(folder, exist_ok=True)
        pic = master if size == S else low
        for i in range(3):
            for j in range(3):
                pic.crop((i * TW * size, j * TH * size, (i + 1) * TW * size, (j + 1) * TH * size)).save(f'{folder}/{C0 + i}_{R0 + j}.png')
    print('wrote', f'{OUT}/master.png', f'{OUT}/cuts.jpg', 'restored/', 'restored2x/')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'paint':
        paint(int(sys.argv[2]) if len(sys.argv) > 2 else 3)
    elif cmd == 'review':
        review()
    elif cmd == 'compose':
        picks, keep = {}, []
        for a in sys.argv[2:]:
            if a.startswith('keep='):  # keep=<c,r>@<x>,<y>
                cell, at = a[5:].split('@')
                keep.append((tuple(int(v) for v in cell.split(',')), *(int(v) for v in at.split(','))))
                continue
            cell, t = a.split('=')
            picks[tuple(int(v) for v in cell.split(','))] = int(t)
        assert set(picks) == set(WINDOWS), f'name one take for each of {WINDOWS}'
        compose(picks, keep)
    else:
        sys.exit(__doc__)
