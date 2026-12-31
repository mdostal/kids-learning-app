#!/usr/bin/env python3
"""Store see-through pictures (signs, critters, outfits, treasures) and whole rooms as WebP, the size and edges unchanged.

  python3 tools/lantern/to_webp.py public/assets/lantern/signs/new.png [...]   convert these; the PNG is removed
  python3 tools/lantern/to_webp.py --sheet out.png <a.png> [...]               old and new side by side at 2x, nothing written
  python3 tools/lantern/to_webp.py --room public/assets/lantern/places/new.jpg [...]   a full-screen room: always quality 90

Rooms: at 84 a sky breaks into blocks and felt loses its grain, at 90 neither shows (t-136, looked at with four times the contrast).

Each other picture is stored at the lowest of these qualities that moves its colours by at most 3 of 255 on average where
it is solid; its edge is kept exactly. The WebP file is then the picture of record: change a picture from its source art, not from here.
"""
import io
import os
import sys

import numpy as np
from PIL import Image

QUALITIES = (90, 94, 97, 100)
MAX_COLOUR = 3.0
GROUNDS = [(238, 243, 250), (126, 160, 74), (26, 47, 78)]  # snow, meadow, night
ROOM_QUALITY = 90


def encode(im: Image.Image, quality: int) -> bytes:
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=quality, alpha_quality=100, method=6)
    return out.getvalue()


def moved(a: Image.Image, b: Image.Image):
    x, y = np.asarray(a, float), np.asarray(b, float)
    solid = x[..., 3] > 250
    return np.abs(x[..., :3] - y[..., :3])[solid].mean(), np.abs(x[..., 3] - y[..., 3]).mean()


def main(argv):
    sheet = argv.pop(1 + argv[1:].index('--sheet') + 1) if '--sheet' in argv else None
    files = [f for f in argv[1:] if not f.startswith('--')]
    qualities = (ROOM_QUALITY,) if '--room' in argv else QUALITIES
    if not files:
        sys.exit(__doc__)
    if any(f.endswith('.webp') for f in files):
        sys.exit('already WebP: convert from the source art')
    before = after = 0
    rows = []
    for f in files:
        im = Image.open(f).convert('RGBA')
        for quality in qualities:
            data = encode(im, quality)
            new = Image.open(io.BytesIO(data)).convert('RGBA')
            colour, edge = moved(im, new)
            if colour <= MAX_COLOUR:
                break
        if new.size != im.size or colour > MAX_COLOUR or edge > 0:
            sys.exit(f'{f}: colours move {colour:.2f} (at most {MAX_COLOUR}), edge {edge:.2f} (none allowed)')
        before, after = before + os.path.getsize(f), after + len(data)
        print(f'{f}: {os.path.getsize(f) // 1024} KB -> {len(data) // 1024} KB at quality {quality}, colours {colour:.2f}')
        if sheet:
            rows.append((im, new))
        else:
            with open(os.path.splitext(f)[0] + '.webp', 'wb') as out:
                out.write(data)
            os.remove(f)
    print(f'{before / 1e6:.2f} MB -> {after / 1e6:.2f} MB')
    if sheet:
        w = max(a.width for a, _ in rows) * 2
        im = Image.new('RGB', (w * 6, sum(a.height for a, _ in rows) * 2))
        y = 0
        for pair in rows:
            for g, ground in enumerate(GROUNDS):
                for i, p in enumerate(pair):
                    big = p.resize((p.width * 2, p.height * 2), Image.BICUBIC)
                    cell = Image.new('RGB', (w, big.height), ground)
                    cell.paste(big, (0, 0), big)
                    im.paste(cell, ((g * 2 + i) * w, y))
            y += pair[0].height * 2
        im.save(sheet)


main(sys.argv)
