#!/usr/bin/env python3
"""Make the pictures for the ways out of the painted rooms (ow-04 triage t-135, ow-06).

usage: python3 tools/lantern/south/ways_out.py [--review <file.png>]        (needs numpy and pillow)

Nothing is generated; everything is cut from paintings the game has. Writes to public/assets/lantern/places/:

- arch-rooms.webp: what stands in the arch that leads to each room, all on one sheet, so that a first visit asks for one
  file and not for one per room. For each room the most telling thing in its painting (ROOMS below), upright, with that
  thing in the middle: the game fills an opening with it and cuts off what does not fit (src/scenes/lantern/archPicture.ts),
  a tall slit for a door that is painted narrow, a wider piece for the small arch. Where each one is on the sheet goes to
  src/core/lantern/archCells.ts.
- arch-frame.webp: the wooden frame of the small arch that stands on the floor of a room, empty. It is the frame
  round Paper Porch's own door, made shorter.
- way-out-<sign>.webp: the painted land by that sign with the sign in it, for a way outside that does not look like one.

It also keeps their records in public/assets/lantern/manifest.json. A room that is painted again: run it again.
"""

import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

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
VIEWS = {'shapes': (520, 1690, 270)}
VIEW_SIZE = (200, 440)
# The most telling thing of each room: the middle of the piece and its width and height (design px of the painting).
ROOMS = {
    'big-letters-cabin': (412, 298, 186, 440, 'the sun and the ladybug'),
    'little-letters-garden-room': (355, 440, 200, 480, 'the snail on its pot'),
    'loop-lane-attic': (690, 450, 190, 400, 'the crown on its cushion'),
    'paper-porch': (860, 385, 180, 400, 'the red mailbox'),
    'reading-cabin': (385, 400, 180, 400, 'the bee at the window'),
    'sprout-patch-shed': (298, 400, 160, 400, 'the flower with a face'),
    'block-bridge-playroom': (445, 400, 170, 420, 'the colour wheel'),
    'picture-pond-clearing': (358, 465, 165, 380, 'the frog by the pond'),
    'word-tree-library': (325, 415, 180, 370, 'the little tree before the books'),
    'tide-pools-hut': (262, 440, 200, 380, 'the red crab'),
    'hop-dock': (546, 270, 112, 500, 'the parrot on its post'),
    'number-pier': (488, 285, 140, 300, 'the striped buoy'),
    'shape-shop': (435, 330, 250, 520, 'the striped awning'),
    'leafy-trail': (868, 400, 200, 420, 'the tree of four seasons'),
    'firefly-glen': (430, 450, 160, 370, 'the jar of fireflies'),
    'cloud-meadow-sky': (490, 420, 170, 380, 'the pinwheel on its cloud'),
    'music-pond': (392, 480, 215, 440, 'the xylophone'),
    'christmas-living-room': (388, 350, 236, 560, 'the lit tree'),
    'gingerbread-lane': (855, 425, 180, 430, 'the gingerbread house'),
    'snow-yard': (462, 410, 220, 480, 'the snowman'),
    'hanukkah-dining-room': (590, 365, 180, 400, 'the menorah in the window'),
    'window-street': (742, 410, 220, 780, 'the big dreidel'),
    'kwanzaa-family-room': (366, 415, 180, 380, 'the kinara'),
    'harvest-yard': (730, 435, 210, 420, 'the corn'),
}
ROOM_WIDTH = 200
SHEET_COLUMNS = 10
QUALITY = 70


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


def frame():
    pad = 4
    x0, y0, x1 = OUT['left'] - pad, OUT['top'] - pad, OUT['right'] + pad
    s = SIZE[0] / (x1 - x0)
    size = (SIZE[0], round((FOOT - y0) * s))
    room = Image.open(ART / 'places/paper-porch.webp').convert('RGB')
    out = room.crop([v * K for v in (x0, y0, x1, FOOT)]).resize(size, Image.LANCZOS)
    # The door's knob stands in front of the right side: that side is the left one mirrored.
    out.paste(ImageOps.mirror(out.crop((0, 0, size[0] // 2, size[1]))), (size[0] - size[0] // 2, 0))
    out = ImageEnhance.Brightness(out).enhance(1.12).convert('RGBA')
    out.putalpha(ImageChops.subtract(arch(size, OUT, x0, y0, s), arch(size, OPEN, x0, y0, s)))
    print('the opening in the frame (fractions of its size):', *[round(v, 3) for v in ((OPEN['left'] - x0) * s / size[0], (OPEN['top'] - y0) * s / size[1], (OPEN['right'] - x0) * s / size[0], (OPEN['spring'] - y0) * s / size[1])])
    return out


def way_out(sign):
    w, h = VIEW_SIZE
    vx, vy, vw = VIEWS[sign]
    view = painting(vx, vy, vw, round(vw * h / w)).resize((w, h), Image.LANCZOS)
    view = ImageEnhance.Brightness(view).enhance(1.06)
    post = Image.open(ART / f'signs/{sign}.webp').convert('RGBA')
    k = min(w * 0.86 / post.width, h * 0.62 / post.height)
    post = post.resize((round(post.width * k), round(post.height * k)), Image.LANCZOS)
    at = ((w - post.width) // 2, h - post.height - round(h * 0.07))
    shade = Image.new('L', (w, h))
    ImageDraw.Draw(shade).ellipse([w * 0.26, at[1] + post.height - 10, w * 0.74, at[1] + post.height + 6], fill=90)
    view.paste((40, 60, 40), (0, 0), shade.filter(ImageFilter.GaussianBlur(4)))
    view.paste(post, at, post)
    return view


def room(name):
    cx, cy, w, h, _ = ROOMS[name]
    im = Image.open(ART / f'places/{name}.webp').convert('RGB')
    box = [v * K for v in (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)]
    assert box[0] >= 0 and box[1] >= 0 and box[2] <= im.width and box[3] <= im.height, name
    im = im.crop([round(v) for v in box]).resize((ROOM_WIDTH, round(ROOM_WIDTH * h / w)), Image.LANCZOS)
    return ImageEnhance.Brightness(im).enhance(1.08)


def sheet_of_rooms():
    """Every room's piece on one sheet, the tallest first and each in the shortest column; and where each one is."""
    pieces = sorted(((name, room(name)) for name in ROOMS), key=lambda p: (-p[1].height, p[0]))
    foot = [0] * SHEET_COLUMNS
    cells = {}
    for name, im in pieces:
        col = foot.index(min(foot))
        cells[name] = [col * ROOM_WIDTH, foot[col], im.width, im.height]
        foot[col] += im.height
    out = Image.new('RGB', (SHEET_COLUMNS * ROOM_WIDTH, max(foot)))
    for name, im in pieces:
        out.paste(im, tuple(cells[name][:2]))
    return out, dict(sorted(cells.items()))


def main():
    made = {f'way-out-{sign}': (way_out(sign), f'What shows through an open archway that leads outside but does not look like it (Number Pier): the painted map by the {sign} sign with that sign (ow-06).', ['public/assets/lantern/worlds/tiles2x/c0r2.webp', f'public/assets/lantern/signs/{sign}.webp']) for sign in VIEWS}
    made['arch-frame'] = (frame(), 'The frame of the small arch to another room, empty: the wooden door frame of Paper Porch, shorter (ow-06).', ['public/assets/lantern/places/paper-porch.webp'])
    rooms, cells = sheet_of_rooms()
    things = '; '.join(f'{name}: {thing}' for name, (*_, thing) in ROOMS.items())
    made['arch-rooms'] = (rooms, f'What the arch that leads to each room shows, on one sheet (ow-06). {things}.', [f'public/assets/lantern/places/{name}.webp' for name in ROOMS])
    lines = ',\n'.join(f'  \'{name}\': {json.dumps(cell)}' for name, cell in cells.items())
    (ROOT / 'src/core/lantern/archCells.ts').write_text(
        '/** Where each room\'s picture is on places/arch-rooms.webp: left, top, width, height. Written by tools/lantern/south/ways_out.py. */\n'
        'export const ARCH_CELLS: Readonly<Record<string, readonly number[]>> = {\n' + lines + ',\n};\n')
    path = ART / 'manifest.json'
    manifest = json.loads(path.read_text())
    assets = manifest['files']
    for old in [k for k in assets if k.startswith(('places/way-out-', 'places/arch-')) and Path(k).stem not in made]:
        del assets[old]
        (ART / old).unlink(missing_ok=True)
    total = 0
    for name, (im, notes, sources) in made.items():
        file = ART / f'places/{name}.webp'
        im.save(file, 'WEBP', quality=QUALITY, method=6)
        total += file.stat().st_size
        print(file.relative_to(ROOT), im.size, file.stat().st_size)
        key = f'places/{name}.webp'
        assets[key] = {
            'kind': 'prop',
            'provider': 'derived (the paintings it is cut from; nothing new generated)',
            'model': 'gemini-3-pro-image',
            'approved_by': None,
            'created_at': assets.get(key, {}).get('created_at', '2026-12-29T19:00:00Z'),
            'size': f'{im.width}x{im.height}',
            'prompt': 'none of its own: put together from paintings the game has by tools/lantern/south/ways_out.py',
            'notes': notes,
            'sources': sources,
        }
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')
    print(len(made), 'files,', total, 'bytes')
    if '--review' in sys.argv:
        images = [im for im, *_ in made.values()]
        cols, high, wide = 2, max(i.height for i in images) + 12, max(i.width for i in images) + 10
        sheet = Image.new('RGB', (cols * wide, -(-len(images) // cols) * high), (120, 80, 60))
        for i, im in enumerate(images):
            sheet.paste(im, (i % cols * wide, i // cols * high), im if im.mode == 'RGBA' else None)
        sheet.save(sys.argv[sys.argv.index('--review') + 1])


main()
