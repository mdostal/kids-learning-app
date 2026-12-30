"""Take the colour step out of an upright join between two finished tiles, without painting anything.

usage: blend_join.py <left.png> <right.png> [<reach>]
For every row it measures how far the colours left and right of the join are apart, smooths that along the join,
and shares the difference between both sides, fading to nothing <reach> pixels away (default: an eighth of the tile's width).
The few pixels at the join itself, which an earlier healing may have half blended, are then evened out. Only colour moves,
never detail. For grass, snow, sand and water; not for a join that cuts through a thing. Writes both files in place.
"""
import sys
import numpy as np
from PIL import Image


def smooth(v: np.ndarray, sigma: float) -> np.ndarray:
    r = int(sigma * 3)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    p = np.pad(v, ((r, r), (0, 0)), mode='edge')
    return np.stack([np.convolve(p[:, c], k, mode='valid') for c in range(v.shape[1])], axis=1)


def blend(a: np.ndarray, b: np.ndarray, reach: int) -> tuple[np.ndarray, np.ndarray]:
    w = a.shape[1]
    band = max(6, w // 115)  # pixels each side that an earlier healing may have half blended: measured around, evened out last
    strip = max(4, w // 172)
    along = a.shape[0] / 60
    step = smooth(np.median(b[:, band:band + strip], axis=1) - np.median(a[:, -band - strip:-band], axis=1), along)
    t = np.arange(reach) / reach
    fade = (1 - t) ** 2 * (1 + 2 * t)  # 1 at the join, 0 and level at <reach>
    both = np.concatenate([a, b], axis=1)
    both[:, w - reach:w] += step[:, None] / 2 * fade[::-1][None, :, None]
    both[:, w:w + reach] -= step[:, None] / 2 * fade[None, :, None]
    # the band: each column's broad colour goes to a straight ramp between the colours at its two sides; its detail stays
    x0, x1 = w - band - 1, w + band
    lo = smooth(np.median(both[:, x0 - strip:x0 + 1], axis=1), along / 3)
    hi = smooth(np.median(both[:, x1:x1 + strip + 1], axis=1), along / 3)
    for x in range(x0 + 1, x1):
        k = (x - x0) / (x1 - x0)
        both[:, x] += lo * (1 - k) + hi * k - smooth(both[:, x], along / 3)
    return both[:, :w], both[:, w:]


if __name__ == '__main__':
    left, right = sys.argv[1:3]
    a, b = (np.array(Image.open(f).convert('RGB')).astype(float) for f in (left, right))
    assert a.shape == b.shape, 'two tiles of one size'
    a, b = blend(a, b, int(sys.argv[3]) if len(sys.argv) > 3 else a.shape[1] // 8)
    for f, v in ((left, a), (right, b)):
        Image.fromarray(np.uint8(np.clip(v + 0.5, 0, 255))).save(f)
