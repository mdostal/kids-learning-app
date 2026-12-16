#!/usr/bin/env python3
"""Cut the sculpted HUD sheet into the six top bar PNGs (PANT-2661, #177).

usage: cut.py <hud-sheet.png> [outdir]   (needs numpy and pillow: `uv run --with numpy --with pillow tools/ui/hud/cut.py ...`)

The sheet is 3x2 (see prompt.txt): book, map, star / grownup, speaker, speaker-off.
Each cell is keyed off the pale studio background with the plush atlases' cutter
(tools/lantern/plush/build_plush_atlases.py extract_sprite_rgba), trimmed, fitted
into twice its display size (src/core/layout.ts HUD_SIZE, src/scenes/textures.ts
HUD_ART) and given a soft warm drop shadow baked into the PNG, so WebGL and
Canvas draw it the same with no runtime effect. It also writes review.png: the
set on bright snow and on twilight navy, for the founder's pick.
"""
import importlib.util
import sys
from pathlib import Path

from collections import deque
import numpy as np
from PIL import Image, ImageFilter

REPO = Path(__file__).resolve().parents[3]
_spec = importlib.util.spec_from_file_location('plush', REPO / 'tools/lantern/plush/build_plush_atlases.py')
plush = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(plush)

# Sheet order, and each texture's box in pixels (2x display: kid buttons 112, star 72, lock 64).
CELLS = [('book', 224), ('map', 224), ('star', 144), ('grownup', 128), ('speaker', 224), ('speaker-off', 224)]
SHADOW = {'offset': (0.02, 0.035), 'blur': 0.025, 'alpha': 0.35, 'color': (90, 52, 20)}
PAD = 0.06  # room for the shadow inside the box
SNOW, TWILIGHT = (251, 253, 254), (31, 47, 102)


def cut(cell: Image.Image) -> Image.Image:
    rgb = np.asarray(cell.convert('RGB'), dtype=np.float32)
    h, w, _ = rgb.shape
    # Estimate studio background color from the 4 corners
    corners = np.concatenate([
        rgb[:8, :8].reshape(-1, 3), rgb[:8, -8:].reshape(-1, 3),
        rgb[-8:, :8].reshape(-1, 3), rgb[-8:, -8:].reshape(-1, 3),
    ], axis=0)
    bg = np.median(corners, axis=0)
    bg_chroma = float(bg.max() - bg.min())
    # Neutral warm-grey background OR studio drop shadow cast onto it:
    # low chroma (neutral grey/beige) and brighter than dark felt, OR close to bg.
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    lum = rgb.mean(axis=2)
    dist = np.linalg.norm(rgb - bg, axis=2)
    # Studio shadow keeps a neutral or faintly warm-tinted hue while staying moderately bright.
    is_bg_or_shadow = (dist < 28.0) | ((chroma < max(42.0, bg_chroma + 32.0)) & (lum > 120.0))

    # Flood-fill strictly from image borders so interior cream pages/map/lock stay untouched.
    bg_mask = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_or_shadow[y, x] and not bg_mask[y, x]:
                bg_mask[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_or_shadow[y, x] and not bg_mask[y, x]:
                bg_mask[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg_mask[ny, nx] and is_bg_or_shadow[ny, nx]:
                bg_mask[ny, nx] = True
                q.append((ny, nx))

    # Keep only the largest connected foreground component so stray 1-px specks cannot shrink the crop.
    fg = ~bg_mask
    visited = np.zeros((h, w), dtype=bool)
    best_comp: list[tuple[int, int]] = []
    ys, xs = np.nonzero(fg)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        comp: list[tuple[int, int]] = []
        cq: deque[tuple[int, int]] = deque([(sy, sx)])
        visited[sy, sx] = True
        while cq:
            cy, cx = cq.popleft()
            comp.append((cy, cx))
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    cq.append((ny, nx))
        if len(comp) > len(best_comp):
            best_comp = comp
    clean_fg = np.zeros((h, w), dtype=np.uint8)
    for cy, cx in best_comp:
        clean_fg[cy, cx] = 255

    # Build soft anti-aliased alpha: erode 1-px bright fringe and feather softly
    alpha_img = Image.fromarray(clean_fg, mode='L').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    rgba = cell.convert('RGBA')
    rgba.putalpha(alpha_img)
    box = alpha_img.point(lambda a: 255 if a > 12 else 0).getbbox()
    if not box:
        raise SystemExit('a cell came out empty: check the sheet is 3x2 on a flat pale background')
    return rgba.crop(box)


def fit(sprite: Image.Image, size: int) -> Image.Image:
    inner = round(size * (1 - 2 * PAD))
    scale = inner / max(sprite.size)
    sprite = sprite.resize((max(1, round(sprite.width * scale)), max(1, round(sprite.height * scale))), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    at = ((size - sprite.width) // 2, (size - sprite.height) // 2)
    alpha = Image.new('L', (size, size), 0)
    alpha.paste(sprite.getchannel('A'), (at[0] + round(size * SHADOW['offset'][0]), at[1] + round(size * SHADOW['offset'][1])))
    alpha = alpha.filter(ImageFilter.GaussianBlur(size * SHADOW['blur'])).point(lambda a: round(a * SHADOW['alpha']))
    shadow = Image.new('RGBA', (size, size), SHADOW['color'] + (0,))
    shadow.putalpha(alpha)
    out.alpha_composite(shadow)
    out.alpha_composite(sprite, at)
    return out


def review(icons: list[Image.Image]) -> Image.Image:
    gap = 24
    w = sum(i.width for i in icons) + gap * (len(icons) + 1)
    h = max(i.height for i in icons) + 2 * gap
    sheet = Image.new('RGBA', (w, 2 * h))
    for row, bg in enumerate((SNOW, TWILIGHT)):
        sheet.paste(Image.new('RGBA', (w, h), bg + (255,)), (0, row * h))
        x = gap
        for i in icons:
            sheet.alpha_composite(i, (x, row * h + (h - i.height) // 2))
            x += i.width + gap
    return sheet


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    src = Path(sys.argv[1])
    outdir = Path(sys.argv[2]) if len(sys.argv) > 2 else REPO / 'public/assets/ui/hud'
    outdir.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(src).convert('RGB')
    cw, ch = sheet.width // 3, sheet.height // 2
    icons = []
    for n, (key, size) in enumerate(CELLS):
        cell = sheet.crop(((n % 3) * cw, (n // 3) * ch, (n % 3 + 1) * cw, (n // 3 + 1) * ch))
        icon = fit(cut(cell), size)
        icon.save(outdir / f'{key}.png', optimize=True)
        icons.append(icon)
        print('wrote', outdir / f'{key}.png', icon.size)
    review(icons).save(src.with_name(src.stem + '-review.png'))
    print('wrote', src.with_name(src.stem + '-review.png'))


if __name__ == '__main__':
    main()
