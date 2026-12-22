#!/usr/bin/env python3
"""
A blink changes the eyes and nothing else.

Each model sheet paints its blink cell as a figure of its own: beside the idle cell the head sits a few px off,
the mouth opens, arms move, a strap appears, and the whole outline is cut again (release check, 2026-12-22: a
walker turned into another drawing for the length of a blink). So the blink cell that ships is not that
painting. It is the idle cell with its two eyes shut:

  open eyes   the idle cell's two eyes (hat_fit.eye_blobs: the pupils) and how far each reaches (eye_rim: the
              circle round pupil, iris, white rim or bead)
  fur cover   each open eye is covered with the idle fur round it, carried in from the cover's edge (fur_cover:
              the smooth fill that meets the fur exactly at the edge, so no seam and no halo; fur of another
              colour beside the eye, a panda's white or a cream muzzle, is left out of it and not covered)
  fur pile    the painted blink's own fur texture at that eye is laid over the cover (the painting less its
              median: the fibres without the painting's light), fading out at the cover's edge
  lid line    the painted blink's lid line (lid_lines, shut_eye: the dark arc where the eye is) is laid on as
              ink, its middle on the open eye's middle: the line's own colour, and per pixel how much of it
              lies over the fur, so its shape, weight and soft edge are the painting's

Only the lid line and the fur's texture come from the painted blink. Its whole eye area was tried first (laid
over the idle head with the same smooth correction) and brought the painting's own cheek, muzzle and
eye-patch edges with it, as stains beside the eye on Nubbin, Bramble and Rocket Panda: the two paintings do not
agree on where those lie, even where the eyes do.

Everything outside the two covers, and the whole alpha channel, is the idle cell's, pixel for pixel.

Used by build_plush_atlases.py (build_character_atlas, `blink_from_idle`). When a look's eyes cannot be found or
its lid lines cannot be placed, NotPlaced says why and the build stops: nothing is guessed.
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageFilter

import hat_fit as hf

# An open eye is round. A circle is an edge where, across it, 1 px in and 1 px out, the colours are EYE_EDGE
# apart (RGB): a pupil, an iris, a white rim and a bead's edge are all sharper (70 up), fur is under 30. Out
# from the pupil every circle is an edge most of the way round (its best middle within EYE_OFF px of the
# pupil's, which a highlight cuts off centre) until the eye ends: the rim is the last circle that is an edge
# for EYE_RIM of its way round before one that is so for less than EYE_GAP (measured: 0.75 to 1.0 at the rim,
# 0.48 to 0.62 two px out, for all 23 looks; the edge of a panda's eye patch, 4 px further out, reaches 0.77
# again and is not looked at; the Lantern Kin's oval eyes, 12 wide and 17 tall, fit circles from 6 px up).
# Radii from EYE_MIN px up to EYE_REACH of the eye spacing.
EYE_REACH = 0.3
EYE_MIN = 5
EYE_OFF = 4
EYE_EDGE = 45.0
EYE_RIM = 0.75
EYE_GAP = 0.65
EYE_RAYS = 48
# The fur cover reaches this many px past the rim, to clear its soft edge and a bead's shadow.
EYE_MARGIN = 3
# A lid line is darker than the fur round it (the median luma within LID_FUR_PX) by at least this share of that
# luma, and at least LID_STEP.
LID_DARK = 0.3
LID_STEP = 24.0
LID_FUR_PX = 7
# It lies where the eye is: its middle within these shares of the eye spacing of the open eye's middle, carried
# onto the blink painting's head (sideways; above; below: a happy squint sits a little lower, 0.1 to 0.17; a
# brow is 0.35 above, the mouth 0.4 below), the nearest such line of at least LID_MIN_PX px...
LID_NEAR_X = 0.3
LID_NEAR_UP = 0.2
LID_NEAR_DOWN = 0.35
# ...and is a line as wide as an eye: between these shares of the eye spacing, and no taller than wide.
LID_WIDTH = (0.2, 0.65)
LID_MIN_PX = 24
# Stray pieces of the same line (a thin stretch that fell under the threshold) within this many px belong to it.
LID_JOIN_PX = 2
# The line is lifted as ink: its colour (the median of its darkest LID_INK_SHARE) and, per pixel within
# LID_SOFT_PX of it, how much of that ink lies over the painting's fur there (0 to 1: the line's own soft edge).
LID_INK_SHARE = 0.25
LID_SOFT_PX = 2
# The two lid lines stand like the two eyes: their spacing within this share of the eyes' spacing, their
# middles within this many px of level (Plum's blink tilts its head: 6).
LID_SPACING = 0.25
LID_LEVEL_PX = 12
# The fur that covers an open eye is the idle fur round it, carried in from the cover's edge: each edge pixel
# gives the median of the fur within COVER_EDGE_PX of it outside the cover (not one bright fibre)...
COVER_EDGE_PX = 2
COVER_SWEEPS = 3000
# ...but only the eye's own fur: an edge pixel this far (RGB) from the median of them all is other fur (the white
# beside a panda's eye patch, where the patch ends at the eye's rim; a cream muzzle or cheek) and gives nothing.
# There the cover reaches no more than COVER_OTHER_PX past the eye, and meets that fur over a 1 px soft edge.
COVER_OTHER = 60.0
COVER_OTHER_PX = 1
# The pile of the painted blink's own fur at that eye is laid over the cover (the painting less its median
# within LID_FUR_PX), fading out over the cover's last COVER_FADE_PX px.
COVER_FADE_PX = 2.0


class NotPlaced(Exception):
    """The painted blink's eyes cannot be placed on the idle head; the message says why."""


def _luma(rgb: np.ndarray) -> np.ndarray:
    return 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]


def eye_rim(rgb: np.ndarray, cy: float, cx: float, spacing: float) -> tuple[float, float, float]:
    """(middle y, middle x, radius) of the open eye whose pupil's middle is (cy, cx)."""
    h, w = rgb.shape[:2]
    angles = 2 * np.pi * np.arange(EYE_RAYS) / EYE_RAYS
    sin, cos = np.sin(angles), np.cos(angles)

    def ring(my: float, mx: float, r: float) -> np.ndarray:
        ys = np.clip(np.floor(my + r * sin + 0.5).astype(int), 0, h - 1)
        xs = np.clip(np.floor(mx + r * cos + 0.5).astype(int), 0, w - 1)
        return rgb[ys, xs]

    found = None
    for r in range(EYE_MIN, int(round(EYE_REACH * spacing)) + 1):
        best = None
        for oy in range(-EYE_OFF, EYE_OFF + 1):
            for ox in range(-EYE_OFF, EYE_OFF + 1):
                step = np.sqrt(((ring(cy + oy, cx + ox, r + 1) - ring(cy + oy, cx + ox, r - 1)) ** 2).sum(axis=1))
                fit = (float((step > EYE_EDGE).mean()), -abs(oy) - abs(ox), oy, ox)
                best = fit if best is None or fit > best else best
        if best[0] >= EYE_RIM:
            found = (cy + best[2], cx + best[3], float(r))
        elif best[0] < EYE_GAP and found:
            break
    if found is None:
        raise NotPlaced("no round eye found at a pupil of the idle cell")
    return found


def lid_lines(rgb: np.ndarray, solid: np.ndarray) -> np.ndarray:
    """Every pixel of the cell that is a dark line on fur."""
    luma = _luma(rgb)
    grey = Image.fromarray(np.clip(luma, 0, 255).astype(np.uint8))
    fur = np.array(grey.filter(ImageFilter.MedianFilter(2 * LID_FUR_PX + 1))).astype(np.float32)
    return solid & ((fur - luma) >= np.maximum(LID_STEP, LID_DARK * fur))


def shut_eye(blobs: list[np.ndarray], cy: float, cx: float, spacing: float) -> np.ndarray | None:
    """The lid line (its pixels, (n, 2) of y, x) of the eye expected at (cy, cx) in the blink painting."""
    best, best_d = None, 0.0
    for c in blobs:
        ys, xs = c[:, 0], c[:, 1]
        wide, tall = np.ptp(xs) + 1, np.ptp(ys) + 1
        my, mx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2
        if len(c) < LID_MIN_PX or not (LID_WIDTH[0] * spacing <= wide <= LID_WIDTH[1] * spacing and tall <= wide):
            continue
        if abs(mx - cx) > LID_NEAR_X * spacing or not (-LID_NEAR_UP * spacing <= my - cy <= LID_NEAR_DOWN * spacing):
            continue
        d = float(np.hypot(mx - cx, my - cy))
        if best is None or d < best_d:
            best, best_d = c, d
    return best


def _edge_fur(rgb: np.ndarray, cover: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The pixels round `cover` ((n, 2) of y, x), the fur colour each gives, and which of them are other fur."""
    r = COVER_EDGE_PX
    edge = np.argwhere(hf._morph(cover, 1, False) & ~cover)
    fur = np.array([np.median(rgb[y - r : y + r + 1, x - r : x + r + 1][~cover[y - r : y + r + 1, x - r : x + r + 1]], axis=0) for y, x in edge])
    other = np.sqrt(((fur - np.median(fur, axis=0)) ** 2).sum(axis=1)) > COVER_OTHER
    return edge, fur, other


def fur_cover(rgb: np.ndarray, cover: np.ndarray, cy: float, cx: float, radius: float) -> tuple[np.ndarray, np.ndarray]:
    """`rgb` with the eye under `cover` covered by the fur round it, and the cover as used: the harmonic function
    that takes, on the pixels round the cover, the fur colour beside each; other fur (COVER_OTHER) is left out,
    so the eye's own fur runs up to it."""
    h, w = cover.shape
    yy, xx = np.mgrid[:h, :w]
    edge, fur, other = _edge_fur(rgb, cover)
    if other.any():
        beside = np.zeros_like(cover)
        beside[edge[other][:, 0], edge[other][:, 1]] = True
        past_eye = np.hypot(yy - cy, xx - cx) > radius + 1 + COVER_OTHER_PX
        cover = cover & ~(hf._morph(beside, EYE_MARGIN + 1, False) & past_eye)
        cover = hf._morph(hf._morph(cover, 1, True), 1, False)
        edge, fur, other = _edge_fur(rgb, cover)
    ys, xs = np.where(cover)
    y0, y1, x0, x1 = ys.min() - 1, ys.max() + 2, xs.min() - 1, xs.max() + 2
    m = cover[y0:y1, x0:x1]
    field = np.zeros((y1 - y0, x1 - x0, 3))
    known = np.zeros(m.shape)
    field[edge[~other][:, 0] - y0, edge[~other][:, 1] - x0] = fur[~other]
    known[edge[~other][:, 0] - y0, edge[~other][:, 1] - x0] = 1
    field[m] = fur[~other].mean(axis=0)
    known[m] = 1
    inner, k = m[1:-1, 1:-1, None], known[..., None]
    for _ in range(COVER_SWEEPS):
        f = field * k
        total = f[:-2, 1:-1] + f[2:, 1:-1] + f[1:-1, :-2] + f[1:-1, 2:]
        count = k[:-2, 1:-1] + k[2:, 1:-1] + k[1:-1, :-2] + k[1:-1, 2:]
        field[1:-1, 1:-1] = np.where(inner, total / np.maximum(count, 1), field[1:-1, 1:-1])
    out = rgb.astype(np.float64).copy()
    out[y0:y1, x0:x1][m] = field[m]
    if other.any():  # a soft edge where the cover meets other fur
        beside = np.zeros_like(cover)
        beside[edge[other][:, 0], edge[other][:, 1]] = True
        band = hf._morph(beside, 2, False) & (cover | beside)
        blur = sum(np.roll(out, (dy, dx), axis=(0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9
        out[band] = blur[band]
    return out, cover


def _depth(mask: np.ndarray, most: int = 4) -> np.ndarray:
    """How many px inside `mask` each of its pixels lies (1 on its edge, up to `most`; 0 outside)."""
    depth = np.zeros(mask.shape)
    for r in range(most):
        depth += hf._morph(mask, r, True) if r else mask
    return depth


def median_fur(rgb: np.ndarray) -> np.ndarray:
    """The cell with every thin line and fibre taken out: each channel's median within LID_FUR_PX."""
    size = 2 * LID_FUR_PX + 1
    return np.dstack([np.array(Image.fromarray(np.clip(rgb[..., i], 0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(size))) for i in range(3)]).astype(np.float64)


def blink_from_idle(idle: Image.Image, blink: Image.Image) -> tuple[Image.Image, dict]:
    """The idle cell with its eyes shut by the painted blink's lid lines, and a report: per eye the box of what
    changed, the eye's radius and how far the lid line moved. Raises NotPlaced."""
    base = np.array(idle.convert("RGBA")).astype(np.float32)
    paint = np.array(blink.convert("RGBA")).astype(np.float32)
    head, painted = hf.measure_head(idle), hf.measure_head(blink)
    pupils = hf.eye_blobs(head["rgba"], head["skull"], head["skull_top"], head["head_w"])
    if pupils is None:
        raise NotPlaced("no open eyes found in the idle cell")
    pupils = sorted(pupils, key=lambda c: c[:, 1].mean())
    mids = [((c[:, 0].min() + c[:, 0].max()) / 2, (c[:, 1].min() + c[:, 1].max()) / 2) for c in pupils]
    spacing = mids[1][1] - mids[0][1]
    eyes = [eye_rim(base[..., :3], cy, cx, spacing) for cy, cx in mids]

    solid = paint[..., 3] > hf.ALPHA_SOLID
    lines = lid_lines(paint[..., :3], solid)
    blobs = hf.components(lines)
    shift = (painted["skull_top"] - head["skull_top"], painted["cx"] - head["cx"])
    lids = [shut_eye(blobs, cy + shift[0], cx + shift[1], spacing) for cy, cx, _ in eyes]
    if lids[0] is None or lids[1] is None or lids[0] is lids[1]:
        raise NotPlaced("no pair of lid lines found in the painted blink")
    lid_mids = [((c[:, 0].min() + c[:, 0].max()) / 2, (c[:, 1].min() + c[:, 1].max()) / 2) for c in lids]
    if abs((lid_mids[1][1] - lid_mids[0][1]) - spacing) > LID_SPACING * spacing or abs(lid_mids[1][0] - lid_mids[0][0]) > LID_LEVEL_PX:
        raise NotPlaced("the painted blink's lid lines do not stand like the idle eyes")

    h, w = base.shape[:2]
    fur = median_fur(paint[..., :3])
    pile = paint[..., :3] - fur
    painted_fur = hf._morph(paint[..., 3] > 250, 2, True)  # the painting's pile is fur only inside its figure
    out = base[..., :3].astype(np.float64)
    report = {"eyes": []}
    yy, xx = np.mgrid[:h, :w]
    for (cy, cx, radius), lid, (ly, lx) in zip(eyes, lids, lid_mids):
        dy, dx = int(round(cy - ly)), int(round(cx - lx))
        # The lid line in the painting, with any stray piece of it, and its ink
        line = np.zeros((h, w), dtype=bool)
        line[lid[:, 0], lid[:, 1]] = True
        line = hf.joined_to(lines, hf._morph(line, LID_JOIN_PX, False))
        soft = hf._morph(line, LID_SOFT_PX, False)
        dark = paint[..., :3][line]
        order = np.argsort(_luma(dark))
        ink = np.median(dark[order[: max(3, int(LID_INK_SHARE * len(order)))]], axis=0)
        axis = fur - ink
        share = ((fur - paint[..., :3]) * axis).sum(axis=2) / np.maximum((axis**2).sum(axis=2), 1.0)
        share = np.where(soft, np.clip(share, 0, 1), 0.0)
        # Onto the idle head: the eye covered with fur, the painting's pile over that, the ink over both
        disk = np.hypot(yy - cy, xx - cx) <= radius + 1 + EYE_MARGIN
        lid_on = np.roll(soft, (dy, dx), axis=(0, 1))
        if not (base[..., 3][hf._morph(disk | lid_on, 2, False)] > 250).all() or not (np.roll(paint[..., 3], (dy, dx), axis=(0, 1))[lid_on] > 250).all():
            raise NotPlaced("an eye reaches the edge of the figure")
        before = out
        out, disk = fur_cover(out, disk, cy, cx, radius)
        fade = np.clip(_depth(disk) / COVER_FADE_PX, 0, 1) * ~lid_on * np.roll(painted_fur, (dy, dx), axis=(0, 1))
        out += np.roll(pile, (dy, dx), axis=(0, 1)) * fade[..., None]
        on = np.roll(share, (dy, dx), axis=(0, 1))[..., None]
        out = out * (1 - on) + ink * on
        ys, xs = np.where((out != before).any(axis=2))
        report["eyes"].append({"box": (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1), "moved": (dx, dy), "radius": radius})
    result = np.dstack([np.clip(out, 0, 255), base[..., 3]])
    return Image.fromarray(np.rint(result).astype(np.uint8), "RGBA"), report
