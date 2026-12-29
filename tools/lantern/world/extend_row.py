"""Open a new row of tiles below finished ones: mend the joins and paint paths across them, in one pass.

usage (from the working folder that holds tiles/, restored2x/ and out/):
  extend_row.py sketch                 the source of every window, with the join cut out in pink and the paths of PATHS as plain bands
  extend_row.py paint [takes]          paint every window `takes` times (default 3), 4K each
  extend_row.py review                 drift of every take and an overview of each, in <out>/review/
  extend_row.py compose <c=take>..     one picture from one take per window, e.g. -1=2 0=1
                                       writes <out>/master.png, cuts.jpg, joins/ and new tiles to extended/ and extended2x/
                                       keep=<b|p>@<x>,<y>: at that spot (block pixels at tile size) keep the old picture (b)
                                       or the paint (p)

ROW0 (default 1) is the finished row, ROW0 + 1 the new one; columns C0..C1 (default -1..1). PATHS names a JSON file:
{"paths": [{"name": "...", "points": [[x, y], ...], "width": 40}], "gaps": [[x0, y0, x1, y1], ...]}
(gaps: further damaged strips to cut out, such as an upright join), in block pixels at tile size from the block's top left.

How it differs from restore_block.py: the finished row stays as it is except where the paint is needed. The paint is cut
into the old picture along the line where the two agree best, and the outer edge of the block keeps the old pixels
exactly, so the tiles around it still join; only beside the mended join does the paint run out to the edge (the closed
tiles there get their own pass when they open). The finished row's large tiles are the base, so nothing sharp is lost.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import restore_block as rb
from restore_block import TW, TH, S

ROW0 = int(os.environ.get('ROW0', '1'))
C0, C1 = int(os.environ.get('C0', '-1')), int(os.environ.get('C1', '1'))
OUT = os.environ.get('OUT', f'out/row{ROW0 + 1}')
PATHS = os.environ.get('PATHS', f'{OUT}/paths.json')
N = C1 - C0 + 1
W, H = TW * S, TH * S
EDGE = 480  # px in the master: the cut along the outer edge of the block lies inside this band
TOP = (0.55, 0.86)  # the cut into the finished row lies between these parts of its height; above it only the paths are new
rb.OUT = OUT
GAP = (24, 52)  # px at tile size above and below the join that are cut out, so the painter has to fill them (the smears reach that far)
PINK = (255, 0, 200)
PROMPT = """This is part of one large isometric painting of a toy-like miniature world for a children's game, seen from above. It is unfinished in two ways. Finish it.

1. Flat bright pink strips run across the picture. The painting is missing there. Paint what belongs in them so that the parts on both sides become one continuous painting: complete the roof tops, chimneys, haystacks, bushes and fences that a strip cuts, let grass flow into grass and snow into snow with a soft natural edge, and carry shadows through. Where the grass is lighter on one side and darker on the other, let one shade pass slowly into the other. Afterwards nobody can tell where the strips were. No pink is left.

2. Flat plain bands, brown on grass and grey on snow, mark where new paths go. Turn each band into a finished path along exactly the same line and at the same width: many rounded grey stepping stones of different sizes and shapes, close together, two or three abreast, each with soft light and shadow, set in the ground exactly like the finished stone path that is already in this picture. On snow the same stones lie in trodden snow. Every path is unbroken from end to end and joins the finished path it meets.

Keep everything else exactly as it is: every building, sign post, tree, footpath, fence, stall, animal and rock stays at exactly the same position and the same size, snow stays snow and grass stays grass. Same camera, same soft warm light, same clay and felt toy style, same colours. Add no buildings, rocks, signs or snow. No writing, no letters, no people, no borders.
Render it sharp and richly detailed: crisp edges on roofs, planks, stones, fruit and branches, fine felt and clay texture.
"""


def block(folder, size):
    im = Image.new('RGB', (TW * size * N, TH * size * 2))
    for i in range(N):
        for j in (0, 1):
            c, r = C0 + i, ROW0 + j
            p = f'{folder}/{c}_{r}.png'
            t = Image.open(p if os.path.exists(p) else f'tiles/{c}_{r}.png').convert('RGB')
            if t.size != (TW * size, TH * size):
                t = t.resize((TW * size, TH * size), Image.LANCZOS)
            im.paste(t, (i * TW * size, j * TH * size))
    return im


def along(points, step):
    """Points every `step` px along a smooth curve through `points` (Catmull-Rom), each with its direction."""
    p = np.array([points[0], *points, points[-1]], float)
    dense = np.concatenate([[0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (-a + 3 * b - 3 * c + d) * t ** 3)
                             for t in np.linspace(0, 1, 60, endpoint=False)] for a, b, c, d in zip(p, p[1:], p[2:], p[3:])])
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(dense, axis=0).T))]
    at = np.arange(0, run[-1], step)
    return np.stack([np.interp(at, run, dense[:, 0]), np.interp(at, run, dense[:, 1])], 1)


def sketch():
    im = block('tiles', 1)
    im.save(f'{OUT}/before.png')
    ground = np.asarray(im.filter(ImageFilter.GaussianBlur(12)), float)
    band = Image.new('L', im.size, 0)
    d = ImageDraw.Draw(band)
    plan = json.load(open(PATHS))
    paths = plan['paths']
    for path in paths:
        for x, y in along(path['points'], 6):
            w = path['width']
            d.ellipse((x - w * .62, y - w * .4, x + w * .62, y + w * .4), fill=235)
    earth = np.where((ground.min(2) > 150)[..., None], np.array([176, 176, 190.]), np.array([150, 128, 84.]))
    gap = ImageDraw.Draw(im)
    gap.rectangle((0, TH - GAP[0], im.width, TH + GAP[1]), fill=PINK)
    for g in plan.get('gaps', []):
        gap.rectangle(g, fill=PINK)
    a = np.asarray(band.filter(ImageFilter.GaussianBlur(4)), float)[..., None] / 255
    im = Image.fromarray(np.uint8(np.asarray(im, float) * (1 - a) + earth * a))
    band.save(f'{OUT}/band.png')
    im.save(f'{OUT}/sketch.png')
    for i in range(N - 1):
        w = f'{OUT}/w{C0 + i}_{ROW0}'
        os.makedirs(w, exist_ok=True)
        im.crop((i * TW, 0, (i + 2) * TW, 2 * TH)).save(f'{w}/source.png')
    print('wrote', f'{OUT}/sketch.png')


def load_take(c, take):
    """The take at master size, its overall colour matched to the picture before the sketch (the sketch has pink in it)."""
    a = np.asarray(Image.open(f'{OUT}/w{c}_{ROW0}/take{take}.jpg').convert('RGB').resize((2 * W, 2 * H), Image.LANCZOS), np.float32)
    x = (c - C0) * TW
    box = (x, 0, x + 2 * TW, 2 * TH)
    src = np.asarray(Image.open(f'{OUT}/before.png').crop(box).resize((2 * W, 2 * H), Image.BICUBIC), np.float32)
    same = np.asarray(Image.open(f'{OUT}/sketch.png').crop(box), int) - np.asarray(Image.open(f'{OUT}/before.png').crop(box), int)
    same = np.asarray(Image.fromarray(np.uint8(np.abs(same).max(2) < 2) * 255).resize((2 * W, 2 * H))) > 128
    shift = np.median((a - src)[same], 0)
    print(f'window {c} take {take}: colour shift', np.round(shift, 1))
    return a - shift


def compose(picks, keep):
    base = np.asarray(block('restored2x', S), np.float32)
    cuts = []
    paint = np.zeros_like(base)
    for i, c in enumerate(sorted(picks)):  # windows left to right, each cut into the last through the middle of the shared column
        one = np.zeros_like(base)
        one[:, i * W:(i + 2) * W] = load_take(c, picks[c])
        if i == 0:
            paint = one
        else:
            paint[:, (i + 1) * W:] = one[:, (i + 1) * W:]
            one[:, :i * W] = paint[:, :i * W]
            paint = rb.merge(paint, one, i * W, (i + 1) * W, cuts, 0)
    t = lambda a: a.transpose(1, 0, 2)
    spots = [(y * S, x * S, 'a' if who == 'b' else 'b') for who, x, y in keep]
    m = t(rb.merge(t(base), t(paint), int(TOP[0] * H), int(TOP[1] * H), [], 0, [(c, r, s) for r, c, s in spots if r < H]))
    # above the cut only the new paths come from the paint, with a soft edge
    near = Image.open(f'{OUT}/band.png').resize((N * W, 2 * H)).point(lambda v: 255 if v > 20 else 0)
    near = near.resize((N * W // 8, H // 4)).filter(ImageFilter.MaxFilter(7)).resize((N * W, 2 * H)).filter(ImageFilter.GaussianBlur(14))
    k = np.asarray(near, np.float32)[..., None] / 255
    m = m * (1 - k) + paint * k
    m = t(rb.merge(t(m), t(base), 2 * H - EDGE, 2 * H, [], 0))
    whole = m
    m = rb.merge(base, m, 0, EDGE, [], 0)
    m = rb.merge(m, base, N * W - EDGE, N * W, [], 0)
    # beside the join the mended strip runs out to the edge: the old cut line is not kept there
    y = np.arange(2 * H, dtype=np.float32)
    k = np.clip(np.minimum(y - H * 0.8, H * 1.2 - y) / 80, 0, 1)[:, None, None]
    m = m * (1 - k) + whole * k
    master = Image.fromarray(np.uint8(np.clip(m, 0, 255) + .5))
    master.save(f'{OUT}/master.png')
    changed = np.abs(np.asarray(master, int) - np.uint8(base)).max(2) > 1
    print(f'{changed.mean():.0%} of the block changed; the finished row {changed[:H].mean():.0%}')
    side = np.r_[changed[:int(H * .8), [0, -1]], changed[int(H * 1.2) + 1:, [0, -1]]]
    print('outer edge kept (but for the join):', not (changed[[0, -1]].any() or side.any()))
    low = master.resize((TW * N, TH * 2), Image.LANCZOS)
    dr = rb.drift(rb.grey(Image.open(f'{OUT}/before.png')), rb.grey(low))
    print(f'drift: median {np.median(dr):.1f}, max {dr.max():.1f} px (new paths move blocks they cross)')
    os.makedirs(f'{OUT}/joins', exist_ok=True)
    for i in range(N):
        master.crop((i * W, H - 700, (i + 1) * W, H + 700)).save(f'{OUT}/joins/c{C0 + i}.jpg', quality=92)
    old = block('tiles', 1)
    for size, folder in ((1, 'extended'), (S, 'extended2x')):
        os.makedirs(folder, exist_ok=True)
        pic = master if size == S else low
        for i in range(N):
            for j in (0, 1):
                box = (i * TW * size, j * TH * size, (i + 1) * TW * size, (j + 1) * TH * size)
                tile = pic.crop(box)
                if size == 1:  # shrinking and growing again is not exact: take the old pixels wherever nothing was painted
                    ch = Image.fromarray(np.uint8(changed) * 255).crop((box[0] * S, box[1] * S, box[2] * S, box[3] * S))
                    mask = ch.resize((TW, TH), Image.BOX).point(lambda v: 255 if v else 0)
                    tile = Image.composite(tile, old.crop(box), mask)
                tile.save(f'{folder}/{C0 + i}_{ROW0 + j}.png')
    low.save(f'{OUT}/after.jpg', quality=92)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    os.makedirs(OUT, exist_ok=True)
    rb.WINDOWS = [(C0 + i, ROW0) for i in range(N - 1)]
    rb.PROMPT = PROMPT
    if cmd == 'sketch':
        sketch()
    elif cmd == 'paint':
        rb.paint(int(sys.argv[2]) if len(sys.argv) > 2 else 3)
    elif cmd == 'review':
        rb.review()
    elif cmd == 'compose':
        picks, keep = {}, []
        for a in sys.argv[2:]:
            if a.startswith('keep='):
                who, at = a[5:].split('@')
                keep.append((who, *(int(v) for v in at.split(','))))
            else:
                c, tk = a.split('=')
                picks[int(c)] = int(tk)
        assert set(picks) == {c for c, _ in rb.WINDOWS}, f'name one take for each of {rb.WINDOWS}'
        compose(picks, keep)
    else:
        sys.exit(__doc__)
