"""Paste the finished tiles back over a painted window and measure every join between a finished and a new tile.

usage: seams.py <canvas.png> <painted.jpg> <out.png> "c,r" ...   (the finished cells)
For each join: mean colour step across the join line, next to the typical step between neighbouring pixel lines nearby (a join is invisible when the two are close).
"""
import sys
import numpy as np
from PIL import Image
TW, TH = 1376, 768
canvas = np.asarray(Image.open(sys.argv[1]).convert('RGB'), np.float32)
painted_img = Image.open(sys.argv[2]).convert('RGB')
if painted_img.size != (canvas.shape[1], canvas.shape[0]):
    painted_img = painted_img.resize((canvas.shape[1], canvas.shape[0]), Image.LANCZOS)
painted = np.asarray(painted_img, np.float32)
done = [tuple(int(v) for v in a.split(',')) for a in sys.argv[4:]]
cols, rows = canvas.shape[1] // TW, canvas.shape[0] // TH
# tone: the painter shifts colour a little everywhere; undo it using the finished tiles as the measure
shift = np.zeros(3)
for c, r in done:
    box = (slice(r * TH, (r + 1) * TH), slice(c * TW, (c + 1) * TW))
    shift += (painted[box] - canvas[box]).reshape(-1, 3).mean(0)
shift /= len(done)
print('tone shift of the painter (signed, per channel):', np.round(shift, 2))
fixed = np.clip(painted - shift, 0, 255)
# Stitch: inside each finished tile, in the strip next to a new tile, cut along the line where the old and the new paint
# agree best (least-error path, like quilting) and use the new paint on the join side of it. The path starts and ends
# on the join line, so the finished tile's other edges stay exactly as they were.
import os
DEPTH, FEATHER = int(os.environ.get('CUT_DEPTH', '0')), 10
edited = set()
def cut(err):  # err: (length, depth) cost; returns depth per position, 0 at both ends
    L, D = err.shape
    acc = np.full((L, D), np.inf, np.float32); back = np.zeros((L, D), np.int8)
    acc[0, 0] = err[0, 0]
    for i in range(1, L):
        prev = acc[i - 1]
        cand = np.stack([np.r_[prev[1:], np.inf], prev, np.r_[np.inf, prev[:-1]]])  # from d+1, d, d-1
        k = cand.argmin(0); acc[i] = cand[k, np.arange(D)] + err[i]; back[i] = k
    d = np.zeros(L, int); d[-1] = 0
    for i in range(L - 1, 0, -1):
        d[i - 1] = d[i] + (1 - back[i, d[i]])
    return d, float(acc[-1, 0] / L)
def stitch(Y, X):  # Y, X: (along, depth) pixel indices of a strip, depth 0 on the join line
    a, b = canvas[Y, X], fixed[Y, X]
    err = np.abs(a - b).sum(2)
    k = np.ones(9, np.float32) / 9
    err = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 0, err) + 2.0
    path, mean = cut(err)
    alpha = np.clip((path[:, None] - np.arange(Y.shape[1])[None, :]) / FEATHER, 0, 1)[..., None]
    canvas[Y, X] = a * (1 - alpha) + b * alpha
    return path, mean
if DEPTH:
    canvas = canvas.copy()
    # joins above or below a new tile: one strip along each run of finished tiles side by side, so the cut only has to
    # come back to the join line where the run ends (next to a tile that is not being stitched, or the canvas edge)
    for r in range(rows):
        for dr in (1, -1):
            run = [c for c in range(cols) if (c, r) in done and 0 <= r + dr < rows and (c, r + dr) not in done]
            groups = []
            for c in run:
                if groups and groups[-1][-1] == c - 1: groups[-1].append(c)
                else: groups.append([c])
            for g in groups:
                depth = min(DEPTH, TH - 48)
                ys = (r + 1) * TH - 1 - np.arange(depth) if dr > 0 else r * TH + np.arange(depth)
                xs = g[0] * TW + np.arange(len(g) * TW)
                Y, X = np.meshgrid(ys, xs)
                path, mean = stitch(Y, X)
                edited.update((c, r) for c in g)
                print(f'  cut row {r} cols {g[0]}-{g[-1]} toward row {r + dr}: mean error on the cut {mean - 2:.1f}, deepest {path.max()} px')
    # joins beside a new tile: one strip per tile
    for c, r in done:
        for dc in (1, -1):
            nc = c + dc
            if not (0 <= nc < cols) or (nc, r) in done:
                continue
            depth = min(DEPTH, TW - 48)
            xs = (c + 1) * TW - 1 - np.arange(depth) if dc > 0 else c * TW + np.arange(depth)
            ys = r * TH + np.arange(TH)
            X, Y = np.meshgrid(xs, ys)
            path, mean = stitch(Y, X)
            edited.add((c, r))
            print(f'  cut {(c, r)} toward {(nc, r)}: mean error on the cut {mean - 2:.1f}, deepest {path.max()} px')
result = fixed.copy()
# Heal: add the colour difference along the join line into the new tile, fading out. Only the broad part of it
# (averaged over BROAD px along the join) may reach FADE px in; the fine part (a tree edge, a fence post) fades within
# FINE px. Carried the whole way, the fine part hung thin streaks off the join (check C3, playtest 2026-12-05).
FADE, FINE, BROAD = 64, 6, 31
def smooth(e, n):
    k = np.ones(n, np.float32) / n
    pad = np.pad(e, ((n // 2, n // 2), (0, 0)), mode='edge')
    return np.stack([np.convolve(pad[:, ch], k, mode='valid') for ch in range(3)], 1)
def heal(diff):  # diff: (along, 3) on the join line; returns (FADE, along, 3), row k is k + 1 px into the new tile
    broad = smooth(diff, BROAD)
    fine = smooth(diff, 5) - broad
    k = np.arange(FADE, dtype=np.float32)[:, None, None]
    return broad[None] * (1 - k / FADE) + fine[None] * np.clip(1 - k / FINE, 0, 1)
for c, r in done:
    for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nc, nr = c + dc, r + dr
        if not (0 <= nc < cols and 0 <= nr < rows) or (nc, nr) in done:
            continue
        if dc:
            edge = (c + 1) * TW - 1 if dc > 0 else c * TW
            ys = slice(r * TH, (r + 1) * TH)
            e = heal(canvas[ys, edge] - fixed[ys, edge])
            for k in range(FADE):
                x = edge + dc * (k + 1)
                result[ys, x] += e[k]
        else:
            edge = (r + 1) * TH - 1 if dr > 0 else r * TH
            xs = slice(c * TW, (c + 1) * TW)
            e = heal(canvas[edge, xs] - fixed[edge, xs])
            for k in range(FADE):
                y = edge + dr * (k + 1)
                result[y, xs] += e[k]
result = np.clip(result, 0, 255)
for c, r in done:
    box = (slice(r * TH, (r + 1) * TH), slice(c * TW, (c + 1) * TW))
    result[box] = canvas[box]
def step(a, b):
    return float(np.abs(a - b).mean())
for c, r in done:
    for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nc, nr = c + dc, r + dr
        if not (0 <= nc < cols and 0 <= nr < rows) or (nc, nr) in done:
            continue
        if dc:
            x = (c + 1) * TW if dc > 0 else c * TW
            ys = slice(r * TH, (r + 1) * TH)
            join = step(result[ys, x - 1], result[ys, x])
            near = np.mean([step(result[ys, x + k - 1], result[ys, x + k]) for k in (-6, -4, -2, 2, 4, 6)])
        else:
            y = (r + 1) * TH if dr > 0 else r * TH
            xs = slice(c * TW, (c + 1) * TW)
            join = step(result[y - 1, xs], result[y, xs])
            near = np.mean([step(result[y + k - 1, xs], result[y + k, xs]) for k in (-6, -4, -2, 2, 4, 6)])
        print(f'  join {(c, r)} -> {(nc, nr)}: step {join:.2f}, nearby {near:.2f}, ratio {join / max(near, 0.01):.2f}')
Image.fromarray(np.uint8(result)).save(sys.argv[3])
open(sys.argv[3] + '.edited', 'w').write(' '.join(f'{c},{r}' for c, r in sorted(edited)))
