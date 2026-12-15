#!/usr/bin/env python3
"""
Build Ramble Hollow's favicon.ico, PWA icons (standard + maskable + Apple touch),
iOS AppIcon, and 1200x630 Open Graph social share card from the approved morning-review
brand artwork (Icon 4 + Wordmark 1).
"""
from __future__ import annotations

from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
BRAND = ROOT / "docs" / "brand"
PUBLIC = ROOT / "public"
ICONS = PUBLIC / "icons"
IOS_ICON = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon-512@2x.png"

# Deep starry winter navy sampled from Icon 4's interior background
NAVY_ICON = (22, 46, 84)


def make_full_bleed_icon(src_path: Path) -> Image.Image:
    """
    Icon 4 (d1-3.jpg) sits inside a rounded squircle on a white outer margin.
    Flood-fill the white outer corners from the 4 edges and replace them smoothly
    with Icon 4's exact navy backdrop so iOS, Android, and desktop masks never show
    white corner halos.
    """
    im = Image.open(src_path).convert("RGB")
    arr = np.array(im, dtype=np.uint8)
    h, w, _ = arr.shape

    # Sample the interior navy color near top-center (well inside the squircle, above antennae)
    patch = arr[int(h * 0.10):int(h * 0.14), int(w * 0.45):int(w * 0.55)]
    navy = tuple(int(v) for v in np.median(patch.reshape(-1, 3), axis=0))

    # Flood-fill bright white outer corner pixels starting from the 4 image corners
    visited = np.zeros((h, w), dtype=bool)
    mask = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for sy, sx in [(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)]:
        q.append((sy, sx))
        visited[sy, sx] = True

    while q:
        y, x = q.popleft()
        r, g, b = int(arr[y, x, 0]), int(arr[y, x, 1]), int(arr[y, x, 2])
        # Stop when we enter the dark navy tile (allow anti-aliased edge transition pixels)
        lum = (r + g + b) / 3.0
        if lum > 95 and (b - r) < 40:
            mask[y, x] = True
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))

    # Dilate mask slightly by 2px and soften alpha so the squircle seam melts into solid navy
    mask_img = Image.fromarray((mask.astype(np.uint8) * 255), mode="L")
    mask_img = mask_img.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.5))

    # Crop 7% outer margin so the plushie guide fills the full-bleed icon boldly
    bg = Image.new("RGB", (w, h), navy)
    composited = Image.composite(bg, im, mask_img)
    pad = int(w * 0.065)
    cropped = composited.crop((pad, pad, w - pad, h - pad))
    return cropped.resize((1024, 1024), Image.Resampling.LANCZOS)


def make_rounded_icon(square: Image.Image, size: int, radius_frac: float = 0.22) -> Image.Image:
    """Create a crisp rounded-squircle RGBA icon for browser favicons."""
    resized = square.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    r = max(2, int(round(size * radius_frac)))
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=r, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(resized, (0, 0), mask)
    return out


def make_maskable_icon(square: Image.Image, size: int = 512) -> Image.Image:
    """
    Android adaptive / maskable icons clip outside the inner 80% safe circle.
    Inset the full-bleed artwork to 82% centered on the exact sampled navy canvas.
    """
    navy = square.getpixel((10, 10))
    canvas = Image.new("RGB", (size, size), navy)
    inner_sz = int(round(size * 0.82))
    inner = square.resize((inner_sz, inner_sz), Image.Resampling.LANCZOS)
    offset = (size - inner_sz) // 2
    canvas.paste(inner, (offset, offset))
    return canvas


def make_og_share_card(wordmark_path: Path, full_bleed_icon: Image.Image) -> Image.Image:
    """
    Build a 1200x630 Open Graph / iMessage / WhatsApp social share card using
    Wordmark 1 + Icon 4 on Wordmark 1's deep winter-night navy.
    """
    wm = Image.open(wordmark_path).convert("RGB")
    wm_arr = np.array(wm)
    bg_navy = tuple(int(v) for v in np.median(wm_arr[:20, :20].reshape(-1, 3), axis=0))

    W, H = 1200, 630
    card = Image.new("RGB", (W, H), bg_navy)

    # Subtle radial warm glow behind the right-hand guide medallion
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    cx, cy = 910, 315
    for rad, alpha in [(270, 16), (210, 26), (150, 34)]:
        gd.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=(255, 208, 118, alpha))
    glow = glow.filter(ImageFilter.GaussianBlur(32))
    card = Image.alpha_composite(card.convert("RGBA"), glow).convert("RGB")

    # Place Wordmark 1 cleanly on the left (cropped to its tight horizontal lockup)
    wm_crop = wm.crop((70, 120, 570, 520))
    wm_target_w = 600
    wm_target_h = int(round(wm_crop.height * (wm_target_w / wm_crop.width)))
    wm_resized = wm_crop.resize((wm_target_w, wm_target_h), Image.Resampling.LANCZOS)
    card.paste(wm_resized, (74, (H - wm_target_h) // 2))

    # Place Icon 4 inside a soft rounded medallion with a warm golden rim on the right
    med_sz = 370
    med = make_rounded_icon(full_bleed_icon, med_sz, radius_frac=0.22)
    ring_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring_layer)
    mx = cx - med_sz // 2
    my = cy - med_sz // 2
    r = int(round(med_sz * 0.22))
    rd.rounded_rectangle((mx - 6, my - 6, mx + med_sz + 5, my + med_sz + 5), radius=r + 6, outline=(248, 209, 124, 210), width=5)
    card_rgba = Image.alpha_composite(card.convert("RGBA"), ring_layer)
    card_rgba.paste(med, (mx, my), med)
    return card_rgba.convert("RGB")


def main() -> None:
    ICONS.mkdir(parents=True, exist_ok=True)
    full_bleed = make_full_bleed_icon(BRAND / "icon-4.jpg")

    # 1. Multi-size favicon.ico (16, 32, 48) with crisp rounded tile
    fav_48 = make_rounded_icon(full_bleed, 48, radius_frac=0.22)
    fav_32 = make_rounded_icon(full_bleed, 32, radius_frac=0.22)
    fav_16 = make_rounded_icon(full_bleed, 16, radius_frac=0.20)
    fav_48.save(PUBLIC / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
    fav_32.save(ICONS / "favicon-32.png", optimize=True)
    fav_16.save(ICONS / "favicon-16.png", optimize=True)

    # 2. Apple Touch Icon (180x180 full-bleed opaque) + PWA icons (192, 512, maskable 512)
    full_bleed.resize((180, 180), Image.Resampling.LANCZOS).save(ICONS / "apple-touch-icon.png", optimize=True)
    full_bleed.resize((192, 192), Image.Resampling.LANCZOS).save(ICONS / "icon-192.png", optimize=True)
    full_bleed.resize((512, 512), Image.Resampling.LANCZOS).save(ICONS / "icon-512.png", optimize=True)
    make_maskable_icon(full_bleed, 512).save(ICONS / "icon-maskable-512.png", optimize=True)

    # 3. iOS App Store / Home Screen 1024x1024 opaque master
    if IOS_ICON.parent.exists():
        full_bleed.save(IOS_ICON, optimize=True)

    # 4. 1200x630 Open Graph share card (saved as crisp JPEG ~65 KB to keep PWA budget lean)
    og = make_og_share_card(BRAND / "wordmark-1.jpg", full_bleed)
    og.save(ICONS / "og-share.jpg", format="JPEG", quality=88, optimize=True)

    print("Generated brand icons:")
    for p in [
        PUBLIC / "favicon.ico",
        ICONS / "favicon-16.png",
        ICONS / "favicon-32.png",
        ICONS / "apple-touch-icon.png",
        ICONS / "icon-192.png",
        ICONS / "icon-512.png",
        ICONS / "icon-maskable-512.png",
        ICONS / "og-share.jpg",
    ]:
        print(f"  {p.relative_to(ROOT)}: {p.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
