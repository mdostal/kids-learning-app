"""Every lemon of the grove (tile 4,2) on a tree by the path, as code for src/core/lantern/islandThings.ts.

    python3 tools/lantern/world/lemons.py <large tile 4,2>

Run it again when the tile is repainted. CROWNS is read off the picture by eye (world px); the lemons are found by their
colour; each goes to the crown it hangs in, also one at the edge of the screen: a tap on it would take its neighbour off instead. With it goes the patch of leaves of the same tree that looks most like its surroundings.
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

X0, Y0 = 4 * 1376, 2 * 768
CROWNS = {  # middle of each crown; all are about as big
    'north': (5871, 1648), 'west': (5781, 1716), 'second': (5928, 1718), 'hill': (6045, 1690), 'sunny': (6131, 1760), 'field': (5805, 1822), 'heart': (5944, 1815),
    'middle': (6081, 1846), 'shade': (5906, 1911), 'bend': (6053, 1951), 'path': (6094, 2066), 'beach': (6235, 2083), 'front': (6185, 2153), 'low': (6325, 2193), 'east': (6440, 2154),
}
R = 52
NODES = {'s69p16': (6211, 1706), 's69p18': (6242, 1801), 'lemonTrees': (6265, 1900)}
SCALE, W, H = 1.2385, 1180, 820


def in_view(p, node):
    """Seen whole: under the top bar, above the buttons at the bottom, not behind the guide."""
    n = NODES[node]
    x, y = (p[0] - n[0]) * SCALE + W / 2, (p[1] - n[1]) * SCALE + H / 2
    if not (45 < x < W - 45 and 130 < y < H - 35):
        return False
    if y > 675 and (x < 145 or x > 880):
        return False
    return not (abs(x - W / 2) < 95 and -235 < y - H / 2 < 65)


def yellow(img):
    h = np.asarray(img.convert('HSV')).astype(int)
    m = (h[..., 0] >= 22) & (h[..., 0] <= 39) & (h[..., 1] > 175) & (h[..., 2] > 165)
    return np.asarray(Image.fromarray(np.uint8(m) * 255).filter(ImageFilter.MedianFilter(7))) > 0


def blobs(mask):
    lab, out = np.zeros(mask.shape, bool), []
    for s in zip(*np.nonzero(mask)):
        if lab[s]:
            continue
        lab[s], st, px = True, [s], []
        while st:
            a, b = st.pop()
            px.append((a, b))
            for q in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if 0 <= q[0] < mask.shape[0] and 0 <= q[1] < mask.shape[1] and mask[q] and not lab[q]:
                    lab[q] = True
                    st.append(q)
        if len(px) > 120:
            p = np.array(px)
            (y0, x0), (y1, x1) = p.min(0), p.max(0)
            out.append((X0 + (x0 + x1 + 1) / 2, Y0 + (y0 + y1 + 1) / 2, (x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2))
    return out


def main(path):
    img = Image.open(path).convert('RGB')
    small = img.resize((img.width // 2, img.height // 2), Image.BOX)
    rgb, ripe = np.asarray(small).astype(float), yellow(img)[::2, ::2]
    near = np.asarray(Image.fromarray(np.uint8(ripe) * 255).filter(ImageFilter.MaxFilter(5))) > 0
    found = blobs(ripe)
    yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]

    def disc(x, y, rx, ry):
        return ((xx - (x - X0)) / rx) ** 2 + ((yy - (y - Y0)) / ry) ** 2 <= 1

    for name, c in CROWNS.items():
        mine = [b for b in found if min(CROWNS, key=lambda k: np.hypot(CROWNS[k][0] - b[0], CROWNS[k][1] - b[1])) == name]
        mine = [b for b in mine if np.hypot(c[0] - b[0], c[1] - b[1]) < R + 6]
        node = max(NODES, key=lambda n: (sum(in_view(b, n) for b in mine), -np.hypot(c[0] - NODES[n][0], c[1] - NODES[n][1])))  # as near the middle of the screen as may be
        # Not one whose middle is off the screen: a tap on the leaves could pick it, and nobody would see it go.
        mine = [b for b in mine if abs(b[0] - NODES[node][0]) * SCALE < W / 2 - 20 and abs(b[1] - NODES[node][1]) * SCALE < H / 2 - 20]
        parts = []
        for x, y, rx, ry in mine if any(in_view(b, node) for b in mine) else []:
            rx, ry = rx + 1.5, ry + 1.5
            ring = disc(x, y, rx + 9, ry + 9) & ~disc(x, y, rx + 3, ry + 3) & ~near & disc(*c, R, R)
            want, best = rgb[ring].mean(0), None
            for dy in range(-64, 65, 4):
                for dx in range(-64, 65, 4):
                    p = (x + dx, y + dy)
                    if np.hypot(p[0] - c[0], p[1] - c[1]) + max(rx, ry) + 3.5 > R + 3:
                        continue
                    if any(np.hypot(p[0] - o[0], p[1] - o[1]) <= max(rx, ry) + max(o[2], o[3]) + 3 for o in found):
                        continue
                    d = disc(*p, rx + 3.5, ry + 3.5)
                    if near[d].any():
                        continue
                    off = np.abs(rgb[d].mean(0) - want).sum() + 0.15 * np.hypot(dx, dy)
                    if best is None or off < best[0]:
                        best = (off, dx, dy)
            if best is None:
                print(f'// {name}: no clean leaves for the lemon at {x}, {y}', file=sys.stderr)
                continue
            parts.append(f"lemon('lemon-{len(parts) + 1}', {x:g}, {y:g}, {rx:g}, {ry:g}, [{best[1]}, {best[2]}])")
        if parts:
            print(f"  lemonTree('lemons-{name}', '{node}', [{c[0]}, {c[1]}], {', '.join(parts)}),")
        else:
            print(f'// {name}: nothing in view', file=sys.stderr)


main(sys.argv[1])
