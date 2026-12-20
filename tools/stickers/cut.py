#!/usr/bin/env python3
"""Cut a painted sheet of free-play stickers into die-cut sticker WebPs (sticker-playscape epic).

usage: cut.py <sheet image> [--only id,id] [--out dir] [--review dir]
       (needs numpy and pillow: `uv run --with numpy --with pillow tools/stickers/cut.py ...`)

The sheet's number is read from its name (sheet-<n>-<ts>.jpg, made by gen.sh). Its stickers are
the ones in content/stickers.json with that `sheet`, each in its `cell` (1 to 9 of a 3x3 grid, left
to right, top to bottom; tools/stickers/prompt.py wrote the prompt the same way).

Each cell is keyed off its flat backdrop (the median of the cell's corners), flood-filled in
from the cell's edges, so cream and white parts inside a thing stay. Parts smaller than 3% of
the biggest are specks and go; bigger ones stay (three crayons are three parts). The thing is
fitted into SIZE px with a cream die-cut edge and a soft warm shadow baked in, so it looks like
a real sticker on any page and WebGL and Canvas draw it the same. Written as
art/stickers/cut/<id>.webp: the app does not load these one by one; tools/stickers/pack.py packs
them into one sheet per place for the app.

--take id=cell cuts a sticker from another cell (a short sheet's second takes). --only cuts just those ids (for a sheet where some cells were rejected and come from another
sheet). It also writes <review dir>/<sheet>-review.png: the cut stickers on bright snow and on
twilight navy, named, for a full-size look before they ship (the review sheet is not shipped).
"""
import argparse
import json
import re
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

REPO = Path(__file__).resolve().parents[2]
SIZE = 256
EDGE = 7          # the cream die-cut edge, px at SIZE
EDGE_COLOR = (255, 251, 242)
SHADOW = {'offset': (2, 4), 'blur': 3.5, 'alpha': 0.32, 'color': (90, 52, 20)}
PAD = EDGE + 8    # room for the edge and the shadow inside the square
SPECK = 0.03      # parts smaller than this share of the biggest are dropped
SNOW, TWILIGHT = (251, 253, 254), (31, 47, 102)


def stickers_on(sheet: int) -> list[dict]:
    cat = json.loads((REPO / 'content/stickers.json').read_text())['stickers']
    return [s for s in cat if s['sheet'] == sheet]


def key_out(cell: Image.Image) -> Image.Image:
    """The thing in a cell, on transparency, trimmed to its box."""
    alpha = key_mask(cell)
    rgba = cell.convert('RGBA')
    rgba.putalpha(alpha)
    box = alpha.point(lambda a: 255 if a > 12 else 0).getbbox()
    return rgba.crop(box)


def key_mask(cell: Image.Image) -> Image.Image:
    """The thing's mask in a cell (L, the cell's size): its backdrop keyed off, specks and neighbours dropped."""
    rgb = np.asarray(cell.convert('RGB'), dtype=np.float32)
    h, w, _ = rgb.shape
    k = max(6, min(h, w) // 40)
    corners = np.concatenate([rgb[:k, :k].reshape(-1, 3), rgb[:k, -k:].reshape(-1, 3), rgb[-k:, :k].reshape(-1, 3), rgb[-k:, -k:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    dist = np.linalg.norm(rgb - bg, axis=2)
    lum = rgb.mean(axis=2)
    bg_lum = float(bg.mean())
    # The backdrop and the soft shadow on it: near the backdrop's colour, or a darker, low-colour
    # version of it (the shadow). On a pale backdrop, shadows are greyish and fairly bright.
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    bg_chroma = float(bg.max() - bg.min())
    if bg_lum > 140:
        # White felt is brighter than the backdrop and a shadow is darker, so only darker greys count as shadow.
        is_bg = (dist < 14.0) | ((chroma < bg_chroma + 20.0) & (lum > bg_lum - 70.0) & (lum < bg_lum - 2.0))
    else:
        # On navy, a shadow is darker navy: same hue, lower light.
        hue = (rgb - rgb.mean(axis=2, keepdims=True)) - (bg - bg.mean())
        is_bg = (dist < 30.0) | ((np.linalg.norm(hue, axis=2) < 26.0) & (lum < bg_lum + 10.0))

    bg_mask = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg[y, x] and not bg_mask[y, x]:
                bg_mask[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg[y, x] and not bg_mask[y, x]:
                bg_mask[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg_mask[ny, nx] and is_bg[ny, nx]:
                bg_mask[ny, nx] = True
                q.append((ny, nx))

    # Backdrop seen through a hole (a life ring, a counting frame): an enclosed patch of almost exactly the
    # backdrop's colour, big enough not to be a stitch, is a hole too.
    hole = (dist < 9.0) & ~bg_mask
    seen = np.zeros((h, w), dtype=bool)
    for sy, sx in zip(*[a.tolist() for a in np.nonzero(hole)]):
        if seen[sy, sx]:
            continue
        patch = [(sy, sx)]
        seen[sy, sx] = True
        i = 0
        while i < len(patch):
            cy, cx = patch[i]
            i += 1
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and hole[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    patch.append((ny, nx))
        if len(patch) > h * w * 0.002:
            for cy, cx in patch:
                bg_mask[cy, cx] = True

    # Parts of the thing; specks go.
    fg = ~bg_mask
    label = np.zeros((h, w), dtype=np.int32)
    sizes = [0]
    ys, xs = np.nonzero(fg)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if label[sy, sx]:
            continue
        n = len(sizes)
        label[sy, sx] = n
        cq: deque[tuple[int, int]] = deque([(sy, sx)])
        count = 0
        while cq:
            cy, cx = cq.popleft()
            count += 1
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not label[ny, nx]:
                    label[ny, nx] = n
                    cq.append((ny, nx))
        sizes.append(count)
    biggest = max(sizes)
    if biggest == 0:
        raise SystemExit('a cell came out empty: check the sheet is 3x3 on a flat backdrop')
    keep = np.array([s >= biggest * SPECK for s in sizes])
    keep[0] = False
    # A part that touches the cell's edge (other than the thing itself) is a neighbour reaching in.
    edge_labels = set(np.unique(np.concatenate([label[0], label[-1], label[:, 0], label[:, -1]])).tolist()) - {0}
    main = int(np.argmax(sizes))
    for n in edge_labels:
        if n != main:
            keep[n] = False
    mask = keep[label]
    return Image.fromarray((mask * 255).astype(np.uint8), mode='L').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))


def die_cut(sprite: Image.Image) -> Image.Image:
    """Fit the thing into SIZE with a cream die-cut edge round it and a soft shadow under the edge."""
    inner = SIZE - 2 * PAD
    scale = inner / max(sprite.size)
    sprite = sprite.resize((max(1, round(sprite.width * scale)), max(1, round(sprite.height * scale))), Image.LANCZOS)
    at = ((SIZE - sprite.width) // 2, (SIZE - sprite.height) // 2 - 1)
    a = Image.new('L', (SIZE, SIZE), 0)
    a.paste(sprite.getchannel('A'), at)
    # A round grow of the outline: blur, then a low threshold, then a soft edge.
    edge = a.filter(ImageFilter.GaussianBlur(EDGE * 0.75)).point(lambda v: 255 if v > 10 else 0).filter(ImageFilter.GaussianBlur(0.9))
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    sh = Image.new('L', (SIZE, SIZE), 0)
    sh.paste(edge, SHADOW['offset'])
    sh = sh.filter(ImageFilter.GaussianBlur(SHADOW['blur'])).point(lambda v: round(v * SHADOW['alpha']))
    shadow = Image.new('RGBA', (SIZE, SIZE), SHADOW['color'] + (0,))
    shadow.putalpha(sh)
    out.alpha_composite(shadow)
    paper = Image.new('RGBA', (SIZE, SIZE), EDGE_COLOR + (0,))
    paper.putalpha(edge)
    out.alpha_composite(paper)
    out.alpha_composite(sprite, at)
    return out


def review(items: list[tuple[str, Image.Image]]) -> Image.Image:
    gap, label = 20, 22
    w = len(items) * (SIZE + gap) + gap
    h = SIZE + 2 * gap + label
    sheet = Image.new('RGBA', (w, 2 * h))
    d = ImageDraw.Draw(sheet)
    for row, bg in enumerate((SNOW, TWILIGHT)):
        sheet.paste(Image.new('RGBA', (w, h), bg + (255,)), (0, row * h))
        for i, (sid, img) in enumerate(items):
            x = gap + i * (SIZE + gap)
            sheet.alpha_composite(img, (x, row * h + gap))
            d.text((x + 4, row * h + gap + SIZE + 4), sid, fill=(120, 120, 120) if row == 0 else (220, 220, 230))
    return sheet


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('sheet')
    ap.add_argument('--only', default='')
    ap.add_argument('--take', default='', help='id=cell,...: cut that sticker from another cell (1 to 9) of the sheet, e.g. a second take')
    ap.add_argument('--out', default=str(REPO / 'art/stickers/cut'))
    ap.add_argument('--review', default='')
    a = ap.parse_args()
    src = Path(a.sheet)
    m = re.match(r'sheet-(\d+)-', src.name)
    if not m:
        raise SystemExit('the sheet file is named sheet-<n>-<ts>.<ext> (gen.sh names it so)')
    items = stickers_on(int(m.group(1)))
    only = {s for s in a.only.split(',') if s}
    unknown = only - {s['id'] for s in items}
    if unknown:
        raise SystemExit(f'not on this sheet: {sorted(unknown)}')
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(src).convert('RGB')
    cw, ch = sheet.width / 3, sheet.height / 3
    takes = {k: int(v) - 1 for k, v in (t.split('=') for t in a.take.split(',') if t)}
    done = []
    for n, s in enumerate(items):
        if only and s['id'] not in only:
            continue
        r, c = divmod(takes.get(s['id'], s['cell'] - 1), 3)
        cell = sheet.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))
        img = die_cut(key_out(cell))
        img.save(out / f"{s['id']}.webp", 'WEBP', quality=80, method=6, alpha_quality=90)
        done.append((s['id'], img))
        print('wrote', out / f"{s['id']}.webp", (out / f"{s['id']}.webp").stat().st_size, 'bytes')
    rdir = Path(a.review) if a.review else src.parent
    rdir.mkdir(parents=True, exist_ok=True)
    review(done).save(rdir / f'{src.stem}-review.png')
    print('wrote', rdir / f'{src.stem}-review.png')


if __name__ == '__main__':
    main()
