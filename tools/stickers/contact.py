#!/usr/bin/env python3
"""A contact sheet of every free-play sticker, place by place, for review (not shipped).

usage: contact.py <out.png> [--cols 10] [--size 160]
Reads content/stickers.json and public/assets/lantern/sticker-play/<id>.webp; a missing file shows as
a red box. Each place starts a new row; starters are marked with a gold dot.
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parents[2]
PAPER = (247, 240, 226)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--cols', type=int, default=10)
    ap.add_argument('--size', type=int, default=160)
    a = ap.parse_args()
    cat = json.loads((REPO / 'content/stickers.json').read_text())['stickers']
    places: dict[str, list[dict]] = {}
    for s in cat:
        places.setdefault(s['place'], []).append(s)
    rows: list[tuple[str, list[dict]]] = []
    for place, items in places.items():
        for i in range(0, len(items), a.cols):
            rows.append((place if i == 0 else '', items[i:i + a.cols]))
    cell, label, left = a.size + 12, 16, 110
    img = Image.new('RGB', (left + a.cols * cell, len(rows) * (cell + label) + 10), PAPER)
    d = ImageDraw.Draw(img)
    for r, (place, items) in enumerate(rows):
        y = 5 + r * (cell + label)
        d.text((8, y + cell // 2), place, fill=(90, 60, 30))
        for c, s in enumerate(items):
            x = left + c * cell
            f = REPO / 'public/assets/lantern/sticker-play' / f"{s['id']}.webp"
            if f.exists():
                st = Image.open(f).convert('RGBA').resize((a.size, a.size), Image.LANCZOS)
                img.paste(st, (x + 6, y + 6), st)
            else:
                d.rectangle((x + 6, y + 6, x + 6 + a.size, y + 6 + a.size), outline=(220, 0, 0), width=4)
            if s.get('starter'):
                d.ellipse((x + 6, y + 6, x + 22, y + 22), fill=(232, 170, 40))
            d.text((x + 6, y + cell - 2), s['id'], fill=(60, 60, 60))
    img.save(a.out)
    print('wrote', a.out, img.size, len(cat), 'stickers')


if __name__ == '__main__':
    main()
