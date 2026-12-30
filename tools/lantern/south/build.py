#!/usr/bin/env python3
"""Cut the school bell and the three ducks out of the painted south (ow-04), so they can move when a child taps them.

usage: python3 tools/lantern/south/build.py [--review <dir>]        (needs numpy and pillow)

At rest nothing of this is drawn: the painting itself shows. While one of them moves, the game lays three things
over the painting (src/scenes/lantern/southThings.ts):
- `bare`: the painting there with the bell or the duck painted out (sky and the tower's floor, or open water),
- the thing itself, on transparency,
- for the bell, `front`: the roof and the post that stand before it, so it swings behind them.

Reads the large tiles the game ships (public/assets/lantern/worlds/tiles2x/c-1r2, c0r2, c1r2) and writes
- public/assets/lantern/props/south-things.webp: all of them on one sheet, 2 px for each painting px,
- src/core/lantern/southThings.json: where each is on the sheet (sheet px) and in the painting (painting px, middle).
Nothing is generated: every pixel is the painting's own or filled in from the pixels round it.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
TILES = ROOT / 'public/assets/lantern/worlds/tiles2x'
SHEET = ROOT / 'public/assets/lantern/props/south-things.webp'
DATA = ROOT / 'src/core/lantern/southThings.json'
S = 2  # sheet px for each painting px
W, H = 1376, 768

# The bell's outline: its left side and rim as painted; its middle is behind the post and its top under the roof.
BELL = [(-955, 1612), (-966, 1614), (-975, 1621), (-980, 1628), (-982, 1639), (-984.4, 1650), (-987.5, 1659), (-992, 1664),
        (-994.7, 1672.5), (-993, 1678), (-987.5, 1682), (-975, 1685.6), (-964, 1688), (-955.6, 1690), (-933, 1690),
        (-922, 1688.5), (-916, 1684), (-915, 1676), (-920, 1662), (-924, 1650), (-928, 1639), (-930, 1628), (-937, 1618), (-944, 1614)]
# The roof and the post in front of the bell.
FRONT = [(-993, 1577), (-982.5, 1605), (-974.4, 1620), (-955.6, 1648), (-955.6, 1712), (-932, 1712), (-932.5, 1667), (-916, 1657.5), (-907.5, 1655), (-890, 1644), (-890, 1577)]
BELL_BOX = (-1008, 1577, -890, 1712)
# The seen parts of the bell: the rest of its outline is filled in between them.
SEEN_LEFT = [(-975, 1621), (-957, 1649), (-957, 1692), (-1000, 1692), (-1000, 1621)]
SEEN_RIGHT = [(-931, 1668), (-917, 1660), (-912, 1660), (-912, 1692), (-931, 1692)]
# Each duck's box (painting px); inside it everything warmer than the water is the duck.
# (box, a point on its body: the duck is what hangs together with that point.)
DUCKS = {'duck-brown': ((1280, 1816, 1356, 1880), (1312, 1860)), 'duck-big': ((1392, 1833, 1488, 1903), (1440, 1880)), 'duckling': ((1346, 1878, 1417, 1930), (1378, 1910))}


def tile(col, row):
    return Image.open(TILES / f'c{col}r{row}.webp').convert('RGB')


def crop(box):
    """A box of the painting at 2 px per painting px, over the tiles it lies on."""
    x0, y0, x1, y1 = box
    out = Image.new('RGB', ((x1 - x0) * S, (y1 - y0) * S))
    for col in range(x0 // W, (x1 - 1) // W + 1):
        out.paste(tile(col, y0 // H), ((col * W - x0) * S, ((y0 // H) * H - y0) * S))
    return np.asarray(out).astype(np.float32)


def poly(points, box, soft=0.8):
    """A polygon (painting px) as a mask over a box, its edge softened a little."""
    k = 4
    im = Image.new('L', ((box[2] - box[0]) * S * k, (box[3] - box[1]) * S * k))
    ImageDraw.Draw(im).polygon([((x - box[0]) * S * k, (y - box[1]) * S * k) for x, y in points], fill=255)
    im = im.resize((im.width // k, im.height // k), Image.LANCZOS).filter(ImageFilter.GaussianBlur(soft))
    return np.asarray(im).astype(np.float32) / 255


def grow(mask, px):
    im = Image.fromarray((mask * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.MaxFilter(px * 2 + 1))).astype(np.float32) / 255


def blur(mask, px):
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(px))).astype(np.float32) / 255


def fill(img, hole, rounds=4000):
    """Fill `hole` in smoothly from the pixels round it (a membrane)."""
    out = img.copy()
    out[hole] = img[~hole].mean(axis=0)
    for _ in range(rounds):
        p = np.pad(out, ((1, 1), (1, 1), (0, 0)), mode='edge')
        mid = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4
        out[hole] = mid[hole]
    return out


def rgba(rgb, alpha):
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 1) * 255]).astype(np.uint8), 'RGBA')


def flood(mask, seed):
    """The part of `mask` that hangs together with the pixel `seed` (x, y)."""
    im = Image.fromarray(mask.astype(np.uint8) * 255).copy()
    ImageDraw.floodfill(im, seed, 128)
    return np.asarray(im) == 128


def bell():
    box = BELL_BOX
    img = crop(box)
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    px, py = xx / S + box[0], yy / S + box[1]
    shape = poly(BELL, box)
    front = poly(FRONT, box, 0.6)
    # The bell: its painted parts, and across the post a straight blend from one to the other.
    seen_l, seen_r = poly(SEEN_LEFT, box, 0) > 0.9, poly(SEEN_RIGHT, box, 0) > 0.9
    inside = poly(BELL, [*box], 0) > 0.98
    body = img.copy()
    left, right = seen_l & inside, seen_r & inside
    body = fill(img, ~(left | right), 3000)
    # Behind it: the sky down to the back rail of the tower, then the rail, then the tower's dark floor.
    hole = grow((shape > 0.02).astype(np.float32), 3) > 0
    rail = 1660 + np.abs(px + 955) * 0.40
    sky = img[(1640 - box[1]) * S, (-1000 - box[0]) * S]
    wood = img[int((1683 - box[1]) * S), int((-1001 - box[0]) * S)]
    floor = img[int((1690.5 - box[1]) * S), int((-985 - box[0]) * S)]
    t = np.clip((py - rail) * S / 2 + 0.5, 0, 1)[..., None]
    u = np.clip((py - rail - 9) * S / 3 + 0.5, 0, 1)[..., None]
    behind = (sky * (1 - t) + wood * t) * (1 - u) + floor * u
    a = blur(hole.astype(np.float32), 1.2)[..., None]
    bare = img * (1 - a) + behind * a
    bare = bare * (1 - front[..., None]) + img * front[..., None]
    return {
        'bell-bare': (rgba(bare, blur(grow((shape > 0.02).astype(np.float32), 4), 1.5)), box),
        'bell': (rgba(body, shape), box),
        'bell-front': (rgba(img, front), box),
    }


def duck(box, seed):
    img = crop(box)
    warm = img[..., 0] - img[..., 2]
    thing = flood(warm > 6, ((seed[0] - box[0]) * S, (seed[1] - box[1]) * S))
    # A dark or shaded patch inside the duck is the duck: only what reaches the edge is water.
    mask = ~flood(np.pad(~thing, 1, constant_values=True), (0, 0))[1:-1, 1:-1]
    mask = mask.astype(np.float32)
    # The other ducks are not water either, and stay as they are painted.
    other = grow(((warm > 6) & (mask < 0.5)).astype(np.float32), 2)
    hole = (grow(mask, 5) > 0) | (other > 0)
    water = fill(img, hole)
    grain = np.random.default_rng(4).normal(0, 1.6, img.shape[:2])[..., None]
    water = np.where(hole[..., None], water + grain, water)
    return rgba(water, blur(grow(mask, 5) * (1 - other), 1.2)), rgba(fill(img, mask < 0.5, 40), blur(mask, 0.7))


def main():
    parts = bell()
    for name, (box, seed) in DUCKS.items():
        parts[f'{name}-bare'], parts[name] = [(im, box) for im in duck(box, seed)]
    # Trim each to what shows, keep its middle in the painting, and stack them on one sheet in two columns.
    frames, x, y, tall, wide = {}, 0, 0, 0, 760
    placed = []
    for name, (im, box) in parts.items():
        l, t, r, b = im.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
        im = im.crop((l, t, r, b))
        if x + im.width > wide:
            x, y, tall = 0, y + tall + 4, 0
        placed.append((im, x, y))
        frames[name] = {'x': x, 'y': y, 'width': im.width, 'height': im.height, 'at': {'x': round(box[0] + (l + r) / 2 / S, 2), 'y': round(box[1] + (t + b) / 2 / S, 2)}}
        x, tall = x + im.width + 4, max(tall, im.height)
    sheet = Image.new('RGBA', (wide, y + tall))
    for im, x, y in placed:
        sheet.paste(im, (x, y))
    sheet.save(SHEET, 'WEBP', quality=84, method=6, exact=False)
    DATA.write_text(json.dumps({'file': 'props/south-things.webp', 'pxPerPainting': S, 'frames': frames}, indent=2) + '\n')
    print(SHEET.relative_to(ROOT), sheet.size, SHEET.stat().st_size)
    if '--review' in sys.argv:
        out = Path(sys.argv[sys.argv.index('--review') + 1])
        back = Image.new('RGBA', sheet.size, (190, 60, 160, 255))
        back.alpha_composite(sheet)
        back.convert('RGB').resize((sheet.width * 2, sheet.height * 2)).save(out / 'south-things.png')


main()
