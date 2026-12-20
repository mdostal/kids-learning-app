"""
Solve the painting's camera (story gpu3d-10, design §B2).

The painting is one perspective view. We assume a pinhole camera with the principal point at the
image centre and no lens distortion, standing at (0, 0, H) and looking north (+y) with a pitch down
and a small roll. The three core cabins are boxes with vertical walls on the ground (z = 0) and a
gable on one wall; the clearing is a circle on the ground. Every unknown (focal length, pitch,
roll, the circle, and each cabin's place, turn, size, wall height and gable height) is solved
together by least squares from the hand-picked pixels in data/annotations.json.

    python tools/village3d/solve_camera.py --painting art/3d/village/source/painting.jpg \
        --out $VILLAGE3D_SCRATCH/solve

Writes camera.json (the camera and the fitted cabins, in metres, scaled so the centre cabin's
wall is 2.4 m high) and overlay.png (picked points in red, model points in green). Prints the
reprojection error of the cabin corners; the story wants it under 4 px.
"""

import argparse
import json
import math
import os
import sys

import numpy as np
from scipy.optimize import least_squares

HERE = os.path.dirname(os.path.abspath(__file__))
H_CAM = 20.0  # fixes the scale while solving; rescaled to metres at the end
WALL_M = 2.4  # centre cabin's wall height in metres (a cosy cabin: door ~1.9 m)
CORNERS = {"G1": (-1, -1), "G2": (1, -1), "B1": (-1, 1), "B2": (1, 1)}


def rot_cam(pitch, roll, yaw=0.0):
    """World->camera rotation (rows: right, down, forward) for a camera looking along yaw, pitched down."""
    cy, sy = math.cos(yaw), math.sin(yaw)
    fwd = np.array([-sy * math.cos(pitch), cy * math.cos(pitch), -math.sin(pitch)])
    right = np.array([cy, sy, 0.0])
    down = np.cross(fwd, right)
    R = np.stack([right, down, fwd])
    cr, sr = math.cos(roll), math.sin(roll)
    Rr = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1.0]])
    return Rr @ R


def project(P, f, R, C, size):
    w, h = size
    X = (np.atleast_2d(P) - C) @ R.T
    return np.stack([w / 2 + f * X[:, 0] / X[:, 2], h / 2 + f * X[:, 1] / X[:, 2]], axis=1)


NP = 9  # per cabin: x, y, base z, yaw, half-width, half-depth, wall height, gable height, ridge offset


def cabin_point(name, cab):
    x, y, zb, yaw, a, b, h, hr, ru = cab
    if name == "apex":
        u, v, z = ru, -b, h + hr
    else:
        su, sv = CORNERS[name[:2]]  # noqa
        u, v, z = su * a, sv * b, (h if name.endswith("_t") else 0.0)
    c, s = math.cos(yaw), math.sin(yaw)
    return np.array([x + u * c - v * s, y + u * s + v * c, zb + z])


def point_residual(name, uv, cab, f, R, C, size):
    """Pixel offset for a point; for an _e point, the offset from the corner's projected vertical edge."""
    if not name.endswith("_e"):
        return project(cabin_point(name, cab), f, R, C, size)[0] - uv
    q0 = project(cabin_point(name[:2] + "_b", cab), f, R, C, size)[0]
    q1 = project(cabin_point(name[:2] + "_t", cab), f, R, C, size)[0]
    d = (q1 - q0) / max(1e-9, np.hypot(*(q1 - q0)))
    w = np.asarray(uv) - q0
    perp = w - d * np.dot(w, d)
    return perp


def unpack(p, names):
    f, pitch, roll, cx, cy, r = p[:6]
    cabs = {n: p[6 + NP * i : 6 + NP * (i + 1)] for i, n in enumerate(names)}
    return f, pitch, roll, (cx, cy, r), cabs


def ground_hit(px, f, R, C, size):
    w, h = size
    d = R.T @ np.array([(px[0] - w / 2) / f, (px[1] - h / 2) / f, 1.0])
    t = -C[2] / d[2]
    return C + t * d


def camera_points(ann, n):
    skip = set(ann["cabins"][n].get("model_only", []))
    return {k: uv for k, uv in ann["cabins"][n]["points"].items() if k not in skip}


def residuals(p, ann, names, size, circle_w, fix_f=None):
    f, pitch, roll, circ, cabs = unpack(p, names)
    if fix_f:
        f = fix_f
    R, C = rot_cam(pitch, roll), np.array([0, 0, H_CAM])
    res = []
    for n in names:
        for k, uv in camera_points(ann, n).items():
            res.extend(point_residual(k, uv, cabs[n], f, R, C, size))
    # Clearing: distance from each picked pixel to the projected circle.
    cx, cy, r = circ
    t = np.linspace(0, 2 * math.pi, 720, endpoint=False)
    ring = project(np.stack([cx + r * np.cos(t), cy + r * np.sin(t), np.zeros_like(t)], 1), f, R, C, size)
    for uv in ann["clearing"]:
        res.append(circle_w * np.min(np.hypot(*(ring - uv).T)))
    # Weak priors: cabins stand near the ground plane; hidden depth follows depth_ratio.
    for n in names:
        _, _, zb, _, a, b, h, hr, ru = cabs[n]
        res.append(2.0 * zb)
        res.append(1.0 * ru)  # the ridge sits mid-wall unless the picture says otherwise
        if "depth_ratio" in ann["cabins"][n]:
            res.append(20.0 * (b / a - ann["cabins"][n]["depth_ratio"]))
    return np.array(res)


def initial(ann, names, size):
    f, pitch, roll = 1700.0, math.radians(38), 0.0
    R, C = rot_cam(pitch, roll), np.array([0, 0, H_CAM])
    cl = np.array([ground_hit(uv, f, R, C, size) for uv in ann["clearing"]])
    cx, cy = cl[:, 0].mean(), cl[:, 1].mean()
    r = np.mean(np.hypot(cl[:, 0] - cx, cl[:, 1] - cy))
    p = [f, pitch, roll, cx, cy, r]
    for n in names:
        pts = ann["cabins"][n]["points"]
        bottoms = np.array([ground_hit(uv, f, R, C, size) for k, uv in pts.items() if k.endswith(("_b", "_e"))])
        ctr = bottoms.mean(0)
        span = max(1.0, np.ptp(bottoms[:, 0]) / 2)
        p += [ctr[0], ctr[1] + 0.5 * span, 0.0, math.radians(ann["cabins"][n]["yaw0"]), span * 0.8, span * 0.9, span * 0.5, span * 0.5, 0.0]
    return np.array(p)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--painting", required=True)
    ap.add_argument("--annotations", default=os.path.join(HERE, "data", "annotations.json"))
    ap.add_argument("--out", required=True)
    ap.add_argument("--focal", type=float, help="hold the focal length (px) fixed instead of solving it")
    a = ap.parse_args()
    ann = json.load(open(a.annotations))
    size = tuple(ann["size"])
    names = list(ann["cabins"])
    p0 = initial(ann, names, size)
    if a.focal:
        p0[0] = a.focal
    sol = least_squares(residuals, p0, args=(ann, names, size, 0.5, a.focal), loss="soft_l1", f_scale=3.0, x_scale="jac", max_nfev=3000)
    if a.focal:
        sol.x[0] = a.focal
    f, pitch, roll, circ, cabs = unpack(sol.x, names)
    R, C = rot_cam(pitch, roll), np.array([0, 0, H_CAM])

    # Report the corner error of the camera solve (cabin points it used) and the clearing fit, in painting px.
    rows, errs = [], []
    for n in names:
        for k, uv in camera_points(ann, n).items():
            q = project(cabin_point(k if not k.endswith("_e") else k[:2] + "_b", cabs[n]), f, R, C, size)[0]
            e = float(np.hypot(*point_residual(k, uv, cabs[n], f, R, C, size)))
            errs.append(e)
            rows.append({"cabin": n, "point": k, "picked": uv, "model": [round(float(q[0]), 2), round(float(q[1]), 2)], "err_px": round(e, 2)})
    # Stage 2: with the camera fixed, reshape any cabin that has model-only points using all its points.
    model_rows = []
    for n in names:
        if not ann["cabins"][n].get("model_only"):
            continue
        pts = ann["cabins"][n]["points"]

        def cab_res(q, n=n, pts=pts):
            r_ = []
            for k, uv in pts.items():
                r_.extend(point_residual(k, uv, q, f, R, C, size))
            r_.append(2.0 * q[2])
            r_.append(1.0 * q[8])
            return np.array(r_)
        cabs[n] = least_squares(cab_res, np.array(cabs[n]), loss="soft_l1", f_scale=3.0, x_scale="jac", max_nfev=2000).x
        for k, uv in pts.items():
            e = float(np.hypot(*point_residual(k, uv, cabs[n], f, R, C, size)))
            model_rows.append({"cabin": n, "point": k, "err_px": round(e, 2)})
    t = np.linspace(0, 2 * math.pi, 1440, endpoint=False)
    cx, cy, r = circ
    ring = project(np.stack([cx + r * np.cos(t), cy + r * np.sin(t), np.zeros_like(t)], 1), f, R, C, size)
    cerr = [float(np.min(np.hypot(*(ring - uv).T))) for uv in ann["clearing"]]

    # Metres: the centre cabin's wall is WALL_M high.
    s = WALL_M / cabs["center"][6]
    fov_v = math.degrees(2 * math.atan(size[1] / 2 / f))
    fov_h = math.degrees(2 * math.atan(size[0] / 2 / f))
    out = {
        "image_size": list(size),
        "focal_px": float(f),
        "fov_deg": {"horizontal": fov_h, "vertical": fov_v},
        "principal_point": [size[0] / 2, size[1] / 2],
        "camera": {"location_m": [0.0, 0.0, H_CAM * s], "pitch_deg": math.degrees(pitch), "roll_deg": math.degrees(roll), "yaw_deg": 0.0,
                   "convention": "world z up, ground z=0, camera looks along +y (north) tilted down by pitch; roll about the view axis"},
        "clearing_m": {"center": [cx * s, cy * s], "radius": r * s},
        "cabins_m": {n: {"center": [c[0] * s, c[1] * s], "base_z": c[2] * s, "yaw_deg": math.degrees(c[3]), "half_width": c[4] * s,
                         "half_depth": c[5] * s, "wall_h": c[6] * s, "gable_h": c[7] * s, "ridge_offset": c[8] * s} for n, c in cabs.items()},
        "error_px": {"corners_rms": float(np.sqrt(np.mean(np.square(errs)))), "corners_max": float(max(errs)), "corners_mean": float(np.mean(errs)),
                     "clearing_rms": float(np.sqrt(np.mean(np.square(cerr)))), "clearing_max": float(max(cerr))},
        "points": rows,
        "model_fit_points": model_rows,
        "model_fit_max_px": max([r_["err_px"] for r_ in model_rows], default=0.0),
    }
    os.makedirs(a.out, exist_ok=True)
    json.dump(out, open(os.path.join(a.out, "camera.json"), "w"), indent=2)

    from PIL import Image, ImageDraw
    im = Image.open(a.painting).convert("RGB")
    d = ImageDraw.Draw(im)
    d.line([tuple(q) for q in ring] + [tuple(ring[0])], fill=(0, 200, 0), width=2)
    for n in names:
        cab = cabs[n]
        def P(k):
            return tuple(project(cabin_point(k, cab), f, R, C, size)[0])
        for z in ("_b", "_t"):
            d.line([P(k + z) for k in ("G1", "G2", "B2", "B1", "G1")], fill=(0, 220, 0), width=1)
        for k in CORNERS:
            d.line([P(k + "_b"), P(k + "_t")], fill=(0, 220, 0), width=1)
        d.line([P("G1_t"), P("apex"), P("G2_t")], fill=(0, 220, 0), width=1)
    for row in rows:
        x, y = row["picked"]
        d.ellipse([x - 3, y - 3, x + 3, y + 3], outline=(255, 0, 0), width=2)
    for x, y in ann["clearing"]:
        d.ellipse([x - 3, y - 3, x + 3, y + 3], outline=(255, 0, 0), width=2)
    im.save(os.path.join(a.out, "overlay.png"))
    e = out["error_px"]
    print(f"focal {f:.1f} px (fov h {fov_h:.1f}°, v {fov_v:.1f}°), pitch {math.degrees(pitch):.2f}°, roll {math.degrees(roll):.2f}°, camera height {H_CAM * s:.1f} m")
    print(f"cabin corners: rms {e['corners_rms']:.2f} px, mean {e['corners_mean']:.2f}, max {e['corners_max']:.2f} ({len(errs)} points); clearing rms {e['clearing_rms']:.2f} px")
    for row in rows:
        print(f"  {row['cabin']:7s} {row['point']:5s} {row['err_px']:5.2f} px")
    for row in model_rows:
        print(f"  (shape) {row['cabin']:7s} {row['point']:5s} {row['err_px']:5.2f} px with the camera fixed")
    return 0 if e["corners_max"] < 4.0 else 1


if __name__ == "__main__":
    sys.exit(main())
