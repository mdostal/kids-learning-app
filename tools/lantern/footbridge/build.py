#!/usr/bin/env python3
"""Cut the painted Frosted Chime Footbridge out of its take and size it for the home map.

usage: UV_CACHE_DIR=/pantheon/scratch/uv-cache uv run --with numpy --with pillow --with scipy \
         tools/lantern/footbridge/build.py [--review <dir>]

Reads the kept take (SOURCE, painted square-on on a flat navy backdrop: six planks laid side by side
as one flat deck, one log rail along each long side, a beam along the front) and writes:

- public/assets/lantern/props/footbridge.webp: the bridge on transparency, WIDTH px across (about
  2x what it shows at on the map, for a DPR 2 tablet), WebP q82 with lossless alpha.
- src/core/lantern/footbridgeArt.json: where things are in that picture, in its own px:
  `deck` (the walking floor between the rails: left, right, top, bottom), `planks` (each plank's
  [left, right] across the deck, west to east) and `hang` (the row under the front beam the
  icicles hang from). src/scenes/lantern/homeToys.ts sizes the picture so the six planks sit on the
  six plank notes, cuts each plank out of the same picture (so a stepped-on plank can dip on its
  own, and the deck at rest is the one picture) and hangs the icicles at `hang`.

The navy is keyed off with the story props' cutter (tools/lantern/story/build.py `cut`, which
unmixes the outline from the backdrop so no navy fringe shows on the snow). The planks are found
from the dark seams between them across the middle of the deck; the rails from their snow.

--review writes <dir>/footbridge-review.png: the cut on snow and on navy, with the deck, the plank
seams and the icicle row drawn over a copy, for a full-size look before it ships.
"""
import argparse
import importlib.util
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import uniform_filter1d

REPO = Path(__file__).resolve().parents[3]
SOURCE = REPO / 'art/footbridge/footbridge-20261221T0332Z.jpg'
OUT = REPO / 'public/assets/lantern/props/footbridge.webp'
OUT_JSON = REPO / 'src/core/lantern/footbridgeArt.json'
WIDTH = 440
PLANKS = 6
SNOW, TWILIGHT = (251, 253, 254), (31, 47, 102)

_spec = importlib.util.spec_from_file_location('story_build', REPO / 'tools/lantern/story/build.py')
story = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(story)


def snow_bands(rgb: np.ndarray, alpha: np.ndarray) -> list[tuple[int, int]]:
    """Runs of rows that are snow (bright and grey) across the middle of the bridge: the rails' tops."""
    h, w, _ = rgb.shape
    mid = slice(w // 4, 3 * w // 4)
    lo = rgb[:, mid].min(axis=2)
    solid = alpha[:, mid] > 0.9
    snowy = ((lo > 185) & solid).mean(axis=1) > 0.6
    bands, start = [], None
    for y, s in enumerate(snowy):
        if s and start is None:
            start = y
        if not s and start is not None:
            if y - start >= 4:
                bands.append((start, y))
            start = None
    return bands


def measure(img: Image.Image) -> dict:
    rgba = np.asarray(img, dtype=np.float32)
    rgb, alpha = rgba[..., :3], rgba[..., 3] / 255.0
    lum = rgb.mean(axis=2)
    h, w = alpha.shape
    bands = snow_bands(rgb, alpha)
    if len(bands) < 2:
        raise SystemExit(f'expected the snow on two rails, found {bands}')
    back, front = bands[0], bands[-1]
    mid = slice(w // 4, 3 * w // 4)
    # The deck starts at the dark line under the back rail (its shadow on the planks) and runs to the front rail's snow.
    row = uniform_filter1d(lum[:, mid].mean(axis=1), 3)
    window = row[back[1]:back[1] + (front[0] - back[1]) // 3]
    top = back[1] + int(np.argmin(window)) + 1
    bottom = front[0]
    # Across the middle half of the deck: wood from end to end, with a dark seam between planks.
    rows = slice(top + (bottom - top) // 4, bottom - (bottom - top) // 4)
    solid = (alpha[rows] > 0.9).mean(axis=0) > 0.95
    xs = np.nonzero(solid)[0]
    left, right = int(xs.min()), int(xs.max()) + 1
    prof = uniform_filter1d(lum[rows].mean(axis=0), 5)
    step = (right - left) / PLANKS
    seams = []
    for k in range(1, PLANKS):
        guess = left + k * step
        lo_x, hi_x = int(guess - step * 0.3), int(guess + step * 0.3)
        seams.append(lo_x + int(np.argmin(prof[lo_x:hi_x])))
    edges = [left, *seams, right]
    planks = [[edges[i], edges[i + 1]] for i in range(PLANKS)]
    # The icicles hang from under the front beam: the lowest solid row across the middle of the bridge.
    beam = np.nonzero((alpha[:, mid] > 0.5).mean(axis=1) > 0.6)[0]
    hang = int(beam.max())
    return {'deck': {'left': left, 'right': right, 'top': top, 'bottom': bottom}, 'planks': planks, 'hang': hang}


def review(img: Image.Image, m: dict) -> Image.Image:
    w, h = img.size
    sheet = Image.new('RGBA', (w * 3 + 40, h + 20))
    for i, bg in enumerate((SNOW, TWILIGHT, SNOW)):
        sheet.paste(Image.new('RGBA', (w + 10, h + 20), bg + (255,)), (i * (w + 15), 0))
        sheet.alpha_composite(img, (i * (w + 15) + 5, 10))
    d = ImageDraw.Draw(sheet)
    ox, oy = 2 * (w + 15) + 5, 10
    dk = m['deck']
    d.rectangle((ox + dk['left'], oy + dk['top'], ox + dk['right'], oy + dk['bottom']), outline=(255, 0, 120), width=1)
    for l, r in m['planks']:
        d.line((ox + l, oy + dk['top'], ox + l, oy + dk['bottom']), fill=(0, 160, 255), width=1)
    d.line((ox, oy + m['hang'], ox + w, oy + m['hang']), fill=(0, 200, 90), width=1)
    return sheet


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--review', default='')
    a = ap.parse_args()
    take = Image.open(SOURCE).convert('RGB')
    rgb = np.asarray(take, dtype=np.float32)
    k = max(6, min(rgb.shape[:2]) // 40)
    corners = np.concatenate([rgb[:k, :k].reshape(-1, 3), rgb[:k, -k:].reshape(-1, 3), rgb[-k:, :k].reshape(-1, 3), rgb[-k:, -k:].reshape(-1, 3)])
    sprite = story.cut(take, np.median(corners, axis=0))
    scale = WIDTH / sprite.width
    sprite = sprite.resize((WIDTH, round(sprite.height * scale)), Image.LANCZOS)
    m = measure(sprite)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    sprite.save(OUT, 'WEBP', quality=82, alpha_quality=100, method=6)
    art = {'file': 'props/footbridge.webp', 'width': sprite.width, 'height': sprite.height, **m}
    OUT_JSON.write_text(json.dumps(art, indent=2) + '\n')
    print(f'wrote {OUT.relative_to(REPO)} {sprite.size} {OUT.stat().st_size} bytes')
    print(json.dumps(art))
    if a.review:
        Path(a.review).mkdir(parents=True, exist_ok=True)
        review(sprite, m).save(Path(a.review) / 'footbridge-review.png')


if __name__ == '__main__':
    main()
