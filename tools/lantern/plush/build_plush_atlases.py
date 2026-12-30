#!/usr/bin/env python3
"""
Build cohesive 3D plushie sprite sheets (4x2 = 8 poses per character) and
depth-sorted diorama snowy pine trees with studio-grade flood-fill soft alpha
matting, color decontamination, knit-preserving scarf recoloring, and exact
foot-baseline alignment.

Frames (4 cols x 2 rows, each 256x320 -> 1024x640 WebP):
  0: idle      (front idle standing)
  1: walkA     (3/4 right walk stride A)
  2: walkB     (3/4 right walk stride B, fluttering scarf)
  3: cheer     (joyful cheer hop)
  4: dangle    (playful picked-up dangling pose)
  5: walkBack  (3/4 back-right walking pose showing scarf knot & pom-pom tail)
  6: talk      (front waving & talking pose)
  7: blink     (cozy giggling blink pose)
"""
from collections import deque
from pathlib import Path
import json
import os
import re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ARTIFACTS = Path(
    os.environ.get(
        "PLUSH_SOURCE_DIR",
        "/home/mdostal/.t3/userdata/providers/antigravity/"
        "ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/"
        "antigravity-acp/brain/bf31831f-19d3-43ed-8ebc-2acd1222af78",
    )
)
REPO = Path(__file__).resolve().parents[3]
OUT_PLUSH = REPO / "public/assets/lantern/plush"
OUT_TREES = REPO / "public/assets/lantern/village"
# The QA contact sheet goes here when set (keep it out of the repo and out of the home folder).
QA_DIR = os.environ.get("PLUSH_QA_DIR")

CELL_W, CELL_H = 256, 320
FRAME_NAMES = ["idle", "walkA", "walkB", "cheer", "dangle", "walkBack", "talk", "blink"]


def estimate_bg_field(rgb: np.ndarray) -> np.ndarray:
    """Fit a smooth bilinear background color plane from the cell's border pixels."""
    h, w, _ = rgb.shape
    ys, xs = [], []
    vals = []
    # Sample top, left, right edges (skip bottom center where ground shadow can touch)
    for x in range(0, w, 4):
        ys.append(2); xs.append(x); vals.append(rgb[2, x])
    for y in range(0, h, 4):
        ys.append(y); xs.append(2); vals.append(rgb[y, 2])
        ys.append(y); xs.append(w - 3); vals.append(rgb[y, w - 3])
    for x in list(range(0, w // 5, 4)) + list(range(w - w // 5, w, 4)):
        ys.append(h - 3); xs.append(x); vals.append(rgb[h - 3, x])

    X = np.column_stack([np.ones(len(xs)), np.array(xs) / w, np.array(ys) / h])
    Y = np.array(vals, dtype=np.float32)
    coef, _, _, _ = np.linalg.lstsq(X, Y, rcond=None)

    gy, gx = np.mgrid[0:h, 0:w]
    bg = (
        coef[0][None, None, :]
        + coef[1][None, None, :] * (gx[:, :, None] / w)
        + coef[2][None, None, :] * (gy[:, :, None] / h)
    )
    return np.clip(bg, 0, 255).astype(np.float32)


def label_components(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """4-connected component labels of a boolean mask (0 = not in the mask), without SciPy."""
    h, w = mask.shape
    lab = np.zeros((h, w), dtype=np.int32)
    n = 0
    for sy, sx in zip(*np.nonzero(mask)):
        if lab[sy, sx]:
            continue
        n += 1
        lab[sy, sx] = n
        q: deque[tuple[int, int]] = deque([(int(sy), int(sx))])
        while q:
            y, x = q.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n
                    q.append((ny, nx))
    return lab, n


def flood_from_border(candidate: np.ndarray) -> np.ndarray:
    """Pixels of `candidate` 4-connected to the cell border (the outside background)."""
    lab, _ = label_components(candidate)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    return np.isin(lab, edge[edge > 0])


# Enclosed-gap matting (the founder's 12-20 walk pass: the patch of studio paper between the legs).
GAP_SEED_TOL = 16.0  # a gap pixel is within this RGB distance of the fitted background
GAP_MIN_PX = 40  # smaller pockets are fur sheen or a catchlight, never a gap
GAP_GROW_PX = 8  # how far a found gap grows into its own soft shadow and anti-aliased rim
GAP_CORE_PX = 3  # a gap is still there after eroding it this far (a thin seam between two fur colours is not)
GAP_GLOW_CHROMA = 7.5  # `glow`: a big pocket beside a lit lantern bulb takes on a little of its glow (cream fur: 9 to 20 more chroma than the paper)...
GAP_GLOW_PX = 400  # ...when it holds this many px...
GAP_GLOW_CORE_PX = 40  # ...this many of them left after the GAP_CORE_PX erosion
LEG_ZONE = 0.62  # gaps whose middle sits below this share of the figure height are leg gaps
CAST_SHADOW_CHROMA = 8.0  # a foot's cast shadow carries at most this much more chroma than the paper
CAST_SHADOW_LUMA_MIN = 150.0  # ...and is lighter than this (the shaded fur under a sole is darker)
CAST_SHADOW_BAND = 0.07  # ...and lies within this share of the cell height above the lowest sole


def cast_shadow_mask(rgb: np.ndarray, bg: np.ndarray, in_floor: np.ndarray) -> np.ndarray:
    """The grey contact shadow a foot casts on the studio floor: no more colour than the paper, darker than
    the paper, but lighter than CAST_SHADOW_LUMA_MIN (dark fur and shaded soles), and only in the band
    around the soles (CAST_SHADOW_BAND of the cell above the lowest solid row), where it lies on the
    floor. Higher up, the same greyish blend sits where a cream belly meets the body fur."""
    h = rgb.shape[0]
    dist = np.sqrt(np.sum((rgb - bg) ** 2, axis=2))
    chroma = np.max(rgb, axis=2) - np.min(rgb, axis=2)
    extra_chroma = chroma - (np.max(bg, axis=2) - np.min(bg, axis=2))
    luma = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    bg_luma = bg @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    solid = (dist > 60.0) & ((extra_chroma > 16.0) | (luma < 120.0))
    solid_rows = np.where(solid.sum(axis=1) >= 4)[0]
    if len(solid_rows) == 0:
        return np.zeros(rgb.shape[:2], dtype=bool)
    band = np.arange(h)[:, None] >= int(solid_rows[-1]) - CAST_SHADOW_BAND * h
    return in_floor & band & (extra_chroma < CAST_SHADOW_CHROMA) & (luma > CAST_SHADOW_LUMA_MIN) & (luma < bg_luma)


def enclosed_gap_mask(rgb: np.ndarray, bg: np.ndarray, bg_mask: np.ndarray, shadow: np.ndarray | None = None, glow: bool = False) -> np.ndarray:
    """Studio paper inside the figure that a flood fill from the cell border cannot reach.

    Between two striding legs the contact shadow joins the feet, so the paper in the gap is sealed off
    from the outside and the border flood fill keeps it: an opaque cream wedge between the legs that
    swaps shape every frame. Every pocket of near-background pixels (within GAP_SEED_TOL of the fitted
    background) that the flood fill missed is tested on its average colour. Cream fur and pale felt sit
    further from the paper and carry more colour than the paper does (measured on every walk frame: gaps
    average 4-10 RGB from the paper and 0-9 more chroma; cream fur 11-15 and 9-20), so a pocket is a gap
    when it averages within 8.5 RGB and 6 chroma of the paper, or, in the leg zone (the lower part of the
    figure), within 10.5 and 10. Pockets of `shadow` (cast_shadow_mask: the grey floor shadow pooled
    between the feet, sealed off the same way) go too. A gap then grows GAP_GROW_PX into neighbouring
    paper-coloured or soft grey shadow pixels, so its shaded floor and rim go too.
    With `glow` (the Lantern Kin's seat paintings) a big pocket may carry a little more colour
    (GAP_GLOW_CHROMA, GAP_GLOW_PX, GAP_GLOW_CORE_PX): the paper between Glim's antenna and its lit bulb.
    """
    h, w, _ = rgb.shape
    dist = np.sqrt(np.sum((rgb - bg) ** 2, axis=2))
    chroma = np.max(rgb, axis=2) - np.min(rgb, axis=2)
    extra_chroma = chroma - (np.max(bg, axis=2) - np.min(bg, axis=2))
    luma = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    bg_luma = bg @ np.array([0.299, 0.587, 0.114], dtype=np.float32)

    fg_rows = np.where((~bg_mask).any(axis=1))[0]
    if len(fg_rows) == 0:
        return np.zeros((h, w), dtype=bool)
    top, bot = int(fg_rows[0]), int(fg_rows[-1])
    leg_y = top + LEG_ZONE * (bot - top)

    pockets, n = label_components((~bg_mask) & (dist < GAP_SEED_TOL))
    if n == 0:
        return np.zeros((h, w), dtype=bool)
    flat = pockets.ravel()
    size = np.bincount(flat, minlength=n + 1).astype(np.float64)
    mean_d = np.bincount(flat, weights=dist.ravel(), minlength=n + 1) / np.maximum(size, 1)
    mean_c = np.bincount(flat, weights=extra_chroma.ravel(), minlength=n + 1) / np.maximum(size, 1)
    ys = np.repeat(np.arange(h, dtype=np.float64), w)
    mean_y = np.bincount(flat, weights=ys, minlength=n + 1) / np.maximum(size, 1)
    paper = (mean_d <= 8.5) & (mean_c <= 6.0)
    leg_paper = (mean_y >= leg_y) & (mean_d <= 10.5) & (mean_c <= 10.0)
    # A gap is a blob, not a seam: the greyish blend line where cream belly fur meets blue fur can be as
    # close to the paper, but it is gone after a GAP_CORE_PX erosion.
    core = np.array(Image.fromarray(((pockets > 0) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * GAP_CORE_PX + 1))) > 0
    core_size = np.bincount(flat, weights=core.ravel().astype(np.float64), minlength=n + 1)
    if glow:
        paper |= (mean_d <= 8.5) & (mean_c <= GAP_GLOW_CHROMA) & (size >= GAP_GLOW_PX) & (core_size >= GAP_GLOW_CORE_PX)
    keep = (size >= GAP_MIN_PX) & (core_size >= GAP_MIN_PX / 4) & (paper | leg_paper)
    keep[0] = False
    gap = keep[pockets]
    if shadow is not None:
        pools, m = label_components((~bg_mask) & (~gap) & shadow)
        pool_size = np.bincount(pools.ravel(), minlength=m + 1)
        pool_keep = pool_size >= GAP_MIN_PX
        pool_keep[0] = False
        gap = gap | pool_keep[pools]
    if not gap.any():
        return gap

    # Grow into the gap's own soft shadow and rim: neutral pixels close to the paper or a little darker.
    growable = (~bg_mask) & (extra_chroma < 12.0) & ((dist < GAP_SEED_TOL * 1.6) | ((luma < bg_luma) & (dist < 56.0)))
    for _ in range(GAP_GROW_PX):
        grown = np.array(Image.fromarray(gap.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0
        nxt = gap | (grown & growable)
        if (nxt == gap).all():
            break
        gap = nxt
    return gap


# Feet matting (founder 12-20, second pass: the verifier still saw paper between and around the feet in the standing
# frames, the Lantern Kin and Pip's walk). The studio paper, lit or in shadow, lies on one colour line through the
# black point: k * paper. Its floor shadow keeps that line (a little warmth bounced from the fur aside), fur does not.
FEET_BAND = 0.14  # the lowest share of the figure (soles, ankles and the floor round them)
FEET_FLOOR_RISE = 0.03  # the floor (its shadow, the pale ring round the soles) lies within this share of the figure above the floor line...
FEET_FLOOR_REACH = 0.1  # ...the lowest fur within this share of the figure to either side
FEET_PAD_DEV = 8.0  # a paw pad differs from the paper line by this much on average...
FEET_PAD_COS = 0.3  # ...in a tint unlike the fur's (cosine with the fur's own tint under this)...
FEET_PAD_MIN_PX = 6  # ...over at least this many px
FEET_PAD_RADIUS = 0.03  # the fur round a pixel, for its tint: this share of the cell height
FEET_REF_H = 330.0  # the px sizes below are for a figure this tall in its source cell (they scale with it)
FEET_PAPER_RESID = 26.0  # paper and its floor shadow sit this close to the paper line (cream fur 26-40 on the cool sheets)
FEET_PAPER_K = 0.5  # ...and are no darker than half the paper (dark fur, a panda's grey, and boots are)
POCKET_RESID = 12.0  # a sealed pocket between the feet holds paper this close to the paper line...
POCKET_K = 0.75  # ...and this bright
POCKET_MIN_PX = 4  # ...in at least this many pixels (a pale paw pad holds none)
FEET_GROW_RESID = 52.0  # what was found grows into warmer shadow (fur light bounced onto the floor) up to this far off the line...
FEET_GROW_PX = 4  # ...by this many px...
FEET_GROW_SHARE = 0.65  # ...into pixels off the paper line by under this share of the most coloured fur within...
FEET_GROW_FUR_PX = 10  # ...this many px
FEET_BRIDGE_PX = 3  # a line of contact shadow this thin, with the floor cleared above and below it, goes too
FRINGE_RADIUS = 3  # a soft-edge pixel in the legs takes the colour of the fur within this many px
# A cheer or dangle frame stands on the floor when this many px of shadowed paper per px of figure height lie round
# its lowest point (painted standing: 0.28 to 4; held up in the air: 0.13 at most).
FLOOR_CONTACT_SHADOW = 0.2
# Lit and tinted (off the paper line by this much, and this bright): a pad or sole in the light, never floor shadow
FEET_LIT_RESID = 20.0
FEET_LIT_K = 0.72
LEG_SOFT_EDGE = 0.4  # the lowest share of the figure whose soft edges do


def paper_line(rgb: np.ndarray, bg: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Each pixel's brightness along the paper's colour line (k: 1 is the paper, 0 black) and its distance from it."""
    k = (rgb * bg).sum(axis=2) / np.maximum((bg * bg).sum(axis=2), 1.0)
    resid = np.sqrt(((rgb - k[..., None] * bg) ** 2).sum(axis=2))
    return k, resid


def paw_pad_mask(rgb: np.ndarray, bg: np.ndarray, floor_start: int) -> np.ndarray:
    """Paw pads below `floor_start` that are as pale or as grey as the paper and its floor shadow (Puff's cream pads
    on a raised foot, in shadow, are as grey as the floor). The floor shadow is tinted, if at all, toward the fur
    whose light it catches; a pad is felt of its own colour. Blobs of paper-line pixels (cut apart by a 1 px
    erosion) that differ from the paper by FEET_PAD_DEV or more, in a tint that is not the fur's (cosine under
    FEET_PAD_COS), are pads: the matte keeps them."""
    h, w, _ = rgb.shape
    k, resid = paper_line(rgb, bg)
    dev = rgb - k[..., None] * bg
    low = np.zeros((h, w), dtype=bool)
    low[floor_start:] = True
    dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))
    cand = low & (resid < FEET_PAPER_RESID) & (k >= FEET_PAPER_K) & (k <= 1.12) & (dist > 8.0)
    # The tint of the fur round each pixel (FEET_PAD_RADIUS of the cell height)
    fur = low & ((resid >= FEET_PAPER_RESID) | (k < FEET_PAPER_K)) & (dist > 30.0)
    radius = max(2, int(round(FEET_PAD_RADIUS * h)))
    fur_dev, near_fur = box_mean(dev, fur.astype(np.float32), radius)
    fur_len = np.sqrt((fur_dev**2).sum(axis=2))
    dev_len = np.sqrt((dev**2).sum(axis=2))
    # Beside fur with no tint of its own (a panda's black and grey) there is no tint to tell a pad from paper by:
    # no pads there (a panda's pads are pink felt, well off the paper line anyway).
    cos_px = np.where(fur_len > 6.0, (dev * fur_dev).sum(axis=2) / np.maximum(dev_len * fur_len, 1e-6), 1.0)
    pad_px = cand & (near_fur > 0.02) & (dev_len >= FEET_PAD_DEV) & (cos_px < FEET_PAD_COS)
    lab, n = label_components(pad_px)
    if n == 0:
        return np.zeros((h, w), dtype=bool)
    size = np.bincount(lab.ravel(), minlength=n + 1)
    big = size >= FEET_PAD_MIN_PX
    big[0] = False
    pad_px = big[lab]
    # Close the pad over its dimmer pixels (in shadow a pad's tint fades into the noise)
    closed = np.array(Image.fromarray(pad_px.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))) > 0
    grown = np.array(Image.fromarray(closed.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0
    return grown & cand


def feet_zones(rgb: np.ndarray, bg: np.ndarray, bg_mask: np.ndarray) -> tuple[int, np.ndarray, float, np.ndarray] | None:
    """The feet band's top row, the floor zone and the figure's height over FEET_REF_H (px sizes scale with it);
    None for an empty cell. The floor zone is the band within FEET_FLOOR_RISE of the figure above the floor
    line under each column: the lowest fur within FEET_FLOOR_REACH of the figure to either side (the floor
    recedes up the picture, so a back foot and its shadow stand higher than a front foot). The last is the open
    floor: the band's columns with no fur that near."""
    h, w = bg_mask.shape
    fg = ~bg_mask
    rows = np.where(fg.sum(axis=1) >= 2)[0]
    if len(rows) == 0:
        return None
    top, bot = int(rows[0]), int(rows[-1])
    band_top = int(bot - FEET_BAND * (bot - top))
    k, resid = paper_line(rgb, bg)
    fur = fg & ~((resid < FEET_PAPER_RESID) & (k >= FEET_PAPER_K) & (k <= 1.12))
    fur[:band_top] = False
    ys = np.arange(h)[:, None]
    lowest = np.where(fur.any(axis=0), np.where(fur, ys, -1).max(axis=0), -1)
    reach = max(1, int(round(FEET_FLOOR_REACH * (bot - top))))
    padded = np.pad(lowest, reach, constant_values=-1)
    near = np.max(np.stack([padded[i : i + w] for i in range(2 * reach + 1)]), axis=0)
    # A column with no fur near it holds only floor (a shadow cast away from the feet): all of its band is floor
    rise = FEET_FLOOR_RISE * (bot - top)
    line = np.where(near >= 0, near - rise, band_top)
    zone = ys >= np.maximum(band_top, line)[None, :]
    open_floor = (near < 0)[None, :] & (ys >= band_top)
    return band_top, zone, (bot - top) / FEET_REF_H, open_floor


def touches_floor(rgb: np.ndarray, bg: np.ndarray, bg_mask: np.ndarray) -> bool:
    """Whether a cheer or dangle frame is painted standing on the floor: shadowed paper (on the paper line, k under
    0.9) round its lowest point, FLOOR_CONTACT_SHADOW px per px of figure height or more. A plush held up in the
    air (Bramble's dangle) casts none there, and its lowest part can be a pale tail tip."""
    fg = ~bg_mask
    rows = np.where(fg.sum(axis=1) >= 2)[0]
    if len(rows) == 0:
        return False
    top, bot = int(rows[0]), int(rows[-1])
    tall = bot - top
    xs = np.where(fg[bot - int(0.05 * tall) : bot + 1].any(axis=0))[0]
    y0, y1 = bot - int(0.06 * tall), min(rgb.shape[0], bot + int(0.04 * tall))
    x0, x1 = max(0, int(xs.min() - 0.15 * tall)), min(rgb.shape[1], int(xs.max() + 0.15 * tall))
    k, resid = paper_line(rgb[y0:y1, x0:x1], bg[y0:y1, x0:x1])
    shadow = bg_mask[y0:y1, x0:x1] & (resid < 14.0) & (k < 0.9) & (k > 0.3)
    return shadow.sum() >= FLOOR_CONTACT_SHADOW * tall


def feet_paper_mask(rgb: np.ndarray, bg: np.ndarray, bg_mask: np.ndarray, pads: np.ndarray | None = None, grounded: bool = True, lit_soles: bool = False) -> np.ndarray:
    """Paper and floor shadow the matte kept in the feet band (FEET_BAND of the figure).

    Two kinds: (1) paper-line pixels (FEET_PAPER_RESID, FEET_PAPER_K) joined to the outside through other such
    pixels: the floor shadow round and under the soles, the pale ring the Lantern Kin stand in, the grey bar of
    shadow that joins two standing feet; (2) sealed pockets of them that hold real paper (POCKET_RESID, POCKET_K):
    the patch of paper between two standing legs that the shadow under the feet closes off. Fur, felt and boots
    carry colour or are dark, off the paper line; paw pads (`pads`, paw_pad_mask) stay too. A frame off the ground
    (`grounded` False: cheer, dangle) has no floor under it, so only (2): its lowest part can be a pale tail tip.
    """
    h, w = bg_mask.shape
    fg = ~bg_mask
    zones = feet_zones(rgb, bg, bg_mask)
    if zones is None:
        return np.zeros((h, w), dtype=bool)
    band_top, floor_zone, unit, open_floor = zones

    def px(n: float) -> int:
        return max(1, int(round(n * unit)))

    keep_out = pads if pads is not None else np.zeros((h, w), dtype=bool)
    k, resid = paper_line(rgb, bg)
    # With `lit_soles` (the Dress-up cast's cool sheets and the seats off them, where cream and pink pads and pale tail tips sit
    # in the light (tinted, and brighter than the shadow round the feet) stays, on the floor or not. Not on the warm
    # Lantern Kin sheet, whose floor ring is just as warm and bright.
    if grounded and lit_soles:
        keep_out = keep_out | ((resid >= FEET_LIT_RESID) & (k >= FEET_LIT_K))
    paperish = (resid < FEET_PAPER_RESID) & (k >= FEET_PAPER_K) & (k <= 1.12)
    cand = fg & paperish & ~keep_out
    cand[:band_top] = False
    if not cand.any():
        return cand
    # A sealed patch joined to a paw pad is that pad's shaded edge, where its tint fades too far for paw_pad_mask
    # (a patch open to the outside is floor shadow, which paw_pad_mask can mistake for a pad where it is tinted)
    if keep_out.any():
        near_pad = np.array(Image.fromarray(keep_out.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0
        open_to = np.array(Image.fromarray(bg_mask.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0
        plab, pn = label_components(cand)
        on_pad = np.zeros(pn + 1, dtype=bool)
        on_pad[np.unique(plab[near_pad & cand])] = True
        on_pad[np.unique(plab[open_to & cand])] = False
        on_pad[0] = False
        keep_out = keep_out | on_pad[plab]
        cand &= ~keep_out
    # (2) pockets of bright paper anywhere in the band (sealed off, or opening onto the floor between the feet)
    lab, n = label_components(cand)
    strict = cand & (resid < POCKET_RESID) & (k >= POCKET_K)
    seeds = np.bincount(lab[strict], minlength=n + 1)
    keep = seeds >= POCKET_MIN_PX
    outside = np.array(Image.fromarray(bg_mask.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0
    if not grounded:
        # Off the ground, paper open to the outside is flooded already: a pocket is sealed, never a pale tail tip
        keep[np.unique(lab[outside & cand])] = False
    keep[0] = False
    found = keep[lab]
    # (1) on the floor (a raised foot's sole above it, in shadow, can be as grey as the floor) and open to the outside
    if not grounded:
        floor_zone = np.zeros((h, w), dtype=bool)
        open_floor = floor_zone
    floor = cand & ~found & floor_zone
    flab, fn = label_components(floor)
    touching = np.zeros(fn + 1, dtype=bool)
    touching[np.unique(flab[outside & floor])] = True
    touching[0] = False
    found |= touching[flab]
    # On the floor the shadow can carry the fur's warmth well off the paper line (bounced light): clear that too where
    # it is joined to the outside, but never pastel fur (off the line by FEET_GROW_SHARE of the most coloured fur near)
    size = 2 * px(FEET_GROW_FUR_PX) + 1
    fur_resid = np.array(Image.fromarray(np.clip(resid * fg, 0, 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(size)), dtype=np.float32)
    off_line = resid < np.minimum(FEET_GROW_RESID, FEET_GROW_SHARE * fur_resid)
    warm = fg & ~keep_out & (floor_zone | open_floor) & off_line & (k >= FEET_PAPER_K) & (k <= 1.12)
    wlab, wn = label_components(warm | found)
    hit = np.zeros(wn + 1, dtype=bool)
    hit[np.unique(wlab[(outside | found) & (warm | found)])] = True
    hit[0] = False
    found |= hit[wlab] & warm
    # The shadow in a pocket and on the floor takes on some of the fur's warmth near the feet: grow into it a few px
    # (a pocket anywhere in the band, the floor only on the floor).
    # (never into fur: off_line, as above)
    growable = fg & ~keep_out & off_line & (k >= FEET_PAPER_K) & (k <= 1.12)
    growable[:band_top] = False
    on_floor = growable & floor_zone
    pocket_area = found & ~floor
    floor_area = found & floor
    for seeds_mask, room in ((pocket_area, growable), (floor_area, on_floor)):
        grownm = seeds_mask
        for _ in range(px(FEET_GROW_PX)):
            grown = np.array(Image.fromarray(grownm.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0
            nxt = grownm | (grown & room)
            if (nxt == grownm).all():
                break
            grownm = nxt
        found = found | grownm
    # What is left of the contact shadow under a cleared gap: a line at most FEET_BRIDGE_PX tall, open above and below.
    clear = bg_mask | found
    tall = px(FEET_BRIDGE_PX)
    up = np.full((h, w), tall + 1)
    down = np.full((h, w), tall + 1)
    for d in range(tall, 0, -1):
        up[d:][clear[:-d]] = d
        down[:-d][clear[d:]] = d
    # (in the floor zone; elsewhere in the band only near the paper line, as growth: a streak trailing a heel)
    thin_line = fg & ~found & ~keep_out & (up + down - 1 <= tall)
    bridge = thin_line & (floor_zone | (growable if grounded else np.zeros_like(growable)))
    return found | bridge


FADE_STEP = 12.0  # the floor ends at an edge: the fur beside a cleared piece is this much further off the paper line...
FADE_PX = 3  # ...within this many px of where the two meet
FADE_MIN_PX = 40  # a smaller piece is an edge, not fur


def fading_fur_mask(rgb: np.ndarray, bg: np.ndarray, bg_mask: np.ndarray, feet: np.ndarray) -> np.ndarray:
    """The pieces of `feet` (what feet_paper_mask would clear) that are pale fur in shade, not floor.

    On the Lantern Kin's warm seat paintings the floor's shadow takes on the fur's warmth, and the shaded
    underside of a cream tail (Pipkin's) has the same colour: feet_paper_mask cut a ragged bite out of the tail.
    The floor ends at an edge (dark contact shadow, then golden fur well off the paper line); shaded pale fur
    fades into the lit fur beside it. A piece (FADE_MIN_PX or more) whose own edge is no more than FADE_STEP
    nearer the paper line than the fur within FADE_PX of it is fur, and stays."""
    out = np.zeros(bg_mask.shape, dtype=bool)
    unit = figure_unit(bg_mask)
    if unit is None or not feet.any():
        return out
    reach = max(1, int(round(FADE_PX * unit)))
    _k, resid = paper_line(rgb, bg)
    rest = ~bg_mask & ~feet
    lab, n = label_components(feet)
    sizes = np.bincount(lab.ravel(), minlength=n + 1)
    for i in range(1, n + 1):
        if sizes[i] < FADE_MIN_PX * unit * unit:
            continue
        ys, xs = np.nonzero(lab == i)
        box = (slice(max(0, ys.min() - 2 * reach), ys.max() + 2 * reach + 1), slice(max(0, xs.min() - 2 * reach), xs.max() + 2 * reach + 1))
        piece = lab[box] == i
        beside = grow(piece, reach) & rest[box]
        if not beside.any():
            continue
        own = grow(beside, reach) & piece
        if np.median(resid[box][beside]) - np.median(resid[box][own]) < FADE_STEP:
            out[box] |= piece
    return out


# Notch tips and floor slivers (the 12-21 survey of all 23 looks: 2 to 3 px cream specks on the inner edge of the
# Lantern Kin's hands, white pockets between Nubbin's ears and neck, a white wedge between ear and body, a speck
# where Ember's ear meets the horn, a pocket between Bramble's boot cuffs, slivers of floor shadow beside a foot).
NOTCH_PALE_K = 0.76  # paper in the tip of a notch, lit: this bright along the paper line...
NOTCH_PALE_RESID = 62.0  # ...and at most this far off it (light bounced off the fur tints it cream)
NOTCH_SHADE_K = 0.45  # paper further down the notch, in shadow: down to this bright...
NOTCH_SHADE_RESID = 30.0  # ...and nearer the line (grey, not fur)
NOTCH_LINK_K = 0.2  # the deep shadow that closes a notch (it stays, as the crease between the two parts): down to this bright...
NOTCH_LINK_RESID = 22.0  # ...this near the line...
NOTCH_LINK_PX = 12  # ...and within this many px of the outside; a tip behind it still counts as joined to the outside
NOTCH_WIDTH_PX = 3  # a notch is narrow: gone when the outside plus the paper is opened by this radius
NOTCH_EDGE_PX = 4  # the outline's own soft edge: wide paper within this many px of the outside is not pale fur
NOTCH_MIN_PX = 3  # a tip holds at least this many px...
NOTCH_CORE_PX = 2  # ...this many of them lit and not on the outline (those show; the outline's soft edge does not)...
NOTCH_MAX_PX = 400  # ...and at most this many (a cream belly or a fur trim is bigger, and wider)
NOTCH_MOUTH = 0.45  # at most this share of its edge is open to the outside (a tuft on the outline: half or more)
NOTCH_CONTRAST = 0.2  # its lit paper is this much brighter (k) than the fur on its walls...
NOTCH_FAINT = 0.15  # ...or this much, when it lies deep in a notch: the figure fills NOTCH_DEEP of the NOTCH_DEEP_PX round it...
NOTCH_DEEP = 0.78  # (a Lantern Kin hand on the body 0.8 to 0.93; the rim of light along an antenna stalk or a leg 0.57 to 0.83)
NOTCH_DEEP_PX = 4
NOTCH_FAINT_CORE_PX = 9  # ...and it is a lit blob: this many lit px off the outline (the rim of light on a stalk: 6 to 8)...
NOTCH_FAINT_LIT = 0.4  # ...at least this share of it (a grey crease between two parts is mostly shadow)
NOTCH_REAL = 0.1  # a white wedge holds real paper (within GAP_SEED_TOL of the paper colour): at least this share of it
NOTCH_TINT_PX = 40  # a tip of tinted paper only (no real paper in it) holds at most this many lit px (three times as many with its shadow)...
NOTCH_TINT_PALE = 0.08  # ...with at most this share of pale fur or yarn...
NOTCH_TINT_REACH_PX = 6  # ...within this many px of it (off the outline's soft edge)
NOTCH_SHUT_MOUTH = 0.05  # ...and one with hardly any edge open to the outside (this share at most: it is reached through other paper or the shadow)...
NOTCH_SHUT_PX = 40  # ...at most this many px in all, with no more than...
NOTCH_SHUT_PALE = 0.01  # ...this share of pale round it (Sprout's flecked scarf and knit hat, the rib of a mitten: 50 px up, or 0.02 up)
NOTCH_BRIDGE_PX = 2  # the soft edge between a cleared tip and the outside goes with it, this far round the tip
NOTCH_SEALED_PX = 20  # a pocket sealed off between the legs (Bramble's boot cuffs) holds at least this many px...
NOTCH_SEALED_PAPER = 0.4  # ...this share of them real paper (GAP_SEED_TOL)
SLIVER_WIDTH_PX = 2  # a sliver is thin: gone when the figure is opened by this radius
SLIVER_K = (0.3, 0.8)  # floor shadow: darker than lit paper and fur trim, lighter than boots and black fur
SLIVER_MIN_PX = 3
SLIVER_ROOT_PX = 6  # a sliver's root, where it runs on under cleared floor before it meets the sole, is at most this long
SLIVER_RIM_PX = 3  # `rim`: the floor shadow left as a pale line along the underside of a seated leg is at most this tall...
SLIVER_RIM_RESID = 32.0  # ...or, where it ends under the leg's dark contact line, SLIVER_CAPPED_RIM_PX tall and this far off the paper line
SLIVER_CAPPED_RIM_PX = 5


def opened(mask: np.ndarray, px: int) -> np.ndarray:
    """`mask` without its parts thinner than a square of 2 px + 1 (eroded, then grown back)."""
    eroded = np.array(Image.fromarray(mask.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(2 * px + 1))) > 0
    return grow(eroded, px)


def component_sums(lab: np.ndarray, n: int, where: np.ndarray, values: np.ndarray | None = None) -> np.ndarray:
    """Per component of `lab` (1 to n): how many of its pixels lie in `where`, or the sum of `values` there."""
    sel = where & (lab > 0)
    return np.bincount(lab[sel], weights=None if values is None else values[sel], minlength=n + 1).astype(np.float64)


def figure_unit(bg_mask: np.ndarray) -> float | None:
    """The figure's height over FEET_REF_H (px sizes scale with it); None for an empty cell."""
    rows = np.where((~bg_mask).sum(axis=1) >= 2)[0]
    return (int(rows[-1]) - int(rows[0])) / FEET_REF_H if len(rows) else None


def notch_paper_mask(rgb: np.ndarray, bg: np.ndarray, bg_mask: np.ndarray, report: list | None = None) -> np.ndarray:
    """Paper left in the tip of a notch: where two parts of the figure meet (a hand on the body, an ear on the neck
    or on a horn, a cheek on a mitten) the paper between them narrows to a point. Light bounced off the fur tints
    the paper there cream, or the fur's shadow greys it, so the flood fill stops short and the tip stays as a pale
    speck (or, where the shadow closes the notch, as a white wedge). Colour alone cannot tell it from cream fur;
    shape can. Paper pixels (lit: NOTCH_PALE_K, NOTCH_PALE_RESID; in shadow: NOTCH_SHADE_K, NOTCH_SHADE_RESID)
    that are gone when the outside plus the paper is opened (NOTCH_WIDTH_PX) lie in something narrow. A piece of
    them is a tip when it is joined to the outside through paper (or through the deep shadow that closes a notch,
    near the outside: NOTCH_LINK_K, NOTCH_LINK_RESID, NOTCH_LINK_PX), holds lit paper off the outline
    (NOTCH_CORE_PX), is walled in by fur clearly darker than its lit paper (NOTCH_CONTRAST; or a little darker,
    NOTCH_FAINT, when it is a lit blob deep in a notch: NOTCH_FAINT_CORE_PX, NOTCH_FAINT_LIT, NOTCH_DEEP) with
    little of its edge open (NOTCH_MOUTH), touches no wide pale area inside the figure (the thin end of a cream
    belly, a muzzle or a fur trim is fur), and is paper by one of two signs: it holds real paper (NOTCH_REAL of it within GAP_SEED_TOL of
    the paper: a white wedge), or it is small (NOTCH_TINT_PX) with no pale fur or yarn round it (NOTCH_TINT_PALE
    within NOTCH_TINT_REACH_PX: a rim of light on fur, flecked yarn and knit ribs are long, or sit among more of
    the same; smaller still, with none, when hardly any edge of it is open to the outside: NOTCH_SHUT_MOUTH,
    NOTCH_SHUT_PX, NOTCH_SHUT_PALE).
    A pocket not joined to the outside goes only between the legs (LEG_ZONE), when it is mostly real
    paper (NOTCH_SEALED_PX, NOTCH_SEALED_PAPER): higher up, a sealed pale spot is an eye highlight, a tooth or a
    stitch. `report` collects one record per narrow piece (for the QA sheets)."""
    h, w = bg_mask.shape
    none = np.zeros((h, w), dtype=bool)
    unit = figure_unit(bg_mask)
    if unit is None:
        return none

    def px(n: float) -> int:
        return max(1, int(round(n * unit)))

    fg = ~bg_mask
    k, resid = paper_line(rgb, bg)
    pale = fg & (k >= NOTCH_PALE_K) & (k <= 1.12) & (resid <= NOTCH_PALE_RESID)
    shade = fg & ~pale & (k >= NOTCH_SHADE_K) & (resid <= NOTCH_SHADE_RESID)
    paper = pale | shade
    wide = opened(bg_mask | paper, px(NOTCH_WIDTH_PX))
    narrow = paper & ~wide
    lab, n = label_components(narrow)
    if n == 0:
        return none
    outline = grow(bg_mask)
    edge = grow(bg_mask, px(NOTCH_EDGE_PX))
    deep = paper & ~narrow & ~edge

    def touching(where: np.ndarray) -> np.ndarray:
        out = np.zeros(n + 1, dtype=bool)
        out[np.unique(lab[where & (lab > 0)])] = True
        return out

    size = component_sums(lab, n, narrow)
    lit = component_sums(lab, n, pale)
    core = component_sums(lab, n, pale & ~outline)
    lit_k = component_sums(lab, n, pale, k) / np.maximum(lit, 1)
    real = component_sums(lab, n, np.sqrt(((rgb - bg) ** 2).sum(axis=2)) < GAP_SEED_TOL)
    # Joined to the outside through paper, or through the deep shadow that closes a notch
    link = paper | (fg & (k >= NOTCH_LINK_K) & (k < NOTCH_SHADE_K) & (resid <= NOTCH_LINK_RESID) & grow(bg_mask, px(NOTCH_LINK_PX)))
    plab, pn = label_components(link)
    open_paper = np.zeros(pn + 1, dtype=bool)
    open_paper[np.unique(plab[outline & link])] = True
    open_paper[0] = False
    joined = touching(open_paper[plab])
    # Its edge: open to the outside, on fur (and how bright that fur is), or on pale fur
    mouth = np.zeros(n + 1)
    wall = np.zeros(n + 1)
    wall_k = np.zeros(n + 1)
    on_pale_fur = touching(grow(deep))
    lab_p = np.pad(lab, 1)
    out_p = np.pad(bg_mask, 1, constant_values=True)
    fur_p = np.pad(fg & ~paper, 1)
    k_p = np.pad(k, 1)
    for dy, dx in ((0, 1), (2, 1), (1, 0), (1, 2)):
        beside = (lab > 0) & (lab_p[dy : dy + h, dx : dx + w] != lab)
        mouth += component_sums(lab, n, beside & out_p[dy : dy + h, dx : dx + w])
        on_fur = beside & fur_p[dy : dy + h, dx : dx + w]
        wall += component_sums(lab, n, on_fur)
        wall_k += component_sums(lab, n, on_fur, k_p[dy : dy + h, dx : dx + w])
    contrast = lit_k - wall_k / np.maximum(wall, 1)
    u2 = unit * unit
    ys, xs = np.nonzero(lab)
    y0 = np.full(n + 1, h)
    y1 = np.zeros(n + 1, dtype=int)
    x0 = np.full(n + 1, w)
    x1 = np.zeros(n + 1, dtype=int)
    np.minimum.at(y0, lab[ys, xs], ys)
    np.maximum.at(y1, lab[ys, xs], ys)
    np.minimum.at(x0, lab[ys, xs], xs)
    np.maximum.at(x1, lab[ys, xs], xs)

    def round_piece(i: int, reach: int) -> tuple[tuple[slice, slice], np.ndarray, np.ndarray]:
        """A piece's box grown by `reach`, the piece in it, and the ring of `reach` px round the piece."""
        box = (slice(max(0, y0[i] - reach), y1[i] + reach + 1), slice(max(0, x0[i] - reach), x1[i] + reach + 1))
        piece = lab[box] == i
        return box, piece, grow(piece, reach) & ~piece

    shaped = (wall > 0) & joined & ~on_pale_fur & (size >= NOTCH_MIN_PX * u2) & (size <= NOTCH_MAX_PX * u2) & (core >= NOTCH_CORE_PX * u2)
    # A faint tip counts only deep in a notch
    deep = np.zeros(n + 1, dtype=bool)
    for i in np.nonzero(shaped & (contrast >= NOTCH_FAINT) & (contrast < NOTCH_CONTRAST) & (core >= np.maximum(NOTCH_FAINT_CORE_PX * u2, NOTCH_FAINT_LIT * size)))[0]:
        box, _piece, ring = round_piece(i, px(NOTCH_DEEP_PX))
        deep[i] = fg[box][ring].mean() >= NOTCH_DEEP
    walled = (wall > 0) & ((contrast >= NOTCH_CONTRAST) | deep) & ~on_pale_fur & (size <= NOTCH_MAX_PX * u2)
    tip = walled & shaped & (mouth <= NOTCH_MOUTH * (mouth + wall))
    white = real >= NOTCH_REAL * size
    # A tinted tip: small, and no pale fur or yarn round it
    reach = px(NOTCH_TINT_REACH_PX)
    pale_round = np.zeros(n + 1)
    tinted = np.zeros(n + 1, dtype=bool)
    for i in np.nonzero(tip & ~white & (lit <= NOTCH_TINT_PX * u2) & (size <= 3 * NOTCH_TINT_PX * u2))[0]:
        box, _piece, ring = round_piece(i, reach)
        around = ring & fg[box] & ~edge[box]
        pale_round[i] = float(pale[box][around].mean()) if around.any() else 0.0
        shut = mouth[i] <= NOTCH_SHUT_MOUTH * (mouth[i] + wall[i])
        tinted[i] = pale_round[i] <= (NOTCH_SHUT_PALE if shut else NOTCH_TINT_PALE) and not (shut and size[i] > NOTCH_SHUT_PX * u2)
    # A sealed pocket, between the legs only
    rows = np.where(fg.sum(axis=1) >= 2)[0]
    leg_y = rows[0] + LEG_ZONE * (rows[-1] - rows[0])
    mean_y = component_sums(lab, n, narrow, np.repeat(np.arange(h, dtype=np.float64), w).reshape(h, w)) / np.maximum(size, 1)
    sealed = walled & ~joined & (mean_y >= leg_y) & (size >= NOTCH_SEALED_PX * u2) & (real >= NOTCH_SEALED_PAPER * size)
    keep = (tip & (white | tinted)) | sealed
    keep[0] = False
    if report is not None:
        for i in range(1, n + 1):
            if size[i] >= NOTCH_MIN_PX * u2:
                report.append(dict(
                    i=i, keep=bool(keep[i]), size=int(size[i]), core=int(core[i]), real=float(real[i] / size[i]), joined=bool(joined[i]),
                    contrast=float(contrast[i]), mouth=float(mouth[i] / max(1.0, mouth[i] + wall[i])), on_pale_fur=bool(on_pale_fur[i]),
                    pale_round=float(pale_round[i]), wall_k=float(wall_k[i] / max(1.0, wall[i])), y=int((y0[i] + y1[i]) // 2), x=int((x0[i] + x1[i]) // 2), unit=unit,
                ))
        report.append(lab)
    found = keep[lab]
    if not found.any():
        return none
    # The outline's soft edge between a tip and the outside goes with it
    bridge = paper & ~narrow & edge & grow(found, px(NOTCH_BRIDGE_PX))
    return found | bridge


def floor_rim_mask(shadow: np.ndarray, bg_mask: np.ndarray, tall: int, cap: np.ndarray | None = None) -> np.ndarray:
    """The `shadow` pixels in an unbroken run of at most `tall` straight above the cleared floor; with `cap`, only
    the runs that end under a `cap` pixel."""
    out = np.zeros(bg_mask.shape, dtype=bool)
    below = bg_mask
    for _ in range(tall):
        step = np.zeros_like(out)
        step[:-1] = shadow[:-1] & below[1:]
        if not (step & ~out).any():
            break
        out |= step
        below = step
    if cap is None:
        return out
    capped = np.zeros_like(out)
    capped[1:] = out[1:] & cap[:-1]
    for _ in range(tall):
        step = np.zeros_like(out)
        step[1:] = out[1:] & capped[:-1]
        if not (step & ~capped).any():
            break
        capped |= step
    return capped


def floor_sliver_mask(rgb: np.ndarray, bg: np.ndarray, bg_mask: np.ndarray, pads: np.ndarray, rim: bool = False) -> np.ndarray:
    """Thin leftovers of floor shadow in the feet band: the darkest line of a foot's contact shadow sticking out
    beside the sole (darker than FEET_PAPER_K, so feet_paper_mask leaves it), and shards of shadow between two
    cleared patches. Thin (gone when the figure is opened by SLIVER_WIDTH_PX), on the paper line as the floor is
    (FEET_PAPER_RESID, or as far off it as the floor's warm shadow: FEET_GROW_RESID, FEET_GROW_SHARE), and of the
    shadow's brightness (SLIVER_K: lit paper and white fur trim are brighter, boots and black fur darker). A sliver
    goes with its root: the same rows of shadow running on under cleared floor to the foot (SLIVER_ROOT_PX).
    With `rim` (the Lantern Kin's seat paintings), also the line of floor along the underside of a leg, in the
    lower half of the feet band, straight above cleared floor. Either shadow on the paper line itself
    (FEET_PAPER_RESID), at most SLIVER_RIM_PX tall; or shadow a little off it (SLIVER_RIM_RESID) and lit floor
    warmed by the fur (as bright as FEET_PAPER_K, as far off the line as the floor's warm shadow), at most
    SLIVER_CAPPED_RIM_PX tall, when the run ends under the dark contact line of the leg (darker than
    FEET_PAPER_K): under a cream tail it ends under more pale fur, and stays."""
    h, w = bg_mask.shape
    fg = ~bg_mask
    zones = feet_zones(rgb, bg, bg_mask)
    if zones is None:
        return np.zeros((h, w), dtype=bool)
    band_top, _floor_zone, unit, _open_floor = zones

    def px(n: float) -> int:
        return max(1, int(round(n * unit)))

    k, resid = paper_line(rgb, bg)
    size = 2 * px(FEET_GROW_FUR_PX) + 1
    fur_resid = np.array(Image.fromarray(np.clip(resid * fg, 0, 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(size)), dtype=np.float32)
    on_line = resid < np.maximum(FEET_PAPER_RESID, np.minimum(FEET_GROW_RESID, FEET_GROW_SHARE * fur_resid))
    shadow = fg & ~pads & on_line & (k >= SLIVER_K[0]) & (k <= SLIVER_K[1])
    shadow[:band_top] = False
    thin = shadow & ~opened(fg, px(SLIVER_WIDTH_PX))
    if rim:
        rows = np.where(fg.sum(axis=1) >= 2)[0]
        floor_band = np.zeros((h, w), dtype=bool)
        floor_band[int(rows[-1] - FEET_BAND / 2 * (rows[-1] - rows[0])) :] = True
        grey = shadow & floor_band & (resid < FEET_PAPER_RESID)
        warm = fg & ~pads & floor_band & (resid < np.minimum(FEET_GROW_RESID, FEET_GROW_SHARE * fur_resid)) & (k >= FEET_PAPER_K) & (k <= 1.12)
        dusk = fg & ~pads & floor_band & (resid < SLIVER_RIM_RESID) & (k >= SLIVER_K[0]) & (k <= SLIVER_K[1])
        contact = fg & ~dusk & ~warm & (k < FEET_PAPER_K)
        thin |= floor_rim_mask(grey, bg_mask, px(SLIVER_RIM_PX)) | floor_rim_mask(dusk | warm, bg_mask, px(SLIVER_CAPPED_RIM_PX), contact)
    lab, n = label_components(thin)
    if n == 0:
        return thin
    keep = np.bincount(lab.ravel(), minlength=n + 1) >= SLIVER_MIN_PX * unit * unit
    keep[0] = False
    found = keep[lab]
    # A sliver's root. Opening the figure leaves the last of a sliver on the foot it sticks out of: the same rows
    # of shadow, still under cleared floor (within a sliver's thickness of it), up to where the foot stands over them.
    root = floor_rim_mask(shadow[::-1], bg_mask[::-1], 2 * px(SLIVER_WIDTH_PX))[::-1] & ~found
    for _ in range(px(SLIVER_ROOT_PX)):
        step = np.zeros_like(found)
        step[:, 1:] |= found[:, :-1]
        step[:, :-1] |= found[:, 1:]
        step &= root & ~found
        if not step.any():
            break
        found |= step
    return found


def box_mean(values: np.ndarray, weight: np.ndarray, radius: int) -> tuple[np.ndarray, np.ndarray]:
    """Weighted mean of `values` (h x w x 3) over a (2r+1) square, and the weight found there (0 to 1)."""
    k = 2 * radius + 1
    wsum = np.zeros(weight.shape, dtype=np.float64)
    vsum = np.zeros(values.shape, dtype=np.float64)
    pw = np.pad(weight.astype(np.float64), radius)
    pv = np.pad(values.astype(np.float64) * weight[..., None], ((radius, radius), (radius, radius), (0, 0)))
    cw = pw.cumsum(0).cumsum(1)
    cv = pv.cumsum(0).cumsum(1)
    cw = np.pad(cw, ((1, 0), (1, 0)))
    cv = np.pad(cv, ((1, 0), (1, 0), (0, 0)))
    h, w = weight.shape
    wsum = cw[k : k + h, k : k + w] - cw[:h, k : k + w] - cw[k : k + h, :w] + cw[:h, :w]
    vsum = cv[k : k + h, k : k + w] - cv[:h, k : k + w] - cv[k : k + h, :w] + cv[:h, :w]
    return vsum / np.maximum(wsum, 1e-6)[..., None], wsum / (k * k)


def bleed_fur_colour(rgb: np.ndarray, alpha: np.ndarray, pale: np.ndarray) -> np.ndarray:
    """Give the `pale` soft-edge pixels the colour of the solid fur next to them (FRINGE_RADIUS), so a soft edge
    between the legs fades to fur, not to a pale line of paper."""
    solid = (alpha >= 0.99).astype(np.float32)
    size = 2 * FRINGE_RADIUS + 1
    weight = np.array(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(FRINGE_RADIUS)), dtype=np.float32)
    out = rgb.copy()
    has = pale & (weight > 255.0 / (size * size) * 0.5)
    for c in range(3):
        num = np.array(
            Image.fromarray(np.clip(rgb[:, :, c] * solid, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(FRINGE_RADIUS)),
            dtype=np.float32,
        )
        out[:, :, c][has] = np.clip(num[has] / np.maximum(weight[has], 1e-3) * 255.0, 0, 255)
    return out


RIM_FUR_PX = 6  # the fur beside a soft-edge pixel: the mean of the solid fur within this many px
RIM_MIN_DIST = 40.0  # ...at least this far (RGB) from the paper: paler fur (a cream tail, a lit bulb) is too near it to tell the two apart
RIM_SOLID = 0.5  # a soft-edge pixel that is at least this much fur keeps its own colour, unmixed; below, it takes the fur's


def unmix_paper_rim(rgb: np.ndarray, bg: np.ndarray, alpha: np.ndarray, colour: np.ndarray, band: np.ndarray, solid: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The soft edge (`band`) read as a mix of the paper and the fur beside it: alpha and colour without the paper.

    The fringe's alpha comes from the distance to the paper colour alone, so with a tight background band (the
    seats' SEAT_BG_TOL) a pixel that is half golden fur and half paper counts as solid and keeps its mixed colour:
    a thin pale cream rim on a dark ground. Here each `band` pixel is placed on the line from the paper colour to
    the mean colour of the `solid` fur within RIM_FUR_PX of it (RIM_MIN_DIST or more from the paper): its place
    on that line is its share of fur. Alpha is never raised; the colour is the pixel's own with the paper taken
    out (RIM_SOLID or more fur) or the fur's. Returns (alpha, colour)."""
    fur, share = box_mean(rgb, solid.astype(np.float64), RIM_FUR_PX)
    span = fur - bg
    span2 = (span * span).sum(axis=2)
    ok = band & (share > 0) & (span2 >= RIM_MIN_DIST * RIM_MIN_DIST)
    t = np.clip(((rgb - bg) * span).sum(axis=2) / np.maximum(span2, 1.0), 0.0, 1.0)
    out_alpha = np.where(ok, np.minimum(alpha, t), alpha)
    unmixed = np.clip((rgb - (1.0 - t[..., None]) * bg) / np.maximum(t, RIM_SOLID)[..., None], 0, 255)
    out_colour = colour.copy()
    own = ok & (t >= RIM_SOLID)
    out_colour[own] = unmixed[own]
    out_colour[ok & ~own] = fur[ok & ~own]
    return out_alpha, out_colour


def extract_sprite_rgba(
    cell_img: Image.Image,
    *,
    bg_tol: float = 27.0,
    shadow_chroma_max: float = 22.0,
    shadow_luma_min: float = 170.0,
    soft_band: float = 24.0,
    strip_floor_shadow: bool = True,
    airborne: bool = False,
    strip_inner_holes: bool = True,
    floor_start_pct: float | None = None,
    seed_erode: int = 0,
    strip_leg_gaps: bool = True,
    paper_chroma_max: float | None = None,
    lit_soles: bool = False,
    clean_feet: bool = True,
    clean_specks: bool = True,
    glow_pockets: bool = False,
    keep_fading_fur: bool = False,
    floor_rim: bool = False,
    unmix_rim: bool = False,
) -> Image.Image:
    """
    Flood-fill from the cell border to separate background + soft neutral studio
    floor shadow from the subject, while preserving 100% of interior highlights
    (cream belly, eye catchlights, snow caps on pine trees). With `strip_leg_gaps`,
    studio paper the flood fill cannot reach (the gap between striding legs, sealed
    off by the contact shadow between the feet) is cleared too: see enclosed_gap_mask.

    The speck steps (`clean_specks`: notch_paper_mask, floor_sliver_mask; `keep_fading_fur`: fading_fur_mask;
    `unmix_rim`: unmix_paper_rim) never move the figure: when one of them changes the matte, the matte without
    them rides along as `.info["register"]`, and normalize_frame trims, scales and centres on that one.
    """
    rgb = np.array(cell_img.convert("RGB"), dtype=np.float32)
    h, w, _ = rgb.shape
    bg = estimate_bg_field(rgb)

    diff = rgb - bg
    dist = np.sqrt(np.sum(diff * diff, axis=2))
    chroma = np.max(rgb, axis=2) - np.min(rgb, axis=2)
    luma = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

    # Floor zone (bottom 15%, or 20% for jumping/dangling frames) often has soft warm-grey studio shadow
    gy = np.arange(h)[:, None]
    default_floor_pct = 0.80 if airborne else 0.84
    floor_start = int(h * (floor_start_pct if floor_start_pct is not None else default_floor_pct))
    in_floor = (gy >= floor_start) if strip_floor_shadow else np.zeros((h, 1), dtype=bool)
    is_floor_shadow = in_floor & (chroma < (46.0 if airborne else 32.0)) & (luma > (126.0 if airborne else 142.0)) & (dist < (96.0 if airborne else 78.0))

    # The mid-grey contact shadow a striding foot casts on the paper (too far from the paper for the test
    # above): no more colour than the paper, darker than it, but lighter than the shaded fur on a sole.
    cast_shadow = cast_shadow_mask(rgb, bg, in_floor) if strip_leg_gaps else None
    if cast_shadow is not None:
        is_floor_shadow = is_floor_shadow | cast_shadow

    # Cream belly fur can sit within bg_tol of the paper; with paper_chroma_max it is told apart by its colour,
    # so a belly that reaches the outline (Puff's walkA) is not flooded away from outside.
    near_paper = dist < bg_tol
    if paper_chroma_max is not None:
        near_paper &= (chroma - (np.max(bg, axis=2) - np.min(bg, axis=2))) < paper_chroma_max
    is_bg_candidate = (
        near_paper
        | ((chroma < shadow_chroma_max) & (luma > shadow_luma_min) & (dist < bg_tol * 2.2))
        | is_floor_shadow
    )
    # Paw pads as grey as the floor shadow (a raised foot's sole, in shadow) are never backdrop
    clean_feet = clean_feet and strip_leg_gaps
    pads = paw_pad_mask(rgb, bg, floor_start) if clean_feet else np.zeros((h, w), dtype=bool)
    is_bg_candidate &= ~pads

    # seed_erode r: flood the backdrop through candidates eroded by r px, then grow it back r px. A
    # channel narrower than 2r + 1 (a pale rim light where fur meets the backdrop) no longer lets the
    # backdrop leak into a pale face, tummy or hat inside the figure.
    full_candidate = is_bg_candidate
    if seed_erode > 0:
        k = 2 * seed_erode + 1
        is_bg_candidate = np.array(Image.fromarray(is_bg_candidate.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(k))) > 0

    visited = flood_from_border(is_bg_candidate)

    if seed_erode > 0:
        k = 2 * seed_erode + 1
        grown = np.array(Image.fromarray(visited.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(k))) > 0
        visited = grown & full_candidate

    # Remove enclosed paper holes inside the curved antennae (upper 42% only, Lantern Kin only)
    if strip_inner_holes:
        inner_paper = (~visited) & (dist < bg_tol * 0.88) & (chroma < 18.0) & (luma > 210.0)
        inner_paper[int(h * 0.42) :, :] = False
        bg_mask = visited | inner_paper
    else:
        bg_mask = visited

    # Clear the enclosed leg gap (and any other sealed-off patch of studio paper between limbs)
    if strip_leg_gaps:
        bg_mask = bg_mask | (enclosed_gap_mask(rgb, bg, bg_mask, cast_shadow, glow=glow_pockets) & ~pads)

    # Keep only the largest connected foreground component so detached studio floor
    # shadows under jumping/dangling feet (cheer, dangle) are 100% eliminated.
    if strip_floor_shadow:
        comp, n = label_components(~bg_mask)
        if n > 0:
            sizes = np.bincount(comp.ravel(), minlength=n + 1)
            sizes[0] = 0
            bg_mask = comp != int(np.argmax(sizes))

    # Paper and floor shadow left round and between the feet (see feet_paper_mask), then the largest piece again
    def largest_piece(mask: np.ndarray) -> np.ndarray:
        comp, n = label_components(~mask)
        if n <= 1:
            return mask
        sizes = np.bincount(comp.ravel(), minlength=n + 1)
        sizes[0] = 0
        return comp != int(np.argmax(sizes))

    register_mask = None  # the matte without the speck steps, once one of them has changed it
    grounded = False
    if clean_feet:
        grounded = not airborne or touches_floor(rgb, bg, bg_mask)
        feet = feet_paper_mask(rgb, bg, bg_mask, pads, grounded=grounded, lit_soles=lit_soles)
        fading = fading_fur_mask(rgb, bg, bg_mask, feet) if keep_fading_fur else None
        if fading is not None and fading.any():
            register_mask = largest_piece(bg_mask | feet)
            feet = feet & ~fading
        bg_mask = largest_piece(bg_mask | feet)

    # Paper left in the tips of notches, and thin leftovers of floor shadow (see notch_paper_mask, floor_sliver_mask)
    if clean_specks and strip_leg_gaps:
        specks = notch_paper_mask(rgb, bg, bg_mask) & ~pads
        if clean_feet and grounded:
            specks |= floor_sliver_mask(rgb, bg, bg_mask | specks, pads, rim=floor_rim)
        if specks.any():
            if register_mask is None:
                register_mask = bg_mask
            bg_mask = largest_piece(bg_mask | specks)

    def finish(bg_mask: np.ndarray, unmix_rim: bool) -> Image.Image:
        """The soft-edged, colour-cleaned cut-out for one background mask."""
        # Also trim ultra-pale beige paper contact sliver right beneath grounded soles
        if strip_floor_shadow:
            ys_fg = np.where(~bg_mask)[0]
            if len(ys_fg) > 0:
                y_bot = int(ys_fg.max())
                sole_band = np.arange(h)[:, None] >= (y_bot - 12)
                pale_shadow = sole_band & (chroma < 42.0) & (luma > 165.0) & ~pads
                bg_mask = bg_mask | pale_shadow

        # Dilate bg_mask by 3px to build a clean anti-aliased fur transition band
        bg_pil = Image.fromarray(bg_mask.astype(np.uint8) * 255)
        bg_dilated = np.array(bg_pil.filter(ImageFilter.MaxFilter(7))) > 0
        bg_inner1 = np.array(bg_pil.filter(ImageFilter.MaxFilter(3))) > 0
        fringe = (~bg_mask) & bg_dilated

        alpha = (~bg_mask).astype(np.float32)
        fringe_a = np.clip((dist - (bg_tol * 0.75)) / soft_band, 0.0, 1.0)
        alpha[fringe] = np.minimum(alpha[fringe], fringe_a[fringe])
        # Slightly choke the outermost 1px shell to eliminate any studio paper rim on dark blue
        alpha[bg_inner1 & (~bg_mask)] *= 0.65

        alpha_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=0.75))
        alpha_soft = np.array(alpha_img, dtype=np.float32) / 255.0
        core = ~bg_dilated
        alpha_out = np.where(core, 1.0, np.where(bg_mask, 0.0, alpha_soft))
        alpha_out = np.where(alpha_out < 0.08, 0.0, alpha_out)

        # Strong color decontamination in the soft fringe so dark backdrops show warm fur, never paper white
        decon = rgb.copy()
        semi = (alpha_out > 0.05) & (alpha_out < 0.99)
        a_safe = np.maximum(alpha_out[semi], 0.35)[:, None]
        decon[semi] = np.clip((rgb[semi] - (1.0 - alpha_out[semi][:, None]) * bg[semi]) / a_safe, 0, 255)
        # Also gently warm-desaturate paper bleed on outermost semi-opaque edge pixels
        very_edge = (alpha_out > 0.05) & (alpha_out < 0.70)
        decon[very_edge] = np.clip(decon[very_edge] * 0.92, 0, 255)
        # In the legs every soft edge takes the colour of the fur beside it: unmixed from the paper, an edge between
        # two legs still came out pale (a light line between dark legs on the floor).
        if clean_feet:
            rows = np.where((alpha_out > 0.5).sum(axis=1) >= 2)[0]
            if len(rows):
                legs = np.zeros((h, w), dtype=bool)
                legs[int(rows[-1] - LEG_SOFT_EDGE * (rows[-1] - rows[0])) :] = True
                decon = bleed_fur_colour(decon, alpha_out, legs & (alpha_out > 0.0) & (alpha_out < 0.99))
        # The pale rim of paper in the soft edge (see unmix_paper_rim)
        if unmix_rim:
            alpha_out, decon = unmix_paper_rim(rgb, bg, alpha_out, decon, fringe & (alpha_out > 0.0), core & ~bg_mask)
            alpha_out = np.where(alpha_out < 0.08, 0.0, alpha_out)

        rgba = np.dstack([decon.astype(np.uint8), (alpha_out * 255).astype(np.uint8)])
        return Image.fromarray(rgba, mode="RGBA")

    out = finish(bg_mask, unmix_rim)
    if register_mask is not None or unmix_rim:
        out.info["register"] = finish(bg_mask if register_mask is None else register_mask, False)
    return out


SCARF_YARN = 0.9  # sure yarn: the hue test gives it at least this recolour weight
SCARF_NEAR_PX = 8  # a pixel's yarn and fur colours: the means of the sure yarn and the clear fur within this many px...
SCARF_NEAR_MIN = 0.02  # ...when at least this share of that square holds some (else the figure's mean yarn or fur)
SCARF_FUR_WARM = 1.08  # clear fur holds at least this much more red than green (golden fur 1.15 to 1.3; olive shaded yarn under 1)
SCARF_SHADED = 0.5  # shaded yarn the hue test was not sure of: at least this share of yarn, not warm, and joined to the scarf...
SCARF_SHADED_PX = 24  # ...through at most this many px of the same (the underside of a fluttering tail, the ends round the neck)
SCARF_EDGE_PX = 4  # the scarf's soft edge (yarn blended into fur, and its shadow line) lies within this many px of the scarf
SCARF_EDGE_FADE = 2  # ...and its share of yarn fades out over the last of them


def grow(mask: np.ndarray, px: int = 1) -> np.ndarray:
    """`mask` grown by `px` (a square of 2 px + 1)."""
    return np.array(Image.fromarray(mask.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(2 * px + 1))) > 0


def unmix_scarf_edge(rgb: np.ndarray, recoloured: np.ndarray, mask: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Recolour the scarf's soft edge and its shaded yarn, which the hue test in recolor_teal_scarf misses.

    Where teal yarn blends into golden fur (and in the shadow line under the scarf) a pixel is neither teal nor
    fur: an olive grey the hue test gives little or no weight, so it stayed as a teal rim round the new colour.
    Yarn in shadow with fur light on it (the underside of a fluttering tail) is the same olive. Each such pixel
    is read as a mix of the yarn and the fur beside it, lit or in shadow (`a` yarn + `b` fur, both from 0 up,
    least squares), and its share of yarn changes colour with the yarn: `a` times the step from the old yarn
    colour to the new one. Fur holds no yarn (`a` is 0) and stays as it is.
    `rgb` and `recoloured` are 0 to 1; returns `recoloured` with those pixels replaced.
    """
    seen = alpha > 8
    yarn = (mask >= SCARF_YARN) & seen
    # Clear fur: solid, away from the yarn, and warm (golden or cream: more red than green, which shaded yarn is not)
    warm = rgb[:, :, 0] > rgb[:, :, 1] * SCARF_FUR_WARM
    fur = (alpha >= 252) & ~grow(mask > 0.1, SCARF_EDGE_PX + SCARF_EDGE_FADE) & warm
    if not yarn.any() or not fur.any():
        return recoloured

    def near_colour(values: np.ndarray, where: np.ndarray) -> np.ndarray:
        mean, share = box_mean(values, where.astype(np.float64), SCARF_NEAR_PX)
        return np.where((share >= SCARF_NEAR_MIN)[..., None], mean, values[where].mean(axis=0))

    old_yarn = near_colour(rgb, yarn)
    new_yarn = near_colour(recoloured, yarn)
    near_fur = near_colour(rgb, fur)

    # pixel = a * yarn + b * fur, a and b not below 0 (two colours, so the least squares has a closed form)
    yy = (old_yarn * old_yarn).sum(axis=2)
    ff = (near_fur * near_fur).sum(axis=2)
    yf = (old_yarn * near_fur).sum(axis=2)
    py = (rgb * old_yarn).sum(axis=2)
    pf = (rgb * near_fur).sum(axis=2)
    det = np.maximum(yy * ff - yf * yf, 1e-9)
    a = (py * ff - pf * yf) / det
    b = (pf * yy - py * yf) / det
    a = np.where(b < 0, py / np.maximum(yy, 1e-9), a)  # no fur in it: all yarn, lit or in shadow
    # A mix is no brighter than its parts: light beyond that is pale fur (a cream rim of light), not yarn
    a = np.clip(np.minimum(a, 1.0 - np.maximum(b, 0.0)), 0.0, 1.0)

    # The scarf: sure yarn, plus the shaded yarn joined to it
    scarf = yarn.copy()
    shaded = (a >= SCARF_SHADED) & seen & ~warm
    for _ in range(SCARF_SHADED_PX):
        more = grow(scarf) & shaded & ~scarf
        if not more.any():
            break
        scarf |= more
    # ...and its soft edge, fading out
    reach = scarf.astype(np.float32)
    grown = scarf
    for d in range(1, SCARF_EDGE_PX + 1):
        wider = grow(grown)
        reach[wider & ~grown] = min(1.0, (SCARF_EDGE_PX + 1 - d) / SCARF_EDGE_FADE)
        grown = wider

    edge = (reach > 0) & ~yarn & seen
    share = (a * reach)[edge][:, None]
    out = recoloured.copy()
    out[edge] = np.clip(rgb[edge] + share * (new_yarn[edge] - old_yarn[edge]), 0.0, 1.0)
    return out


def recolor_teal_scarf(rgba_img: Image.Image, target_hue_deg: float, sat_mult: float = 1.0, val_mult: float = 1.0) -> Image.Image:
    """
    Knit-preserving HSV recolor targeting ONLY the teal scarf pixels (including
    its soft yarn borders) while keeping golden fur, lanterns, and eyes untouched.
    The soft edge between yarn and fur is recoloured by unmix_scarf_edge.
    """
    arr = np.array(rgba_img, dtype=np.float32)
    rgb = arr[:, :, :3] / 255.0
    alpha = arr[:, :, 3]

    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin

    hue = np.zeros_like(cmax)
    nz = delta > 1e-5
    rm = nz & (cmax == r)
    gm = nz & (cmax == g)
    bm = nz & (cmax == b)
    hue[rm] = (60.0 * ((g[rm] - b[rm]) / delta[rm])) % 360.0
    hue[gm] = 60.0 * ((b[gm] - r[gm]) / delta[gm]) + 120.0
    hue[bm] = 60.0 * ((r[bm] - g[bm]) / delta[bm]) + 240.0

    sat = np.where(cmax > 1e-5, delta / cmax, 0.0)
    val = cmax

    # Generous teal-yarn capture including anti-aliased scarf borders (b >= r * 0.78 and hue in green-cyan-blue band)
    h_dist = np.abs(((hue - 182.0 + 180.0) % 360.0) - 180.0)
    h_weight = np.clip((68.0 - h_dist) / 22.0, 0.0, 1.0)
    s_weight = np.clip((sat - 0.035) / 0.07, 0.0, 1.0)
    cool_weight = np.clip((g * 0.45 + b * 0.55 - r * 0.84) / 0.07, 0.0, 1.0)
    # Dilate the core scarf mask by 2px so thin transition pixels between yarn and fur recolor cleanly too
    raw_mask = h_weight * s_weight * cool_weight * (alpha > 8)
    core_pil = Image.fromarray((np.clip(raw_mask, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))
    dilated = np.array(core_pil, dtype=np.float32) / 255.0
    # Only allow the 1px dilation onto cool-ish pixels (never onto warm golden fur where r >> b)
    mask = np.maximum(raw_mask, dilated * np.clip((b - r * 0.72) / 0.14, 0.0, 1.0)) * (alpha > 8)

    new_h = (target_hue_deg + (hue - 184.0) * 0.25) % 360.0
    new_s = np.clip(sat * sat_mult, 0.0, 0.94)
    new_v = np.clip(val * val_mult, 0.0, 0.98)

    # HSV -> RGB vectorized
    c = new_v * new_s
    x = c * (1.0 - np.abs(((new_h / 60.0) % 2.0) - 1.0))
    m = new_v - c
    nr = np.zeros_like(c); ng = np.zeros_like(c); nb = np.zeros_like(c)
    s0 = (new_h >= 0) & (new_h < 60)
    s1 = (new_h >= 60) & (new_h < 120)
    s2 = (new_h >= 120) & (new_h < 180)
    s3 = (new_h >= 180) & (new_h < 240)
    s4 = (new_h >= 240) & (new_h < 300)
    s5 = (new_h >= 300) & (new_h < 360)
    nr[s0], ng[s0], nb[s0] = c[s0], x[s0], 0
    nr[s1], ng[s1], nb[s1] = x[s1], c[s1], 0
    nr[s2], ng[s2], nb[s2] = 0, c[s2], x[s2]
    nr[s3], ng[s3], nb[s3] = 0, x[s3], c[s3]
    nr[s4], ng[s4], nb[s4] = x[s4], 0, c[s4]
    nr[s5], ng[s5], nb[s5] = c[s5], 0, x[s5]
    nr += m; ng += m; nb += m

    out_rgb = np.stack([
        r * (1 - mask) + nr * mask,
        g * (1 - mask) + ng * mask,
        b * (1 - mask) + nb * mask,
    ], axis=2)
    out_rgb = unmix_scarf_edge(rgb, out_rgb, mask, alpha)
    out = np.dstack([np.clip(out_rgb * 255.0, 0, 255).astype(np.uint8), alpha.astype(np.uint8)])
    return Image.fromarray(out, mode="RGBA")


def register_matte(rgba: Image.Image) -> Image.Image:
    """The matte a frame is registered on: its `.info["register"]` (the matte without the speck steps), when it
    has one that holds all of it; else the matte itself."""
    register = rgba.info.get("register")
    if register is None:
        return rgba
    ys, xs = np.where(np.array(rgba)[:, :, 3] > 28)
    hy, hx = np.where(np.array(register)[:, :, 3] > 28)
    if len(ys) and len(hy) and (ys.min() < hy.min() or ys.max() > hy.max() or xs.min() < hx.min() or xs.max() > hx.max()):
        print("    (the cleaned matte reaches outside the one it is registered on: registered on itself)")
        return rgba
    return register


def normalize_frame(
    rgba: Image.Image,
    target_h: int = 294,
    foot_y: int = 308,
    lift_px: int = 0,
    *,
    scale_mult: float = 1.0,
    shift_x: int = 0,
) -> Image.Image:
    """Trim to non-transparent bbox, scale to consistent height, anchor feet cleanly.

    `scale_mult` and `shift_x` (from register_stride) scale around the foot origin and nudge sideways, so a
    stride frame's head and body land where the other stride frame's do.
    A matte that carries `.info["register"]` (extract_sprite_rgba: the same matte without the speck steps) is
    trimmed, scaled and centred as that one would be, so clearing a speck under a foot or on the outline never
    moves or rescales the figure.
    """
    register = register_matte(rgba)
    arr = np.array(register)
    ys, xs = np.where(arr[:, :, 3] > 28)
    if len(ys) == 0:
        return Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    cropped = rgba.crop((x0, y0, x1, y1))

    # Scale so height matches target_h (clamped so width stays within CELL_W - 12)
    scale = min(target_h / cropped.height, (CELL_W - 12) / cropped.width) * scale_mult
    nw = max(1, int(round(cropped.width * scale)))
    nh = max(1, int(round(cropped.height * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    # Center horizontally by weighted x-centroid of bottom 65% (body core, ignores fluttering scarf tail)
    rarr = np.array(resized if register is rgba else register.crop((x0, y0, x1, y1)).resize((nw, nh), Image.Resampling.LANCZOS))
    body_slice = rarr[int(nh * 0.35) :, :, 3] > 100
    by, bx = np.where(body_slice)
    cx = float(bx.mean()) if len(bx) > 0 else nw / 2.0

    canvas = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    px = int(round(CELL_W / 2.0 - cx)) + shift_x
    px = max(4, min(CELL_W - nw - 4, px))
    py = int(round(foot_y - nh - lift_px))
    py = max(4, min(CELL_H - nh - 2, py))
    canvas.alpha_composite(resized, (px, py))
    return canvas


# Stride registration: walkA and walkB alternate at every foot plant, so their upper bodies must line up.
STRIDE_UPPER = 0.55  # the share of the figure (from the top) that has to hold still: head, scarf and chest
STRIDE_SCALES = tuple(round(0.95 + 0.01 * i, 2) for i in range(11))
STRIDE_SHIFT_PX = 14


def _upper_mask(frame: Image.Image, top: int, foot_y: int = 308) -> np.ndarray:
    a = np.array(frame)[:, :, 3] > 128
    a[top + int(STRIDE_UPPER * (foot_y - top)) :] = False
    return a


def register_stride(ref: Image.Image, frame: Image.Image, foot_y: int = 308) -> tuple[float, int]:
    """Scale (around the foot origin) and sideways shift that best lay `frame`'s upper body over `ref`'s.

    normalize_frame centres every frame on its own legs and scales it to the same height, but the two
    painted strides differ in leg spread, so the head jumps 3-6 px sideways (and Puff's by 3% in size)
    at every step: the walk wobbles. Best overlap (IoU) of the upper STRIDE_UPPER of the figure wins.
    """
    ra = np.array(ref)[:, :, 3] > 128
    rows = np.where(ra.any(axis=1))[0]
    if len(rows) == 0:
        return 1.0, 0
    top = int(rows[0])
    want = _upper_mask(ref, top, foot_y)
    best = (-1.0, 1.0, 0)
    for s in STRIDE_SCALES:
        w, h = frame.size
        scaled = frame.resize((max(1, round(w * s)), max(1, round(h * s))), Image.Resampling.BILINEAR)
        moved = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        moved.paste(scaled, (round(w / 2 - w / 2 * s), round(foot_y - foot_y * s)))
        got0 = _upper_mask(moved, top, foot_y)
        for dx in range(-STRIDE_SHIFT_PX, STRIDE_SHIFT_PX + 1):
            got = np.roll(got0, dx, axis=1)
            iou = float((want & got).sum()) / max(1.0, float((want | got).sum()))
            # Prefer the untouched frame on ties so a frame that already lines up is left alone
            score = iou - 1e-4 * (abs(dx) + 100 * abs(s - 1.0))
            if score > best[0]:
                best = (score, s, dx)
    return best[1], best[2]


def strip_dangle_string(cell: Image.Image) -> Image.Image:
    """
    Erase any thin vertical hanging string/strap touching the top edge of the
    dangle cell (Row 2 Col 1) without touching ears, pom-poms, or beanie.
    """
    rgb = np.array(cell.convert("RGB"), dtype=np.float32)
    h, w, _ = rgb.shape
    bg = estimate_bg_field(rgb)
    dist = np.sqrt(np.sum((rgb - bg) ** 2, axis=2))
    fg = dist > 22.0
    # Scan downward from y=0 while the non-background row span in the top central band is a narrow string (< 16% width)
    out = np.array(cell.convert("RGB"))
    center_lo, center_hi = int(w * 0.30), int(w * 0.70)
    cut_y = 0
    for y in range(min(int(h * 0.28), h)):
        row_fg = np.where(fg[y, center_lo:center_hi])[0]
        if len(row_fg) == 0:
            if cut_y > 0:
                break
            continue
        span = int(row_fg.max() - row_fg.min() + 1)
        if span <= max(26, int(w * 0.11)):
            out[y, center_lo + int(row_fg.min()) - 2 : center_lo + int(row_fg.max()) + 3] = 255
            cut_y = y + 1
        else:
            break
    return Image.fromarray(out, mode="RGB")


def build_character_atlas(
    sheet_path: Path,
    out_path: Path,
    scarf_recolor: tuple[float, float, float] | None = None,
    *,
    strip_inner_holes: bool = True,
    target_h: int = 286,
    clean_dangle_string: bool = False,
    bg_tol: float = 27.0,
    shadow_chroma_max: float = 22.0,
    shadow_luma_min: float = 170.0,
    floor_start_pct: float | None = None,
    paper_chroma_max: float | None = None,
    lit_soles: bool = False,
    blink_from_idle: bool = True,
) -> list[Image.Image]:
    """One skin's 4x2 atlas from its model sheet.

    `blink_from_idle`: the blink cell is the idle cell with only the eyes shut (blink_eyes.py), not the sheet's
    own blink painting, which is a separate figure (head a few px off, another mouth, other arms; on the Lantern
    Kin sheets, which paint it closest, still another outline and a mouth line a pixel lower) and made the walker
    turn into a different drawing at every blink. Off ships the sheet's painting as it is."""
    sheet = Image.open(sheet_path).convert("RGB")
    sw, sh = sheet.size
    cw, ch = sw // 4, sh // 2

    # Slight vertical lifts for cheer & dangle so hops feel buoyant while grounded frames lock to foot_y
    lifts = {"cheer": 10, "dangle": 12}
    frames: list[Image.Image] = []
    mattes: list[Image.Image] = []
    for idx, name in enumerate(FRAME_NAMES):
        col = idx % 4
        row = idx // 4
        cell = sheet.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
        if clean_dangle_string and name == "dangle":
            cell = strip_dangle_string(cell)
        rgba = extract_sprite_rgba(
            cell,
            bg_tol=bg_tol,
            shadow_chroma_max=shadow_chroma_max,
            shadow_luma_min=shadow_luma_min,
            airborne=(name in lifts),
            strip_inner_holes=strip_inner_holes,
            floor_start_pct=floor_start_pct,
            paper_chroma_max=paper_chroma_max,
            lit_soles=lit_soles,
        )
        if scarf_recolor is not None:
            register = rgba.info.get("register")
            rgba = recolor_teal_scarf(rgba, *scarf_recolor)
            if register is not None:
                rgba.info["register"] = register
        frame = normalize_frame(rgba, target_h=target_h, foot_y=308, lift_px=lifts.get(name, 0))
        frames.append(frame)
        mattes.append(rgba)

    # Lay walkB's head and body over walkA's so the swap at each foot plant does not wobble
    # (measured on the register mattes, so a speck cleared in either frame cannot tip the choice)
    a, b = FRAME_NAMES.index("walkA"), FRAME_NAMES.index("walkB")

    def registered(i: int) -> Image.Image:
        register = mattes[i].info.get("register")
        return frames[i] if register is None else normalize_frame(register, target_h=target_h, foot_y=308)

    scale_mult, shift_x = register_stride(registered(a), registered(b))
    if (scale_mult, shift_x) != (1.0, 0):
        frames[b] = normalize_frame(mattes[b], target_h=target_h, foot_y=308, scale_mult=scale_mult, shift_x=shift_x)
    print(f"  {out_path.stem}: walkB registered to walkA (scale {scale_mult:.2f}, shift {shift_x:+d} px)")

    if blink_from_idle:
        import blink_eyes

        idle, blink = FRAME_NAMES.index("idle"), FRAME_NAMES.index("blink")
        try:
            frames[blink], shut = blink_eyes.blink_from_idle(frames[idle], frames[blink])
        except blink_eyes.NotPlaced as why:
            raise SystemExit(f"{out_path.stem}: the blink cell cannot be built from the idle cell: {why}")
        eyes = "; ".join("box %d,%d-%d,%d, lid line moved %+d,%+d" % (*e["box"], *e["moved"]) for e in shut["eyes"])
        print(f"  {out_path.stem}: blink is idle with the eyes shut ({eyes})")

    atlas = Image.new("RGBA", (CELL_W * 4, CELL_H * 2), (0, 0, 0, 0))
    for idx, fr in enumerate(frames):
        atlas.alpha_composite(fr, ((idx % 4) * CELL_W, (idx // 4) * CELL_H))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(out_path, format="WEBP", quality=92, method=6)
    print(f"Wrote {out_path.name}: {atlas.size}, {out_path.stat().st_size / 1024:.1f} KB")
    return frames


# The Lantern's smooth walk strip (plush/<id>-walk.webp, WALK_STRIPS): four stride frames painted in one row on a tall
# sheet, the feet about 80% down, so the floor zone starts higher than in the 4x2 sheets.
WALK_STRIP_SHEETS = {"lantern": ("lantern_smooth_walk_strip_1797559831266.jpg", 286)}
WALK_STRIP_FLOOR = 0.72


def build_walk_strip(sheet_path: Path, out_path: Path, frames: int, target_h: int) -> list[Image.Image]:
    """Matte a row of walk frames (the 4x2 atlases' matte) into one strip of 256x320 cells, feet on footY 308."""
    sheet = Image.open(sheet_path).convert("RGB")
    cw = sheet.width // frames
    cells = []
    for i in range(frames):
        cell = sheet.crop((i * cw, 0, (i + 1) * cw, sheet.height))
        cells.append(normalize_frame(extract_sprite_rgba(cell, floor_start_pct=WALK_STRIP_FLOOR), target_h=target_h, foot_y=308))
    strip = Image.new("RGBA", (CELL_W * frames, CELL_H), (0, 0, 0, 0))
    for i, c in enumerate(cells):
        strip.alpha_composite(c, (i * CELL_W, 0))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    strip.save(out_path, format="WEBP", quality=92, method=6)
    print(f"Wrote {out_path.name}: {strip.size}, {out_path.stat().st_size / 1024:.1f} KB")
    return cells


def build_walk_strips() -> None:
    for skin, (sheet, target_h) in WALK_STRIP_SHEETS.items():
        build_walk_strip(ARTIFACTS / sheet, OUT_PLUSH / f"{skin}-walk.webp", WALK_STRIPS[skin], target_h)


def build_village_trees(sheet_path: Path) -> list[Image.Image]:
    sheet = Image.open(sheet_path).convert("RGB")
    sw, sh = sheet.size
    halves = [
        ("spruce", sheet.crop((0, 0, sw // 2, sh)), 320),
        ("fir", sheet.crop((sw // 2, 0, sw, sh)), 250),
    ]
    OUT_TREES.mkdir(parents=True, exist_ok=True)
    results = []
    for name, crop, target_h in halves:
        # Tighter bg_tol for snow trees so snow caps stay crisp & bright white
        rgba = extract_sprite_rgba(crop, bg_tol=15.0, shadow_chroma_max=10.0, shadow_luma_min=226.0, soft_band=14.0, strip_floor_shadow=False, strip_inner_holes=False, strip_leg_gaps=False)
        arr = np.array(rgba)
        ys, xs = np.where(arr[:, :, 3] > 28)
        trimmed = rgba.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
        scale = target_h / trimmed.height
        nw, nh = max(1, int(round(trimmed.width * scale))), max(1, int(round(trimmed.height * scale)))
        resized = trimmed.resize((nw, nh), Image.Resampling.LANCZOS)
        out = OUT_TREES / f"tree-{name}.webp"
        resized.save(out, format="WEBP", quality=92, method=6)
        print(f"Wrote {out.name}: {resized.size}, {out.stat().st_size / 1024:.1f} KB")
        results.append(resized)
    return results


# Dress-Up House cast and build height (PANT-2659 plan, section 3). Pip is the smallest friend, about 10% shorter.
DRESS_UP_CAST = {"puff": 264, "sprout": 268, "plum": 266, "pip": 236}


def in_repo_sheet(cid: str, variant: str | None = None) -> Path | None:
    """The approved model sheet in art/characters/<id>/model-sheet/ (painted by gen_sheets.py), if there is one."""
    name = f"{cid}-{variant}" if variant else cid
    path = REPO / "art/characters" / cid / "model-sheet" / f"{name}_plush_sheet.png"
    return path if path.exists() else None


# Plush skins in PLUSH_SKINS order (src/core/lantern/plushSprites.ts); each gets 8 hat anchors.
PLUSH_SKIN_IDS = ["lantern", "wick", "glim", "pipkin", "nubbin", "bramble", "panda", "ember", "puff", "sprout", "plum", "pip"]
OUT_ANCHORS = REPO / "src/core/lantern/plushAnchors.ts"


HAT_PNG = REPO / "public/assets/lantern/outfits/winter/hat.webp"
OUT_OVER_HAT = OUT_PLUSH / "over-hat.webp"
# Skins with a smooth walk strip (plush/<id>-walk.webp, 4 cells in a row), as in plushSprites.ts.
WALK_STRIPS = {"lantern": 4}
# Skins whose ears hang down the sides: no over-hat pieces, the ears stay under the hat (12-20 review: Nubbin's
# ear roots drawn over the cuff read as an orange band across the hat).
NO_OVER_HAT = {"nubbin"}


# The anchor tables in plushAnchors.ts, and the key each one's cells have in the over-hat atlas
HAT_TABLES = {"PLUSH_HAT_ANCHORS": "frames", "PLUSH_SEAT_HAT_ANCHORS": "seat", "PLUSH_WALK_HAT_ANCHORS": "walk"}
HAT_CELL_KEYS = {"frames": "", "seat": "seat", "walk": "walk"}


def read_hat_anchors() -> dict[tuple[str, str, int], dict]:
    """The fits in plushAnchors.ts as last written, by (table kind, skin, cell), in cell px (hat_fit.kept_fit)."""
    import hat_fit as hf

    kept: dict[tuple[str, str, int], dict] = {}
    if not OUT_ANCHORS.exists():
        return kept
    kind = skin = None
    i = 0
    for line in OUT_ANCHORS.read_text().split("\n"):
        if m := re.match(r"export const (\w+):", line):
            kind, skin = HAT_TABLES.get(m.group(1)), None
        elif m := re.match(r"  ([\w-]+): \[$", line):
            skin, i = m.group(1), 0
        elif kind and skin and line.startswith("    "):
            if m := re.match(r"    \{ x: ([-\d.]+), y: ([-\d.]+), rot: 0, width: ([-\d.]+), skullTop: (-?\d+), eyeTop: (-?\d+),", line):
                kept[(kind, skin, i)] = hf.kept_fit(*(float(v) for v in m.groups()))
            i += 1
    return kept


def write_hat_anchors(refit: bool = False) -> None:
    """Fit the Dress-up hat to every plush cell (tools/lantern/plush/hat_fit.py) and write the generated
    anchor table for PuppetView plus the over-hat atlas (antennae, ears and horns drawn over the hat)."""
    import hat_fit as hf

    art = hf.hat_art(HAT_PNG)
    pieces: list[tuple[str, Image.Image]] = []

    def cells_of(path: Path, n: int, cols: int) -> list[Image.Image]:
        sheet = Image.open(path).convert("RGBA")
        return [sheet.crop(((i % cols) * CELL_W, (i // cols) * CELL_H, (i % cols + 1) * CELL_W, (i // cols + 1) * CELL_H)) for i in range(n)]

    # A cell keeps the fit it has in the table as last written while the new measure is within hat_fit.KEEP_PX of
    # it (hat_fit.keep_fit): writing an atlas again must not move a hat by a pixel. `--refit` fits all from scratch.
    kept = {} if refit else read_hat_anchors()

    def fitted(kind: str, skin: str, i: int, cell: Image.Image, profile) -> tuple[dict, str]:
        key = f"{skin}:{HAT_CELL_KEYS[kind]}{i}"
        fit, piece = hf.fit_cell(cell, HAT_PNG, art, profile, over=skin not in NO_OVER_HAT, kept=kept.get((kind, skin, i)))
        if piece is not None:
            pieces.append((key, piece))
        return fit, key if piece is not None else ""

    # The blink cell is the idle cell with only the eyes shut (blink_eyes.py), and it shows for a few frames in
    # place of idle: it takes idle's row whole, the hat's place and the over-hat piece alike, so nothing but the
    # eyes can move at a blink.
    idle, blink = FRAME_NAMES.index("idle"), FRAME_NAMES.index("blink")

    table: dict[str, dict[str, list]] = {}
    for skin in PLUSH_SKIN_IDS:
        frames = cells_of(OUT_PLUSH / f"{skin}.webp", 8, 4)
        profile = hf.skin_profile(frames[0], art)
        row: list = [fitted("frames", skin, f, c, profile) if f != blink else None for f, c in enumerate(frames)]
        row[blink] = row[idle]
        entry: dict[str, list] = {"frames": row}
        # Only the base look wears the Dress-up hat on the sled (the winter look has its own knitted on).
        looks = SEAT_LOOKS.get(skin, [])
        seat = cells_of(OUT_PLUSH / f"{skin}-seat.webp", len(looks), len(looks)) if looks else []
        entry["seat"] = [fitted("seat", skin, i, c, profile) if look is None else None for i, (look, c) in enumerate(zip(looks, seat))]
        if skin in WALK_STRIPS:
            strip = cells_of(OUT_PLUSH / f"{skin}-walk.webp", WALK_STRIPS[skin], WALK_STRIPS[skin])
            entry["walk"] = [fitted("walk", skin, i, c, profile) for i, c in enumerate(strip)]
        table[skin] = entry

    atlas, refs = hf.pack(pieces)
    atlas.save(OUT_OVER_HAT, format="WEBP", quality=88, alpha_quality=90, method=6)
    print(f"Wrote {OUT_OVER_HAT.name}: {atlas.size}, {OUT_OVER_HAT.stat().st_size / 1024:.1f} KB, {len(pieces)} pieces")

    def literal(item) -> str:
        if item is None:
            return "null"
        fit, key = item
        return hf.anchor_ts(fit, refs[key] if key else "null")

    def block(name: str, doc: str, kind: str, typ: str) -> list[str]:
        out = [doc, f"export const {name}: Readonly<Record<string, readonly {typ}[]>> = {{"]
        for skin, entry in table.items():
            if kind in entry and entry[kind]:
                out.append(f"  {skin}: [")
                out += [f"    {literal(item)}," for item in entry[kind]]
                out.append("  ],")
        return out + ["};", ""]

    lines = [
        "// Generated by tools/lantern/plush/build_plush_atlases.py (write_hat_anchors, tools/lantern/plush/hat_fit.py). Do not edit by hand.",
        "// Per skin, per cell: where the Dress-up hat sits on the head, in atlas cell px relative to the foot origin (x right, y down).",
        "",
        "/** A piece of plush/over-hat.webp: the antennae, ears or horns the hat would hide, drawn over the hat. */",
        "export interface PlushOverHat {",
        "  /** Where the piece is in the over-hat atlas (px). */",
        "  readonly ax: number;",
        "  readonly ay: number;",
        "  readonly w: number;",
        "  readonly h: number;",
        "  /** The piece's top-left corner in the cell, relative to the foot origin. */",
        "  readonly x: number;",
        "  readonly y: number;",
        "}",
        "",
        "export interface PlushHatAnchor {",
        "  /** The brim centre: the hat's cuff line goes here. */",
        "  readonly x: number;",
        "  readonly y: number;",
        "  readonly rot: number;",
        "  /** The head's width at the brim line (antennae, ears and horns left out). */",
        "  readonly width: number;",
        "  /** The top of the skull (head mass, without antennae, ears, horns or tufts). */",
        "  readonly skullTop: number;",
        "  /** The top of the eyes (or, with no eyes in view, where they would be). The hat stays above it. */",
        "  readonly eyeTop: number;",
        "  /** What pokes out over the hat in this cell, if anything. */",
        "  readonly over: PlushOverHat | null;",
        "}",
        "",
        "/** The hat picture (outfits/winter/hat.webp) in its own px, and how it is fitted. */",
        "export const PLUSH_HAT_ART = {",
        f"  width: {art['width']},",
        f"  height: {art['height']},",
        "  /** Centre and width of the cuff at its front lip (the brim line). Below the lip the picture shows the hat's inside, so on a head it is cut at cuffY (bottomY). */",
        f"  cuffX: {art['cuffX']},",
        f"  cuffY: {art['cuffY']},",
        f"  cuffWidth: {art['cuffWidth']},",
        f"  bottomY: {art['bottomY']},",
        "  /** Cuff width over head width. */",
        f"  fit: {hf.HAT_FIT},",
        "  /** Height scale over width scale (a soft knit hat sits snug). */",
        f"  squash: {hf.HAT_SQUASH},",
        "} as const;",
        "",
        "/** The over-hat atlas (under public/assets/lantern/). */",
        "export const PLUSH_OVER_HAT_FILE = 'plush/over-hat.webp';",
        "",
    ]
    lines += block("PLUSH_HAT_ANCHORS", "/** Per skin, per atlas frame (8). */", "frames", "PlushHatAnchor")
    lines += block(
        "PLUSH_SEAT_HAT_ANCHORS",
        "/** Per skin with a sled seat atlas, per seat cell; null for a look that never wears the Dress-up hat. */",
        "seat",
        "(PlushHatAnchor | null)",
    )
    lines += block("PLUSH_WALK_HAT_ANCHORS", "/** Per skin with a smooth walk strip, per strip frame. */", "walk", "PlushHatAnchor")
    OUT_ANCHORS.write_text("\n".join(lines))
    print(f"Wrote hat anchors: {OUT_ANCHORS}")


def main() -> None:
    look_sheet = ARTIFACTS / "lantern_plush_lookaround_v2_1797300240631.jpg"
    bead_sheet = ARTIFACTS / "lantern_plush_bead_sheet_1797300199085.jpg"
    nubbin_sheet = ARTIFACTS / "nubbin_plush_sheet_1797353696848.jpg"
    bramble_sheet = ARTIFACTS / "bramble_plush_sheet_1797353712877.jpg"
    trees_sheet = ARTIFACTS / "village_snowy_pines_sheet_1797307185848.jpg"

    # Wearable gear variant sheets
    nubbin_mittens_sheet = ARTIFACTS / "nubbin_mittens_plush_sheet_1797361805807.jpg"
    nubbin_winter_sheet = ARTIFACTS / "nubbin_full_winter_plush_sheet_1797361893511.jpg"
    bramble_boots_sheet = ARTIFACTS / "bramble_boots_plush_sheet_1797361900986.jpg"

    # New hero/friend plushies + Dress-Up House cast
    panda_sheet = ARTIFACTS / "rocket_panda_plush_sheet_1797361814090.jpg"
    ember_sheet = ARTIFACTS / "ember_dragon_plush_sheet_1797361823348.jpg"
    puff_sheet = ARTIFACTS / "puff_plush_sheet_1797361847322.jpg"
    sprout_sheet = ARTIFACTS / "sprout_plush_sheet_1797361856201.jpg"
    plum_sheet = ARTIFACTS / "plum_plush_sheet_1797361864241.jpg"
    pip_sheet = ARTIFACTS / "pip_plush_sheet_1797361869810.jpg"

    # 4 cohesive Lantern Kin atlases
    build_character_atlas(look_sheet, OUT_PLUSH / "lantern.webp", scarf_recolor=None)
    build_character_atlas(bead_sheet, OUT_PLUSH / "wick.webp", scarf_recolor=(352.0, 1.35, 0.92))
    build_character_atlas(bead_sheet, OUT_PLUSH / "glim.webp", scarf_recolor=(138.0, 1.10, 0.80))
    build_character_atlas(look_sheet, OUT_PLUSH / "pipkin.webp", scarf_recolor=(292.0, 1.05, 0.84))
    build_walk_strips()

    # Core friends + wearable model variants (real worn gear, never floating stickers!)
    build_character_atlas(nubbin_sheet, OUT_PLUSH / "nubbin.webp", strip_inner_holes=False, target_h=258)
    f_nubbin_m = build_character_atlas(nubbin_mittens_sheet, OUT_PLUSH / "nubbin-mittens.webp", strip_inner_holes=False, target_h=258, clean_dangle_string=True)
    f_nubbin_w = build_character_atlas(nubbin_winter_sheet, OUT_PLUSH / "nubbin-winter.webp", strip_inner_holes=False, target_h=268, clean_dangle_string=True)
    build_character_atlas(bramble_sheet, OUT_PLUSH / "bramble.webp", strip_inner_holes=False, target_h=268)
    f_bramble_b = build_character_atlas(bramble_boots_sheet, OUT_PLUSH / "bramble-boots.webp", strip_inner_holes=False, target_h=268, clean_dangle_string=True)

    # Rocket Panda, Ember the Dragon, and Dress-Up House cast
    f_panda = build_character_atlas(panda_sheet, OUT_PLUSH / "panda.webp", strip_inner_holes=False, target_h=264, clean_dangle_string=True)
    f_ember = build_character_atlas(ember_sheet, OUT_PLUSH / "ember.webp", strip_inner_holes=False, target_h=266, clean_dangle_string=True)
    legacy = {"puff": puff_sheet, "sprout": sprout_sheet, "plum": plum_sheet, "pip": pip_sheet}
    built = {}
    for cid, target_h in DRESS_UP_CAST.items():
        repo_base = in_repo_sheet(cid)
        matting = DRESS_UP_MATTING if repo_base else {}
        built[cid] = build_character_atlas(
            repo_base or legacy[cid],
            OUT_PLUSH / f"{cid}.webp",
            strip_inner_holes=False,
            target_h=target_h,
            clean_dangle_string=True,
            **matting,
        )
        # Worn-gear models (PANT-2659 plan, section 4); built once their sheets are painted by gen_sheets.py
        for variant in ("mittens", "winter"):
            sheet = in_repo_sheet(cid, variant)
            if sheet:
                build_character_atlas(
                    sheet,
                    OUT_PLUSH / f"{cid}-{variant}.webp",
                    strip_inner_holes=False,
                    target_h=target_h,
                    clean_dangle_string=True,
                    **DRESS_UP_MATTING,
                )
    f_puff, f_sprout, f_plum, f_pip = (built[c] for c in DRESS_UP_CAST)

    trees = build_village_trees(trees_sheet)

    # Render QA verification sheet on BOTH dark twilight blue and bright snow
    qa = Image.new("RGB", (1520, 920), (30, 42, 94))
    draw = ImageDraw.Draw(qa)
    draw.rectangle([0, 460, 1520, 920], fill=(236, 242, 250))

    row1 = [
        (f_nubbin_m[0], "nubbin-mittens"),
        (f_nubbin_w[0], "nubbin-winter"),
        (f_bramble_b[0], "bramble-boots"),
        (f_panda[0], "rocket-panda"),
        (f_panda[5], "panda (back)"),
        (f_ember[0], "ember-dragon"),
    ]
    for i, (fr, label) in enumerate(row1):
        im = fr.resize((220, 275), Image.Resampling.LANCZOS)
        qa.paste(im, (24 + i * 246, 30), im)
        draw.text((40 + i * 246, 318), label, fill=(255, 248, 236))

    row2 = [
        (f_puff[0], "puff (idle)"),
        (f_sprout[0], "sprout (idle)"),
        (f_plum[0], "plum (idle)"),
        (f_pip[0], "pip (idle)"),
        (f_nubbin_m[4], "mittens (dangle)"),
        (f_ember[3], "ember (cheer)"),
    ]
    for i, (fr, label) in enumerate(row2):
        im = fr.resize((220, 275), Image.Resampling.LANCZOS)
        qa.paste(im, (24 + i * 246, 490), im)
        draw.text((40 + i * 246, 778), label, fill=(30, 42, 94))

    if QA_DIR:
        qa_path = Path(QA_DIR) / "all_new_plush_qa.png"
        qa_path.parent.mkdir(parents=True, exist_ok=True)
        qa.save(qa_path)
        print(f"Wrote QA sheet: {qa_path}")
    print(f"Trees: {len(trees)}")


# Nano Banana 3 studio-white matting: keeps bright cream cloud tufts & pale cheek highlights solid
# while sweeping 100% of the soft studio floor shadow under grounded feet.
DRESS_UP_MATTING = dict(bg_tol=18.0, shadow_chroma_max=12.0, shadow_luma_min=228.0, floor_start_pct=0.76, paper_chroma_max=12.0, lit_soles=True)


def build_dress_up_only() -> None:
    """Rebuild only the 12 Dress-Up House cast atlases from art/characters/*/model-sheet/."""
    for cid, target_h in DRESS_UP_CAST.items():
        for variant in (None, "mittens", "winter"):
            sheet = in_repo_sheet(cid, variant)
            if not sheet:
                continue
            out = OUT_PLUSH / (f"{cid}-{variant}.webp" if variant else f"{cid}.webp")
            build_character_atlas(
                sheet,
                out,
                strip_inner_holes=False,
                target_h=target_h,
                clean_dangle_string=True,
                **DRESS_UP_MATTING,
            )


# Sled seat frames (founder 12-20: "draw the rabbit in a sitting position ... not with legs cut off").
# One painting per look in art/characters/<id>/seat/<sheet>_seat.jpg; each skin gets a one-row seat
# atlas plush/<id>-seat.webp whose cells follow SEAT_LOOKS (base, mittens, winter), the same order as
# PLUSH_SEAT_LOOKS in src/core/lantern/plushSprites.ts. A look without a painting is left out (and the
# game falls back to the cropped idle frame for it), so only list painted looks.
SEAT_LOOKS: dict[str, list[str | None]] = {
    "nubbin": [None, "mittens", "winter"],
    "lantern": [None],
    "wick": [None],
    "glim": [None],
    "pipkin": [None],
    "panda": [None],
    "ember": [None],
    # Bramble's boots model is never picked from worn gear (plushVariantForWorn), so it never rides.
    "bramble": [None],
    "puff": [None, "mittens", "winter"],
    "sprout": [None, "mittens", "winter"],
    "plum": [None, "mittens", "winter"],
    "pip": [None, "mittens", "winter"],
}

# Each skin's scarf colour (RGB, sampled from its idle frame): the scarf's top edge is the chin line
# that head_height() measures down to, in the standing idle frame and in the seat painting alike.
SEAT_SCARF_RGB: dict[str, tuple[int, int, int]] = {
    "nubbin": (48, 102, 103),
    "lantern": (88, 135, 129),
    "wick": (122, 60, 71),
    "glim": (61, 107, 74),
    "pipkin": (104, 71, 111),
    "panda": (199, 145, 64),
    "ember": (28, 34, 56),
    "bramble": (50, 80, 50),
    "puff": (222, 200, 165),
    "sprout": (140, 140, 95),
    "plum": (160, 62, 92),
    "pip": (170, 115, 45),
}


# Backdrop flood fill through candidates eroded this many px (paintings are ~900 px wide, 4x the cell).
SEAT_SEED_ERODE = 4
# The studio backdrop is flat, so a tight colour band keeps pale cream fur (tail tips, panda heads) that
# sits close to it; the soft fringe then feathers the edge.
SEAT_BG_TOL = 14.0


def scarf_top(rgba: Image.Image, scarf_rgb: tuple[int, int, int], tol: float = 48.0) -> int:
    """Topmost row of the knit scarf (the chin line): opaque pixels near the skin's scarf colour. The
    scarf is the widest band of that colour in the middle of the figure (28% to 75% down); its top is
    where that band ends going up (a gap of more than 3 thin rows), so a muzzle, curl or hat of the
    same colour above the chin never counts."""
    a = np.array(rgba.convert("RGBA"), dtype=np.float32)
    d = np.sqrt(((a[..., :3] - np.array(scarf_rgb, dtype=np.float32)) ** 2).sum(axis=2))
    counts = ((a[..., 3] > 200) & (d < tol)).sum(axis=1)
    ys = np.where(a[..., 3] > 28)[0]
    top, bot = int(ys.min()), int(ys.max())
    lo, hi = top + int(0.28 * (bot - top)), top + int(0.75 * (bot - top))
    band = counts.copy()
    band[:lo] = 0
    band[hi:] = 0
    if band.max() < 6:
        raise SystemExit("no scarf found to match the head size against")
    widest = int(np.argmax(band))
    enough = max(6, 0.3 * band.max())
    y, gap, edge = widest, 0, widest
    while y > top and gap <= 3:
        y -= 1
        if counts[y] >= enough:
            edge, gap = y, 0
        else:
            gap += 1
    return edge


def head_height(rgba: Image.Image, scarf_rgb: tuple[int, int, int]) -> int:
    """Top of the head (ear tips, tuft, antennae or hat) down to the scarf: the same in a seated and a standing pose."""
    ys = np.where(np.array(rgba)[:, :, 3] > 28)[0]
    return scarf_top(rgba, scarf_rgb) - int(ys.min())


def border_connected(mask: np.ndarray) -> np.ndarray:
    """The pixels of `mask` joined (4-way) to the image border through `mask`."""
    h, w = mask.shape
    seen = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for y in range(h):
        for x in (0, w - 1):
            if mask[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    for x in range(w):
        for y in (0, h - 1):
            if mask[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    return seen


# Seated, a plush shows its soles (cream and pink pads) and its tail low down, by the floor: they keep their lit
# pixels (lit_soles), except on the Lantern Kin's warm paintings, whose floor ring is as warm and bright as they are.
SEAT_WARM_PAPER = {"lantern", "wick", "glim", "pipkin"}
# The Dress-up cast's seats were clean of paper already, and their cream tails and pads sit right on the floor's
# shadow: they keep the matte without the feet steps (clean_feet off), which only frayed them.
SEAT_PLAIN_FEET = {"puff", "sprout", "plum"}
# The speck steps (notch_paper_mask, floor_sliver_mask) run on the seats checked by eye, cell by cell (12-21). At
# seat size they misread the others: the rim of light on Rocket Panda's grey paw and the leaf on Sprout's head as
# notch tips, the white of Sprout's eye in profile (a few px from the outline) as a pocket, and on Lantern the
# corner where the arm meets the cream belly as a notch (a 2 px nick in the belly). Those keep the matte they
# had (on Wick's seat the steps change nothing). Look at every changed spot on snow and on navy before adding a
# skin here.
SEAT_CLEAN_SPECKS = {"glim", "pipkin", "nubbin", "bramble", "ember"}


# A seat holds its size. The scale reads the head's height off the standing atlas as shipped, and writing that
# atlas again (or a change at its scarf edge) moves the reading by a pixel or two: the seat then came out 1-2 px
# taller or shorter with its own painting untouched (Wick's and Glim's did, 12-22). seat_sizes.json records each
# seat's height in the cell; a new reading within SEAT_HOLD_PX of the record keeps the record. Further off, the
# new reading is taken and recorded. To size a seat from scratch, delete its line.
SEAT_SIZES = Path(__file__).with_name("seat_sizes.json")
SEAT_HOLD_PX = 3


def matte_seat(painting: Path, lit_soles: bool = False, clean_feet: bool = True, warm_paper: bool = False, clean_specks: bool = False) -> Image.Image:
    """One seat painting on clean alpha, trimmed to the figure (`lit_soles`: see feet_paper_mask; `clean_specks`:
    SEAT_CLEAN_SPECKS).

    `warm_paper` (the Lantern Kin): the paper pocket by a lit bulb goes (enclosed_gap_mask `glow`), a cream tail
    keeps its shaded underside (fading_fur_mask), the line of floor shadow under a leg goes (floor_sliver_mask
    `rim`), and the pale rim of paper round the soft edge is unmixed (unmix_paper_rim)."""
    src = np.array(Image.open(painting).convert("RGB"), dtype=np.float32)
    # A seated plush leaves a wide grey contact shadow under its tail and legs, darker than the
    # standing frames' one. Paint the neutral grey below 72% of the height back to the studio
    # background first, so the flood fill takes it with the backdrop (fur, cream and boots all
    # carry colour; this grey does not).
    bg = estimate_bg_field(src)
    chroma = src.max(axis=2) - src.min(axis=2)
    luma = 0.299 * src[:, :, 0] + 0.587 * src[:, :, 1] + 0.114 * src[:, :, 2]
    low = np.arange(src.shape[0])[:, None] >= int(src.shape[0] * 0.72)
    shadow = low & (chroma < 14) & (luma > 95) & (src[:, :, 2] >= src[:, :, 0] - 14)
    # Only grey that reaches the backdrop is shadow: grey fur inside the figure (a panda's paws) stays.
    near_bg = np.sqrt(((src - bg) ** 2).sum(axis=2)) < SEAT_BG_TOL
    shadow &= border_connected(shadow | near_bg)
    src[shadow] = bg[shadow]
    # The backdrop is near-neutral (chroma under 10), so a tight neutral band keeps the pale cream hat cuff and tail.
    rgba = extract_sprite_rgba(
        Image.fromarray(src.astype(np.uint8)), strip_inner_holes=False, floor_start_pct=0.80, shadow_chroma_max=12.0, seed_erode=SEAT_SEED_ERODE, bg_tol=SEAT_BG_TOL,
        lit_soles=lit_soles,
        clean_feet=clean_feet,
        clean_specks=clean_specks,
        glow_pockets=warm_paper,
        keep_fading_fur=warm_paper,
        floor_rim=warm_paper,
        unmix_rim=warm_paper,
    )
    # Trimmed as the matte it is registered on (see extract_sprite_rgba), which is trimmed with it
    register = register_matte(rgba)
    ys, xs = np.where(np.array(register)[:, :, 3] > 28)
    box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    trimmed = rgba.crop(box)
    if register is not rgba:
        trimmed.info["register"] = register.crop(box)
    else:
        trimmed.info.pop("register", None)
    return trimmed


def build_seat_frame(
    painting: Path,
    standing_idle: Image.Image,
    scarf_rgb: tuple[int, int, int],
    lit_soles: bool = False,
    clean_feet: bool = True,
    warm_paper: bool = False,
    clean_specks: bool = False,
    sizes: dict[str, int] | None = None,
) -> Image.Image:
    """Matte one seat painting and fit it into a 256x320 cell: the head as big as the standing idle frame's, seat on footY 308.

    `sizes`: the recorded seat heights (SEAT_SIZES), by painting name; this seat's is kept or recorded in it."""
    trimmed = matte_seat(painting, lit_soles, clean_feet, warm_paper, clean_specks)
    scale = head_height(standing_idle, scarf_rgb) / head_height(trimmed.info.get("register", trimmed), scarf_rgb)
    target_h = read_h = int(round(trimmed.height * scale))
    if sizes is not None:
        if abs(read_h - sizes.get(painting.name, read_h)) <= SEAT_HOLD_PX:
            target_h = sizes.get(painting.name, read_h)
            scale = target_h / trimmed.height
        sizes[painting.name] = target_h
    stand_h = int(np.ptp(np.where(np.array(standing_idle)[:, :, 3] > 28)[0])) + 1
    # Seated, a plush loses only its short legs (0.9 to 1.0 of its standing height); far off that, the scarf was misread.
    if not 0.8 <= target_h / stand_h <= 1.05:
        raise SystemExit(f"{painting.name}: seated height {target_h} is {target_h / stand_h:.2f} of standing {stand_h}")
    if trimmed.width * scale > CELL_W - 12:
        raise SystemExit(f"{painting.name}: the seated figure would be wider than the cell")
    held = "" if target_h == read_h else f", held (read {read_h})"
    print(f"  {painting.name}: seated {target_h} px of standing {stand_h} ({target_h / stand_h:.2f}){held}")
    return normalize_frame(trimmed, target_h=target_h, foot_y=308)


def build_seats() -> None:
    sizes: dict[str, int] = json.loads(SEAT_SIZES.read_text()) if SEAT_SIZES.exists() else {}
    recorded = dict(sizes)
    for cid, looks in SEAT_LOOKS.items():
        cells = []
        for look in looks:
            sheet = f"{cid}-{look}" if look else cid
            painting = REPO / "art/characters" / cid / "seat" / f"{sheet}_seat.jpg"
            atlas = Image.open(OUT_PLUSH / f"{sheet}.webp").convert("RGBA")
            cells.append(
                build_seat_frame(
                    painting,
                    atlas.crop((0, 0, CELL_W, CELL_H)),
                    SEAT_SCARF_RGB[cid],
                    lit_soles=cid not in SEAT_WARM_PAPER,
                    clean_feet=cid not in SEAT_PLAIN_FEET,
                    warm_paper=cid in SEAT_WARM_PAPER,
                    clean_specks=cid in SEAT_CLEAN_SPECKS,
                    sizes=sizes,
                )
            )
        out = OUT_PLUSH / f"{cid}-seat.webp"
        sheet_img = Image.new("RGBA", (CELL_W * len(cells), CELL_H), (0, 0, 0, 0))
        for i, cell in enumerate(cells):
            sheet_img.alpha_composite(cell, (i * CELL_W, 0))
        sheet_img.save(out, format="WEBP", quality=92, method=6)
        print(f"Wrote {out.name}: {sheet_img.size}, {out.stat().st_size / 1024:.1f} KB")
    if sizes != recorded:
        SEAT_SIZES.write_text(json.dumps(dict(sorted(sizes.items())), indent=2) + "\n")
        print(f"Wrote {SEAT_SIZES.name}: {sorted(k for k in sizes if sizes[k] != recorded.get(k))}")


if __name__ == "__main__":
    import sys

    refit = "--refit" in sys.argv
    if "--seat" in sys.argv:
        build_seats()
        write_hat_anchors(refit)
        sys.exit(0)
    if "--walk-strip" in sys.argv:
        build_walk_strips()
        write_hat_anchors(refit)
        sys.exit(0)
    if "--dress-up-only" in sys.argv:
        build_dress_up_only()
    elif "--anchors-only" not in sys.argv:
        main()
    write_hat_anchors(refit)
