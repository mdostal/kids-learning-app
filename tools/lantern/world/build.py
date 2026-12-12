"""Write the shipped tiles and the backdrop from the working PNG tiles.

usage: build.py <working tiles dir> <public/assets/lantern/worlds>
The working dir holds one PNG per cell named <col>_<row>.png (0_0 is the home painting and is not rewritten).
Tiles go to <worlds>/tiles/c<col>r<row>.webp; the backdrop is every tile at one sixteenth size, softly blurred.
Each tile takes the lowest WebP quality that passes check C2 (c2.py) with a margin, and lossless when none does:
one fixed quality left flat water and snow in 8 x 8 blocks (quality 80, playtest 2026-12-05).
"""
import glob, io, os, sys
from PIL import Image, ImageFilter
import c2
TW, TH = 1376, 768
QUALITIES = (90, 94, 96, 98, 100)


def encode(tile: Image.Image) -> tuple[bytes, str]:
    painting = c2.rgb(tile)
    for q in QUALITIES:
        b = io.BytesIO()
        tile.save(b, 'WEBP', quality=q, method=6)
        if c2.passes(c2.score(c2.rgb(Image.open(b)), painting), margin=0.05):
            return b.getvalue(), f'q{q}'
    b = io.BytesIO()
    tile.save(b, 'WEBP', lossless=True, quality=100, method=6)
    return b.getvalue(), 'lossless'


src, out = sys.argv[1], sys.argv[2]
cells = sorted(tuple(int(v) for v in os.path.basename(f)[:-4].split('_')) for f in glob.glob(os.path.join(src, '*.png')))
c0, c1 = min(c for c, _ in cells), max(c for c, _ in cells)
r0, r1 = min(r for _, r in cells), max(r for _, r in cells)
assert len(cells) == (c1 - c0 + 1) * (r1 - r0 + 1), 'the block has a hole'
os.makedirs(os.path.join(out, 'tiles'), exist_ok=True)
mosaic = Image.new('RGB', ((c1 - c0 + 1) * TW, (r1 - r0 + 1) * TH))
for c, r in cells:
    tile = Image.open(os.path.join(src, f'{c}_{r}.png')).convert('RGB')
    assert tile.size == (TW, TH), (c, r, tile.size)
    mosaic.paste(tile, ((c - c0) * TW, (r - r0) * TH))
    if (c, r) != (0, 0):
        data, how = encode(tile)
        with open(os.path.join(out, 'tiles', f'c{c}r{r}.webp'), 'wb') as f:
            f.write(data)
        print(f'c{c}r{r}', how, len(data) // 1024, 'KB')
mosaic.resize((mosaic.width // 16, mosaic.height // 16), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0)).save(os.path.join(out, 'backdrop.webp'), quality=72, method=6)
print(len(cells), 'tiles; columns', c0, c1, 'rows', r0, r1)
