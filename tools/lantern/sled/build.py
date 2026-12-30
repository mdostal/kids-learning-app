#!/usr/bin/env python3
"""Cut the painted Sled Hill sled out of its take, size it and measure its deck.

usage: UV_CACHE_DIR=/pantheon/scratch/uv-cache uv run --with numpy --with pillow --with scipy \
         tools/lantern/sled/build.py [--review <dir>] [--refs <dir>]

The home map was painted with a small sled on the hill. The game now draws this prop there, so the
tool also paints that small sled out of the map (see `bare`).

Reads the kept take (SOURCE, painted on a flat navy backdrop in the map's three-quarter view: a
slatted deck running from the backrest at the upper left down to the front at the lower right, two
runners that curl up at the front) and writes:

- public/assets/lantern/props/sled.webp: the sled on transparency, WIDTH px across (about 2x what
  it shows at on the ride, for a DPR 2 tablet), WebP q82 with lossless alpha.
- src/core/lantern/sledArt.json: where things are in that picture, in its own px. Each is a
  straight line given by its two ends, `back` (upper left) then `front` (lower right):
  - `nearEdge`: the deck's near edge, the crease where the top of the nearest slat meets its side,
    from the back end of the slat (under the backrest) to the deck's front corner.
  - `rail`: everything of the sled below this line is the near rail (the near slat's side, the
    side board, the near legs and the near runner). The game draws that over the riders.
  - `seat`: the riders' seats lie on this line, a little below `rail`, so the rail covers a
    rider's lower edge and it reads as sitting in the sled.
  - `ground`: the near runner's foot on the snow, from its back end to where it starts to curl.
  and `across`, the step from the near side of the sled to its far side (so `ground` moved by
  `across` is the far runner's foot, and the four ends are the sled's footprint on the snow).
  src/core/lantern/sledRig.ts turns these into the seat points, the rail cut and the depth the
  sled sorts at; src/scenes/lantern/sledProp.ts draws the sled.
- public/assets/lantern/props/sled-hill-snow.webp: the patch of the home map under the painted
  sled, with the sled and its shadow painted out (`bare` in sledArt.json says where it goes on the
  map, in painting px). The game lays it over the map for good. The sled's wood is found by its
  colour (warm, against the cool snow); that shape, widened and carried down to the left over its
  shadow, is filled in from the snow round it (a smooth membrane fill, plus a little of the
  snow's own grain), and the patch fades out over the last px inside the untouched snow, so no
  edge shows.

The navy is keyed off with the story props' cutter (tools/lantern/story/build.py `cut`, which
unmixes the edge from the backdrop so no navy fringe shows on the snow). The lines are found from
the picture: the underside of the deck is the bottom of the first solid run down each column that
has open air between the deck and the runner; the crease is the sharpest fall in brightness just
above it (the lit top of the slat against its shaded side); the ground line is the lowest solid
pixel of each column along the near runner. RAIL_LIP and SEAT_DROP are the two choices a person
makes; look at the review picture after changing them.

--review writes <dir>/sled-review.png: the cut on snow and on twilight navy, a copy with the lines
drawn on it (pink near edge, blue rail, green seat, orange ground, dashed orange the far runner's
foot), and the near rail on its own
(what is drawn over the riders: it must show only the near side of the sled); and
<dir>/sled-hill-review.png: the hill as painted, the hill with the patch laid on it, and the part
that was filled in (red), 4x.
--refs writes the two crops of the home map (round the painted sled, and close on it) that the
painting prompt takes as references.
"""
import argparse
import importlib.util
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import binary_dilation, gaussian_filter, shift as nd_shift
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve

REPO = Path(__file__).resolve().parents[3]
SOURCE = REPO / 'art/sled/sled-20261221T2355Z.jpg'
MAP = REPO / 'public/assets/lantern/worlds/winter-isometric-map.jpg'
OUT = REPO / 'public/assets/lantern/props/sled.webp'
OUT_BARE = REPO / 'public/assets/lantern/props/sled-hill-snow.webp'
OUT_JSON = REPO / 'src/core/lantern/sledArt.json'
WIDTH = 480
# The rail line sits this far above the crease (picture px), so the lip of the near slat is part of the rail.
RAIL_LIP = 1.0
# The seat line sits this far below the rail line (picture px): how much of a rider's lower edge the rail covers.
SEAT_DROP = 9.0
# Painted map px: the sled stands at the crest of Sled Hill (SLED in src/core/lantern/worldThings.ts).
MAP_SLED = (98, 452)
# The patch that paints it out: this far round the painted sled (map px), its shadow lying this way from it.
BARE_HALF = (82, 66)
BARE_SHADOW = (-17, 16)
SNOW, TWILIGHT = (240, 244, 249), (31, 47, 102)

_spec = importlib.util.spec_from_file_location('story_build', REPO / 'tools/lantern/story/build.py')
story = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(story)


def runs(col: np.ndarray) -> list[tuple[int, int]]:
    """Solid runs [top, bottom) down one column of alpha."""
    solid = np.concatenate([[False], col > 0.5, [False]])
    edges = np.flatnonzero(solid[1:] != solid[:-1])
    return [(int(a), int(b)) for a, b in zip(edges[::2], edges[1::2]) if b - a >= 2]


def fit(xs: np.ndarray, ys: np.ndarray, tol: float = 1.5) -> tuple[float, float]:
    """A straight line y = m x + c through the points, robust to a minority that lie off it."""
    i, j = np.triu_indices(len(xs), 1)
    keep = xs[j] != xs[i]
    m = float(np.median((ys[j] - ys[i])[keep] / (xs[j] - xs[i])[keep]))
    c = float(np.median(ys - m * xs))
    near = np.abs(ys - (m * xs + c)) <= tol
    if near.sum() >= 2:
        m, c = (float(v) for v in np.polyfit(xs[near], ys[near], 1))
    return m, c


def measure(img: Image.Image) -> dict:
    rgba = np.asarray(img, dtype=np.float32)
    alpha, lum = rgba[..., 3] / 255.0, rgba[..., :3].mean(axis=2)
    h, w = alpha.shape
    cols = [runs(alpha[:, x]) for x in range(w)]

    # The deck's underside: where a column has open air between the deck and the runner, the bottom of its first run.
    under = np.array([(x, r[0][1]) for x, r in enumerate(cols) if len(r) >= 2 and r[0][1] - r[0][0] > h // 8], dtype=np.float32)
    # Only the near side (running down to the right, as far as the deck's front corner, its lowest point).
    corner = int(under[np.argmax(under[:, 1]), 0])
    side = under[under[:, 0] <= corner]
    um, uc = fit(side[:, 0], side[:, 1])
    if um <= 0:
        raise SystemExit(f'the deck should run down to the right; its underside slopes {um:.3f}')

    # The crease above it: the sharpest fall in brightness (lit top of the slat, then its shaded side) in each open column.
    reach = max(8, h // 10)
    crease = []
    for x, y in side:
        yu = um * x + uc
        if abs(y - yu) > 1.5:
            continue
        top = int(yu) - reach
        prof = lum[top:int(yu) - 2, int(x)]
        crease.append((x, top + int(np.argmin(np.diff(prof))) + 1))
    crease = np.array(crease, dtype=np.float32)
    m, c = fit(crease[:, 0], crease[:, 1], tol=2.0)
    thick = float(np.median(um * crease[:, 0] + uc - (m * crease[:, 0] + c)))
    if not 3 <= thick <= reach:
        raise SystemExit(f'the near slat and side board should be 3..{reach} px deep; measured {thick:.1f}')

    # The near edge's ends: the slat is solid just under the crease from its back end to the deck's front corner.
    mid = int(np.median(crease[:, 0]))
    probe = [alpha[min(h - 1, int(round(m * x + c + thick / 2))), x] > 0.5 for x in range(w)]
    back = mid
    while back > 0 and probe[back - 1]:
        back -= 1
    front = mid
    while front < w - 1 and probe[front + 1]:
        front += 1

    # The near runner's foot: the lowest solid pixel of each column from the picture's left edge to under the front corner.
    foot = np.array([(x, r[-1][1]) for x, r in enumerate(cols[:front + 1]) if r], dtype=np.float32)
    gm, gc = fit(foot[:, 0], foot[:, 1])
    lowest = np.array([r[-1][1] if r else -1 for r in cols], dtype=np.float32)
    on = np.abs(lowest - (gm * np.arange(w) + gc)) <= 2.0
    g0 = int(np.flatnonzero(on)[0])
    g1 = g0
    while g1 < w - 1 and (on[g1 + 1] or on[min(w - 1, g1 + 2)]):
        g1 += 1

    # From the near side to the far side: the front edge of the deck runs that way (its underside, just past the
    # front corner), and the far edge of the deck (the top of each column across the deck, where it runs as the
    # near edge does) is that far off.
    ahead = under[(under[:, 0] > corner) & (under[:, 0] <= corner + w // 8)]
    fm, _ = fit(ahead[:, 0], ahead[:, 1])
    tops = np.array([(x, r[0][0]) for x, r in enumerate(cols) if r], dtype=np.float32)
    step = max(4, w // 40)
    rise = (tops[step:, 1] - tops[:-step, 1]) / (tops[step:, 0] - tops[:-step, 0])
    along = tops[:-step][np.abs(rise - m) < 0.15]
    em, ec = fit(along[:, 0], along[:, 1], tol=2.0)
    gap = (m * front + c) - (em * front + ec)
    reach_x = gap / (m - fm)
    if not (fm < 0 < reach_x < w):
        raise SystemExit(f'the far side should lie up and to the right of the near side; measured {reach_x:.1f}, {fm * reach_x:.1f}')

    def line(slope: float, cut: float, x0: int, x1: int, lift: float = 0.0) -> dict:
        return {
            'back': {'x': x0, 'y': round(slope * x0 + cut - lift, 2)},
            'front': {'x': x1, 'y': round(slope * x1 + cut - lift, 2)},
        }

    return {
        'nearEdge': line(m, c, back, front),
        'rail': line(m, c, back, front, RAIL_LIP),
        'seat': line(m, c, back, front, RAIL_LIP - SEAT_DROP),
        'ground': line(gm, gc, g0, g1),
        'across': {'x': round(reach_x, 2), 'y': round(fm * reach_x, 2)},
    }


def rail_only(img: Image.Image, m: dict) -> Image.Image:
    """The near rail as the game cuts it: the picture below the rail line (carried on past both ends)."""
    w, h = img.size
    a, b = m['rail']['back'], m['rail']['front']
    slope = (b['y'] - a['y']) / (b['x'] - a['x'])
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).polygon([(0, a['y'] - slope * a['x']), (w, a['y'] + slope * (w - a['x'])), (w, h), (0, h)], fill=255)
    out = img.copy()
    out.putalpha(Image.fromarray(np.minimum(np.asarray(img.getchannel('A')), np.asarray(mask))))
    return out


def review(img: Image.Image, m: dict) -> Image.Image:
    w, h = img.size
    k = 2
    big = img.resize((w * k, h * k), Image.LANCZOS)
    panels = [(SNOW, big), (TWILIGHT, big), (SNOW, big), (SNOW, rail_only(img, m).resize((w * k, h * k), Image.LANCZOS))]
    sheet = Image.new('RGBA', (len(panels) * (w * k + 20), h * k + 20))
    for i, (bg, pic) in enumerate(panels):
        sheet.paste(Image.new('RGBA', (w * k + 20, h * k + 20), bg + (255,)), (i * (w * k + 20), 0))
        sheet.alpha_composite(pic, (i * (w * k + 20) + 10, 10))
    d = ImageDraw.Draw(sheet)
    ox, oy = 2 * (w * k + 20) + 10, 10
    for key, colour in (('nearEdge', (255, 0, 120)), ('rail', (0, 120, 255)), ('seat', (0, 170, 70)), ('ground', (255, 140, 0))):
        a, b = m[key]['back'], m[key]['front']
        d.line((ox + a['x'] * k, oy + a['y'] * k, ox + b['x'] * k, oy + b['y'] * k), fill=colour, width=2)
        for p in (a, b):
            d.ellipse((ox + p['x'] * k - 4, oy + p['y'] * k - 4, ox + p['x'] * k + 4, oy + p['y'] * k + 4), outline=colour, width=2)
    # The far runner's foot (dashed orange): the ground line moved across the sled.
    a, b, v = m['ground']['back'], m['ground']['front'], m['across']
    for i in range(0, 20, 2):
        p0 = (ox + (a['x'] + (b['x'] - a['x']) * i / 20 + v['x']) * k, oy + (a['y'] + (b['y'] - a['y']) * i / 20 + v['y']) * k)
        p1 = (ox + (a['x'] + (b['x'] - a['x']) * (i + 1) / 20 + v['x']) * k, oy + (a['y'] + (b['y'] - a['y']) * (i + 1) / 20 + v['y']) * k)
        d.line((*p0, *p1), fill=(255, 140, 0), width=2)
    return sheet


def bare() -> tuple[Image.Image, dict, np.ndarray, Image.Image]:
    """The map under the painted sled with the sled and its shadow painted out: the patch, where it goes, what was filled, and the map as painted."""
    world = Image.open(MAP).convert('RGB')
    cx, cy = MAP_SLED
    hw, hh = BARE_HALF
    box = (cx - hw, cy - hh, cx + hw, cy + hh)
    before = world.crop(box)
    rgb = np.asarray(before, dtype=np.float32)
    h, w, _ = rgb.shape
    # Painted wood is warm (red well over blue); the snow is cool, lit or shaded. Only the sled in the middle counts.
    wood = rgb[..., 0] - rgb[..., 2] > 30
    yy, xx = np.mgrid[0:h, 0:w]
    wood &= ((xx - w / 2) / (w / 2 - 14)) ** 2 + ((yy - h / 2) / (h / 2 - 12)) ** 2 < 1
    if wood.sum() < 500:
        raise SystemExit(f'no painted sled found at {MAP_SLED}: {int(wood.sum())} wood px')
    # Fill every row and column of the sled between its ends (the gaps under the deck are shadow), widen it, and carry it over the shadow.
    solid = wood.copy()
    for row in solid:
        on = np.flatnonzero(row)
        if len(on):
            row[on[0]:on[-1] + 1] = True
    solid = binary_dilation(solid, iterations=5)
    sx, sy = BARE_SHADOW
    steps = max(abs(sx), abs(sy))
    hole = solid.copy()
    for i in range(1, steps + 1):
        hole |= nd_shift(solid.astype(np.float32), (sy * i / steps, sx * i / steps), order=0) > 0.5
    hole = binary_dilation(hole, iterations=2)
    if hole[0].any() or hole[-1].any() or hole[:, 0].any() or hole[:, -1].any():
        raise SystemExit('the sled reaches the edge of the patch: make BARE_HALF bigger')
    # A membrane fill: every filled pixel is the mean of its four neighbours, the snow round the hole held as painted.
    idx = -np.ones((h, w), dtype=np.int64)
    ys, xs = np.nonzero(hole)
    idx[ys, xs] = np.arange(len(ys))
    a = lil_matrix((len(ys), len(ys)))
    b = np.zeros((len(ys), 3), dtype=np.float64)
    for k, (y, x) in enumerate(zip(ys, xs)):
        a[k, k] = 4
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if hole[ny, nx]:
                a[k, idx[ny, nx]] = -1
            else:
                b[k] += rgb[ny, nx]
    a = a.tocsr()
    fill = np.stack([spsolve(a, b[:, c]) for c in range(3)], axis=1)
    out = rgb.copy()
    out[ys, xs] = fill
    # The snow's own grain (what a soft blur takes away from the painted snow round the hole), so the fill is not glassy.
    rng = np.random.default_rng(7)
    rough = np.abs(rgb - gaussian_filter(rgb, (1.5, 1.5, 0)))[~binary_dilation(hole, iterations=3)]
    grain = 1.4826 * float(np.median(rough))
    noise = gaussian_filter(rng.normal(0, 1, (h, w)), 0.8)
    out[ys, xs] += (noise / noise.std() * grain)[ys, xs, None]
    # Fade the patch out over the untouched snow just round the hole (there it is the painting itself, so no edge can show).
    alpha = gaussian_filter(binary_dilation(hole, iterations=6).astype(np.float32), 2.0)
    alpha = np.clip(alpha * 1.6, 0, 1)
    alpha[hole] = 1
    patch = Image.fromarray(np.dstack([np.clip(out, 0, 255), alpha * 255]).round().astype(np.uint8), 'RGBA')
    trim = patch.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
    patch = patch.crop(trim)
    at = {
        'file': 'props/sled-hill-snow.webp',
        'x': box[0] + (trim[0] + trim[2]) / 2,
        'y': box[1] + (trim[1] + trim[3]) / 2,
        'width': trim[2] - trim[0],
        'height': trim[3] - trim[1],
    }
    return patch, at, hole, before


def bare_review(patch: Image.Image, at: dict, hole: np.ndarray, before: Image.Image) -> Image.Image:
    k = 4
    cx, cy = MAP_SLED
    hw, hh = BARE_HALF
    after = before.convert('RGBA')
    after.alpha_composite(patch, (round(at['x'] - at['width'] / 2) - (cx - hw), round(at['y'] - at['height'] / 2) - (cy - hh)))
    marked = before.convert('RGBA')
    marked.alpha_composite(Image.fromarray(np.dstack([np.full(hole.shape, 255), np.zeros(hole.shape), np.zeros(hole.shape), hole * 110]).astype(np.uint8), 'RGBA'))
    w, h = before.size
    sheet = Image.new('RGB', (3 * (w * k + 10), h * k), (40, 40, 40))
    for i, pic in enumerate((before, after, marked)):
        sheet.paste(pic.convert('RGB').resize((w * k, h * k), Image.LANCZOS), (i * (w * k + 10), 0))
    return sheet


def refs(out: Path) -> None:
    """The painting references: the hill round the painted sled (4x) and the sled itself (8x)."""
    out.mkdir(parents=True, exist_ok=True)
    world = Image.open(MAP).convert('RGB')
    x, y = MAP_SLED
    area = (max(0, x - 150), y - 112, max(0, x - 150) + 300, y + 168)
    world.crop(area).resize((1200, 1120), Image.LANCZOS).save(out / 'sled-area-4x.png')
    world.crop((x - 50, y - 38, x + 50, y + 38)).resize((800, 608), Image.LANCZOS).save(out / 'sled-cut-8x.png')
    print(f'wrote {out}/sled-area-4x.png and sled-cut-8x.png')


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--review', default='', help='write sled-review.png to this folder')
    ap.add_argument('--refs', default='', help='only write the painting references (map crops) to this folder')
    a = ap.parse_args()
    if a.refs:
        refs(Path(a.refs))
        return
    take = Image.open(SOURCE).convert('RGB')
    rgb = np.asarray(take, dtype=np.float32)
    k = max(6, min(rgb.shape[:2]) // 40)
    corners = np.concatenate([rgb[:k, :k].reshape(-1, 3), rgb[:k, -k:].reshape(-1, 3), rgb[-k:, :k].reshape(-1, 3), rgb[-k:, -k:].reshape(-1, 3)])
    sprite = story.cut(take, np.median(corners, axis=0))
    sprite = sprite.resize((WIDTH, round(sprite.height * WIDTH / sprite.width)), Image.LANCZOS)
    m = measure(sprite)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    sprite.save(OUT, 'WEBP', quality=82, alpha_quality=100, method=6)
    patch, at, hole, before = bare()
    patch.save(OUT_BARE, 'WEBP', quality=90, alpha_quality=100, method=6)
    art = {'file': 'props/sled.webp', 'width': sprite.width, 'height': sprite.height, **m, 'bare': at}
    OUT_JSON.write_text(json.dumps(art, indent=2) + '\n')
    print(f'wrote {OUT.relative_to(REPO)} {sprite.size} {OUT.stat().st_size} bytes')
    print(f'wrote {OUT_BARE.relative_to(REPO)} {patch.size} {OUT_BARE.stat().st_size} bytes')
    print(json.dumps(art))
    if a.review:
        Path(a.review).mkdir(parents=True, exist_ok=True)
        review(sprite, m).save(Path(a.review) / 'sled-review.png')
        bare_review(patch, at, hole, before).save(Path(a.review) / 'sled-hill-review.png')


if __name__ == '__main__':
    main()
