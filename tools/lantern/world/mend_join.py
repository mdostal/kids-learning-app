"""Mend a join between two finished tiles that cuts through a thing (a house, a wheel), without touching the rest of either.

usage: mend_join.py paint   <first.png> <second.png> S|E <along> <out dir> "<what the line cuts through>" [takes] [<half gap>]
       mend_join.py compose <first.png> <second.png> S|E <along> <out dir> <take> <from> <to> [<half band>]

The large (twice size) working tiles; S: second lies below first, E: to its right. <along> is where on the join, in px of the
large tile, the piece starts: 1376 long and 384 deep on each side for S, 1376 across the join and 768 along it for E.
paint    the painter gets that piece with a strip of <half gap> px (default 22) to each side of the join cut out in pink, and fills
         it (gen.sh, one 2K picture a take: it costs money). Shown the line itself, it paints the line again.
compose  only a band across the join is kept, <half band> px (default 40) to each side and soft over as many more, from <from>
         to <to> along the join (large tile px). Its colours are moved to those of the tiles round it, so it has no edge of
         its own. Writes <out dir>/first.png, second.png (whole tiles) and compare.png (before above, after below). It prints how
         far the paint has shifted from the tiles just outside the band: over 2 px, take another. Look at compare.png at full size.
For a colour step in plain ground use blend_join.py: it is free.
"""
import os, subprocess, sys
import numpy as np
from PIL import Image

BW, BH = 1376, 768
PINK = (255, 0, 200)
HERE = os.path.dirname(os.path.abspath(__file__))


def load(first, second, axis):
    """Both tiles as one picture, and where the join is in it."""
    a, b = (np.asarray(Image.open(p).convert('RGB'), np.float32) for p in (first, second))
    return np.concatenate([a, b], 0 if axis == 'S' else 1), a.shape[0 if axis == 'S' else 1]


def corner(axis, at, along):
    return (along, at - BH // 2) if axis == 'S' else (at - BW // 2, along)


def soft(v, r):
    """A strong blur of a float picture; beyond its edge there is nothing (0)."""
    h, w = v.shape[0] + 6 * r, v.shape[1] + 6 * r
    k = np.exp(-2 * (np.pi * r) ** 2 * (np.fft.fftfreq(h)[:, None] ** 2 + np.fft.rfftfreq(w)[None] ** 2))
    return np.fft.irfft2(np.fft.rfft2(v, (h, w), (0, 1)) * k[..., None], (h, w), (0, 1))[:v.shape[0], :v.shape[1]].astype(np.float32)


def ramp(d, half, fade):
    """1 inside `half`, 0 beyond `half + fade`, soft between."""
    t = np.clip((half + fade - d) / fade, 0, 1)
    return t * t * (3 - 2 * t)


def shift(a, b, reach=6):
    """How far b lies from a (dx, dy), by the best match of their edges."""
    ga, gb = (np.hypot(*np.gradient(v.mean(2))) for v in (a, b))
    ga, gb = ga - ga.mean(), gb - gb.mean()
    m = reach
    best = max(((float((ga[m:-m, m:-m] * gb[m + y:gb.shape[0] - m + y, m + x:gb.shape[1] - m + x]).sum()), x, y) for y in range(-m, m + 1) for x in range(-m, m + 1)))
    return best[1], best[2]


def mend(old, new, mask, near=48):
    """`new` into `old` where `mask` is; its broad colours are first moved to old's, taken from where the paint is not used."""
    keep = np.repeat((mask < 0.01)[..., None].astype(np.float32), 3, 2)
    off = soft((old - new) * keep, near) / np.maximum(soft(keep, near), 1e-4)
    return np.clip(old + (new + off - old) * mask[..., None], 0, 255)


def main(argv):
    what, first, second, axis, along, out = argv[1:7]
    both, at = load(first, second, axis)
    x, y = corner(axis, at, int(along))
    here = both[y:y + BH, x:x + BW]
    assert here.shape == (BH, BW, 3), 'the piece runs off the tiles'
    os.makedirs(out, exist_ok=True)
    if what == 'paint':
        src = f'{out}/source.png'
        gap = int(argv[9]) if len(argv) > 9 else 22
        cut = here.copy()
        cut[(slice(BH // 2 - gap, BH // 2 + gap), slice(None)) if axis == 'S' else (slice(None), slice(BW // 2 - gap, BW // 2 + gap))] = PINK
        Image.fromarray(np.uint8(cut)).save(src)
        open(f'{out}/prompt.txt', 'w').write(
            f'A narrow {"level" if axis == "S" else "upright"} strip of this painting is missing: it is filled with flat pink from edge to edge. It runs through {argv[7]}. '
            'Paint what belongs in the strip, so the picture is whole: every edge, board, stone and spoke runs on through it from one side to the other, and light and colour pass smoothly. '
            'No pink is left, and nobody can see where the strip was: no line, no step in colour, no smear. '
            'Everything outside the strip stays exactly as it is: the same things in the same places at the same size, the same light, colours, camera and brushwork. Add nothing, no text.')
        for n in range(1, int(argv[8]) + 1 if len(argv) > 8 else 2):
            subprocess.run(['sh', f'{HERE}/gen.sh', 'gemini-3-pro-image', f'{out}/prompt.txt', '2K', out, f'take{n}', src], check=True)
        return 0
    take = next(p for p in sorted(os.path.join(out, f) for f in os.listdir(out)) if os.path.basename(p).startswith(f'take{argv[7]}'))
    new = np.asarray(Image.open(take).convert('RGB').resize((BW, BH), Image.LANCZOS), np.float32)
    start, end, half = int(argv[8]), int(argv[9]), int(argv[10]) if len(argv) > 10 else 40
    yy, xx = np.mgrid[0:BH, 0:BW] + 0.5
    across, on = (np.abs(yy - BH / 2), xx + x) if axis == 'S' else (np.abs(xx - BW / 2), yy + y)
    mid, length = (start + end) / 2, (end - start) / 2
    mask = ramp(across, half, half) * ramp(np.abs(on - mid), length - 60, 60)
    for name, side in (('first', slice(None, BH // 2 - half) if axis == 'S' else None), ('second', slice(BH // 2 + half, None) if axis == 'S' else None)):
        cut = (lambda v: v[side]) if axis == 'S' else (lambda v: v[:, :BW // 2 - half] if name == 'first' else v[:, BW // 2 + half:])
        print(f'{name}: the paint lies {shift(cut(here), cut(new))} px from the tile')
    after = mend(here, new, mask)
    whole = both.copy()
    whole[y:y + BH, x:x + BW] = after
    a, b = (whole[:at], whole[at:]) if axis == 'S' else (whole[:, :at], whole[:, at:])
    for name, v in (('first', a), ('second', b)):
        Image.fromarray(np.uint8(v + 0.5)).save(f'{out}/{name}.png')
    Image.fromarray(np.uint8(np.concatenate([here, after], 0) + 0.5)).save(f'{out}/compare.png')
    print('changed px outside the band:', int((np.abs(whole - both).max(2) > 0.5).sum() - (np.abs(after - here).max(2) > 0.5).sum()))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
