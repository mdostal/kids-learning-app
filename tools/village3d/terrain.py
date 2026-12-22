"""
Snow terrain and pine placements from the painting (story gpu3d-10, design §B2).

    . tools/village3d/env.sh && v3d_python tools/village3d/terrain.py \
        --painting art/3d/village/source/painting.jpg --solve $VILLAGE3D_SCRATCH/solve \
        --depth $VILLAGE3D_SCRATCH/depth --out $VILLAGE3D_SCRATCH/terrain

1. Object mask: Depth Anything's disparity minus a rolling-ball "ground" (a morphological opening),
   so cabins, pines, the arch and the sled stand out as bumps.
2. Calibration: on the ground pixels, disparity is fitted as a + b / Z0, where Z0 is the depth of the
   flat z = 0 plane seen by the solved camera. The fit turns disparity into metric depth, so the
   terrain is the plane plus whatever relief the depth model saw.
3. Heightfield: every ground pixel is lifted to 3D and binned on a 0.25 m world grid; holes under
   cabins and pines are filled (push-pull), smoothed into drifts, the clearing is flattened and
   each cabin gets a level pad.
4. Pines: each painted pine (data/annotations.json) is stood on the terrain. A pine whose foot can
   be seen uses it; otherwise its axis comes from the depth just under the tip. The height is
   solved so its tip lands on the painted tip; the radius comes from the painted width.

Writes terrain.npz (heights, grid), pines.json, objmask.png and previews.
"""

import argparse
import json
import math
import os

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CELL = 0.25  # metres per heightfield cell


class Cam:
    def __init__(self, cam):
        self.w, self.h = cam["image_size"]
        self.f = cam["focal_px"]
        c = cam["camera"]
        self.C = np.array(c["location_m"])
        p, r = math.radians(c["pitch_deg"]), math.radians(c["roll_deg"])
        fwd = np.array([0.0, math.cos(p), -math.sin(p)])
        right = np.array([1.0, 0.0, 0.0])
        down = np.cross(fwd, right)
        R = np.stack([right, down, fwd])
        cr, sr = math.cos(r), math.sin(r)
        self.R = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1.0]]) @ R

    def rays(self, u, v):
        d = np.stack([(u - self.w / 2) / self.f, (v - self.h / 2) / self.f, np.ones_like(u, dtype=float)], -1)
        return d @ self.R  # world directions with unit optical-axis component (z_cam = 1)

    def project(self, P):
        X = (np.atleast_2d(P) - self.C) @ self.R.T
        return np.stack([self.w / 2 + self.f * X[:, 0] / X[:, 2], self.h / 2 + self.f * X[:, 1] / X[:, 2]], 1), X[:, 2]


def object_mask(disp):
    se = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (251, 251))
    ground = cv2.GaussianBlur(cv2.morphologyEx(disp, cv2.MORPH_OPEN, se), (0, 0), 15)
    resid = disp - ground
    h = disp.shape[0]
    # The bottom rows climb steeply in disparity (the ground is close there): use a row-relative threshold.
    thr = np.full(h, 0.55, np.float32)
    rowmed = np.median(resid, axis=1)
    rows = np.arange(h)
    thr = np.where(rows > 560, rowmed + 0.45, thr)
    m = resid > thr[:, None]
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return m.astype(bool), resid


def push_pull(z, w):
    """Fill cells with weight 0 from their neighbours, coarse to fine."""
    if min(z.shape) <= 2:
        out = np.full_like(z, (z * w).sum() / max(w.sum(), 1e-9))
        return out
    zs = cv2.resize(z * w, (z.shape[1] // 2, z.shape[0] // 2), interpolation=cv2.INTER_AREA)
    ws = cv2.resize(w, (w.shape[1] // 2, w.shape[0] // 2), interpolation=cv2.INTER_AREA)
    coarse = push_pull(np.where(ws > 0, zs / np.maximum(ws, 1e-9), 0), (ws > 0).astype(np.float32) * np.minimum(ws * 4, 1))
    up = cv2.resize(coarse, (z.shape[1], z.shape[0]), interpolation=cv2.INTER_LINEAR)
    return np.where(w > 0, z * w + up * (1 - w), up) if w.max() <= 1 else np.where(w > 0, z, up)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--painting", required=True)
    ap.add_argument("--solve", required=True)
    ap.add_argument("--depth", required=True)
    ap.add_argument("--annotations", default=os.path.join(HERE, "data", "annotations.json"))
    ap.add_argument("--out", required=True)
    ap.add_argument("--relief", type=float, default=1.0, help="scale on the depth relief (1 = as measured)")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    camj = json.load(open(os.path.join(a.solve, "camera.json")))
    ann = json.load(open(a.annotations))
    cam = Cam(camj)
    disp = np.load(os.path.join(a.depth, "disparity.npy")).astype(np.float32)
    H, W = disp.shape
    img = cv2.imread(a.painting)

    obj, resid = object_mask(disp)
    # Cabin boxes from the solve count as objects too (their walls meet the ground without a depth step).
    cab_mask = np.zeros((H, W), np.uint8)
    for n, c in camj["cabins_m"].items():
        cx, cy = c["center"]
        yaw = math.radians(c["yaw_deg"])
        a_, b_ = c["half_width"] * 1.25, c["half_depth"] * 1.25
        pts = []
        for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            for z in (c["base_z"], c["base_z"] + c["wall_h"] + c["gable_h"]):
                u, v = su * a_, sv * b_
                pts.append([cx + u * math.cos(yaw) - v * math.sin(yaw), cy + u * math.sin(yaw) + v * math.cos(yaw), z])
        q, _ = cam.project(np.array(pts))
        cv2.fillConvexPoly(cab_mask, cv2.convexHull(q.astype(np.int32)), 1)
    obj = obj | cab_mask.astype(bool)
    cv2.imwrite(os.path.join(a.out, "objmask.png"), obj.astype(np.uint8) * 255)
    np.save(os.path.join(a.out, "resid.npy"), resid.astype(np.float32))

    # Calibrate disparity against the flat plane z = 0.
    vv, uu = np.mgrid[0:H, 0:W].astype(np.float64)
    D = cam.rays(uu, vv)
    t0 = -cam.C[2] / D[..., 2]  # distance along the optical axis to z = 0 (rays have unit z_cam)
    ground = ~cv2.dilate(obj.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
    ground[:8] = ground[-8:] = False
    ground[:, :8] = ground[:, -8:] = False
    x = (1.0 / t0)[ground]
    y = disp[ground].astype(np.float64)
    A = np.stack([x, np.ones_like(x)], 1)
    coef = np.linalg.lstsq(A, y, rcond=None)[0]
    for _ in range(3):  # robust refit: drop the worst 10% (big drifts and the plateau)
        r = np.abs(A @ coef - y)
        keep = r < np.percentile(r, 90)
        coef = np.linalg.lstsq(A[keep], y[keep], rcond=None)[0]
    k, b = coef
    inv = np.clip((disp - b) / k, 1.0 / (t0.max() * 3), None)
    # Relief = how far the measured depth departs from the plane, scaled by --relief.
    Z = 1.0 / (1.0 / t0 + a.relief * (inv - 1.0 / t0))
    P = cam.C + Z[..., None] * D
    print(f"disparity = {k:.2f} / Z0 + {b:.3f}; plane depth {t0.min():.1f}..{t0.max():.1f} m")

    # Heightfield on a world grid around the painted footprint.
    gp = P[ground]
    x0, x1 = math.floor(gp[:, 0].min()) - 30, math.ceil(gp[:, 0].max()) + 30
    y0, y1 = math.floor(gp[:, 1].min()) - 30, math.ceil(gp[:, 1].max()) + 30
    nx, ny = int((x1 - x0) / CELL), int((y1 - y0) / CELL)
    ix = np.clip(((gp[:, 0] - x0) / CELL).astype(int), 0, nx - 1)
    iy = np.clip(((gp[:, 1] - y0) / CELL).astype(int), 0, ny - 1)
    acc = np.zeros((ny, nx))
    cnt = np.zeros((ny, nx))
    np.add.at(acc, (iy, ix), gp[:, 2])
    np.add.at(cnt, (iy, ix), 1)
    zgrid = np.where(cnt > 0, acc / np.maximum(cnt, 1), 0).astype(np.float32)
    wgrid = (cnt > 0).astype(np.float32)
    filled = push_pull(zgrid, wgrid)
    # Drifts: smooth at ~1.2 m, then a gentler pass for the far, outside-the-picture ring.
    sm = cv2.GaussianBlur(filled, (0, 0), 1.2 / CELL)
    gx = x0 + (np.arange(nx) + 0.5) * CELL
    gy = y0 + (np.arange(ny) + 0.5) * CELL
    GX, GY = np.meshgrid(gx, gy)
    # Outside the painted footprint, ease back towards the surrounding mean so edges never cliff.
    seen = cv2.GaussianBlur(cv2.dilate(wgrid, np.ones((9, 9))), (0, 0), 6)
    far = cv2.GaussianBlur(sm, (0, 0), 6 / CELL)
    sm = sm * np.clip(seen * 1.5, 0, 1) + far * (1 - np.clip(seen * 1.5, 0, 1))
    # Clearing: flat at z = 0 out to the circle, easing over 2.5 m.
    cl = camj["clearing_m"]
    dcl = np.hypot(GX - cl["center"][0], GY - cl["center"][1])
    wcl = 1 - smoothstep(cl["radius"] - 0.3, cl["radius"] + 2.5, dcl)
    sm = sm * (1 - wcl) + 0.0 * wcl
    # Cabin pads: level at the cabin's base, a 0.8 m skirt, easing over 2 m.
    for n, c in camj["cabins_m"].items():
        yaw = math.radians(c["yaw_deg"])
        dx, dy = GX - c["center"][0], GY - c["center"][1]
        lu = dx * math.cos(yaw) + dy * math.sin(yaw)
        lv = -dx * math.sin(yaw) + dy * math.cos(yaw)
        out_ = np.maximum(np.abs(lu) - c["half_width"] - 0.8, 0)
        outv = np.maximum(np.abs(lv) - c["half_depth"] - 0.8, 0)
        dpad = np.hypot(out_, outv)
        wp = 1 - smoothstep(0.0, 2.0, dpad)
        sm = sm * (1 - wp) + c["base_z"] * wp
    sm = sm.astype(np.float32)

    def terrain_z(x, y):
        fx = np.clip((np.asarray(x) - x0) / CELL - 0.5, 0, nx - 1.001)
        fy = np.clip((np.asarray(y) - y0) / CELL - 0.5, 0, ny - 1.001)
        i, j = fy.astype(int), fx.astype(int)
        ty, tx = fy - i, fx - j
        return (sm[i, j] * (1 - tx) * (1 - ty) + sm[i, j + 1] * tx * (1 - ty) + sm[i + 1, j] * (1 - tx) * ty + sm[i + 1, j + 1] * tx * ty)

    def ray_hit(u, v):
        d = cam.rays(np.array([u], float), np.array([v], float))[0]
        d = d / np.linalg.norm(d)
        t = np.arange(20.0, 400.0, 0.05)
        pts = cam.C + t[:, None] * d
        above = pts[:, 2] - terrain_z(pts[:, 0], pts[:, 1])
        i = np.argmax(above < 0)
        return pts[i]

    # Pines. With a visible foot: stand it there and solve the height that puts its tip on the painted
    # tip. With the foot hidden (behind other firs, or below the frame): take a typical height and
    # slide the tree along the tip's ray until its foot touches the terrain.
    def tip_from_foot(base, tv):
        lo, hi = 0.5, 60.0
        for _ in range(60):
            mid = (lo + hi) / 2
            q, _ = cam.project(base + [0, 0, mid])
            lo, hi = (mid, hi) if q[0, 1] > tv else (lo, mid)
        return (lo + hi) / 2

    def foot_from_tip(tu, tv, hgt):
        d = cam.rays(np.array([tu], float), np.array([tv], float))[0]
        d = d / np.linalg.norm(d)
        t = np.arange(20.0, 400.0, 0.02)
        pts = cam.C + t[:, None] * d - [0, 0, hgt]
        below = pts[:, 2] - terrain_z(pts[:, 0], pts[:, 1])
        i = int(np.argmax(below < 0))
        return pts[i]

    trees, heights = [], []
    for p in ann["pines"]:
        if p["bottom"] and not p["cut"]:
            base = ray_hit(*p["bottom"])
            base[2] = float(terrain_z(base[0], base[1]))
            h = tip_from_foot(base, p["tip"][1])
            heights.append((p["kind"], h))
            trees.append({"kind": p["kind"], "group": p["group"], "base": base.tolist(), "height": h, "cut": p["cut"], "p": p})
        else:
            trees.append({"kind": p["kind"], "group": p["group"], "base": None, "height": None, "cut": p["cut"], "p": p})
    med = {k: float(np.median([h for kk, h in heights if kk == k])) for k in {"fir", "snowy"} if any(kk == k for kk, _ in heights)}
    rng = np.random.default_rng(7)
    for t in trees:
        p = t.pop("p")
        if t["base"] is None:
            hgt = med.get(t["kind"], 6.8) * float(rng.uniform(0.95, 1.1))
            if p["cut"] and p["bottom"]:
                base = ray_hit(*p["bottom"])  # tip above the frame: the foot is known, the height is typical
            else:
                base = foot_from_tip(*p["tip"], hgt)
            base[2] = float(terrain_z(base[0], base[1]))
            t["base"], t["height"] = base.tolist(), hgt
        t["radius"] = t["height"] * (0.27 if t["kind"] == "fir" else 0.36)
        t["variant"] = int(rng.integers(0, 3))
        t["spin"] = float(rng.uniform(0, 360))

    # The dense fir stand: fill the forest polygon on the ground behind and between the painted firs.
    poly = np.array(ann["forest_polygon"], np.int32)
    fm = np.zeros((H, W), np.uint8)
    cv2.fillPoly(fm, [poly], 1)
    fpts = P[(fm > 0) & ~ground | (fm > 0)]
    fx0, fx1 = np.percentile(fpts[:, 0], [1, 99])
    fy0, fy1 = np.percentile(fpts[:, 1], [1, 99])
    stand = []
    existing = np.array([t["base"][:2] for t in trees])
    for _ in range(4000):
        x = rng.uniform(fx0 - 14, fx1)
        y = rng.uniform(fy0, fy1 + 14)
        q, _ = cam.project(np.array([x, y, float(terrain_z(x, y))]))
        u, v = q[0]
        inside = 0 <= u < W and 0 <= v < H and fm[int(v), int(u)] > 0
        outside_left = u < 0 or v < 0  # the forest carries on past the frame's left and top edges
        if not (inside or outside_left):
            continue
        if outside_left and (u > 320 or v > 420):
            continue
        allb = np.array([t["base"][:2] for t in stand] + existing.tolist())
        if np.min(np.hypot(allb[:, 0] - x, allb[:, 1] - y)) < med["fir"] * 0.42:
            continue
        hgt = med["fir"] * float(rng.uniform(0.85, 1.15))
        stand.append({"kind": "fir", "group": "stand", "base": [x, y, float(terrain_z(x, y))], "height": hgt, "cut": False,
                      "radius": hgt * 0.27, "variant": int(rng.integers(0, 3)), "spin": float(rng.uniform(0, 360))})
    json.dump({"painted": trees, "stand": stand, "median_height": med}, open(os.path.join(a.out, "pines.json"), "w"), indent=1)
    np.savez_compressed(os.path.join(a.out, "terrain.npz"), z=sm, x0=x0, y0=y0, cell=CELL, raw=filled, seen=wgrid)

    # Previews.
    hv = (sm - sm.min()) / (np.ptp(sm) + 1e-9)
    shade = np.clip(0.5 + 3.0 * (np.gradient(sm, axis=1) - np.gradient(sm, axis=0)), 0, 1)
    prev = np.dstack([hv * 255, shade * 255, hv * 128]).astype(np.uint8)[::-1]
    cv2.imwrite(os.path.join(a.out, "heightfield.png"), prev)
    ov = img.copy()
    for t in trees + stand:
        q, _ = cam.project(np.array([t["base"], np.add(t["base"], [0, 0, t["height"]])]))
        col = (0, 0, 255) if t["group"] != "stand" else (255, 160, 0)
        cv2.line(ov, tuple(q[0].astype(int)), tuple(q[1].astype(int)), col, 2)
    cv2.imwrite(os.path.join(a.out, "pines-overlay.png"), ov)
    print(f"grid {nx}x{ny} at {CELL} m, x {x0}..{x1}, y {y0}..{y1}; height {sm.min():.2f}..{sm.max():.2f} m")
    print(f"pines: {len(trees)} painted (median height {med}), {len(stand)} in the stand")


if __name__ == "__main__":
    main()
