#!/usr/bin/env python3
"""Write the painting prompt for one sheet of free-play stickers (sticker-playscape epic).

usage: prompt.py <sheet number> [out.txt]
       prompt.py page:<page id> [out.txt]     (a play page's painted backdrop)

Reads content/stickers.json: every sticker with that `sheet` sits in its `cell` (1 to 9: a 3x3 grid
left to right, top to bottom; cut.py cuts the same cells). A sheet's empty cells get second takes of
its first things, since empty cells make the model invent frames and fillers. `bg` picks the backdrop:
`pale` (flat warm grey) for most things, `navy` for white and cream things, so the cutter can
tell them from the backdrop.
"""
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
BACKDROP = {
    'pale': 'a flat, even, pale warm-grey background (#E9E6E1)',
    'navy': 'a flat, even, deep navy-blue background (#1F2F66)',
}
LOOK = (
    'A sheet of {n} separate handmade plush stickers for a toddler storybook app, in the same soft plush look as the '
    'attached references: wool felt, fleece and knit textures, visible soft stitching, chunky rounded friendly shapes, '
    'gentle cheerful colours, warm upper-left key light, a soft contact shadow under each. {backdrop}. Arranged in a '
    '3 column by 3 row grid, evenly spaced, each object whole, centred in its own cell and filling about two thirds of '
    'it, with clear empty space all round; nothing touches or crosses a cell edge, and nothing overlaps another object. '
    'Original designs only: no characters from films, shows, games or brands, no logos. No text, no words, no numbers '
    'and no letters anywhere (except a letter that an item below asks for), no outlines, no grid lines, no borders, '
    'no frames, no white sticker edges.'
)
ROWS = ('Top row', 'Middle row', 'Bottom row')
PAGE = (
    'A wide, calm backdrop for a toddler sticker book page, in the same soft plush look as the attached references: '
    'a handmade felt and fleece diorama, soft stitching, gentle cheerful colours, soft even light. {draw}. Simple and '
    'uncluttered, with wide open empty space across the middle for stickers to be placed on; seen straight on, filling '
    'the whole picture edge to edge. No characters, no animals, no people, no text, no letters, no numbers, no border, '
    'no frame.'
)


def sheet_items(sheet: int) -> list[dict]:
    cat = json.loads((REPO / 'content/stickers.json').read_text())['stickers']
    items = sorted((s for s in cat if s['sheet'] == sheet), key=lambda s: s['cell'])
    cells = [s['cell'] for s in items]
    if not items or len(set(cells)) != len(cells) or not all(1 <= c <= 9 for c in cells):
        raise SystemExit(f'sheet {sheet}: want 1 to 9 stickers, each in its own cell 1 to 9 (got cells {cells})')
    return items


def prompt(sheet: int) -> str:
    items = sheet_items(sheet)
    bg = items[0]['bg']
    out = [LOOK.format(n=9, backdrop=BACKDROP[bg][0].upper() + BACKDROP[bg][1:])]
    # Empty cells make the model invent frames and fillers, so a short sheet fills its last cells with a
    # second take of its first things (cut.py --take picks a second take instead of the first).
    by_cell = {s['cell']: s for s in items}
    cells, spare = [], 0
    for c in range(1, 10):
        if c in by_cell:
            cells.append(by_cell[c]['draw'])
        else:
            first = items[spare % len(items)]
            cells.append(f'a second, slightly different take of ({first["cell"]}): {first["draw"]}')
            spare += 1
    for r in range(3):
        row = [f'({r * 3 + k + 1}) {d}' for k, d in enumerate(cells[r * 3:(r + 1) * 3])]
        out.append(f'{ROWS[r]}, left to right: ' + '; '.join(row) + '.')
    return '\n'.join(out) + '\n'


def page_prompt(page: str) -> str:
    pages = json.loads((REPO / 'content/stickers.json').read_text())['pages']
    found = [p for p in pages if p['id'] == page]
    if not found:
        raise SystemExit(f'no page {page!r} in content/stickers.json')
    return PAGE.format(draw=found[0]['draw'][0].upper() + found[0]['draw'][1:]) + '\n'


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    text = page_prompt(sys.argv[1][5:]) if sys.argv[1].startswith('page:') else prompt(int(sys.argv[1]))
    if len(sys.argv) > 2:
        Path(sys.argv[2]).write_text(text)
    else:
        sys.stdout.write(text)
