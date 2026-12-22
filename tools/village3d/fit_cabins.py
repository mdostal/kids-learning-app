"""
Fit each cabin's roof (eave and gable overhang, snow thickness, gable height) to its painted
silhouette (story gpu3d-10, design §B2). The walls come from solve_camera.py; this only sizes the
snowy roof so that, seen from the painting's camera, the model covers the painted cabin.

    . tools/village3d/env.sh && v3d_python tools/village3d/fit_cabins.py --solve $VILLAGE3D_SCRATCH/solve \
        --terrain $VILLAGE3D_SCRATCH/terrain --out $VILLAGE3D_SCRATCH/cabins

Writes cabins.json (every cabin's parameters, in metres) and fit.png (painted silhouette in red,
model in green, overlap in yellow), and prints the IoU per cabin.
"""

import argparse
import itertools
import json
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import cabin_geom  # noqa: E402
from terrain import Cam  # noqa: E402

# Per-cabin extras in local coords (u along the gable wall, v inward, z up), read off the painting.
EXTRAS = {
    "center": [
        {"name": "chimney", "kind": "chimney", "min": [1.0, 1.2, 0.0], "max": [1.7, 1.9, 0.0]},  # z set from the roof
        {"name": "steps", "kind": "porch", "min": [-0.7, -3.75, -0.5], "max": [0.7, -3.4, 0.18]},
        {"name": "step2", "kind": "porch", "min": [-0.55, -4.05, -0.5], "max": [0.55, -3.75, 0.02]},
    ],
    "left": [
        {"name": "dormer", "kind": "dormer", "pixel": [330, 312]},
        {"name": "porch_deck", "kind": "porch", "min": [-0.2, -3.3, -0.5], "max": [2.95, -2.16, 0.35]},
        {"name": "porch_step", "kind": "porch", "min": [0.6, -3.9, -0.5], "max": [2.0, -3.3, 0.15]},
        {"name": "porch_post", "kind": "porch", "min": [2.75, -3.3, 0.35], "max": [2.95, -3.1, 1.3]},
    ],
    "right": [
        {"name": "steps", "kind": "porch", "min": [-1.5, -2.85, -0.5], "max": [-0.2, -2.26, 0.15]},
    ],
}


def cabin_params(c, roof):
    p = {"a": c["half_width"], "b": c["half_depth"], "h": c["wall_h"], "hr": c["gable_h"], "ru": c["ridge_offset"],
         "center": c["center"], "yaw_deg": c["yaw_deg"], "base_z": c["base_z"], "sink": 0.6}
    p.update(roof)
    return p


def silhouette(p, cam, size):
    m = np.zeros((size[1], size[0]), np.uint8)
    for name, verts, faces, kind in cabin_geom.parts(p):
        w = np.array([cabin_geom.to_world(p, v) for v in verts])
        q, _ = cam.project(w)
        for f in faces:
            cv2.fillPoly(m, [np.round(q[list(f)]).astype(np.int32)], 1)
    return m.astype(bool)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--solve", required=True)
    ap.add_argument("--terrain", required=True)
    ap.add_argument("--painting", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    camj = json.load(open(os.path.join(a.solve, "camera.json")))
    cam = Cam(camj)
    size = tuple(camj["image_size"])
    # Cabins stand well proud of the ground in disparity; a stricter cut than the general object
    # mask keeps the snowy hill behind the centre cabin out of its silhouette.
    resid = np.load(os.path.join(a.terrain, "resid.npy"))
    img = cv2.imread(a.painting)
    vis = img.copy() // 2
    out = {}
    for n, c in camj["cabins_m"].items():
        base = cabin_params(c, {"eo": 0.5, "go": 0.5, "st": 0.4})
        full = silhouette(base, cam, size)
        ys, xs = np.nonzero(full)
        pad = 90
        x0, x1, y0, y1 = max(0, xs.min() - pad), min(size[0], xs.max() + pad), max(0, ys.min() - pad), min(size[1], ys.max() + pad)
        # The painted cabin: the object component(s) touching the wall box.
        walls = silhouette(cabin_params(c, {"eo": 0.0, "go": 0.0, "st": 0.0}), cam, size)
        thr = 0.5 * np.percentile(resid[walls], 95)  # each cabin's own cut: half its typical height above the ground
        obj = resid > thr
        lab_n, lab = cv2.connectedComponents(obj[y0:y1, x0:x1].astype(np.uint8))
        hit = set(np.unique(lab[full[y0:y1, x0:x1]])) - {0}
        painted = np.isin(lab, list(hit))
        best = None
        # The gable overhang is capped at 0.3 m: the painting shows each gable wall under its eave, so a
        # longer overhang puts a thick snow end in front of the gable, which carries the painted gable at the
        # wrong depth and splits the gable in two as the camera moves. For the same reason the gable is never
        # lowered below the solved apex (k >= 1).
        for eo, go, st, k in itertools.product(np.linspace(0.1, 1.6, 11), np.linspace(0.05, 0.3, 6), np.linspace(0.2, 1.4, 9), (1.0, 1.1, 1.25)):
            p = cabin_params(c, {"eo": eo, "go": go, "st": st})
            p["hr"] = c["gable_h"] * k
            m = silhouette(p, cam, size)[y0:y1, x0:x1]
            inter = np.logical_and(m, painted).sum()
            union = np.logical_or(m, painted).sum()
            # Prefer covering the painting (a model a little too big shows painted ground at the
            # last frame, which matches; a model too small leaves a hole).
            score = inter / union - 0.5 * np.logical_and(painted, ~m).sum() / painted.sum()
            if best is None or score > best[0]:
                best = (score, eo, go, st, k, inter / union)
        score, eo, go, st, k, iou = best
        p = cabin_params(c, {"eo": float(eo), "go": float(go), "st": float(st)})
        p["hr"] = c["gable_h"] * k
        ridge_z, _, _, _, _ = cabin_geom.roof_points(p)
        ex = []
        for e in EXTRAS.get(n, []):
            e = json.loads(json.dumps(e))
            if e["kind"] == "chimney":
                # Stands from inside the roof to just above the snow at its spot on the slope.
                u = (e["min"][0] + e["max"][0]) / 2
                slope = p["hr"] / (p["a"] - p.get("ru", 0)) if u > p.get("ru", 0) else p["hr"] / (p["a"] + p.get("ru", 0))
                z_roof = p["h"] + p["hr"] - abs(u - p.get("ru", 0)) * slope + p["st"]
                e["min"][2], e["max"][2] = z_roof - 1.0, z_roof + 0.55
            if e["kind"] == "dormer":
                # Slide the dormer over the -u slope until its window lands on the painted window.
                best_d = None
                for u in np.linspace(-p["a"], p.get("ru", 0) - 1.0, 40):
                    for v in np.linspace(-p["b"] + 0.8, p["b"] - 0.8, 40):
                        z = cabin_geom.roof_top_z(p, u) + 0.2
                        q, _ = cam.project(np.array([cabin_geom.to_world(p, (u, v, z))]))
                        d = np.hypot(*(q[0] - e["pixel"]))
                        if best_d is None or d < best_d[0]:
                            best_d = (d, u, v)
                e["u"], e["v"] = float(best_d[1]), float(best_d[2])
                print(f"  dormer at u {e['u']:.2f} v {e['v']:.2f} ({best_d[0]:.1f} px from the painted window)")
            ex.append(e)
        p["extras"] = ex
        m = silhouette(p, cam, size)
        out[n] = p
        lay = np.zeros_like(img)
        sub_p = np.zeros(size[::-1], bool)
        sub_p[y0:y1, x0:x1] = painted
        lay[sub_p & ~m] = (0, 0, 255)
        lay[m & ~sub_p] = (0, 255, 0)
        lay[m & sub_p] = (0, 255, 255)
        sel = sub_p | m
        vis[sel] = (img[sel] * 0.5 + lay[sel] * 0.5).astype(np.uint8)
        print(f"{n:7s} cut {thr:.2f} IoU {iou:.3f}  eave {eo:.2f} m, gable overhang {go:.2f} m, snow {st:.2f} m, gable x{k}")
    json.dump(out, open(os.path.join(a.out, "cabins.json"), "w"), indent=1)
    cv2.imwrite(os.path.join(a.out, "fit.png"), vis)


if __name__ == "__main__":
    main()
