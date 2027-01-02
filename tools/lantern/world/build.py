"""Write the shipped tiles and the backdrop from the working PNG tiles.

usage: build.py <working tiles dir> <public/assets/lantern/worlds> [<large tiles dir>]
The working dir holds one PNG per cell named <col>_<row>.png. 0_0 is the home painting; it is written to
<worlds>/winter-isometric-map.jpg only when HOME_TILE=1 (it was restored, see restore_block.py).
The large tiles dir holds the same cells at twice the size (restore_block.py writes restored2x/); each goes to
<worlds>/tiles2x/c<col>r<row>.webp, the home tile included. The game shows them where the screen needs them.
ONLY="-1,1 0,2" writes just those cells, small and large; the backdrop is always made from every tile.
MIN_Q=96 leaves out the qualities below 96: use it, with ONLY, for a tile whose flat snow makes a join measure over the limit.
Tiles go to <worlds>/tiles/c<col>r<row>.webp; the backdrop is every tile at one sixteenth size, softly blurred.
Each tile, small or large, takes the lowest WebP quality that passes check C2 (c2.py) with a margin, and lossless when none does:
one fixed quality left flat water and snow in 8 x 8 blocks (quality 80, playtest 2026-12-05).
"""
import glob, io, os, sys
from PIL import Image, ImageFilter
import numpy as np
import c2
TW, TH = 1376, 768
QUALITIES = tuple(q for q in (90, 94, 96, 98, 100) if q >= int(os.environ.get('MIN_Q', 0)))
BUSY_PSNR = 40.0  # dB, for a tile of leaves; still without blocks


def encode(tile: Image.Image, kind: str = 'WEBP', qualities: tuple[int, ...] = QUALITIES, lossless: bool = True, name: str = '') -> tuple[bytes, str]:
    """The smallest file of this kind that passes check C2 with a margin. When a WebP
    misses it at every quality, the tile gets a faint grain (1 level of 255, not visible): smooth snow has nothing for WebP to
    hold on to and falls into blocks. A picture full of small leaves has no blocks but never reaches C2's 42 dB: it may have
    BUSY_PSNR. After that it falls back to lossless when allowed; otherwise the top quality is kept."""
    painting = c2.rgb(tile)
    extra = {'method': 6} if kind == 'WEBP' else {'optimize': True}
    b, busy = io.BytesIO(), None
    grain = np.random.default_rng(3).normal(0, 1, painting.shape[:2])[..., None]
    grainy = Image.fromarray(np.uint8(np.clip(painting + grain + 0.5, 0, 255)))
    for how, picture in ((('', tile), (' with grain', grainy)) if kind == 'WEBP' and lossless else (('', tile),)):
        for q in qualities:
            b = io.BytesIO()
            picture.save(b, kind, quality=q, **extra)
            s = c2.score(c2.rgb(Image.open(b)), painting, name)
            if c2.passes(s, margin=0.05):
                return busy if busy and q >= 98 else (b.getvalue(), f'q{q}{how}')
            if kind == 'WEBP' and not busy and not how and s['psnr'] >= BUSY_PSNR and c2.passes({**s, 'psnr': c2.MIN_PSNR}, margin=0.02):
                busy = b.getvalue(), f'q{q} (busy picture, {s["psnr"]:.1f} dB)'
    if busy:
        return busy
    if kind != 'WEBP' or not lossless:
        return b.getvalue(), f'q{qualities[-1]} (C2 margin not met; top quality kept)'
    b = io.BytesIO()
    tile.save(b, 'WEBP', lossless=True, quality=100, method=6)
    return b.getvalue(), 'lossless'


src, out = sys.argv[1], sys.argv[2]
only = {tuple(int(v) for v in cell.split(',')) for cell in os.environ.get('ONLY', '').split()}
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
    if (c, r) != (0, 0) and (not only or (c, r) in only):
        data, how = encode(tile, name=f'c{c}r{r}')
        with open(os.path.join(out, 'tiles', f'c{c}r{r}.webp'), 'wb') as f:
            f.write(data)
        print(f'c{c}r{r}', how, len(data) // 1024, 'KB')
if os.environ.get('HOME_TILE') == '1':
    data, how = encode(Image.open(os.path.join(src, '0_0.png')).convert('RGB'), 'JPEG', (90, 93, 95, 97))
    with open(os.path.join(out, 'winter-isometric-map.jpg'), 'wb') as f:
        f.write(data)
    print('home tile', how, len(data) // 1024, 'KB')
if len(sys.argv) > 3:
    os.makedirs(os.path.join(out, 'tiles2x'), exist_ok=True)
    for f in sorted(glob.glob(os.path.join(sys.argv[3], '*.png'))):
        c, r = (int(v) for v in os.path.basename(f)[:-4].split('_'))
        if only and (c, r) not in only:
            continue
        big = Image.open(f).convert('RGB')
        assert big.size == (TW * 2, TH * 2), (c, r, big.size)
        # no lossless for the large ones: at this size it costs 2 to 3 MB a tile, and they are shown at or under their own size
        data, how = encode(big, lossless=False)
        with open(os.path.join(out, 'tiles2x', f'c{c}r{r}.webp'), 'wb') as f:
            f.write(data)
        print(f'large c{c}r{r}', how, len(data) // 1024, 'KB')
mosaic.resize((mosaic.width // 16, mosaic.height // 16), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0)).save(os.path.join(out, 'backdrop.webp'), quality=72, method=6)
print(len(cells), 'tiles; columns', c0, c1, 'rows', r0, r1)
