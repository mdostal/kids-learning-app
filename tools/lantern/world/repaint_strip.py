"""Repaint the smeared strips that check C3 finds along the tile joins.

usage: repaint_strip.py [--block] [--apply] [--dry]   (run from the working folder that holds tiles/)
For each strip c3.py flags in tiles/ (the 3 x 3 launch block only with --block), the painter gets a 768 x 432 crop
across the join and repaints the smear so the picture runs on across the line. Only a feathered band on the smeared
side is kept: DEPTH px into the tile, the strip and MARGIN px either side, so the neighbour tile does not change.
Each strip goes to out/strip-<tile>-<edge>-<at>/: fixed.png (the whole tile), compare.jpg (before above, after below)
and the C3 result for that join. --apply copies a tile into tiles/ when C3 passes on all of its joins (the first
version is kept in backup/). --dry lists the strips and paints nothing. Then build.py, c3.py and test_c3.py.
"""
import os, shutil, subprocess, sys
import numpy as np
from PIL import Image
import c3

TW, TH = 1376, 768
BOX_W, BOX_H = 768, 432
DEPTH, FEATHER, MARGIN = 72, 32, 24
HERE = os.path.dirname(os.path.abspath(__file__))
NEIGHBOUR = {'top': (0, -1), 'bottom': (0, 1), 'left': (-1, 0), 'right': (1, 0)}
SIDE = {'top': 'below', 'bottom': 'above', 'left': 'to the right of', 'right': 'to the left of'}


def pair(tiles, tile, edge):
    """The tile and its neighbour side by side as one picture, the join line, and where the tile starts in it."""
    c, r = tile
    dc, dr = NEIGHBOUR[edge]
    t, n = tiles[(c, r)], tiles[(c + dc, r + dr)]
    if dr:
        img = np.concatenate([n, t] if dr < 0 else [t, n], 0)
        return img, (TH, None), (TH if dr < 0 else 0, 0)
    img = np.concatenate([n, t] if dc < 0 else [t, n], 1)
    return img, (None, TW), (0, TW if dc < 0 else 0)


def mask(shape, edge, at, width):
    """1 on the smeared band of the tile (rows or columns 0..DEPTH from the join, the strip +- MARGIN), feathered."""
    h, w = shape
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = {'top': y, 'bottom': h - 1 - y, 'left': x, 'right': w - 1 - x}[edge]  # distance from the join
    along = x if edge in ('top', 'bottom') else y
    out = np.clip((DEPTH + FEATHER - d) / FEATHER, 0, 1)
    gap = np.maximum(at - MARGIN - along, along - (at + width + MARGIN))
    return out * np.clip(1 - gap / FEATHER, 0, 1)


def repaint(tiles, s):
    tile, edge, at, width = tuple(s['tile']), s['edge'], s['at'], s['width']
    out = f"out/strip-{c3.name(tile)}-{edge}-{at}"
    os.makedirs(out, exist_ok=True)
    img, (jy, jx), (ty, tx) = pair(tiles, tile, edge)
    # the crop: centred on the strip, across the join
    mid = at + width // 2
    cy, cx = (jy, mid + tx) if jy else (mid + ty, jx)
    y0 = int(np.clip(cy - BOX_H // 2, 0, img.shape[0] - BOX_H))
    x0 = int(np.clip(cx - BOX_W // 2, 0, img.shape[1] - BOX_W))
    crop = img[y0:y0 + BOX_H, x0:x0 + BOX_W]
    Image.fromarray(np.uint8(crop)).save(f'{out}/crop.png')
    line = 'horizontal' if jy else 'vertical'
    open(f'{out}/prompt.txt', 'w').write(
        f'This picture is one painting with a {line} line across the middle where two parts meet. Just {SIDE[edge]} '
        'that line, in the middle of the picture, the trees, snow and ground are smeared into thin streaks, as if '
        'the paint was dragged. Repaint only that smeared band so everything continues naturally across the line, '
        'in the same style, with no streaks and no visible line. Everything else stays exactly as it is: same '
        'buildings, trees, paths, water, light, camera, size and position of everything. No writing.')
    subprocess.run(['sh', os.path.join(HERE, 'gen.sh'), 'gemini-3-pro-image', f'{out}/prompt.txt', '1K', out, 'strip',
                    f'{out}/crop.png'], capture_output=True)
    got = next((f'{out}/strip-01.{e}' for e in ('jpg', 'png') if os.path.exists(f'{out}/strip-01.{e}')), None)
    if not got:
        print(c3.name(tile), edge, at, 'the painter returned nothing; see', out)
        return None
    new = np.asarray(Image.open(got).convert('RGB').resize((BOX_W, BOX_H), Image.LANCZOS), np.float32)
    new -= (new - crop).reshape(-1, 3).mean(0)  # the painter shifts colour a little; match the crop
    # back into the tile: only the band on the smeared side
    t = tiles[tile].copy()
    ys, xs = slice(max(y0 - ty, 0), min(y0 + BOX_H - ty, TH)), slice(max(x0 - tx, 0), min(x0 + BOX_W - tx, TW))
    part = new[ys.start + ty - y0:ys.stop + ty - y0, xs.start + tx - x0:xs.stop + tx - x0]
    m = mask((TH, TW), edge, at, width)[ys, xs][..., None]
    t[ys, xs] = t[ys, xs] * (1 - m) + part * m
    t = np.clip(t, 0, 255)
    Image.fromarray(np.uint8(t)).save(f'{out}/fixed.png')
    after, _, _ = pair({**tiles, tile: t}, tile, edge)
    Image.fromarray(np.uint8(np.concatenate([crop, after[y0:y0 + BOX_H, x0:x0 + BOX_W]], 0))).save(f'{out}/compare.jpg')
    left = [b for b in c3.check({**tiles, tile: t}) if tuple(b['tile']) == tile and b['edge'] == edge and b['at'] < at + width and b['at'] + b['width'] > at]
    open(f'{out}/c3.txt', 'w').write('ok\n' if not left else ''.join(f"{b['edge']} {b['at']}\n" for b in left))
    print(c3.name(tile), edge, at, 'C3', 'ok' if not left else f'still fails: {left}', '->', out)
    return t if not left else None


def main(argv):
    tiles = c3.load_working('tiles')
    bad = c3.check(tiles, c3.LAUNCH_BLOCK, c3.LAUNCH_BLOCK) if '--block' in argv else c3.check(tiles)
    print(len(bad), 'smeared strips')
    for s in bad:
        print(' ', c3.name(s['tile']), s['edge'], s['at'])
    if '--dry' in argv:
        return 0
    # a strip longer than fits in one crop (with its margins) is painted in pieces
    most = BOX_W - 2 * (MARGIN + FEATHER)
    bad = [{**s, 'at': s['at'] + i * s['width'] // n, 'width': (i + 1) * s['width'] // n - i * s['width'] // n}
           for s in bad for n in [-(-s['width'] // most)] for i in range(n)]
    failed = 0
    for s in bad:
        tile = tuple(s['tile'])
        t = repaint(tiles, s)
        if t is None:
            failed += 1
            continue
        tiles[tile] = t  # later strips on the same tile build on this one
        if '--apply' in argv:
            dst = f'tiles/{tile[0]}_{tile[1]}.png'
            os.makedirs('backup', exist_ok=True)
            keep = f'backup/{tile[0]}_{tile[1]}.png'
            if not os.path.exists(keep):
                shutil.copy(dst, keep)
            Image.fromarray(np.uint8(t)).save(dst)
    print(f'{failed} strips still fail: paint them again (each run is a new take) or fix by hand' if failed else 'all strips pass C3')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
