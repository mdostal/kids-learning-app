"""
Textures for the village kit (story gpu3d-10, design §B2).

    . tools/village3d/env.sh && v3d_python tools/village3d/textures.py --painting art/3d/village/source/painting.jpg \
        --solve $VILLAGE3D_SCRATCH/solve --terrain $VILLAGE3D_SCRATCH/terrain --cabins $VILLAGE3D_SCRATCH/cabins \
        --gemini $VILLAGE3D_SCRATCH/gemini/out --out $VILLAGE3D_SCRATCH/tex

- ground.png: the ground under everything. It is the painting wherever the painting shows bare
  snow, and the Gemini clean plate (made from the painting with every cabin, tree, the arch and the
  sled removed) inside the footprint of every modelled thing, colour-matched to the painting at
  the seams. So the last frame shows the painting, and the ground that opens up behind a cabin or
  a pine as the camera moves is painted snow, not a smear of the object.
- painting.png: the painting itself, carried by the fronts of the models through the camera projection.
- treemask.png: where the painting shows a pine (white) — a pine's projected texture is used only there.
- fir-0..2.png, snowy-0..1.png: painted pines unrolled into strips (tip at the top), wrapped round the
  backs of the cones.
- side textures: the Gemini wall paintings, trimmed, with their wall rectangles in walls.json.
- roof-snow.png: a tile of the painted roof snow for the roof faces the painting never saw.
"""

import argparse
import json
import math
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import cabin_geom  # noqa: E402
from terrain import Cam  # noqa: E402

ARCH_SLED_PAD = 18


def masked_blur(img, w, sigma):
    num = cv2.GaussianBlur(img * w[..., None], (0, 0), sigma)
    den = cv2.GaussianBlur(w, (0, 0), sigma)[..., None]
    return num / np.maximum(den, 1e-6), den[..., 0]


def fill_from_outside(field, known):
    """Push-pull fill of a low-frequency field from the known pixels into the rest."""
    out = field.copy()
    levels = []
    f, k = field * known[..., None], known.astype(np.float32)
    while min(f.shape[:2]) > 4:
        levels.append((f, k))
        f = cv2.resize(f, (f.shape[1] // 2, f.shape[0] // 2), interpolation=cv2.INTER_AREA)
        k = cv2.resize(k, (k.shape[1] // 2, k.shape[0] // 2), interpolation=cv2.INTER_AREA)
    est = (f.sum((0, 1)) / max(k.sum(), 1e-6))[None, None, :] * np.ones_like(f)
    for f, k in reversed(levels):
        up = cv2.resize(est, (f.shape[1], f.shape[0]), interpolation=cv2.INTER_LINEAR)
        kk = np.clip(k * 4, 0, 1)[..., None]
        est = np.where(k[..., None] > 0, f / np.maximum(k[..., None], 1e-6), up) * kk + up * (1 - kk)
    return np.where(known[..., None], out, est)


def cone_spans(cam, t, nrows=160, trunk=False):
    """Left/right painted x and y for each row of a pine's cone, tip (row 0) to base."""
    base = np.array(t["base"])
    rows = []
    for i in range(nrows):
        f = i / (nrows - 1)
        z = t["height"] * (1 - f)
        r = t["radius"] * (0.08 + 0.92 * f)
        c = base + [0, 0, z]
        q, _ = cam.project(np.array([c - [r, 0, 0], c + [r, 0, 0]]))
        rows.append(q)
    if trunk:  # carry on below the foliage to the foot, so the trunk's patch of ground is cleaned too
        q, _ = cam.project(np.array([base - [t["radius"] * 0.3, 0, 0.4], base + [t["radius"] * 0.3, 0, -0.4]]))
        rows.append(q)
    return rows


def unroll(img, cam, t, w=192, nrows=320):
    out = np.zeros((nrows, w, 3), np.float32)
    for i, (l, r) in enumerate(cone_spans(cam, t, nrows)):
        xs = np.linspace(l[0], r[0], w).astype(np.float32)
        ys = np.linspace(l[1], r[1], w).astype(np.float32)
        out[i] = cv2.remap(img, xs[None, :], ys[None, :], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)[0]
    # keep the middle 70% (the edges of the painted tree are thin and mixed with the snow behind)
    m = int(w * 0.15)
    return out[:, m:w - m]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--painting", required=True)
    ap.add_argument("--solve", required=True)
    ap.add_argument("--terrain", required=True)
    ap.add_argument("--cabins", required=True)
    ap.add_argument("--gemini", required=True)
    ap.add_argument("--annotations", default=os.path.join(HERE, "data", "annotations.json"))
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    camj = json.load(open(os.path.join(a.solve, "camera.json")))
    cam = Cam(camj)
    W, H = camj["image_size"]
    ann = json.load(open(a.annotations))
    pines = json.load(open(os.path.join(a.terrain, "pines.json")))
    cabins = json.load(open(os.path.join(a.cabins, "cabins.json")))
    paint = cv2.imread(a.painting).astype(np.float32) / 255.0
    cv2.imwrite(os.path.join(a.out, "painting.png"), (paint * 255).astype(np.uint8))
    plate = cv2.imread(os.path.join(a.gemini, "cleanplate-notrees-01.jpg")).astype(np.float32) / 255.0
    plate = cv2.resize(plate, (W, H), interpolation=cv2.INTER_AREA)

    # Footprint of every modelled thing, as the painting's camera sees it.
    foot = np.zeros((H, W), np.uint8)
    for n, p in cabins.items():
        for name, verts, faces, kind in cabin_geom.parts(p):
            q, _ = cam.project(np.array([cabin_geom.to_world(p, v) for v in verts]))
            for f in faces:
                cv2.fillPoly(foot, [np.round(q[list(f)]).astype(np.int32)], 1)
    for t in pines["painted"] + pines["stand"]:
        rows = cone_spans(cam, t, 40, trunk=True)
        poly = [r[0] for r in rows] + [r[1] for r in rows[::-1]]
        cv2.fillPoly(foot, [np.round(np.array(poly)).astype(np.int32)], 1)
    cv2.fillPoly(foot, [np.array(ann["sled"]["corners"], np.int32)], 1)
    ar = ann["arch"]
    cv2.fillPoly(foot, [np.array([ar["left_foot"], ar["top"], ar["right_foot"]], np.int32)], 1)
    for poly in ann.get("ground_holes", {}).get("polygons", []):
        cv2.fillPoly(foot, [np.array(poly, np.int32)], 1)
    obj = cv2.imread(os.path.join(a.terrain, "objmask.png"), 0) > 0
    hsv = cv2.cvtColor((paint * 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
    green = (hsv[..., 0] > 25) & (hsv[..., 0] < 95) & (hsv[..., 1] > 60) & (hsv[..., 2] < 200)
    green = cv2.morphologyEx(green.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    # Objects that the painting shows: the object mask, the green firs, and the modelled footprints
    # where they overlap an object (a footprint alone may poke past the painted outline).
    things = obj | green | ((foot > 0) & cv2.dilate(obj.astype(np.uint8), np.ones((25, 25), np.uint8)).astype(bool))
    things |= cv2.dilate(foot, np.ones((5, 5), np.uint8)).astype(bool) & ~cv2.dilate((~obj).astype(np.uint8), np.ones((3, 3))).astype(bool)
    hole = cv2.dilate(things.astype(np.uint8) | foot, np.ones((ARCH_SLED_PAD, ARCH_SLED_PAD), np.uint8)) > 0
    cv2.imwrite(os.path.join(a.out, "hole.png"), hole.astype(np.uint8) * 255)

    # Colour-match the plate to the painting at low frequency, measured on the bare snow around the holes.
    known = ~hole
    diff, _ = masked_blur(paint - plate, known.astype(np.float32), 18)
    diff = fill_from_outside(diff, known)
    diff = cv2.GaussianBlur(diff, (0, 0), 6)
    fixed = np.clip(plate + diff, 0, 1)
    alpha = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 2.5)[..., None]
    alpha = np.maximum(alpha, hole[..., None].astype(np.float32) * 0.0)
    ground = paint * (1 - alpha) + fixed * alpha
    cv2.imwrite(os.path.join(a.out, "ground.png"), (ground * 255).astype(np.uint8))
    # A 2x ground for the close-ups: the clean plate at its own size, same correction.
    plate2 = cv2.imread(os.path.join(a.gemini, "cleanplate-notrees-01.jpg")).astype(np.float32) / 255.0
    H2, W2 = plate2.shape[:2]
    up = lambda x: cv2.resize(x, (W2, H2), interpolation=cv2.INTER_CUBIC)
    a2 = up(alpha[..., 0])[..., None]
    ground2 = up(paint) * (1 - a2) + np.clip(plate2 + up(diff), 0, 1) * a2
    cv2.imwrite(os.path.join(a.out, "ground2x.png"), (np.clip(ground2, 0, 1) * 255).astype(np.uint8))

    # Tree mask: where the painting shows a pine (for the pines' projection).
    tm = (green | obj) & ~cv2.dilate((foot == 0).astype(np.uint8) * 0, np.ones((1, 1)))
    tm_pines = np.zeros((H, W), np.uint8)
    for t in pines["painted"] + pines["stand"]:
        rows = cone_spans(cam, t, 40)
        poly = [r[0] for r in rows] + [r[1] for r in rows[::-1]]
        cv2.fillPoly(tm_pines, [np.round(np.array(poly)).astype(np.int32)], 1)
    tm = tm & cv2.dilate(tm_pines, np.ones((9, 9), np.uint8)).astype(bool)
    cv2.imwrite(os.path.join(a.out, "treemask.png"), cv2.GaussianBlur(tm.astype(np.float32), (0, 0), 1.0).clip(0, 1).__mul__(255).astype(np.uint8))

    # Pine strips: the clearest painted pines of each kind.
    def pick(kind, n):
        cands = [t for t in pines["painted"] if t["kind"] == kind and not t["cut"]]
        cands.sort(key=lambda t: -t["height"])
        return cands[:n]
    for kind, n in (("fir", 3), ("snowy", 2)):
        for i, t in enumerate(pick(kind, n)):
            strip = unroll(paint, cam, t)
            # mirror so the strip wraps seamlessly round the cone
            strip = np.concatenate([strip, strip[:, ::-1]], 1)
            cv2.imwrite(os.path.join(a.out, f"{kind}-{i}.png"), (strip * 255).astype(np.uint8))

    # Roof snow: the centre cabin's lit roof slope (soft lumps, no stripes), evened out so the
    # build's own shading gives the form.
    tile = paint[112:168, 690:790].copy()
    low = cv2.GaussianBlur(tile, (0, 0), 12)
    tile = np.clip(tile - low + low.reshape(-1, 3).mean(0), 0, 1)
    tile = cv2.resize(tile, (500, 280), interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(os.path.join(a.out, "roof-snow.png"), (tile * 255).astype(np.uint8))

    # Gemini wall paintings: trim the white margin and record where the wall sits in each image.
    walls = {}
    for k in ("center-side", "center-back", "right-side", "right-back", "left-side", "left-back", "right-front", "left-front"):
        if not os.path.exists(os.path.join(a.gemini, f"{k}-01.jpg")):
            continue
        im = cv2.imread(os.path.join(a.gemini, f"{k}-01.jpg"))
        g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
        nz = np.argwhere(g < 235)
        y0, x0 = nz.min(0)
        y1, x1 = nz.max(0)
        crop = im[y0:y1 + 1, x0:x1 + 1]
        # back gables: fill the white outside the wall + gable with the mean wall colour
        if k.endswith(("back", "front")):
            m = (cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY) > 240).astype(np.uint8)
            crop = cv2.inpaint(crop, m, 5, cv2.INPAINT_TELEA)
        cv2.imwrite(os.path.join(a.out, f"{k}.png"), crop)
        walls[k] = {"size": [int(crop.shape[1]), int(crop.shape[0])]}
    json.dump(walls, open(os.path.join(a.out, "walls.json"), "w"), indent=1)
    print("textures written to", a.out)


if __name__ == "__main__":
    main()
