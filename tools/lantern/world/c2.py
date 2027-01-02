"""Check C2: a shipped world tile looks like its painting, with no 8 x 8 blocks.

Lossy WebP spends few bits on flat ground (water, snow, sky) and leaves it in little square blocks.
PSNR hardly sees this (a blocky sea still scores over 40 dB), so C2 also measures the blocks:
the mean brightness step across the lines of an 8 x 8 grid, over the mean step everywhere else
(steps on the 4-pixel lines in between are left out, since WebP also cuts there). A clean picture
scores about 1; a blocky one 2 or more. The whole tile is scored, and every 128 x 128 square of it,
so one blocky lake in a busy tile still counts.

tests/unit/tiles.test.ts measures the shipped tiles the same way; keep the two in step.
Squares a person looked at and found to be real painted edges are listed in c2-seen.json and not judged.
"""
import json, os
import numpy as np
from PIL import Image

# Limits for a shipped tile. build.py aims under these with a margin, the tests hold every tile to them.
MAX_BLOCKS = 1.4         # whole tile
MAX_BLOCKS_SQUARE = 1.6  # worst 128 x 128 square
MIN_PSNR = 42.0          # dB against the painting (audit.py only: the app does not ship the paintings)
BUSY = {'c4r2': 40.0}    # dB, tiles a person looked at that are full of small leaves: no blocks, but 42 dB would take a lossless file
SQUARE = 128
SEEN = {k: {(x, y) for x, y, _ in v} for k, v in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'c2-seen.json'))).items() if k[0] != '$'}


def luma(rgb: np.ndarray) -> np.ndarray:
    return rgb[..., :3].astype(np.float64) @ np.array([0.299, 0.587, 0.114])


def _ratio(steps: np.ndarray, eps: float) -> float:
    line = (np.arange(len(steps)) + 1) % 8  # steps[i] is the step from pixel i to pixel i + 1
    return float((steps[line == 0].mean() + eps) / (steps[(line != 0) & (line != 4)].mean() + eps))


def blocks(y: np.ndarray, eps: float = 0.1) -> float:
    across = np.abs(np.diff(y, axis=1)).mean(axis=0)
    down = np.abs(np.diff(y, axis=0)).mean(axis=1)
    return (_ratio(across, eps) + _ratio(down, eps)) / 2


def worst_square(y: np.ndarray, seen=()) -> float:
    h, w = y.shape
    return max(blocks(y[j:j + SQUARE, i:i + SQUARE], eps=0.5) for j in range(0, h - SQUARE + 1, SQUARE) for i in range(0, w - SQUARE + 1, SQUARE) if (i, j) not in seen)


def psnr(a: np.ndarray, b: np.ndarray) -> float:
    mse = ((a.astype(np.float64) - b.astype(np.float64)) ** 2).mean()
    return float('inf') if mse == 0 else float(10 * np.log10(255 ** 2 / mse))


def rgb(path_or_image) -> np.ndarray:
    im = path_or_image if isinstance(path_or_image, Image.Image) else Image.open(path_or_image)
    return np.asarray(im.convert('RGB'))


def score(tile: np.ndarray, painting: np.ndarray | None = None, name: str = '') -> dict:
    y = luma(tile)
    out = {'blocks': blocks(y), 'square': worst_square(y, SEEN.get(name, ()))}
    if painting is not None:
        out['psnr'] = psnr(tile, painting)
    return out


def passes(s: dict, margin: float = 0.0, name: str = '') -> bool:
    return s['blocks'] <= MAX_BLOCKS - margin and s['square'] <= MAX_BLOCKS_SQUARE - margin and s.get('psnr', MIN_PSNR) >= BUSY.get(name, MIN_PSNR)
