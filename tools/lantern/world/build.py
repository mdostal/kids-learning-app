"""Write the shipped tiles and the backdrop from the working PNG tiles.

usage: build.py <working tiles dir> <public/assets/lantern/worlds>
The working dir holds one PNG per cell named <col>_<row>.png (0_0 is the home painting and is not rewritten).
Tiles go to <worlds>/tiles/c<col>r<row>.webp; the backdrop is every tile at one sixteenth size, softly blurred.
"""
import glob, os, sys
from PIL import Image, ImageFilter
TW, TH = 1376, 768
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
        tile.save(os.path.join(out, 'tiles', f'c{c}r{r}.webp'), quality=80, method=6)
mosaic.resize((mosaic.width // 16, mosaic.height // 16), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0)).save(os.path.join(out, 'backdrop.webp'), quality=72, method=6)
print(len(cells), 'tiles; columns', c0, c1, 'rows', r0, r1)
