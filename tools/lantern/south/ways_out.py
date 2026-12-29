#!/usr/bin/env python3
"""Make the open archway to the outside for the rooms whose only door leads to the room before them (ow-04, triage t-135).

usage: python3 tools/lantern/south/ways_out.py [--review <file.png>]        (needs numpy and pillow)

Nothing is generated. The frame is the wooden frame round Paper Porch's own door (places/paper-porch.jpg), made
shorter; through it shows the painted map just by the sign the room belongs to, with that sign standing in it. A
closed door with a round window leads to the next room, an open archway with daylight and the sign leads outside.
Writes public/assets/lantern/places/way-out-<sign>.webp, 2 px for each design px (src/core/lantern/places.ts, `wayOutside`).
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
ART = ROOT / 'public/assets/lantern'
W, H = 1376, 768
K = 2  # the room pictures have 2 px for each design px
# The door in Paper Porch (design px): the frame's outside and the opening, each an arch over straight sides.
OUT = {'left': 20, 'right': 224, 'top': 207, 'spring': 330}
OPEN = {'left': 48, 'right': 200, 'top': 242, 'spring': 338}
FOOT = 492  # the frame is cut off here, so the archway is lower than a door
SIZE = (252, 340)
# Which part of the painted map shows (its left and top edge and how wide, painting px).
VIEWS = {'words': (-742, 1650, 270), 'shapes': (520, 1690, 270), 'mail': (-262, 655, 270)}


def arch(size, a, x0, y0, s):
    k = 4
    im = Image.new('L', (size[0] * k, size[1] * k))
    d = ImageDraw.Draw(im)
    p = lambda x, y: ((x - x0) * s * k, (y - y0) * s * k)
    d.ellipse([p(a['left'], a['top']), p(a['right'], 2 * a['spring'] - a['top'])], fill=255)
    d.rectangle([p(a['left'], a['spring']), p(a['right'], FOOT + 200)], fill=255)
    return im.resize(size, Image.LANCZOS)


def painting(x, y, w, h):
    out = Image.new('RGB', (w, h))
    for row in range(y // H, (y + h - 1) // H + 1):
        for col in range(x // W, (x + w - 1) // W + 1):
            t = Image.open(ART / f'worlds/tiles2x/c{col}r{row}.webp').convert('RGB')
            s = t.width // W
            box = (max(x, col * W), max(y, row * H), min(x + w, (col + 1) * W), min(y + h, (row + 1) * H))
            cut = t.crop([int(v) for v in ((box[0] - col * W) * s, (box[1] - row * H) * s, (box[2] - col * W) * s, (box[3] - row * H) * s)])
            out.paste(cut.resize((box[2] - box[0], box[3] - box[1]), Image.LANCZOS), (box[0] - x, box[1] - y))
    return out


def way_out(sign):
    pad = 4
    x0, y0, x1 = OUT['left'] - pad, OUT['top'] - pad, OUT['right'] + pad
    s = SIZE[0] / (x1 - x0)
    size = (SIZE[0], round((FOOT - y0) * s))
    room = Image.open(ART / 'places/paper-porch.jpg').convert('RGB')
    frame = room.crop([v * K for v in (x0, y0, x1, FOOT)]).resize(size, Image.LANCZOS)
    frame = ImageEnhance.Brightness(frame).enhance(1.12)
    opening = arch(size, OPEN, x0, y0, s)
    left, top, right = [round(v) for v in ((OPEN['left'] - x0) * s, (OPEN['top'] - y0) * s, (OPEN['right'] - x0) * s)]
    w, h = right - left, size[1] - top
    vx, vy, vw = VIEWS[sign]
    view = painting(vx, vy, vw, round(vw * h / w)).resize((w, h), Image.LANCZOS)
    view = ImageEnhance.Brightness(view).enhance(1.06)
    post = Image.open(ART / f'signs/{sign}.webp').convert('RGBA')
    k = min(w * 0.78 / post.width, h * 0.62 / post.height)
    post = post.resize((round(post.width * k), round(post.height * k)), Image.LANCZOS)
    at = ((w - post.width) // 2, h - post.height - round(h * 0.07))
    shade = Image.new('L', (w, h))
    ImageDraw.Draw(shade).ellipse([w * 0.26, at[1] + post.height - 10, w * 0.74, at[1] + post.height + 6], fill=90)
    view.paste((40, 60, 40), (0, 0), shade.filter(ImageFilter.GaussianBlur(4)))
    view.paste(post, at, post)
    # The frame throws a little shade on what is just behind it.
    inner = Image.new('RGB', size)
    inner.paste(view, (left, top))
    edge = opening.filter(ImageFilter.GaussianBlur(7)).point(lambda v: max(0, min(255, int((v - 128) * 2))))
    inner = Image.composite(inner, ImageEnhance.Brightness(inner).enhance(0.62), edge)
    frame.paste(inner, (0, 0), opening)
    out = frame.convert('RGBA')
    out.putalpha(arch(size, OUT, x0, y0, s))
    return out


def main():
    made = []
    for sign in VIEWS:
        im = way_out(sign)
        file = ART / f'places/way-out-{sign}.webp'
        im.save(file, 'WEBP', quality=84, method=6)
        print(file.relative_to(ROOT), im.size, file.stat().st_size)
        made.append(im)
    if '--review' in sys.argv:
        sheet = Image.new('RGB', (sum(i.width + 20 for i in made), made[0].height), (120, 80, 60))
        x = 0
        for im in made:
            sheet.paste(im, (x, 0), im)
            x += im.width + 20
        sheet.save(sys.argv[sys.argv.index('--review') + 1])


main()
