#!/usr/bin/env python3
"""Fit a painted play-page backdrop to the book's page (sticker-playscape epic).

usage: cut-page.py <page-<id>-<ts>.jpg> [--out dir]   (needs pillow)

Crops the middle to the page's shape (PAGE_W x PAGE_H, src/core/layout.ts BOOK.play.page) and saves it at
1.5x as public/assets/lantern/sticker-play/pages/<id>.webp. The scene draws it to cover the page, so a
small change of the page's size still fills it.
"""
import argparse
import re
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
PAGE_W, PAGE_H, SCALE = 1012, 450, 1.5


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--out', default=str(REPO / 'public/assets/lantern/sticker-play/pages'))
    a = ap.parse_args()
    src = Path(a.src)
    m = re.match(r'page-([a-z0-9-]+)-\d{8}T\d{6}Z', src.name)
    if not m:
        raise SystemExit('the file is named page-<id>-<ts>.<ext> (gen.sh names it so)')
    im = Image.open(src).convert('RGB')
    want = PAGE_W / PAGE_H
    if im.width / im.height > want:
        w = round(im.height * want)
        im = im.crop(((im.width - w) // 2, 0, (im.width - w) // 2 + w, im.height))
    else:
        h = round(im.width / want)
        im = im.crop((0, (im.height - h) // 2, im.width, (im.height - h) // 2 + h))
    im = im.resize((round(PAGE_W * SCALE), round(PAGE_H * SCALE)), Image.LANCZOS)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    f = out / f'{m.group(1)}.webp'
    im.save(f, 'WEBP', quality=78, method=6)
    print('wrote', f, im.size, f.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
