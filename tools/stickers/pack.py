#!/usr/bin/env python3
"""Pack the free-play stickers into one sprite sheet per place (sticker-playscape epic).

usage: pack.py [--src dir] [--out dir] [--quality N] [--check]
       (needs pillow: `uv run --with pillow tools/stickers/pack.py`)

The app installs every file it precaches, and each file is a request on a new device (the install
budget, scripts/budget.mjs, counts files as well as bytes). So the 256 px die-cut stickers that
cut.py makes in art/stickers/cut/<id>.webp are not shipped one by one: this packs each place's
stickers into public/assets/lantern/sticker-play/sheets/<place>.webp, a plain grid of 256x256
cells that the app loads with Phaser's load.spritesheet (no frame JSON).

- A place's stickers go in catalog order (content/stickers.json), left to right, top to bottom, so
  a sticker's frame is its index among its place's stickers. src/core/stickerPlay.ts derives the
  same index; nobody keeps a frame number by hand.
- The grid is the same rule as sheetGrid() in src/core/stickerPlay.ts: rows = ceil(n / 8),
  cols = ceil(n / rows), so no sheet is wider than 8 cells (2048 px) and a place holds at most
  64 stickers. Empty cells at the end are transparent.
- WebP: lossy colour at --quality (default 80, the single files' quality) with lossless alpha,
  method 6. Each 256 px cell lines up with WebP's 16 px blocks, so re-encoding a q80 cut-out at
  q80 changes it least (higher qualities came out further from the cut-outs and bigger).

--check builds nothing: it says whether every sheet on disk has the size its sticker count
needs (and exits 1 if not). The unit tests check the same (tests/unit/stickerPlay.test.ts).
"""
import argparse
import json
import math
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
CELL = 256
MAX_COLS = 8


def grid(n: int) -> tuple[int, int]:
    """(cols, rows) for n stickers; keep in step with sheetGrid() in src/core/stickerPlay.ts."""
    if n < 1 or n > MAX_COLS * MAX_COLS:
        raise SystemExit(f'a place needs 1 to {MAX_COLS * MAX_COLS} stickers, not {n}')
    rows = math.ceil(n / MAX_COLS)
    return math.ceil(n / rows), rows


def show(p: Path) -> str:
    return str(p.relative_to(REPO)) if p.is_relative_to(REPO) else str(p)


def places() -> dict[str, list[str]]:
    """Each place's sticker ids in catalog order, places in the order they first appear."""
    cat = json.loads((REPO / 'content/stickers.json').read_text())['stickers']
    out: dict[str, list[str]] = {}
    for s in cat:
        out.setdefault(s['place'], []).append(s['id'])
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=str(REPO / 'art/stickers/cut'))
    ap.add_argument('--out', default=str(REPO / 'public/assets/lantern/sticker-play/sheets'))
    ap.add_argument('--quality', type=int, default=80)
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    src, out = Path(a.src), Path(a.out)
    by_place = places()
    bad = []
    if a.check:
        for place, ids in by_place.items():
            cols, rows = grid(len(ids))
            f = out / f'{place}.webp'
            size = Image.open(f).size if f.exists() else None
            if size != (cols * CELL, rows * CELL):
                bad.append(f'{f.name}: {size}, want {(cols * CELL, rows * CELL)} for {len(ids)} stickers')
        extra = sorted(p.name for p in out.glob('*.webp') if p.stem not in by_place)
        bad += [f'{n}: no place has this name' for n in extra]
        print('\n'.join(bad) if bad else f'{len(by_place)} sheets match the catalog')
        sys.exit(1 if bad else 0)

    out.mkdir(parents=True, exist_ok=True)
    missing = [i for ids in by_place.values() for i in ids if not (src / f'{i}.webp').exists()]
    if missing:
        raise SystemExit(f'no cut-out in {src} for: {", ".join(missing)} (cut it with cut.py first)')
    total = 0
    for place, ids in by_place.items():
        cols, rows = grid(len(ids))
        sheet = Image.new('RGBA', (cols * CELL, rows * CELL), (0, 0, 0, 0))
        for i, sid in enumerate(ids):
            im = Image.open(src / f'{sid}.webp').convert('RGBA')
            if im.size != (CELL, CELL):
                raise SystemExit(f'{sid}.webp is {im.size}, want {CELL}x{CELL}')
            sheet.paste(im, ((i % cols) * CELL, (i // cols) * CELL))
        f = out / f'{place}.webp'
        sheet.save(f, 'WEBP', quality=a.quality, method=6, alpha_quality=100, exact=False)
        total += f.stat().st_size
        print(f'{show(f)}: {len(ids)} stickers, {cols}x{rows} cells, {f.stat().st_size // 1024} KB')
    for p in out.glob('*.webp'):
        if p.stem not in by_place:
            p.unlink()
            print('removed', show(p), '(no such place)')
    print(f'{len(by_place)} sheets, {total / 1048576:.2f} MB')


if __name__ == '__main__':
    main()
