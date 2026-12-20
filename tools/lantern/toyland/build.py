#!/usr/bin/env python3
"""Cut painted toys out of the home map's tiles and pack them into one spritesheet.

usage: UV_CACHE_DIR=/pantheon/scratch/uv-cache uv run --with numpy --with pillow --with scipy \
         tools/lantern/toyland/build.py [--review <dir>]

The little wooden dogs in the market meadow, the peg toy by the Writing bookcase, the toy piano and
the toy blocks by the Letter Garden, and the market stalls' awnings are painted into the map tiles.
To make them answer a tap (src/scenes/lantern/homeToyland.ts) without repainting a tile, each is cut
out of the 2x tiles (public/assets/lantern/worlds/tiles2x) and drawn over the painting, exactly
where it is painted, so at rest nothing changes; on a tap the cut-out hops, spins or flutters.

tools/lantern/toyland/toys.json lists them: `box` is the cut in painting pixels [left, top, right,
bottom] (the home painting's own pixels: tile c0r0 is 0..1376 x 0..768), and `mask` says how the
toy is told from the ground round it:
  - "key":  by colour. The ground's colour is read off the box's rim (grass or snow) and everything
            far from it in hue is the toy; then holes are filled and only the biggest piece is kept.
            For things that stand alone on plain ground (the dogs, the peg, the piano).
  - "poly": a polygon (painting px) round it, for things on busy ground (an awning over snow and grass,
            a block sitting on two others).
With "patch": true it also makes `<id>.patch`: the same box with the toy painted out (the ground
filled in from round it, with its grain), drawn under the cut-out at the painted spot. So when the
toy hops, or is moved in Dev Mode, the painted one does not show twice.

Writes public/assets/lantern/props/toyland.webp (CELL x CELL frames, COLS across, WebP q82 with
alpha) and src/core/lantern/toylandSheet.json: each frame's index, its box (centre and size in
painting px) and `res`, the sheet pixels per painting pixel (2, or less for a toy too big for a cell).
--review writes <dir>/toyland-review.png: every frame on a checkerboard, named, and the patches.
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[3]
TILES = ROOT / 'public/assets/lantern/worlds/tiles2x'
SPEC = Path(__file__).with_name('toys.json')
OUT_SHEET = ROOT / 'public/assets/lantern/props/toyland.webp'
OUT_JSON = ROOT / 'src/core/lantern/toylandSheet.json'
TILE_W, TILE_H = 1376, 768
SCALE = 2  # tiles2x pixels per painting pixel
CELL = 256
PAD = 4
COLS = 6


def region(box):
    """The 2x pixels of a painting box, stitched from whichever 2x tiles it touches (RGB float)."""
    left, top, right, bottom = box
    w, h = (right - left) * SCALE, (bottom - top) * SCALE
    canvas = Image.new('RGB', (w, h), (136, 148, 168))
    for row in range(math.floor(top / TILE_H), math.floor((bottom - 1) / TILE_H) + 1):
        for col in range(math.floor(left / TILE_W), math.floor((right - 1) / TILE_W) + 1):
            tile = Image.open(TILES / f'c{col}r{row}.webp').convert('RGB')
            canvas.paste(tile, ((col * TILE_W - left) * SCALE, (row * TILE_H - top) * SCALE))
    return np.asarray(canvas).astype(np.float32)


def key_mask(rgb, strength):
    """The toy: pixels whose hue is far from the ground's, read off the box's rim."""
    s = rgb.sum(axis=2, keepdims=True) + 1e-3
    chroma = rgb / s
    rim = np.concatenate([chroma[:3].reshape(-1, 3), chroma[-3:].reshape(-1, 3), chroma[:, :3].reshape(-1, 3), chroma[:, -3:].reshape(-1, 3)])
    ground = np.median(rim, axis=0)
    spread = np.median(np.linalg.norm(rim - ground, axis=1)) + 0.004
    d = np.linalg.norm(chroma - ground, axis=2)
    mask = d > spread * strength
    mask = ndimage.binary_opening(mask, iterations=1)
    labels, n = ndimage.label(mask)
    if n == 0:
        raise SystemExit('a key mask found nothing: check the box')
    sizes = ndimage.sum(mask, labels, range(1, n + 1))
    mask = labels == (int(np.argmax(sizes)) + 1)
    mask = ndimage.binary_closing(mask, iterations=3)
    return ndimage.binary_fill_holes(mask)


def poly_mask(shape, box, poly):
    left, top = box[0], box[1]
    img = Image.new('L', (shape[1], shape[0]), 0)
    ImageDraw.Draw(img).polygon([((x - left) * SCALE, (y - top) * SCALE) for x, y in poly], fill=255)
    return np.asarray(img) > 127


def soft(mask, feather=1.2):
    """An alpha from a mask: a hair wider, with a soft edge so no hard fringe shows on the painting."""
    grown = ndimage.binary_dilation(mask, iterations=1)
    return np.clip(ndimage.gaussian_filter(grown.astype(np.float32), feather), 0, 1)


def paint_out(rgb, mask, seed):
    """The ground with the toy painted out: filled in from round it (wider and wider blurs), plus its grain."""
    hole = ndimage.binary_dilation(mask, iterations=5)
    known = (~hole).astype(np.float32)
    out = rgb.copy()
    todo = hole.copy()
    for sigma in (2, 4, 8, 16, 32, 64):
        num = ndimage.gaussian_filter(rgb * known[..., None], (sigma, sigma, 0))
        den = ndimage.gaussian_filter(known, sigma)
        ok = todo & (den > 0.05)
        out[ok] = num[ok] / den[ok][:, None]
        todo &= ~ok
    # Grain: the ground's own fine texture, borrowed from random known pixels.
    rng = np.random.default_rng(seed)
    detail = rgb - ndimage.gaussian_filter(rgb, (3, 3, 0))
    ys, xs = np.nonzero(known > 0)
    if len(ys):
        pick = rng.integers(0, len(ys), size=int(hole.sum()))
        out[hole] += detail[ys[pick], xs[pick]] * 0.9
    alpha = np.clip(ndimage.gaussian_filter(ndimage.binary_dilation(hole, iterations=2).astype(np.float32), 2.0), 0, 1)
    return np.clip(out, 0, 255), alpha


def fit_cell(rgba):
    """A frame scaled (only down) to fit a cell with PAD clear, centred. Returns the cell and its sheet px per painting px."""
    h, w = rgba.shape[:2]
    k = min(1.0, (CELL - 2 * PAD) / max(w, h))
    img = Image.fromarray(rgba.astype(np.uint8), 'RGBA')
    if k < 1:
        img = img.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    cell.paste(img, ((CELL - img.width) // 2, (CELL - img.height) // 2))
    return cell, SCALE * img.width / w


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--review', help='write a review picture into this folder')
    args = ap.parse_args()
    spec = json.loads(SPEC.read_text())
    cells, frames = [], {}
    for i, item in enumerate(spec['items']):
        box = item['box']
        rgb = region(box)
        mask = key_mask(rgb, item.get('strength', 4.0)) if item['mask'] == 'key' else poly_mask(rgb.shape, box, item['poly'])
        alpha = soft(mask)
        cell, res = fit_cell(np.dstack([rgb, alpha * 255]))
        centre = {'x': (box[0] + box[2]) / 2, 'y': (box[1] + box[3]) / 2, 'width': box[2] - box[0], 'height': box[3] - box[1]}
        frames[item['id']] = {'index': len(cells), **centre, 'res': round(res, 4)}
        cells.append((item['id'], cell))
        if item.get('patch'):
            ground, palpha = paint_out(rgb, mask, seed=i)
            pcell, pres = fit_cell(np.dstack([ground, palpha * 255]))
            frames[f"{item['id']}.patch"] = {'index': len(cells), **centre, 'res': round(pres, 4)}
            cells.append((f"{item['id']}.patch", pcell))
    rows = math.ceil(len(cells) / COLS)
    sheet = Image.new('RGBA', (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    for n, (_, cell) in enumerate(cells):
        sheet.paste(cell, ((n % COLS) * CELL, (n // COLS) * CELL))
    OUT_SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT_SHEET, 'WEBP', quality=82, alpha_quality=90, method=6)
    OUT_JSON.write_text(json.dumps({'file': 'props/toyland.webp', 'cell': CELL, 'cols': COLS, 'frames': frames}, indent=1) + '\n')
    print(f'{OUT_SHEET.relative_to(ROOT)}: {len(cells)} frames, {sheet.width}x{sheet.height}, {OUT_SHEET.stat().st_size} bytes')
    if args.review:
        out = Path(args.review)
        out.mkdir(parents=True, exist_ok=True)
        rev = Image.new('RGB', (COLS * CELL, rows * (CELL + 18)), (255, 255, 255))
        check = Image.new('RGB', (CELL, CELL), (214, 214, 214))
        dc = ImageDraw.Draw(check)
        for y in range(0, CELL, 16):
            for x in range(0, CELL, 16):
                if (x // 16 + y // 16) % 2:
                    dc.rectangle([x, y, x + 15, y + 15], fill=(160, 160, 160))
        d = ImageDraw.Draw(rev)
        font = ImageFont.load_default()
        for n, (name, cell) in enumerate(cells):
            x, y = (n % COLS) * CELL, (n // COLS) * (CELL + 18)
            bg = check.copy()
            bg.paste(cell, (0, 0), cell)
            rev.paste(bg, (x, y))
            d.text((x + 4, y + CELL + 3), name, fill=(0, 0, 0), font=font)
        rev.save(out / 'toyland-review.png')
        print(f'review: {out / "toyland-review.png"}')


if __name__ == '__main__':
    main()
