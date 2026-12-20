#!/usr/bin/env python3
"""Cut the painted story props out of their sheets and pack them into one spritesheet.

usage: uv run --with numpy --with pillow --with scipy tools/lantern/story/build.py [--review dir] [--check]

Reads art/story/picks.json (which cell of which sheet in art/story/ each frame comes from, in
frame order) and writes public/assets/lantern/story/props.webp: CELL x CELL frames, COLS across,
WebP q80 with lossless alpha. The app loads it with `load.spritesheet` (no frame JSON); the
frame order is STORY_PROP_FRAME in src/core/lantern/assets.ts.

Each cell is keyed off its flat navy backdrop with the sticker cutter's key_mask
(tools/stickers/cut.py), then the edge is cleaned: pixels within a few px of the outline are
unmixed from the backdrop (alpha from how far they sit from navy toward the nearby inside
colour, colour with the navy taken out), so no navy fringe shows on the snow, and soft steam
stays soft. The thing is fitted, centred, into the cell with PAD px clear all round, like the
canvas drawings it replaces (they fill a square box).

--review writes <dir>/story-props-review.png: every frame on snow and on twilight navy, named.
A frame with "key_out": "strict" in picks.json is keyed by colour distance only (strict_mask), for
things whose dark side is close to the navy.

--check only says whether the packed sheet matches picks.json's frame count.
"""
import argparse
import importlib.util
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, label

REPO = Path(__file__).resolve().parents[3]
ART = REPO / 'art/story'
OUT = REPO / 'public/assets/lantern/story/props.webp'
CELL = 224   # drawn at most ~112 design px (the crab, the vest), 2x on a DPR 2 tablet
COLS = 8
PAD = 4
SNOW, TWILIGHT = (251, 253, 254), (31, 47, 102)

_spec = importlib.util.spec_from_file_location('sticker_cut', REPO / 'tools/stickers/cut.py')
sticker_cut = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(sticker_cut)


def picks() -> list[dict]:
    return json.loads((ART / 'picks.json').read_text())['frames']


def cell_of(sheet: Image.Image, cell: int) -> tuple[Image.Image, np.ndarray]:
    """The cell (1 to 9, left to right, top to bottom), inset a little past any grid line, and its backdrop colour."""
    w, h = sheet.size
    cw, ch = w / 3, h / 3
    col, row = (cell - 1) % 3, (cell - 1) // 3
    inset = round(min(cw, ch) * 0.02)
    box = (round(col * cw) + inset, round(row * ch) + inset, round((col + 1) * cw) - inset, round((row + 1) * ch) - inset)
    c = sheet.crop(box).convert('RGB')
    rgb = np.asarray(c, dtype=np.float32)
    k = max(6, min(rgb.shape[:2]) // 40)
    corners = np.concatenate([rgb[:k, :k].reshape(-1, 3), rgb[:k, -k:].reshape(-1, 3), rgb[-k:, :k].reshape(-1, 3), rgb[-k:, -k:].reshape(-1, 3)])
    return c, np.median(corners, axis=0)


def strict_mask(cell: Image.Image, bg: np.ndarray, near: float = 26.0) -> Image.Image:
    """For things close to the navy (the slate pot, the teal bowl's dark side): only pixels within `near`
    of the backdrop colour, reached from the cell's edge, are backdrop; then specks go as in key_mask."""
    rgb = np.asarray(cell, dtype=np.float32)
    is_bg = np.linalg.norm(rgb - bg, axis=2) < near
    seeds = np.zeros_like(is_bg)
    seeds[0, :] = seeds[-1, :] = seeds[:, 0] = seeds[:, -1] = True
    lab, _ = label(is_bg)
    edge = np.unique(lab[seeds & is_bg])
    bg_mask = np.isin(lab, edge[edge > 0])
    fg_lab, n = label(~bg_mask)
    sizes = np.bincount(fg_lab.ravel())
    sizes[0] = 0
    keep = sizes >= sizes.max() * 0.03
    keep[0] = False
    mask = keep[fg_lab]
    return Image.fromarray((mask * 255).astype(np.uint8), mode='L').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))


def green_holes(cell: Image.Image, mask: Image.Image, bg: np.ndarray) -> Image.Image:
    """On the green backdrop, shaded green seen between legs and logs is backdrop too: any enclosed patch
    of the backdrop's hue (light or dark) bigger than a herb in the soup is cut out."""
    rgb = np.asarray(cell, dtype=np.float32)
    green = (rgb[..., 1] > rgb[..., 0] + 25) & (rgb[..., 1] > rgb[..., 2] + 25)
    lab, n = label(green)
    sizes = np.bincount(lab.ravel())
    big = sizes > rgb.shape[0] * rgb.shape[1] * 0.0006
    big[0] = False
    m = np.asarray(mask, dtype=np.float32)
    hole = big[lab]
    hole = np.asarray(Image.fromarray((hole * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
    m[hole] = 0
    return Image.fromarray(m.astype(np.uint8), mode='L')


def cut(cell: Image.Image, bg: np.ndarray, strict: bool = False) -> Image.Image:
    """The thing on transparency, edges unmixed from the backdrop, trimmed to its box."""
    full = strict_mask(cell, bg) if strict else sticker_cut.key_mask(cell)
    if bg[1] > bg[0] + 30 and bg[1] > bg[2] + 30:
        full = green_holes(cell, full, bg)
    rgb_cell = np.asarray(cell, dtype=np.float32)
    m = np.asarray(full, dtype=np.float32) / 255.0
    hard = m > 0.5
    inner = np.asarray(Image.fromarray((hard * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7)), dtype=np.float32) / 255.0
    outer = np.asarray(Image.fromarray((hard * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)), dtype=np.float32) / 255.0
    band = (outer > 0.5) & (inner < 0.5)
    # The inside colour near each pixel: a blurred average of the eroded inside.
    def blur(a: np.ndarray, r: float) -> np.ndarray:
        return gaussian_filter(a.astype(np.float32), r)
    wsum = blur(inner, 10)
    fg = np.stack([blur(rgb_cell[..., i] * inner, 10) for i in range(3)], axis=2) / np.maximum(wsum, 1e-4)[..., None]
    fg = np.where((wsum > 0.02)[..., None], fg, rgb_cell)
    d = fg - bg
    denom = np.maximum((d * d).sum(axis=2), 400.0)
    a = np.clip(((rgb_cell - bg) * d).sum(axis=2) / denom, 0.0, 1.0)
    alpha = np.where(band, a, np.where(inner > 0.5, 1.0, 0.0))
    alpha = np.minimum(alpha, outer)
    safe = np.maximum(alpha, 0.05)[..., None]
    color = np.clip((rgb_cell - (1.0 - safe) * bg) / safe, 0, 255)
    color = np.where(band[..., None], color, rgb_cell)
    out = np.dstack([color, alpha * 255.0]).round().astype(np.uint8)
    img = Image.fromarray(out, mode='RGBA')
    box = img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
    return img.crop(box)


def fit(sprite: Image.Image) -> Image.Image:
    inner = CELL - 2 * PAD
    scale = inner / max(sprite.size)
    sprite = sprite.resize((max(1, round(sprite.width * scale)), max(1, round(sprite.height * scale))), Image.LANCZOS)
    out = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    out.alpha_composite(sprite, ((CELL - sprite.width) // 2, (CELL - sprite.height) // 2))
    return out


def review(items: list[tuple[str, Image.Image]]) -> Image.Image:
    gap, label, per = 16, 18, 7
    rows = math.ceil(len(items) / per)
    w = per * (CELL + gap) + gap
    h = rows * (CELL + gap + label) + gap
    sheet = Image.new('RGBA', (w, 2 * h))
    d = ImageDraw.Draw(sheet)
    for half, bg in enumerate((SNOW, TWILIGHT)):
        sheet.paste(Image.new('RGBA', (w, h), bg + (255,)), (0, half * h))
        for i, (key, img) in enumerate(items):
            x = gap + (i % per) * (CELL + gap)
            y = half * h + gap + (i // per) * (CELL + gap + label)
            sheet.alpha_composite(img, (x, y))
            d.text((x + 4, y + CELL + 2), key, fill=(110, 110, 110) if half == 0 else (220, 220, 230))
    return sheet


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--review', default='')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    frames = picks()
    rows = math.ceil(len(frames) / COLS)
    if a.check:
        size = Image.open(OUT).size
        want = (COLS * CELL, rows * CELL)
        print(f'{OUT.relative_to(REPO)}: {size}, want {want}')
        raise SystemExit(0 if size == want else 1)
    sheets: dict[str, Image.Image] = {}
    items: list[tuple[str, Image.Image]] = []
    for f in frames:
        sheet = sheets.setdefault(f['sheet'], Image.open(ART / f['sheet']))
        c, bg = cell_of(sheet, f['cell'])
        items.append((f['key'], fit(cut(c, bg, f.get('key_out') == 'strict'))))
        print('cut', f['key'])
    packed = Image.new('RGBA', (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    for i, (_, img) in enumerate(items):
        packed.alpha_composite(img, ((i % COLS) * CELL, (i // COLS) * CELL))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    packed.save(OUT, 'WEBP', quality=80, alpha_quality=100, method=6)
    print(f'wrote {OUT.relative_to(REPO)} {packed.size} {OUT.stat().st_size} bytes')
    if a.review:
        Path(a.review).mkdir(parents=True, exist_ok=True)
        review(items).save(Path(a.review) / 'story-props-review.png')


if __name__ == '__main__':
    main()
