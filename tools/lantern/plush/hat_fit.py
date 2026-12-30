#!/usr/bin/env python3
"""
Fit the shared Dress-up hat (outfits/winter/hat.webp) to every plush head, frame by frame.

A plush without a knitted-on hat (the Lantern Kin, Rocket Panda, Ember, Bramble, and any look without a
`winter` model) wears the one shared hat picture on top of its atlas frame. One fixed size floated as a big
bucket over small heads and hid the antennae (founder, 2026-12-20). So, per atlas cell, this measures:

  skullTop  the top of the head mass, without antennae, ear tips, horns, leaf ears or tufts: the cell's
            opaque mask opened with a disk (HAT_SKULL_R), so anything thinner than the disk is not skull,
            read over the middle of the head
  eyeTop    the top of the eyes (the darkest pair of blobs side by side in the face); a frame without two
            visible eyes (back view, 3/4 view, closed eyes) uses the idle frame's skull-to-eye share
  width     the head's width at the brim line (a run of the opened mask), at most HAT_EYE_SPAN times the
            eye spacing, so round ears or floppy ears that hang flush with the head do not count as head
  x, y      the brim centre: the hat's cuff line, with the hat's lowest point just above the eyes

PuppetView scales the hat so its cuff is HAT_FIT times the head width and puts the cuff line on (x, y).

The appendages that rise out of the head (antennae, ears, horns) then poke out over the hat: per cell this
cuts them from the same atlas cell into one small atlas, plush/over-hat.webp, which PuppetView draws over the
hat with the sprite's own transform. A piece holds the ear, horn or antenna and nothing of the head
(over_hat_piece): what stands above the brim outside the head (head_mass: the dome joined with the skull as
the cell's outline gives it), to one side of the crown, and reaches out past the hat or stands off the head;
head fur beside its root is trimmed away, and an ear of another colour is followed down into the dome
(ear_in_dome). Nothing in the plush atlases changes.

Run through build_plush_atlases.py (`--anchors-only` re-measures without rebuilding the atlases).
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

CELL_W, CELL_H, FOOT_Y = 256, 320, 308

# Cuff width over head width: a knit cuff wraps the head, so a touch wider than the head outline.
HAT_FIT = 1.02
# Hat height scale over width scale: the soft knit hat sits snug and a little lower than the painting.
HAT_SQUASH = 0.85
# Cell px between the hat's lowest point and the top of the eyes.
HAT_EYE_GAP = 2
# Opening disk radius (cell px): antenna stalks, bulbs, ear tips, leaf ears and tufts are thinner than this.
HAT_SKULL_R = 24
# Head width over eye-centre spacing (2.0 to 2.5 across the cast where the ears stand clear of the head).
HAT_EYE_SPAN = 2.35
# Over-hat pieces: a component counts as an appendage when it stands to one side of the crown (its middle at
# least OVER_HAT_SIDE of the head's width from the head's centre line: a tuft in the middle of the crown stays
# under the hat, however tall) and either reaches out past the hat by OVER_HAT_MIN_OUTSIDE px or, for a small
# horn that the hat covers whole (Pip's), stands that many px more than OVER_HAT_ROOT px off the head.
OVER_HAT_MIN_OUTSIDE = 12
OVER_HAT_SIDE = 0.2
# An appendage this far (RGB distance of medians) from the head's colour is followed down into the head,
# through pixels within EAR_COLOUR_DIST of its own colour (and nearer it than the head), so a low round ear
# comes out whole over the hat's cuff.
EAR_HEAD_DIST = 90.0
EAR_COLOUR_DIST = 70.0
# What was followed is the same ear only when it ends at an edge and is the ear's own colour: the fur on its
# rim differs from the head fur just beyond it by at least EAR_EDGE (RGB distance of medians; Rocket Panda's
# ears 165 to 260, Sprout's leaves 91 to 148; Ember's golden crown beside a cream horn 25 to 46, the shaded
# side of Bramble's head under its dark ear 62 to 70), and its median colour lies within EAR_MATCH of the way
# from the ear's colour to the head's (Panda up to 0.21, Sprout 0.14; Ember 0.30 up, Bramble 0.44 up).
EAR_EDGE = 80.0
EAR_MATCH = 0.25
EAR_EDGE_PX = 3
# Closing radius (cell px) over the ear found in the head.
EAR_CLOSE_R = 3
# The head, for cutting the over-hat pieces: the cell's mask opened with a disk this share of the fitted head
# width across its radius (about 40 px), so that no ear holds one (Bramble's and Puff's ears are 45 to 50 px
# wide and held the HAT_SKULL_R disk), ...
OVER_HAT_SKULL = 1 / 3
# ...grown by this many px: the opening shaves the fur's fuzz off the outline, and that crust is head too.
OVER_HAT_CRUST = 3
# An appendage stands up off the head: what lies within OVER_HAT_ROOT px of the head is its root only under the
# part that rises further (within OVER_HAT_ROOT + 2 px of it); the rest is head fur beside the root.
OVER_HAT_ROOT = 5
# A lump of the head beside an appendage's root is not part of it: what the mask opened with a disk of
# OVER_HAT_LUMP px holds, joined to the head, goes from a piece when it is the lesser part of it (under
# OVER_HAT_LUMP_SHARE). The Lantern Kin's far antenna in a 3/4 view rises beside a curl of crown 25 px wide and
# 10 tall: 0.02 to 0.07 of the piece. Ears, horns and leaves hold the disk themselves (0.6 to 1 of the piece:
# Pip's short horns, Bramble's ears) and are left whole.
OVER_HAT_LUMP = 9
OVER_HAT_LUMP_SHARE = 0.5
# The cut between an over-hat piece and the head fades over about this many px (Gaussian sigma).
OVER_HAT_SOFT = 1.2
# Dark threshold (luma) for eyes and eye patches.
EYE_LUMA = 55

ALPHA_SOLID = 96
# A head whose centre and skull top move no more than this between two cells of the same pose (idle and blink)
# is holding still: the measure wobbles by a pixel or two with the atlas's lossy encoding.
HOLD_PX = 2
# A cell keeps the fit it has in the anchor table while a new measure stays within this of it (keep_fit). The most
# a re-encode moved a measure with the head untouched was 3 px (the top of Glim's eyes in the talk frame, 12-22).
KEEP_PX = 3
KEPT_VALUES = ("x", "brim", "width", "skull_top", "eye_top")


def hat_art(hat_png: Path) -> dict:
    """Where the hat picture's brim is. The picture is painted from a little below, so under the cuff's
    front lip it shows the dark inside of the hat; worn, the head fills that opening. The brim line is
    that lip (the first dark row under the cuff in the middle column): the hat is cut there on a plush
    head (cropY), and its width there is the cuff width matched to the head."""
    rgba = np.array(Image.open(hat_png).convert("RGBA")).astype(np.float32)
    a = rgba[..., 3] > ALPHA_SOLID
    widths = a.sum(axis=1)
    band = np.where(widths >= 0.985 * widths.max())[0]
    xs = np.where(a[int(band[0])])[0]
    mid = int(round((xs[0] + xs[-1]) / 2))
    luma = 0.299 * rgba[:, mid, 0] + 0.587 * rgba[:, mid, 1] + 0.114 * rgba[:, mid, 2]
    lip = int(band[0]) + int(np.argmax(luma[int(band[0]) :] < 0.5 * np.median(luma[int(band[0]) - 20 : int(band[0])])))
    xs = np.where(a[lip])[0]
    return {
        "width": a.shape[1],
        "height": a.shape[0],
        "cuffX": round((xs[0] + xs[-1] + 1) / 2, 1),
        "cuffY": lip,
        "cuffWidth": int(xs[-1] - xs[0] + 1),
        "bottomY": lip,
    }


def _disk(r: int) -> list[tuple[int, int]]:
    return [(dy, dx) for dy in range(-r, r + 1) for dx in range(-r, r + 1) if dy * dy + dx * dx <= r * r]


def _morph(mask: np.ndarray, r: int, erode: bool) -> np.ndarray:
    h, w = mask.shape
    pad = np.pad(mask, r, constant_values=False)
    out = np.ones_like(mask) if erode else np.zeros_like(mask)
    for dy, dx in _disk(r):
        s = pad[r + dy : r + dy + h, r + dx : r + dx + w]
        out = (out & s) if erode else (out | s)
    return out


def open_disk(mask: np.ndarray, r: int) -> np.ndarray:
    return _morph(_morph(mask, r, True), r, False)


def components(mask: np.ndarray) -> list[np.ndarray]:
    """8-connected components of a mask, each as an (n, 2) array of (y, x)."""
    seen = np.zeros(mask.shape, dtype=bool)
    out = []
    h, w = mask.shape
    for y, x in zip(*np.where(mask)):
        if seen[y, x]:
            continue
        seen[y, x] = True
        q = deque([(y, x)])
        pts = []
        while q:
            cy, cx = q.popleft()
            pts.append((cy, cx))
            for ny in (cy - 1, cy, cy + 1):
                for nx in (cx - 1, cx, cx + 1):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
        out.append(np.array(pts))
    return out


def run_at(row: np.ndarray, cx: float) -> tuple[int, int] | None:
    """The unbroken run of True in `row` that holds column cx (or the nearest one)."""
    xs = np.where(row)[0]
    if len(xs) == 0:
        return None
    runs = np.split(xs, np.where(np.diff(xs) > 1)[0] + 1)
    best = min(runs, key=lambda r: 0 if r[0] <= cx <= r[-1] else min(abs(r[0] - cx), abs(r[-1] - cx)))
    return int(best[0]), int(best[-1])


def eye_blobs(rgba: np.ndarray, skull: np.ndarray, skull_top: int, head_w: float) -> tuple[np.ndarray, np.ndarray] | None:
    """The two eyes, each as its dark pixels ((n, 2) of y, x): the darkest pair of blobs side by side in the
    face, the biggest such pair (so a fox's dark ear tips or a panda's ears lose to the eyes or eye patches)."""
    luma = 0.299 * rgba[..., 0] + 0.587 * rgba[..., 1] + 0.114 * rgba[..., 2]
    dark = (luma < EYE_LUMA) & _morph(skull, 4, True)
    dark[: skull_top] = False
    dark[int(skull_top + 0.75 * head_w) :] = False
    blobs = []
    for c in components(dark):
        ys, xs = c[:, 0], c[:, 1]
        if 30 <= len(c) <= 500 and np.ptp(ys) <= 30 and np.ptp(xs) <= 30:
            blobs.append((len(c), int(ys.min()), (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2, c))
    best = None
    for i in range(len(blobs)):
        for j in range(i + 1, len(blobs)):
            a, b = blobs[i], blobs[j]
            dx = abs(a[3] - b[3])
            if abs(a[2] - b[2]) <= 9 and 18 <= dx <= 90 and max(a[0], b[0]) <= 4 * min(a[0], b[0]):
                if best is None or a[0] + b[0] > best[0]:
                    best = (a[0] + b[0], a[4], b[4])
    return (best[1], best[2]) if best else None


def eye_pair(rgba: np.ndarray, skull: np.ndarray, skull_top: int, head_w: float) -> tuple[int, float] | None:
    """(top row, centre spacing) of the two eyes (eye_blobs)."""
    pair = eye_blobs(rgba, skull, skull_top, head_w)
    if pair is None:
        return None
    (ay, ax), (by, bx) = pair[0].T, pair[1].T
    return int(min(ay.min(), by.min())), abs((ax.min() + ax.max()) / 2 - (bx.min() + bx.max()) / 2)


def measure_head(cell: Image.Image) -> dict:
    """Skull mass, skull top, head centre and width near the top, and the eyes of one cell (no fitting yet)."""
    rgba = np.array(cell.convert("RGBA")).astype(np.float32)
    mask = rgba[..., 3] > ALPHA_SOLID
    skull = open_disk(mask, HAT_SKULL_R)
    rows = np.where(skull.any(axis=1))[0]
    top = int(rows[0])
    probe = min(top + 30, int(rows[-1]))
    xs = np.where(skull[probe])[0]
    run = run_at(skull[probe], (xs[0] + xs[-1]) / 2)
    cx = (run[0] + run[1] + 1) / 2
    w30 = run[1] - run[0] + 1
    # Skull top over the middle of the head: between the ears of a fox, under a tuft or a bobble.
    band = [int(np.where(skull[:, x])[0][0]) for x in range(int(cx - 0.15 * w30), int(cx + 0.15 * w30) + 1) if skull[:, x].any()]
    skull_top = int(np.median(band))
    runs = {}
    for y in range(skull_top, min(CELL_H, skull_top + 160)):
        r = run_at(skull[y], cx)
        if r:
            runs[y] = r
    head_w = max(r[1] - r[0] + 1 for y, r in runs.items() if y < skull_top + 60)
    eyes = eye_pair(rgba, skull, skull_top, head_w)
    return {"rgba": rgba, "mask": mask, "skull": skull, "skull_top": skull_top, "cx": cx, "runs": runs, "head_w": head_w, "eyes": eyes}


def fit_hat(head: dict, art: dict, eye_share: float, width_cap: float | None) -> dict:
    """Brim line, head width there and the hat scale for one measured cell."""
    skull_top, runs = head["skull_top"], head["runs"]
    if head["eyes"]:
        eye_top = head["eyes"][0]
    else:
        head_w = min(head["head_w"], width_cap) if width_cap is not None else head["head_w"]
        eye_top = int(round(skull_top + eye_share * head_w))
    hat_bottom = eye_top - HAT_EYE_GAP
    below_cuff = art["bottomY"] - art["cuffY"]
    s = head["head_w"] / art["cuffWidth"]
    for _ in range(12):
        brim = hat_bottom - below_cuff * s * HAT_SQUASH
        r = runs.get(int(round(brim))) or runs[min(runs, key=lambda y: abs(y - brim))]
        width = r[1] - r[0] + 1
        cx = (r[0] + r[1] + 1) / 2
        if width_cap is not None and width > width_cap:
            width = width_cap
        s = width * HAT_FIT / art["cuffWidth"]
    brim = hat_bottom - below_cuff * s * HAT_SQUASH
    if brim < skull_top:
        raise SystemExit(f"hat brim {brim:.1f} would float above the skull top {skull_top}")
    return {"x": cx, "brim": brim, "width": float(width), "scale": s, "skull_top": skull_top, "eye_top": eye_top}


def hat_silhouette(hat_png: Path, art: dict, fit: dict) -> np.ndarray:
    """The hat's alpha in cell px, placed as PuppetView places it (rot 0)."""
    sx, sy = fit["scale"], fit["scale"] * HAT_SQUASH
    hat = Image.open(hat_png).convert("RGBA").crop((0, 0, art["width"], art["cuffY"]))
    w, h = max(1, round(art["width"] * sx)), max(1, round(art["cuffY"] * sy))
    hat = hat.resize((w, h), Image.Resampling.LANCZOS)
    ox, oy = fit["x"] - art["cuffX"] * sx, fit["brim"] - art["cuffY"] * sy
    layer = Image.new("RGBA", (CELL_W + 400, CELL_H + 400), (0, 0, 0, 0))
    layer.alpha_composite(hat, (int(round(ox)) + 200, int(round(oy)) + 200))
    return np.array(layer.crop((200, 200, 200 + CELL_W, 200 + CELL_H)))[..., 3]


def ear_follow(rgb: np.ndarray, part: np.ndarray, inside: np.ndarray, head_rgb: np.ndarray) -> dict | None:
    """The head pixels joined to an appendage and close to its colour, with how sure it is that they are the
    same ear: `edge`, the colour step from their rim to the head fur just beyond it, and `match`, how far their
    median colour lies from the ear's (0 the ear's own colour, 1 as far off as the head's; being further from
    the head's colour than the ear is does not count). None when the
    appendage is the head's own colour (no edge to follow) or nothing was found."""
    ear_rgb = np.median(rgb[part[:, 0], part[:, 1]], axis=0)
    apart = float(np.linalg.norm(ear_rgb - head_rgb))
    if apart < EAR_HEAD_DIST:
        return None
    to_ear = np.linalg.norm(rgb - ear_rgb, axis=2)
    to_head = np.linalg.norm(rgb - head_rgb, axis=2)
    # Its colour, or further still from the head's: the part of an ear that pokes out past the head can be its
    # lit rim, and the ear's dark middle is then more than EAR_COLOUR_DIST from it (Rocket Panda walking away:
    # the middle of the ear was left out as a hole, and the hole's edge read as no edge at all)
    near = inside & (to_ear < to_head) & ((to_ear < EAR_COLOUR_DIST) | (to_head > apart))
    seed = np.zeros(inside.shape, dtype=bool)
    seed[part[:, 0], part[:, 1]] = True
    found = np.zeros_like(seed)
    for c in components(near | seed):
        if seed[c[:, 0], c[:, 1]].any():
            found[c[:, 0], c[:, 1]] = True
    found &= inside
    if not found.any():
        return None
    beyond = _morph(found, EAR_EDGE_PX, False) & inside & ~_morph(found, 1, False)
    rim = found & _morph(inside & ~found, EAR_EDGE_PX, False)
    edge = float(np.linalg.norm(np.median(rgb[rim], axis=0) - np.median(rgb[beyond], axis=0))) if rim.sum() > 3 and beyond.sum() > 3 else 0.0
    # Further from the head's colour than the ear is no mismatch: only the rest of the difference counts
    off = np.median(rgb[found], axis=0) - ear_rgb
    axis = (head_rgb - ear_rgb) / apart
    match = float(np.linalg.norm(off - min(0.0, float(off @ axis)) * axis)) / apart
    return {"found": found, "seed": seed, "edge": edge, "match": match, "apart": apart}


def ear_in_dome(rgb: np.ndarray, part: np.ndarray, inside: np.ndarray, head_rgb: np.ndarray, own: np.ndarray | None = None) -> np.ndarray:
    """The rest of an appendage that runs down into the head, when its colour stands out from the head.

    Round ears that sit low on the head (Rocket Panda's dark ears) lie half inside it, so the hat's cuff hid
    their lower half. When the appendage is clearly another colour than the head (EAR_HEAD_DIST), the head
    pixels connected to it and close to its colour (EAR_COLOUR_DIST) are the same ear and come out over the hat
    too. Ears painted in the head's own colour (the fox, Puff) stay as they are: there is no edge to follow.

    Fur that is merely nearer the appendage's colour than the head's median is not an ear: the golden half of
    Ember's two-tone crown beside its cream horns, the shaded side of Bramble's head under its dark ear tip in
    the 3/4 view. Both were followed and drawn across the hat as ragged patches (verify 12-22). So what was
    followed has to end at an edge (EAR_EDGE) and be the ear's own colour (EAR_MATCH), or none of it is taken.
    """
    out = np.zeros(inside.shape, dtype=bool)
    follow = ear_follow(rgb, part, inside, head_rgb)
    if follow is None or follow["edge"] < EAR_EDGE or follow["match"] > EAR_MATCH:
        return out
    # Close the ear over its lit tufts (lighter than EAR_COLOUR_DIST allows), so the knit does not show through it.
    # `own`: the appendage's own pixels that are not in `part` (trimmed off beside its root); between the part
    # and the ear followed from it they are ear, and the closing takes them too.
    out = _morph(_morph(follow["found"] | follow["seed"], EAR_CLOSE_R, False), EAR_CLOSE_R, True)
    return out & (inside if own is None else inside | own)


def joined_to(mask: np.ndarray, seed: np.ndarray) -> np.ndarray:
    """The components of `mask` that touch `seed`."""
    out = np.zeros_like(mask)
    for c in components(mask):
        if seed[c[:, 0], c[:, 1]].any():
            out[c[:, 0], c[:, 1]] = True
    return out


def head_mass(head: dict, fit: dict) -> np.ndarray:
    """The head itself, which stays under the hat: the dome (a half ellipse from the brim up to the skull top, as
    wide as the fitted head) joined with the skull as the cell's own outline gives it, the mask opened with a
    disk a third of the head's width in radius (OVER_HAT_SKULL; the part that holds the head's centre), grown
    OVER_HAT_CRUST px over the fuzz of the outline.

    The dome alone is a guess at the head from three numbers, and a head is not an ellipse: in a 3/4 view its
    far side lies outside the dome, and a crown is flatter than an ellipse beside a horn or an antenna root.
    That fur then counted as part of the appendage next to it and was drawn over the hat (a lump at the Lantern
    Kin's right antenna root in every walking cell, a tuft of Puff's and Plum's crown). The opened mask follows
    the head in every pose; ears, horns, leaves and antennae cannot hold the disk and are not in it."""
    mask = head["mask"]
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w]
    a = fit["width"] / 2
    b = fit["brim"] - fit["skull_top"] + 2
    dome = ((xx - fit["x"]) / a) ** 2 + ((yy - fit["brim"]) / b) ** 2 <= 1.0
    skull = np.zeros_like(mask)
    probe = (min(h - 1, head["skull_top"] + 30), int(round(head["cx"])))
    for c in components(open_disk(mask, int(round(OVER_HAT_SKULL * fit["width"])))):
        if ((c[:, 0] == probe[0]) & (c[:, 1] == probe[1])).any():
            skull[c[:, 0], c[:, 1]] = True
            break
    return mask & (dome | _morph(skull, OVER_HAT_CRUST, False))


def over_hat_piece(head: dict, fit: dict, hat_alpha: np.ndarray) -> Image.Image | None:
    """The cell's appendage pixels the hat would cover (antennae, ears, horns), cut from the cell, or None.

    Appendage: opaque, above the brim, outside the head (head_mass), in a piece that stands to one side of the
    crown (OVER_HAT_SIDE; a tuft in the middle of the crown stays under the hat) and reaches out past the hat or
    stands clear of the head. Of each piece, the fur that lies along the head beside its root
    goes (OVER_HAT_ROOT), and so does a lump of crown beside it (OVER_HAT_LUMP): the curl of crown next to an
    antenna root in a 3/4 view is head, not antenna. An ear of another colour than the head is followed into
    the head (ear_in_dome) and comes out whole.
    """
    mask = head["mask"]
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w]
    hat = hat_alpha > 128
    above = yy <= fit["brim"]
    whole = head_mass(head, fit)
    inside = whole & above
    app = mask & ~inside & above
    # Low on the head an appendage is its root: a strip under the part that stands up, not the fur beside it
    low = _morph(whole, OVER_HAT_ROOT, False)
    keep = np.zeros_like(mask)
    ears = np.zeros_like(mask)
    rgb = head["rgba"][..., :3]
    head_rgb = np.median(rgb[inside], axis=0) if inside.any() else None
    lump = None
    for c in components(app):
        part = np.zeros_like(mask)
        part[c[:, 0], c[:, 1]] = True
        own = part.copy()
        part &= ~low | _morph(part & ~low, OVER_HAT_ROOT + 2, False)
        if lump is None:
            lump = joined_to(open_disk(mask, OVER_HAT_LUMP), whole)
        if (part & lump).sum() < OVER_HAT_LUMP_SHARE * part.sum():
            part &= ~lump
        for sub in components(part):
            to_one_side = abs(sub[:, 1].mean() - fit["x"]) >= OVER_HAT_SIDE * fit["width"]
            past_hat = (~hat[sub[:, 0], sub[:, 1]]).sum() >= OVER_HAT_MIN_OUTSIDE
            stands_off = (~low[sub[:, 0], sub[:, 1]]).sum() >= OVER_HAT_MIN_OUTSIDE
            if to_one_side and (past_hat or stands_off):
                keep[sub[:, 0], sub[:, 1]] = True
                if head_rgb is not None:
                    ears |= ear_in_dome(rgb, sub, inside, head_rgb, own)
    keep |= ears
    # Only what the hat covers is needed (the rest of the appendage shows already), plus a 2 px overlap.
    near_hat = _morph(hat_alpha > 8, 2, False)
    keep &= near_hat
    if keep.sum() < 4:
        return None
    # A soft edge where the piece is cut off the head, so a stalk or a horn does not end in a hard line on the
    # knit: the cut fades over about OVER_HAT_SOFT px. The appendage's own outline keeps the cell's alpha (the
    # blur counts everything outside the figure as kept, so only the cut is softened). An ear followed into the
    # head by its colour ends at its own painted edge, not at a cut: the fade starts a pixel outside it, or it
    # would take the ear's rim (a low ear is a sliver two pixels wide above the brim, and half of it went).
    whole_or_out = keep | ~mask | (_morph(ears, 1, False) & mask)
    soft = np.array(Image.fromarray((whole_or_out * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(OVER_HAT_SOFT)), dtype=np.float32) / 255
    soft = np.where(keep, np.clip((soft - 0.5) * 2, 0, 1), 0)
    rgba = head["rgba"].copy()
    rgba[..., 3] = rgba[..., 3] * soft
    # Nothing left that shows once the cut has faded (a speck at the edge of one of Plum's pom-poms): no piece
    if (rgba[..., 3] > 128).sum() < 4:
        return None
    return Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), "RGBA")


def skin_profile(idle: Image.Image, art: dict) -> tuple[float, float | None]:
    """A skin's skull-to-eye share and head-width cap, from its standing idle frame."""
    head = measure_head(idle)
    if not head["eyes"]:
        raise SystemExit("no eyes found in the idle frame")
    eye_top, spacing = head["eyes"]
    cap = HAT_EYE_SPAN * spacing
    width = min(head["head_w"], cap)
    return (eye_top - head["skull_top"]) / width, cap


def fit_like(fit: dict, like_head: dict, head: dict) -> dict:
    """Another cell's `fit` (measured on `like_head`) carried onto this cell's `head`: the same hat, moved with
    the head where the head itself moved more than HOLD_PX (its centre sideways, its skull top up or down)."""
    dx = head["cx"] - like_head["cx"]
    dy = head["skull_top"] - like_head["skull_top"]
    dx = dx if abs(dx) > HOLD_PX else 0
    dy = dy if abs(dy) > HOLD_PX else 0
    return {**fit, "x": fit["x"] + dx, "brim": fit["brim"] + dy, "skull_top": fit["skull_top"] + dy, "eye_top": fit["eye_top"] + dy}


def keep_fit(fit: dict, kept: dict | None, art: dict) -> dict:
    """The fit this cell had in the anchor table as last written (`kept`), while the new measure stays within
    KEEP_PX of it in every value; the new `fit` otherwise.

    The atlases are lossy WebP, and a fit is measured on them as shipped: writing an atlas again (for a speck
    cleared at a foot) shifts an eye's top row or the head's width by a pixel or two with the head's painting
    untouched, and the hat then sat a pixel off on cells nobody meant to change."""
    if kept is None or any(abs(fit[k] - kept[k]) > KEEP_PX for k in KEPT_VALUES):
        return fit
    return {**fit, **{k: kept[k] for k in KEPT_VALUES}, "scale": kept["width"] * HAT_FIT / art["cuffWidth"]}


def fit_cell(
    cell: Image.Image,
    hat_png: Path,
    art: dict,
    profile: tuple[float, float | None],
    over: bool = True,
    like: tuple[Image.Image, dict] | None = None,
    kept: dict | None = None,
) -> tuple[dict, Image.Image | None]:
    """Anchor values and over-hat piece for one cell.

    With `like` (the blink cell is given the idle cell and idle's fit), the hat is not fitted to this cell's own
    eyes: it takes the fit of `like`, carried onto this head (fit_like). Shut eyes are lash lines, which read as
    eyes only when they happen to pass eye_pair's size limits, so a blink frame fitted on its own put the hat
    about 6 px lower than idle (and a re-encode of the atlas could flip it): the hat jumped at every blink.

    `kept`: the cell's values in the anchor table as last written (keep_fit). Not used with `like`."""
    head = measure_head(cell)
    if like is None:
        fit = keep_fit(fit_hat(head, art, *profile), kept, art)
    else:
        fit = fit_like(like[1], measure_head(like[0]), head)
    piece = over_hat_piece(head, fit, hat_silhouette(hat_png, art, fit)) if over else None
    return fit, piece


def kept_fit(x: float, y: float, width: float, skull_top: float, eye_top: float) -> dict:
    """A row of the anchor table (anchor_ts) back in cell px, as keep_fit takes it."""
    return {"x": x + CELL_W // 2, "brim": y + FOOT_Y, "width": width, "skull_top": int(skull_top) + FOOT_Y, "eye_top": int(eye_top) + FOOT_Y}


def anchor_ts(fit: dict, piece_ref: str) -> str:
    """One generated PlushHatAnchor literal: cell px relative to the foot origin (x right, y down)."""
    return (
        "{ x: %.1f, y: %.1f, rot: 0, width: %.1f, skullTop: %d, eyeTop: %d, over: %s }"
        % (fit["x"] - CELL_W // 2, fit["brim"] - FOOT_Y, fit["width"], fit["skull_top"] - FOOT_Y, fit["eye_top"] - FOOT_Y, piece_ref)
    )


def pack(pieces: list[tuple[str, Image.Image]], atlas_w: int = 1024) -> tuple[Image.Image, dict[str, str]]:
    """Shelf-pack the trimmed pieces into one atlas; returns it and each piece's PlushOverHat literal."""
    trimmed = []
    for key, img in pieces:
        x0, y0, x1, y1 = img.getbbox()
        trimmed.append((key, img.crop((x0, y0, x1, y1)), x0, y0))
    order = sorted(range(len(trimmed)), key=lambda i: -trimmed[i][1].height)
    x = y = shelf = 0
    spots: dict[int, tuple[int, int]] = {}
    for i in order:
        img = trimmed[i][1]
        if x + img.width > atlas_w:
            x, y, shelf = 0, y + shelf + 2, 0
        spots[i] = (x, y)
        x += img.width + 2
        shelf = max(shelf, img.height)
    atlas = Image.new("RGBA", (atlas_w, y + shelf), (0, 0, 0, 0))
    refs = {}
    for i, (key, img, x0, y0) in enumerate(trimmed):
        ax, ay = spots[i]
        atlas.alpha_composite(img, (ax, ay))
        refs[key] = "{ ax: %d, ay: %d, w: %d, h: %d, x: %d, y: %d }" % (ax, ay, img.width, img.height, x0 - CELL_W // 2, y0 - FOOT_Y)
    return atlas, refs
