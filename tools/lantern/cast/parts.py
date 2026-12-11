"""Generate original 3D-plush-style part pictures for the W2 cast and large-eye faces (PANT-2142).

usage: python3 tools/lantern/cast/parts.py [repo root]   (requires Pillow and numpy)

Every part is stored at TEXELS (2) texture pixels per rig pixel, matching
tools/lantern/guide/parts.py and src/lantern/rig.ts (GUIDE_TEXELS = 2).
Characters follow docs/lantern/cast.md ("One body plan, shared by all"):
chunky round shapes, soft plush shading, distinct silhouettes and main colors,
no text, nothing scary, 100% original procedural art.
"""
import json
import os
import sys
import numpy as np
from PIL import Image

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
TEXELS = 2
ASSETS = os.path.join(ROOT, 'public/assets/lantern')
MANIFEST = os.path.join(ASSETS, 'manifest.json')
SUPER = 4


def hex_rgb(h: str) -> np.ndarray:
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)


def canvas_grid(w_rig: int, h_rig: int):
    w, h = w_rig * TEXELS * SUPER, h_rig * TEXELS * SUPER
    k = TEXELS * SUPER
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return (x + 0.5 - w / 2) / k, (y + 0.5 - h / 2) / k


def downsample(rgb: np.ndarray, alpha: np.ndarray, w_rig: int, h_rig: int) -> Image.Image:
    a = np.concatenate([rgb.clip(0, 1), alpha.clip(0, 1)[..., None]], axis=-1)
    a[..., :3] *= a[..., 3:4]
    big = Image.fromarray((a * 255 + 0.5).clip(0, 255).astype(np.uint8), 'RGBA')
    small = np.asarray(big.resize((w_rig * TEXELS, h_rig * TEXELS), Image.BOX)).astype(np.float32) / 255.0
    al = small[..., 3:4]
    small[..., :3] = np.where(al > 1e-4, small[..., :3] / np.maximum(al, 1e-4), 0.0)
    return Image.fromarray((small * 255 + 0.5).clip(0, 255).astype(np.uint8), 'RGBA')


def shade_plush(d: np.ndarray, x: np.ndarray, y: np.ndarray, rx: float, ry: float, base: np.ndarray, rim_tint: np.ndarray | None = None):
    """Soft 3D spherical plush shading with top-left warm key light and gentle rim."""
    nx = np.clip(x / max(rx, 1e-3), -1, 1)
    ny = np.clip(y / max(ry, 1e-3), -1, 1)
    nz = np.sqrt(np.clip(1.0 - nx * nx - ny * ny, 0.0, 1.0))
    # Key light from upper-left-front
    lx, ly, lz = -0.35, -0.55, 0.76
    diff = np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)
    # Soft wrap lighting for plush feel
    wrap = 0.52 + 0.48 * diff
    highlight = np.clip(diff - 0.65, 0.0, 1.0) ** 1.8 * 0.22
    rim = np.clip(1.0 - nz, 0.0, 1.0) ** 2.4 * 0.16
    rgb = base * wrap[..., None] + highlight[..., None]
    if rim_tint is not None:
        rgb = rgb + (rim_tint - rgb) * rim[..., None]
    else:
        rgb = rgb + (np.minimum(base * 1.25 + 0.12, 1.0) - rgb) * rim[..., None]
    # Subtle soft outline darkening at the very edge
    edge = np.clip((d - 0.90) / 0.10, 0.0, 1.0)[..., None]
    rgb = rgb * (1.0 - 0.18 * edge)
    return rgb


def composite(dst_rgb, dst_a, src_rgb, src_a):
    out_a = src_a + dst_a * (1.0 - src_a)
    safe = np.maximum(out_a, 1e-5)[..., None]
    out_rgb = (src_rgb * src_a[..., None] + dst_rgb * dst_a[..., None] * (1.0 - src_a[..., None])) / safe
    return out_rgb, out_a


def ellipse_mask(x, y, cx, cy, rx, ry, rot_deg=0.0):
    rad = np.deg2rad(rot_deg)
    c, s = np.cos(rad), np.sin(rad)
    dx, dy = x - cx, y - cy
    u = dx * c + dy * s
    v = -dx * s + dy * c
    d = np.sqrt((u / rx) ** 2 + (v / ry) ** 2)
    return d, (d <= 1.0).astype(np.float32), u, v


def render_body(spec: dict) -> Image.Image:
    w, h = 122, 138
    x, y = canvas_grid(w, h)
    base = hex_rgb(spec['main'])
    belly = hex_rgb(spec['belly'])
    # Pear-shaped chunky plush torso
    rx = 52.0 + 6.0 * np.clip(y / 60.0, -0.5, 0.8)
    ry = 62.0
    d = np.sqrt((x / rx) ** 2 + (y / ry) ** 2)
    a = (d <= 1.0).astype(np.float32)
    rgb = shade_plush(d, x, y, 56.0, ry, base)

    # Cream belly patch
    bd, ba, bu, bv = ellipse_mask(x, y, 0.0, 10.0, 34.0, 40.0)
    brgb = shade_plush(bd, bu, bv, 34.0, 40.0, belly)
    rgb, a = composite(rgb, a, brgb, ba * a)

    # Optional tummy speckles (Coral Pip)
    if spec.get('speckles'):
        sp_col = hex_rgb(spec['accent'])
        for sx, sy, sr in [(-14, 2, 4.2), (12, -2, 3.8), (-6, 18, 4.5), (15, 16, 4.0), (2, 28, 3.5), (-16, 22, 3.2)]:
            sd, sa, su, sv = ellipse_mask(x, y, sx, sy, sr, sr * 0.85)
            srgb = shade_plush(sd, su, sv, sr, sr * 0.85, sp_col)
            rgb, a = composite(rgb, a, srgb, sa * ba * a * 0.75)

    return downsample(rgb, a, w, h)


def render_head(spec: dict) -> Image.Image:
    w, h = 144, 126
    x, y = canvas_grid(w, h)
    base = hex_rgb(spec['main'])
    cheek = hex_rgb(spec['cheek'])
    # Wide round plush head
    d, a, u, v = ellipse_mask(x, y, 0.0, 4.0, 66.0, 56.0)
    rgb = shade_plush(d, u, v, 66.0, 56.0, base)

    # Soft rosy cheeks
    for cx in (-36.0, 36.0):
        cd, ca, cu, cv = ellipse_mask(x, y, cx, 16.0, 14.0, 9.5)
        soft = np.clip(1.0 - cd, 0.0, 1.0) ** 0.7 * 0.45
        rgb = rgb + (cheek - rgb) * (soft * a)[..., None]

    # Head-top silhouette feature
    crown = spec.get('crown')
    if crown == 'swirl':
        # Cloud Puff's whipped-cream swirl tuft
        sw_col = hex_rgb(spec['belly'])
        for cx, cy, rx, ry, rot in [(0, -48, 22, 14, -8), (8, -56, 14, 10, 18), (14, -60, 7, 6, 0)]:
            td, ta, tu, tv = ellipse_mask(x, y, cx, cy, rx, ry, rot)
            trgb = shade_plush(td, tu, tv, rx, ry, sw_col)
            rgb, a = composite(rgb, a, trgb, ta)
    elif crown == 'pompoms':
        # Pom-Pom Plum's three crown pom-poms
        p_col = hex_rgb(spec['accent'])
        for cx, cy, r in [(-24, -46, 13.0), (0, -52, 15.0), (24, -46, 13.0)]:
            td, ta, tu, tv = ellipse_mask(x, y, cx, cy, r, r)
            trgb = shade_plush(td, tu, tv, r, r, p_col)
            rgb, a = composite(rgb, a, trgb, ta)
    elif crown == 'tuft':
        # Nubbin's cozy head tuft
        t_col = hex_rgb(spec['accent'])
        for cx, cy, rx, ry, rot in [(-6, -48, 12, 14, -22), (7, -49, 11, 13, 18)]:
            td, ta, tu, tv = ellipse_mask(x, y, cx, cy, rx, ry, rot)
            trgb = shade_plush(td, tu, tv, rx, ry, t_col)
            rgb, a = composite(rgb, a, trgb, ta)

    return downsample(rgb, a, w, h)


def render_ear(spec: dict, side: int) -> Image.Image:
    """side = -1 for earL, +1 for earR."""
    style = spec['ear_style']
    base = hex_rgb(spec['main'])
    inner = hex_rgb(spec['accent'])

    if style == 'floppy':
        # Nubbin: long soft pillowy floppy ears
        w, h = 76, 94
        x, y = canvas_grid(w, h)
        d, a, u, v = ellipse_mask(x, y, 0.0, 2.0, 26.0, 41.0, rot_deg=side * 16)
        rgb = shade_plush(d, u, v, 26.0, 41.0, base)
        id_, ia, iu, iv = ellipse_mask(x, y, side * -2.0, 6.0, 14.0, 27.0, rot_deg=side * 16)
        irgb = shade_plush(id_, iu, iv, 14.0, 27.0, inner)
        rgb, a = composite(rgb, a, irgb, ia * a)
        return downsample(rgb, a, w, h)

    if style == 'round':
        # Cloud Puff: big round marshmallow ears
        w, h = 76, 76
        x, y = canvas_grid(w, h)
        d, a, u, v = ellipse_mask(x, y, 0.0, 0.0, 32.0, 32.0)
        rgb = shade_plush(d, u, v, 32.0, 32.0, base)
        id_, ia, iu, iv = ellipse_mask(x, y, 0.0, 2.0, 19.0, 19.0)
        irgb = shade_plush(id_, iu, iv, 19.0, 19.0, inner)
        rgb, a = composite(rgb, a, irgb, ia * a)
        return downsample(rgb, a, w, h)

    if style == 'leaf':
        # Leaf Sprout: twin leaf ears with soft central vein
        w, h = 78, 88
        x, y = canvas_grid(w, h)
        # Tapered leaf shape
        rad = np.deg2rad(side * -22)
        c, s = np.cos(rad), np.sin(rad)
        u = x * c + y * s
        v = -x * s + y * c
        width = 24.0 * np.clip(1.0 - (v / 40.0) ** 2, 0.05, 1.0) ** 0.65
        d = np.sqrt((u / np.maximum(width, 1.0)) ** 2 + (v / 39.0) ** 2)
        a = (d <= 1.0).astype(np.float32)
        rgb = shade_plush(d, u, v, 24.0, 39.0, base)
        # Gentle lighter vein down the middle
        vein = (np.abs(u) <= 2.2) & (np.abs(v) <= 26.0)
        rgb = np.where((vein & (a > 0.5))[..., None], inner, rgb)
        return downsample(rgb, a, w, h)

    if style == 'pompom':
        # Pom-Pom Plum: plush rounded ears with pom-pom tip
        w, h = 74, 84
        x, y = canvas_grid(w, h)
        d, a, u, v = ellipse_mask(x, y, 0.0, 8.0, 22.0, 28.0, rot_deg=side * -14)
        rgb = shade_plush(d, u, v, 22.0, 28.0, base)
        td, ta, tu, tv = ellipse_mask(x, y, side * 6.0, -22.0, 16.0, 16.0)
        trgb = shade_plush(td, tu, tv, 16.0, 16.0, inner)
        rgb, a = composite(rgb, a, trgb, ta)
        return downsample(rgb, a, w, h)

    # 'horn': Coral Pip's stubby round horn-ears
    w, h = 66, 72
    x, y = canvas_grid(w, h)
    d, a, u, v = ellipse_mask(x, y, 0.0, 2.0, 19.0, 28.0, rot_deg=side * -18)
    rgb = shade_plush(d, u, v, 19.0, 28.0, base)
    # Soft cream band near tip
    band = (v < -8.0) & (v > -16.0) & (a > 0.5)
    rgb = np.where(band[..., None], inner, rgb)
    return downsample(rgb, a, w, h)


def render_limb(spec: dict, w: int, h: int, rx: float, ry: float, rot_deg: float) -> Image.Image:
    x, y = canvas_grid(w, h)
    base = hex_rgb(spec['main'])
    d, a, u, v = ellipse_mask(x, y, 0.0, 0.0, rx, ry, rot_deg=rot_deg)
    rgb = shade_plush(d, u, v, rx, ry, base)
    return downsample(rgb, a, w, h)


def render_tail(spec: dict) -> Image.Image:
    style = spec['tail_style']
    base = hex_rgb(spec['main'])
    accent = hex_rgb(spec['accent'])

    if style == 'cloud':
        w, h = 92, 74
        x, y = canvas_grid(w, h)
        rgb = np.zeros(x.shape + (3,), dtype=np.float32)
        a = np.zeros(x.shape, dtype=np.float32)
        for cx, cy, r in [(-18, 4, 20), (0, -8, 22), (18, 2, 19), (2, 10, 18)]:
            d, ma, u, v = ellipse_mask(x, y, cx, cy, r, r)
            rgb, a = composite(rgb, a, shade_plush(d, u, v, r, r, accent), ma)
        return downsample(rgb, a, w, h)

    if style == 'berry':
        w, h = 84, 72
        x, y = canvas_grid(w, h)
        d, a, u, v = ellipse_mask(x, y, 6.0, 4.0, 26.0, 14.0, rot_deg=-18)
        rgb = shade_plush(d, u, v, 26.0, 14.0, base)
        bd, ba, bu, bv = ellipse_mask(x, y, -18.0, -4.0, 14.0, 14.0)
        rgb, a = composite(rgb, a, shade_plush(bd, bu, bv, 14.0, 14.0, accent), ba)
        return downsample(rgb, a, w, h)

    if style == 'swirl':
        w, h = 88, 76
        x, y = canvas_grid(w, h)
        d, a, u, v = ellipse_mask(x, y, 4.0, 4.0, 30.0, 22.0, rot_deg=-12)
        rgb = shade_plush(d, u, v, 30.0, 22.0, base)
        td, ta, tu, tv = ellipse_mask(x, y, -16.0, -8.0, 18.0, 16.0)
        rgb, a = composite(rgb, a, shade_plush(td, tu, tv, 18.0, 16.0, accent), ta)
        return downsample(rgb, a, w, h)

    # 'puff' (Nubbin & Pip): chunky round plush tail
    w, h = 68, 68
    x, y = canvas_grid(w, h)
    d, a, u, v = ellipse_mask(x, y, 0.0, 0.0, 24.0, 24.0)
    rgb = shade_plush(d, u, v, 24.0, 24.0, accent if style == 'puff_accent' else base)
    return downsample(rgb, a, w, h)


def render_large_eye(state: str) -> Image.Image:
    """Large expressive storybook eye (28x32 rig px = 56x64 PNG). All 5 states share the exact same box."""
    w, h = 28, 32
    x, y = canvas_grid(w, h)

    if state in ('closed', 'happy'):
        bow = 4.2 if state == 'closed' else -4.6
        half, thick = 10.5, 3.0
        xs = np.clip(x, -half, half)
        yc = 2.0 + bow * (1.0 - (xs / half) ** 2) - bow * 0.5
        dist = np.where(np.abs(x) <= half, np.abs(y - yc), np.hypot(x - xs, y - yc))
        width = thick / 2.0 * (0.55 + 0.45 * (1.0 - (xs / half) ** 2))
        a = (dist <= width).astype(np.float32)
        rgb = np.broadcast_to(np.array([0.12, 0.07, 0.05], dtype=np.float32), x.shape + (3,)).copy()
        return downsample(rgb, a, w, h)

    scale = 1.10 if state == 'wide' else 1.0
    rx, ry = 10.6 * scale, 12.6 * scale
    d = np.sqrt((x / rx) ** 2 + (y / ry) ** 2)
    a = (d <= 1.0).astype(np.float32)

    # Warm cream sclera with gentle top shadow
    rgb = np.broadcast_to(np.array([0.98, 0.96, 0.93], dtype=np.float32), x.shape + (3,)).copy()
    top_shadow = np.clip((-y / ry - 0.3) / 0.7, 0.0, 1.0)[..., None] * 0.14
    rgb = rgb * (1.0 - top_shadow)

    # Warm chestnut-amber iris
    id_ = np.sqrt((x / (rx * 0.76)) ** 2 + ((y - 0.8) / (ry * 0.76)) ** 2)
    ia = (id_ <= 1.0).astype(np.float32) * a
    iris_grad = np.clip((y + ry * 0.5) / (ry * 1.4), 0.0, 1.0)[..., None]
    iris_col = np.array([0.24, 0.14, 0.09], dtype=np.float32) * (1.0 - iris_grad) + np.array([0.52, 0.32, 0.18], dtype=np.float32) * iris_grad
    rgb = rgb * (1.0 - ia[..., None]) + iris_col * ia[..., None]

    # Deep glossy pupil
    pd = np.sqrt((x / (rx * 0.48)) ** 2 + ((y - 0.5) / (ry * 0.48)) ** 2)
    pa = (pd <= 1.0).astype(np.float32) * a
    rgb = rgb * (1.0 - pa[..., None]) + np.array([0.06, 0.04, 0.03], dtype=np.float32) * pa[..., None]

    # Two bright catchlights
    h1 = np.sqrt(((x - rx * 0.28) / (rx * 0.24)) ** 2 + ((y + ry * 0.34) / (ry * 0.22)) ** 2)
    h1a = np.clip((1.1 - h1) / 0.25, 0.0, 1.0)[..., None] * a[..., None] * 0.96
    rgb = rgb + (1.0 - rgb) * h1a

    h2 = np.sqrt(((x + rx * 0.28) / (rx * 0.13)) ** 2 + ((y - ry * 0.32) / (ry * 0.12)) ** 2)
    h2a = np.clip((1.1 - h2) / 0.3, 0.0, 1.0)[..., None] * a[..., None] * 0.65
    rgb = rgb + (1.0 - rgb) * h2a

    # Soft dark rim
    rim = (d >= 0.86) & (d <= 1.0)
    rgb = np.where(rim[..., None], np.array([0.14, 0.08, 0.06], dtype=np.float32), rgb)

    if state == 'half':
        edge = -ry + 2.0 * ry * 0.52 + 1.5 * (1.0 - (x / rx) ** 2)
        a = a * (y >= edge)
        line = np.abs(y - edge) <= 1.1
        a = np.maximum(a, (line & (d <= 1.06)).astype(np.float32))
        rgb = np.where(line[..., None], np.array([0.12, 0.07, 0.05], dtype=np.float32), rgb)

    return downsample(rgb, a, w, h)


CHARACTERS = {
    'nubbin': {
        'main': '#E09145',     # warm cinnamon-honey
        'belly': '#FBF0D9',    # soft cream
        'accent': '#C46D2E',   # warm toasted caramel
        'cheek': '#F29C8E',
        'ear_style': 'floppy',
        'crown': 'tuft',
        'tail_style': 'puff_accent',
    },
    'puff': {
        'main': '#89CFF0',     # pastel sky-blue
        'belly': '#F7FBFF',    # whipped-cream white
        'accent': '#DDF2FD',   # cloud fluff
        'cheek': '#F6B2C1',
        'ear_style': 'round',
        'crown': 'swirl',
        'tail_style': 'cloud',
    },
    'sprout': {
        'main': '#7ED6A7',     # soft mint-green
        'belly': '#F2F9E8',    # sprout cream
        'accent': '#E86A7A',   # berry pink-red
        'cheek': '#F4A6A6',
        'ear_style': 'leaf',
        'crown': None,
        'tail_style': 'berry',
    },
    'plum': {
        'main': '#B388EB',     # plush lavender
        'belly': '#F7F0FC',    # soft lilac-cream
        'accent': '#E5A4CB',   # berry pom-pom pink
        'cheek': '#F2A2C0',
        'ear_style': 'pompom',
        'crown': 'pompoms',
        'tail_style': 'swirl',
    },
    'pip': {
        'main': '#F4978E',     # warm coral-peach
        'belly': '#FFF3E2',    # speckled cream
        'accent': '#E57A6E',   # deeper coral
        'cheek': '#F7A89E',
        'ear_style': 'horn',
        'crown': None,
        'tail_style': 'puff',
        'speckles': True,
    },
}


def save_part(im: Image.Image, rel_path: str):
    full = os.path.join(ASSETS, rel_path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    im.save(full, optimize=True)
    print(f'wrote {rel_path} {im.size}')


def main():
    with open(MANIFEST, 'r', encoding='utf-8') as f:
        manifest = json.load(f)

    files = manifest['files']
    step_desc = 'procedurally rendered plush part at 2 texture px per rig px (tools/lantern/cast/parts.py, PANT-2142)'

    for cid, spec in CHARACTERS.items():
        parts = {
            'body': render_body(spec),
            'head': render_head(spec),
            'earL': render_ear(spec, -1),
            'earR': render_ear(spec, 1),
            'armL': render_limb(spec, 46, 84, 17.0, 36.0, 8.0),
            'armR': render_limb(spec, 46, 84, 17.0, 36.0, -8.0),
            'legL': render_limb(spec, 46, 62, 18.0, 26.0, 0.0),
            'legR': render_limb(spec, 46, 62, 18.0, 26.0, 0.0),
            'tail': render_tail(spec),
        }
        for pname, im in parts.items():
            rel = f'characters/{cid}/{pname}.png'
            save_part(im, rel)
            files[rel] = {
                'provider': 'procedural',
                'model': 'tools/lantern/cast/parts.py',
                'made': '2026-12-09',
                'prompt': f'original plush {cid} {pname} (docs/lantern/cast.md, docs/lantern/world-lore.md)',
                'steps': step_desc,
                'approved_by': None,
            }

    for state in ('open', 'half', 'closed', 'happy', 'wide'):
        rel = f'faces/eye_large_{state}.png'
        save_part(render_large_eye(state), rel)
        files[rel] = {
            'provider': 'procedural',
            'model': 'tools/lantern/cast/parts.py',
            'made': '2026-12-09',
            'prompt': f'original large storybook eye ({state}), matching PANT-2142 founder decision for bead-eye/large-eye mix',
            'steps': step_desc,
            'approved_by': None,
        }

    manifest['files'] = dict(sorted(files.items()))
    with open(MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    print(f'updated {MANIFEST} ({len(manifest["files"])} entries)')


if __name__ == '__main__':
    main()
