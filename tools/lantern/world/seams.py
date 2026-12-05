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
result = fixed.copy()
FADE = 64
def smooth(e):
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16
    return np.stack([np.convolve(e[:, ch], k, mode='same') for ch in range(3)], 1)
ramp = (1 - np.arange(FADE, dtype=np.float32) / FADE)
for c, r in done:
    for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nc, nr = c + dc, r + dr
        if not (0 <= nc < cols and 0 <= nr < rows) or (nc, nr) in done:
            continue
        if dc:
            edge = (c + 1) * TW - 1 if dc > 0 else c * TW
            ys = slice(r * TH, (r + 1) * TH)
            e = smooth(canvas[ys, edge] - fixed[ys, edge])
            for k in range(FADE):
                x = edge + dc * (k + 1)
                result[ys, x] += e * ramp[k]
        else:
            edge = (r + 1) * TH - 1 if dr > 0 else r * TH
            xs = slice(c * TW, (c + 1) * TW)
            e = smooth(canvas[edge, xs] - fixed[edge, xs])
            for k in range(FADE):
                y = edge + dr * (k + 1)
                result[y, xs] += e * ramp[k]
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
