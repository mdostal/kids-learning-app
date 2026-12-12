"""Write the guide's part pictures at the size they are drawn (PANT-2038).

usage: parts.py [repo root]     (run with Pillow and numpy installed)

Every part is stored at TEXELS texture pixels per rig pixel, so the rig draws each one at scale
1 / TEXELS. At the largest size the guide is shown in the app (a painted place's 0.8, times the
cheer's stretch) on a 2x screen, one texture pixel then covers a little more than one screen pixel:
never stretched, and never shrunk so far that the GPU skips pixels (that is what made the old eyes'
rims crunchy). `tests/unit/guideParts.test.ts` checks the sizes against the rig.

- Body parts: cut from the original slices (as of a8f66b5, read from git so they are
  never lost), shrunk with Lanczos. Green spill left by the chroma key is taken out of the fox and
  the face parts.
- Eyes: drawn here, not cut. They follow the model sheet (docs/lantern/sheets/lantern-model-sheet.jpg):
  a dark glossy bead taller than it is wide with one highlight at the top right, a lash arc that
  bows down when closed, and an arc that bows up for the happy squint. Every eye picture has the
  same size and the same middle, so a blink changes the shape, never the place.
"""
import io, os, subprocess, sys
import numpy as np
from PIL import Image

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
ORIGINALS = 'a8f66b5'
TEXELS = 2
ASSETS = os.path.join(ROOT, 'public/assets/lantern')

# Each original slice and the scale the rig drew it at before (src/lantern/rig.ts before PANT-2038):
# the rig size of a part is its original pixel size times these.
LANTERN = {
    'body': (0.44, 0.44), 'head': (0.45, 0.45), 'earL': (0.41, 0.41), 'earR': (0.41, 0.41),
    'armL': (0.35, 0.35), 'armR': (0.35, 0.35), 'legL': (0.34, 0.31), 'legR': (0.34, 0.31),
    'tail': (0.38, 0.38), 'scarf': (0.46, 0.44),
}
BRAMBLE = {
    'body': (0.44, 0.43), 'head': (0.44, 0.44), 'earL': (0.44, 0.44), 'earR': (0.44, 0.44),
    'armL': (0.35, 0.35), 'armR': (0.35, 0.35), 'legL': (0.31, 0.27), 'legR': (0.31, 0.27),
    'tail': (0.34, 0.34),
}
MOUTHS = {'mouth_rest': 0.145, 'mouth_A': 0.15, 'mouth_E': 0.145, 'mouth_O': 0.15, 'mouth_M': 0.145}

# Eyes, in rig pixels. The model sheet's bead is about 0.13 of the head's width tall and 0.78 of
# that wide; the head is 142 rig pixels wide.
EYE_BOX = (18, 24)
BEAD = (14.2, 18.4)
SUPER = 16


def original(path):
    data = subprocess.run(['git', '-C', ROOT, 'show', f'{ORIGINALS}:public/assets/lantern/{path}'], check=True, capture_output=True).stdout
    return Image.open(io.BytesIO(data)).convert('RGBA')


def unspill(im):
    """Clamp green to the larger of red and blue: the chroma key's green halo goes, real colours stay."""
    a = np.asarray(im).astype(np.int16)
    a[..., 1] = np.minimum(a[..., 1], np.maximum(a[..., 0], a[..., 2]))
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def shrink(im, sx, sy):
    """Resize to TEXELS pixels per rig pixel, in premultiplied alpha so edges do not pick up dark fringes."""
    w, h = max(1, round(im.width * sx * TEXELS)), max(1, round(im.height * sy * TEXELS))
    a = np.asarray(im).astype(np.float32) / 255
    a[..., :3] *= a[..., 3:4]
    chans = [Image.fromarray(a[..., i], 'F').resize((w, h), Image.LANCZOS) for i in range(4)]
    out = np.stack([np.asarray(c) for c in chans], -1).clip(0, 1)
    alpha = out[..., 3:4]
    out[..., :3] = np.where(alpha > 1e-4, out[..., :3] / np.maximum(alpha, 1e-4), 0)
    return Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA')


def save(im, path):
    im.save(os.path.join(ASSETS, path), optimize=True)
    print(path, im.size)


def grid():
    w, h = EYE_BOX[0] * TEXELS * SUPER, EYE_BOX[1] * TEXELS * SUPER
    k = TEXELS * SUPER  # super pixels per rig pixel
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return (x + 0.5 - w / 2) / k, (y + 0.5 - h / 2) / k  # rig pixels from the middle


def to_image(rgb, alpha):
    a = np.concatenate([rgb, alpha[..., None]], -1)
    a[..., :3] *= a[..., 3:4]
    big = Image.fromarray((a * 255).clip(0, 255).astype(np.uint8), 'RGBA')
    size = (EYE_BOX[0] * TEXELS, EYE_BOX[1] * TEXELS)
    small = np.asarray(big.resize(size, Image.BOX)).astype(np.float32) / 255
    al = small[..., 3:4]
    small[..., :3] = np.where(al > 1e-4, small[..., :3] / np.maximum(al, 1e-4), 0)
    return Image.fromarray((small * 255 + 0.5).astype(np.uint8), 'RGBA')


def bead(scale=1.0, lid=None):
    """The glossy bead: near black, a warm brown glow low down, a brown rim and one highlight.

    lid: how far down the upper lid has come (0 = open, 1 = shut). The lid edge is a slight
    downward curve, so a half blink keeps the lower half of the same bead in the same place.
    """
    x, y = grid()
    rx, ry = BEAD[0] / 2 * scale, BEAD[1] / 2 * scale
    d = np.sqrt((x / rx) ** 2 + (y / ry) ** 2)
    alpha = (d <= 1).astype(np.float32)
    t = np.clip(y / ry, -1, 1)
    base = np.array([0.07, 0.04, 0.03])
    glow = np.array([0.36, 0.22, 0.15])
    low = np.clip((t - 0.1) / 0.9, 0, 1) ** 1.4 * np.clip(1 - d, 0, 1) ** 0.35
    rgb = base + (glow - base) * low[..., None]
    rim = np.clip((d - 0.84) / 0.16, 0, 1)[..., None] * (0.55 + 0.45 * np.clip(t, 0, 1)[..., None])
    rgb = rgb + (np.array([0.42, 0.26, 0.17]) - rgb) * rim * 0.7
    # The highlight: a white streak up and to the right, and a faint second dot low on the left.
    hx, hy = rx * 0.3, -ry * 0.45
    u, v = (x - hx) / (rx * 0.26), (y - hy) / (ry * 0.2)
    h1 = np.sqrt((u * 0.94 + v * 0.34) ** 2 + (v * 0.94 - u * 0.34) ** 2)
    rgb = rgb + (1 - rgb) * np.clip((1.15 - h1) / 0.3, 0, 1)[..., None] * 0.95
    h2 = np.sqrt(((x + rx * 0.38) / (rx * 0.13)) ** 2 + ((y - ry * 0.5) / (ry * 0.08)) ** 2)
    rgb = rgb + (1 - rgb) * np.clip((1.1 - h2) / 0.4, 0, 1)[..., None] * 0.22
    if lid:
        edge = -ry + 2 * ry * lid + 1.2 * (1 - (x / rx) ** 2)
        alpha = alpha * (y >= edge)
        line = np.abs(y - edge) <= 0.9  # the lid's lash line along the cut
        alpha = np.maximum(alpha, (line & (d <= 1.08)).astype(np.float32))
        rgb = np.where(line[..., None], np.array([0.1, 0.06, 0.045]), rgb)
    return to_image(rgb, alpha)


def arc(bow):
    """A lash arc with round ends: bow > 0 bows down (closed, asleep), bow < 0 bows up (happy squint)."""
    x, y = grid()
    half, thick = 7.0, 2.3
    xs = np.clip(x, -half, half)
    yc = BEAD[1] * 0.12 + bow * (1 - (xs / half) ** 2)
    yc = yc - bow * 0.5
    # Distance to the curve, measured straight down, is close enough for a gentle arc;
    # past the ends it becomes the distance to the end point, which rounds them.
    dist = np.where(np.abs(x) <= half, np.abs(y - yc), np.hypot(x - xs, y - yc))
    width = thick / 2 * (0.55 + 0.45 * (1 - (xs / half) ** 2))  # thicker in the middle, like a lash line
    alpha = (dist <= width).astype(np.float32)
    rgb = np.broadcast_to(np.array([0.1, 0.06, 0.045]), x.shape + (3,)).copy()
    return to_image(rgb, alpha)


def main():
    for part, (sx, sy) in LANTERN.items():
        save(shrink(original(f'characters/lantern/{part}.png'), sx, sy), f'characters/lantern/{part}.png')
    for part, (sx, sy) in BRAMBLE.items():
        save(shrink(unspill(original(f'characters/bramble/{part}.png')), sx, sy), f'characters/bramble/{part}.png')
    for face, s in MOUTHS.items():
        save(shrink(unspill(original(f'faces/{face}.png')), s, s), f'faces/{face}.png')
    save(bead(), 'faces/eye_open.png')
    save(bead(lid=0.5), 'faces/eye_half.png')
    save(arc(2.6), 'faces/eye_closed.png')
    save(arc(-3.0), 'faces/eye_happy.png')
    save(bead(scale=1.14), 'faces/eye_wide.png')


if __name__ == '__main__':
    main()
