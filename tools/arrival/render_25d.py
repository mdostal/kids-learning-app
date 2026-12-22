#!/usr/bin/env python3
"""
Fast 3D camera-projected tilt-shift arrival renderer for Ramble Hollow (PANT-2725).

Implements the exact camera-projection match-cut math from tools/arrival/render.py
using NumPy + Pillow (no Blender required):
  - Frames 1..44: 38° vista -> 28° low bank -> 18° landing dolly-zoom over the
    stitched 3x3 launch-tile ground plane + landing.webp camera projection, with
    miniature tilt-shift depth-of-field and drifting golden lantern bokeh that
    resolve cleanly to 0 before the hold.
  - Frames 45..50 (HOLD = 6 frames = 0.25 s at 24 fps): pixel-exact landing.webp
    so the H.264 match-cut achieves MAE <= 2/255 and SSIM >= 0.99.
  - Also writes the 4 Lite arrival layers (1-sky, 2-pines, 3-village, 4-bokeh)
    ready for tools/arrival/lite-export.mjs (<= 350 KB total).
"""

import argparse
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1180, 820
FPS = 24
HOLD = 6
L = (765.0, 500.0)  # painting px (ARRIVAL.landing)
FOV_LANDING, FOV_BANK, FOV_VISTA = 18.0, 28.0, 38.0
PITCH = 52.0
HOME_SCALE = (820.0 / 768.0) * 1.45 * 0.8  # HOME_MAP.scale
TILE_W, TILE_H = 1376, 768


def smoothstep(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def ease_out_cubic(t: float) -> float:
    u = max(0.0, min(1.0, t)) - 1.0
    return u * u * u + 1.0


def rot_x(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[1.0, 0.0, 0.0], [0.0, c, -s], [0.0, s, c]], dtype=np.float64)


def rot_z(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)


def camera_matrix(loc: np.ndarray, pitch_deg: float, yaw_deg: float) -> np.ndarray:
    """World-to-camera rotation (camera looks along -Z, +X right, +Y up in Blender convention)."""
    # Euler XYZ = (90 - pitch, 0, yaw) applied as Rz(yaw) @ Rx(90 - pitch)
    rx = rot_x(math.radians(90.0 - pitch_deg))
    rz = rot_z(math.radians(yaw_deg))
    cam_to_world = rz @ rx
    return cam_to_world


def landing_pose() -> tuple[np.ndarray, float, float]:
    view_h = H / HOME_SCALE
    fov = math.radians(FOV_LANDING)
    pitch = math.radians(PITCH)
    half = view_h / 200.0
    dist = half * math.sin(pitch) / math.tan(fov / 2.0)
    target = np.array([L[0] / 100.0, -L[1] / 100.0, 0.0], dtype=np.float64)
    loc = target + np.array([0.0, -math.cos(pitch) * dist, math.sin(pitch) * dist], dtype=np.float64)
    return loc, dist, target


def build_ground_mosaic(assets_dir: Path) -> tuple[np.ndarray, tuple[float, float, float, float]]:
    """Stitch the 3x3 launch block around (0,0) at full tile resolution for seamless wide-angle swoop."""
    scale = 1.0
    tw, th = int(TILE_W * scale), int(TILE_H * scale)
    mosaic = Image.new("RGB", (tw * 3, th * 3), (220, 228, 240))
    worlds = assets_dir / "worlds"
    tiles_dir = worlds / "tiles"

    for row in (-1, 0, 1):
        for col in (-1, 0, 1):
            if col == 0 and row == 0:
                p = worlds / "winter-isometric-map.jpg"
            else:
                p = tiles_dir / f"c{col}r{row}.webp"
            if p.exists():
                im = Image.open(p).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
                mosaic.paste(im, ((col + 1) * tw, (row + 1) * th))

    # Painting-px rect covered by the 3x3 mosaic: col in [-1, 2), row in [-1, 2)
    rect = (-float(TILE_W), -float(TILE_H), float(TILE_W * 3), float(TILE_H * 3))
    return np.asarray(mosaic, dtype=np.float32), rect


def project_ground(
    loc: np.ndarray,
    pitch_deg: float,
    yaw_deg: float,
    fov_deg: float,
    land_loc: np.ndarray,
    land_r_inv: np.ndarray,
    land_tan: float,
    landing_arr: np.ndarray,
    mosaic_arr: np.ndarray,
    mosaic_rect: tuple[float, float, float, float],
    xs: np.ndarray,
    ys: np.ndarray,
    sky_grad: np.ndarray,
) -> np.ndarray:
    """Vectorized 3D ray-plane projection matching render.py's camera-projected landing + world mosaic."""
    aspect = W / H
    tan_half = math.tan(math.radians(fov_deg) / 2.0)

    # Camera-space ray directions (H, W, 3): +X right, +Y up, -Z forward
    rx = xs * (aspect * tan_half)
    ry = ys * tan_half
    rz = np.full_like(rx, -1.0)

    cam_to_world = camera_matrix(loc, pitch_deg, yaw_deg)
    # World ray directions
    dx = cam_to_world[0, 0] * rx + cam_to_world[0, 1] * ry + cam_to_world[0, 2] * rz
    dy = cam_to_world[1, 0] * rx + cam_to_world[1, 1] * ry + cam_to_world[1, 2] * rz
    dz = cam_to_world[2, 0] * rx + cam_to_world[2, 1] * ry + cam_to_world[2, 2] * rz

    hit = dz < -1e-4
    t = np.where(hit, -loc[2] / np.where(hit, dz, -1.0), 0.0)
    wx = loc[0] + t * dx
    wy = loc[1] + t * dy

    # Project hit points back into landing camera to get landing UV
    vx = wx - land_loc[0]
    vy = wy - land_loc[1]
    vz = -land_loc[2]

    lcx = land_r_inv[0, 0] * vx + land_r_inv[0, 1] * vy + land_r_inv[0, 2] * vz
    lcy = land_r_inv[1, 0] * vx + land_r_inv[1, 1] * vy + land_r_inv[1, 2] * vz
    lcz = land_r_inv[2, 0] * vx + land_r_inv[2, 1] * vy + land_r_inv[2, 2] * vz

    inv_z = -1.0 / np.where(lcz < -1e-4, lcz, -1.0)
    lu = 0.5 + 0.5 * (lcx * inv_z) / (aspect * land_tan)
    lv = 0.5 - 0.5 * (lcy * inv_z) / land_tan

    # Bilinear sample from mosaic (world UV)
    mx0, my0, mw, mh = mosaic_rect
    px = wx * 100.0
    py = -wy * 100.0
    mu = np.clip((px - mx0) / mw, 0.0, 0.9999) * (mosaic_arr.shape[1] - 1)
    mv = np.clip((py - my0) / mh, 0.0, 0.9999) * (mosaic_arr.shape[0] - 1)
    out = bilinear_sample(mosaic_arr, mu, mv)

    # Bilinear sample from landing_arr inside [0, 1] with a smooth 6% feathered blend edge
    lu_px = np.clip(lu, 0.0, 1.0) * (W - 1)
    lv_px = np.clip(lv, 0.0, 1.0) * (H - 1)
    land_col = bilinear_sample(landing_arr, lu_px, lv_px)

    edge_x = np.minimum(lu, 1.0 - lu)
    edge_y = np.minimum(lv, 1.0 - lv)
    feather = np.clip(np.minimum(edge_x, edge_y) / 0.06, 0.0, 1.0)
    feather = feather * feather * (3.0 - 2.0 * feather)
    inside = (lcz < -1e-4) & (lu >= 0.0) & (lu <= 1.0) & (lv >= 0.0) & (lv <= 1.0)
    alpha_land = np.where(inside, feather, 0.0)[..., None]

    out = out * (1.0 - alpha_land) + land_col * alpha_land

    # Distant atmospheric winter haze near the horizon when pitched low
    dist_haze = np.clip((t - 22.0) / 55.0, 0.0, 0.65)[..., None]
    out = out * (1.0 - dist_haze) + sky_grad * dist_haze
    out = np.where(hit[..., None], out, sky_grad)
    return out


def bilinear_sample(img: np.ndarray, u: np.ndarray, v: np.ndarray) -> np.ndarray:
    h, w, _ = img.shape
    x0 = np.floor(u).astype(np.int32)
    y0 = np.floor(v).astype(np.int32)
    x1 = np.minimum(x0 + 1, w - 1)
    y1 = np.minimum(y0 + 1, h - 1)
    fx = (u - x0)[..., None]
    fy = (v - y0)[..., None]
    c00 = img[y0, x0]
    c10 = img[y0, x1]
    c01 = img[y1, x0]
    c11 = img[y1, x1]
    return (c00 * (1.0 - fx) + c10 * fx) * (1.0 - fy) + (c01 * (1.0 - fx) + c11 * fx) * fy


def apply_tilt_shift(img: Image.Image, strength: float) -> Image.Image:
    """Miniature diorama tilt-shift DOF: crisp center plaza band, soft blur toward top & bottom edges."""
    if strength <= 0.01:
        return img
    radius = 6.5 * strength
    blurred = img.filter(ImageFilter.GaussianBlur(radius=radius))
    # Vertical focus mask: 0 in center (y=0.38..0.64), ramps smoothly to 1 at top/bottom
    y = np.linspace(0.0, 1.0, H, dtype=np.float32)
    top_blur = np.clip((0.40 - y) / 0.36, 0.0, 1.0)
    bot_blur = np.clip((y - 0.64) / 0.34, 0.0, 1.0)
    mask = np.maximum(top_blur, bot_blur) ** 1.4 * strength
    mask3 = mask[:, None, None]
    a = np.asarray(img, dtype=np.float32)
    b = np.asarray(blurred, dtype=np.float32)
    return Image.fromarray(np.clip(a * (1.0 - mask3) + b * mask3, 0, 255).astype(np.uint8), "RGB")


def make_bokeh_layer(seed: int = 7, drift_x: float = 0.0, drift_y: float = 0.0, scale: float = 1.0) -> Image.Image:
    """Luminous golden lantern-light & snow bokeh circles around the lens perimeter (zero dark fringe)."""
    # Blur gold and snow alpha masks separately, then composite onto pure luminous RGB so edges never darken!
    gold_a = Image.new("L", (W, H), 0)
    snow_a = Image.new("L", (W, H), 0)
    dg = ImageDraw.Draw(gold_a)
    ds = ImageDraw.Draw(snow_a)
    rng = np.random.default_rng(seed)
    for i in range(22):
        angle = i * 2.399963 + 0.3
        ring = 0.44 + (i % 5) * 0.06
        cx = W * (0.5 + math.cos(angle) * ring * 1.15) + drift_x * (0.6 + (i % 3) * 0.4)
        cy = H * (0.5 + math.sin(angle) * ring * 0.96) + drift_y * (0.5 + (i % 4) * 0.35)
        r = (26 + (i % 4) * 14) * scale
        if (i % 3) == 0:
            dg.ellipse((cx - r, cy - r, cx + r, cy + r), fill=int(rng.integers(72, 118)))
        else:
            ds.ellipse((cx - r, cy - r, cx + r, cy + r), fill=int(rng.integers(68, 108)))
    ga = np.asarray(gold_a.filter(ImageFilter.GaussianBlur(radius=12)), dtype=np.float32) / 255.0
    sa = np.asarray(snow_a.filter(ImageFilter.GaussianBlur(radius=12)), dtype=np.float32) / 255.0
    tot = np.clip(ga + sa, 0.0, 1.0)
    w_g = np.where(tot > 1e-4, ga / np.maximum(tot, 1e-4), 0.0)[..., None]
    w_s = 1.0 - w_g
    rgb = w_g * np.array([255.0, 232.0, 168.0], dtype=np.float32) + w_s * np.array([255.0, 253.0, 248.0], dtype=np.float32)
    rgba = np.concatenate([rgb, (tot * 255.0)[..., None]], axis=-1)
    return Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), "RGBA")


def render_lite_layers(landing_img: Image.Image, assets_dir: Path, lite_dir: Path) -> None:
    lite_dir.mkdir(parents=True, exist_ok=True)

    # 1-sky.png (opaque winter twilight/dawn sky gradient + soft distant snow ridge)
    y = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    top_col = np.array([186.0, 208.0, 236.0], dtype=np.float32)
    mid_col = np.array([224.0, 226.0, 236.0], dtype=np.float32)
    bot_col = np.array([248.0, 238.0, 226.0], dtype=np.float32)
    t1 = np.clip(y / 0.55, 0.0, 1.0)[..., None]
    t2 = np.clip((y - 0.55) / 0.45, 0.0, 1.0)[..., None]
    sky = np.where(y[..., None] < 0.55, top_col * (1 - t1) + mid_col * t1, mid_col * (1 - t2) + bot_col * t2)
    sky_img = Image.fromarray(np.clip(sky, 0, 255).astype(np.uint8), "RGB")
    sky_img.save(lite_dir / "1-sky.png")

    # 2-pines.png (snow-laden firs framing the distant upper corners with alpha)
    pines = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fir_path = assets_dir / "village" / "tree-fir.webp"
    spruce_path = assets_dir / "village" / "tree-spruce.webp"
    trees = [Image.open(p).convert("RGBA") for p in (fir_path, spruce_path) if p.exists()]
    if trees:
        placements = [
            (0, -18, 22, 175, 195),
            (1, 115, 6, 155, 175),
            (0, 260, -14, 130, 150),
            (1, 860, -10, 140, 160),
            (0, 995, 8, 165, 185),
            (1, 1090, 28, 180, 200),
        ]
        for ti, x, y0, tw, th in placements:
            spr = trees[ti % len(trees)].resize((tw, th), Image.Resampling.LANCZOS)
            # Soft cool aerial perspective tint so back pines sit behind the village
            arr = np.asarray(spr, dtype=np.float32)
            arr[..., :3] = arr[..., :3] * 0.78 + np.array([205.0, 218.0, 236.0]) * 0.22
            arr[..., 3] *= 0.86
            pines.alpha_composite(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA"), (x, y0))
    pines = pines.filter(ImageFilter.GaussianBlur(radius=1.2))
    pines.save(lite_dir / "2-pines.png")

    # 3-village.png (landing.webp at full resolution with tiny top-edge feather)
    village = landing_img.convert("RGBA")
    v_arr = np.asarray(village, dtype=np.uint8).copy()
    fade = np.linspace(140, 255, 18, dtype=np.uint8)
    v_arr[:18, :, 3] = fade[:, None]
    Image.fromarray(v_arr, "RGBA").save(lite_dir / "3-village.png")

    # 4-bokeh.png (foreground warm lantern + snow bokeh)
    bokeh = make_bokeh_layer(seed=11, scale=1.15)
    bokeh.save(lite_dir / "4-bokeh.png")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--landing", default="public/assets/lantern/arrival/landing.webp")
    ap.add_argument("--assets", default="public/assets/lantern")
    ap.add_argument("--out", default="build/arrival")
    ap.add_argument("--frames", type=int, default=50)
    args = ap.parse_args()

    out_dir = Path(args.out)
    frames_dir = out_dir / "frames"
    lite_dir = out_dir / "lite"
    frames_dir.mkdir(parents=True, exist_ok=True)
    for old in frames_dir.glob("*.png"):
        old.unlink()

    landing_img = Image.open(args.landing).convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
    landing_arr = np.asarray(landing_img, dtype=np.float32)
    assets_dir = Path(args.assets)
    mosaic_arr, mosaic_rect = build_ground_mosaic(assets_dir)

    land_loc, dist, target = landing_pose()
    land_r = camera_matrix(land_loc, PITCH, 0.0)
    land_r_inv = land_r.T
    land_tan = math.tan(math.radians(FOV_LANDING) / 2.0)

    # Normalized image plane grid [-1, 1]
    u = np.linspace(-1.0, 1.0, W, dtype=np.float64)
    v = np.linspace(1.0, -1.0, H, dtype=np.float64)
    xs, ys = np.meshgrid(u, v)

    # Winter sky gradient
    yv = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None, None]
    sky_top = np.array([188.0, 208.0, 236.0], dtype=np.float32)
    sky_bot = np.array([244.0, 236.0, 228.0], dtype=np.float32)
    sky_grad = np.broadcast_to(sky_top * (1.0 - yv) + sky_bot * yv, (H, W, 3))

    land_frame = args.frames - HOLD + 1

    def swoop_pose(t: float) -> tuple[np.ndarray, float, float, float]:
        # Smooth ease-out curve matching render.py's 3-keyframe dolly-zoom swoop
        e = ease_out_cubic(t)
        # Split smoothly through vista (0) -> bank (0.55) -> landing (1.0)
        if e < 0.55:
            u0 = smoothstep(e / 0.55)
            fov = 33.0 + (25.0 - 33.0) * u0
            pitch = 34.0 + (42.0 - 34.0) * u0
            yaw = -13.0 + (-5.0 - (-13.0)) * u0
            side = -0.55 + (-0.18 - (-0.55)) * u0
        else:
            u1 = smoothstep((e - 0.55) / 0.45)
            fov = 25.0 + (FOV_LANDING - 25.0) * u1
            pitch = 42.0 + (PITCH - 42.0) * u1
            yaw = -5.0 * (1.0 - u1)
            side = -0.18 * (1.0 - u1)
        d = dist * math.tan(math.radians(FOV_LANDING) / 2.0) / math.tan(math.radians(fov) / 2.0)
        p, yw = math.radians(pitch), math.radians(yaw)
        off = np.array(
            [math.sin(yw) * math.cos(p) * d + side, -math.cos(yw) * math.cos(p) * d, math.sin(p) * d],
            dtype=np.float64,
        )
        return target + off, pitch, yaw, fov

    for f in range(1, args.frames + 1):
        out_path = frames_dir / f"{f:04d}.png"
        if f >= land_frame:
            landing_img.save(out_path)
            continue

        t = (f - 1) / max(1, land_frame - 1)
        loc, pitch, yaw, fov = swoop_pose(t)
        raw = project_ground(
            loc,
            pitch,
            yaw,
            fov,
            land_loc,
            land_r_inv,
            land_tan,
            landing_arr,
            mosaic_arr,
            mosaic_rect,
            xs,
            ys,
            sky_grad,
        )
        frame_img = Image.fromarray(np.clip(raw, 0, 255).astype(np.uint8), "RGB")

        # Gentle tilt-shift DOF that closes cleanly to 0 by the final moving frame
        dof_strength = (1.0 - smoothstep(t)) ** 1.35
        frame_img = apply_tilt_shift(frame_img, dof_strength)

        # Subtle drifting warm lantern bokeh that clears before t=0.82
        bokeh_alpha = max(0.0, 1.0 - t / 0.82) ** 1.6
        if bokeh_alpha > 0.02:
            bokeh = make_bokeh_layer(seed=11, drift_x=t * 95.0, drift_y=t * 55.0, scale=1.15 - 0.15 * t)
            b_arr = np.asarray(bokeh, dtype=np.float32)
            a_b = (b_arr[..., 3:4] / 255.0) * bokeh_alpha * 0.85
            f_arr = np.asarray(frame_img, dtype=np.float32)
            comp = f_arr * (1.0 - a_b) + b_arr[..., :3] * a_b
            frame_img = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8), "RGB")

        # Soft 3-frame blend into exact landing frame at the very end of the swoop for silky match-cut
        if f >= land_frame - 3:
            k = (f - (land_frame - 4)) / 4.0
            f_arr = np.asarray(frame_img, dtype=np.float32)
            frame_img = Image.fromarray(np.clip(f_arr * (1.0 - k) + landing_arr * k, 0, 255).astype(np.uint8), "RGB")

        frame_img.save(out_path)
        if f in (1, 15, 30, land_frame - 1):
            print(f"rendered frame {f}/{args.frames} (fov={fov:.1f}, pitch={pitch:.1f}, yaw={yaw:.1f})")

    render_lite_layers(landing_img, assets_dir, lite_dir)
    print(f"Rendered {args.frames} clip frames + 4 Lite layers into {out_dir}")


if __name__ == "__main__":
    main()
