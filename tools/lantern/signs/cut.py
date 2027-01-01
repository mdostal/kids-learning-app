#!/usr/bin/env python3
"""Cut painted signs off their flat blue background and write the files the game ships.

usage: cut.py <out dir> <height> <picture>...     (needs numpy and pillow)
  height 320 for a signpost (public/assets/lantern/signs/), 256 for a round game sign (signs/games/)
Each picture is a sign on flat #0000FF, named <sign>-NN.jpg or <sign>.png; it becomes <out dir>/<sign>.webp, trimmed to the sign.
How blue a pixel is over its other two colours says how much background is in it; that share is taken out of both alpha and colour,
so no blue rim is left. Only blue joined to the outside is background: a blue thing on the sign stays, unless it touches the sign's outer edge.
The prompts are in prompts/, one per sign; the reference picture is a shipped sign on the same blue.
"""
import os, re, sys
import numpy as np
from PIL import Image, ImageDraw


def cut(picture: Image.Image) -> Image.Image:
    a = np.asarray(picture.convert('RGB')).astype(np.float32)
    back = np.median(np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3)]), 0)
    if back[2] - max(back[0], back[1]) < 150:
        raise SystemExit(f'the background is {back.astype(int)}, not flat blue: paint it again')
    blue = np.clip((a[..., 2] - np.maximum(a[..., 0], a[..., 1])) / (back[2] - max(back[0], back[1])), 0, 1)
    flood = Image.fromarray(np.uint8((blue > 0.12) * 255)).copy()  # a copy: the array behind it is read only
    for corner in ((0, 0), (flood.width - 1, 0), (0, flood.height - 1), (flood.width - 1, flood.height - 1)):
        if flood.getpixel(corner) == 255:
            ImageDraw.floodfill(flood, corner, 128)
    share = np.where(np.asarray(flood) == 128, blue, 0)
    share[share > 0.85] = 1
    alpha = 1 - share
    colour = np.clip((a - share[..., None] * back) / np.maximum(alpha, 0.05)[..., None], 0, 255)
    edge = (share > 0)
    colour[..., 2] = np.where(edge, np.minimum(colour[..., 2], np.maximum(colour[..., 0], colour[..., 1])), colour[..., 2])
    return Image.fromarray(np.uint8(np.dstack([colour, alpha * 255]) + 0.5), 'RGBA')


def main() -> None:
    out, height = sys.argv[1], int(sys.argv[2])
    for path in sys.argv[3:]:
        name = re.sub(r'-\d+$', '', os.path.splitext(os.path.basename(path))[0])
        sign = cut(Image.open(path))
        sign = sign.crop(sign.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
        sign = sign.resize((round(sign.width * height / sign.height), height), Image.LANCZOS)
        sign.save(f'{out}/{name}.webp', quality=90, method=6)
        print(name, sign.size, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')


if __name__ == '__main__':
    main()
