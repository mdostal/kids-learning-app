"""Take a part of one paid picture into the working tiles along a line you draw, with the colours matched: for a retouch whose edges moved a little.

usage (from the working folder that holds tiles/ and restored2x/): cross.py <cuts.json>
{"window": [c, r],                    upper left tile of the 2 x 2 window the picture shows
 "take": "out/x/w-3_0/take1.jpg",
 "shapes": [[[x, y], ...], ...],      what to take, in window pixels at tile size; run the lines through open ground, between things
 "soft": 10}                          half the width of the fade (default 10)
Where the picture and the tiles agree, their slow difference in colour is measured and taken out of the picture first. Everything
outside the shapes and their fade stays byte for byte. Writes the tiles in place (keep the old ones) and out/crossed.jpg to look at.
extend_col.py compose does the same for straight strips and bands; use this when a box would show.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TW, TH = 1376, 768


def smooth(z: np.ndarray, r: int = 22) -> np.ndarray:
    """A soft blur of a plain number field: three box blurs each way, by running sums."""
    z = np.float64(z)
    for ax in (0, 1) * 3:
        p = np.pad(z, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)], mode='edge').cumsum(ax)
        n = p.shape[ax]
        z = (np.take(p, range(2 * r + 1, n), ax) - np.take(p, range(n - 2 * r - 1), ax)) / (2 * r + 1)
    return z


def colour_shift(old: Image.Image, new: Image.Image) -> list:
    """What to add to `new` in each channel, as small fields, so that it meets `old`; only places that agree count."""
    small = (old.width // 8, old.height // 8)
    a, b = np.asarray(old.resize(small), float), np.asarray(new.resize(small), float)
    ok = (np.abs(a - b).max(2) < 18).astype(float)
    w = smooth(ok) + .02
    return [Image.fromarray(np.float32(smooth((a - b)[..., k] * ok) / w)).resize(old.size, Image.BICUBIC) for k in range(3)]


def cross(old: Image.Image, new: Image.Image, shapes: list, soft: float) -> Image.Image:
    """`shapes` in pixels of `old`."""
    new = new.convert('RGB').resize(old.size, Image.LANCZOS)
    m = Image.new('L', old.size, 0)
    for s in shapes:
        ImageDraw.Draw(m).polygon([tuple(p) for p in s], fill=255)
    al = np.asarray(m.filter(ImageFilter.GaussianBlur(soft)), np.float32)[..., None] / 255
    o = np.asarray(old, np.float32)
    n = np.asarray(new, np.float32) + np.stack([np.asarray(f) for f in colour_shift(old, new)], 2)
    out = np.uint8(np.clip(o + (n - o) * al + .5, 0, 255))
    return Image.fromarray(np.where(al > 0, out, np.asarray(old)))


def main(argv):
    if len(argv) != 2:
        sys.exit(__doc__)
    with open(argv[1]) as f:
        job = json.load(f)
    c, r = job['window']
    cells = [(c + i, r + j) for j in (0, 1) for i in (0, 1)]
    old = Image.new('RGB', (4 * TW, 4 * TH))
    for x, y in cells:
        big = f'restored2x/{x}_{y}.png'
        t = Image.open(big if os.path.exists(big) else f'tiles/{x}_{y}.png').convert('RGB')
        old.paste(t if t.width == 2 * TW else t.resize((2 * TW, 2 * TH), Image.LANCZOS), ((x - c) * 2 * TW, (y - r) * 2 * TH))
    out = cross(old, Image.open(job['take']), [[(2 * x, 2 * y) for x, y in s] for s in job['shapes']], 2 * job.get('soft', 10))
    for x, y in cells:
        box = ((x - c) * 2 * TW, (y - r) * 2 * TH, (x - c + 1) * 2 * TW, (y - r + 1) * 2 * TH)
        t = out.crop(box)
        if np.array_equal(np.asarray(t), np.asarray(old.crop(box))):
            continue
        if os.path.exists(f'restored2x/{x}_{y}.png'):
            t.save(f'restored2x/{x}_{y}.png')
        t.resize((TW, TH), Image.LANCZOS).save(f'tiles/{x}_{y}.png')
        print('wrote', x, y)
    out.resize((2 * TW, 2 * TH), Image.LANCZOS).save('out/crossed.jpg', quality=92)


if __name__ == '__main__':
    main(sys.argv)
