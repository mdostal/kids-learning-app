"""An outpainting canvas: finished tiles at full size, the empty cells a soft out-of-focus smear of their finished neighbours (no hard edges for the painter to read as panels).

usage: make_canvas.py <cols> <rows> <out.png> "c,r=path" ...   (cells counted from the canvas's top-left)
"""
import sys
import numpy as np
from PIL import Image, ImageFilter
TW, TH = 1376, 768
cols, rows, out = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
done = {tuple(int(v) for v in a.split('=')[0].split(',')): a.split('=')[1] for a in sys.argv[4:]}
W, H = cols * TW, rows * TH
canvas = np.zeros((H, W, 3), np.float32)
weight = np.zeros((H, W, 1), np.float32)
for (c, r), path in done.items():
    tile = np.asarray(Image.open(path).convert('RGB').resize((TW, TH), Image.LANCZOS), np.float32)
    canvas[r * TH:(r + 1) * TH, c * TW:(c + 1) * TW] = tile
    weight[r * TH:(r + 1) * TH, c * TW:(c + 1) * TW] = 1
# fill the empty cells by spreading the finished pixels outwards (repeated blur of colour * weight)
fill, w = canvas.copy(), weight.copy()
small = (W // 16, H // 16)
f = Image.fromarray(np.uint8(fill)).resize(small, Image.BOX)
m = Image.fromarray(np.uint8(w[..., 0] * 255)).resize(small, Image.BOX)
fa, ma = np.asarray(f, np.float32) * (np.asarray(m, np.float32)[..., None] / 255), np.asarray(m, np.float32) / 255
for radius in (4, 12, 40, 120):
    fb = np.asarray(Image.fromarray(np.uint8(np.clip(fa, 0, 255))).filter(ImageFilter.GaussianBlur(radius)), np.float32)
    mb = np.asarray(Image.fromarray(np.uint8(ma * 255)).filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255
    est = fb / np.maximum(mb[..., None], 1e-3)
    hole = (ma < 0.02)[..., None] & (mb[..., None] > 0.02)
    fa = np.where(hole, est, fa); ma = np.where(hole[..., 0], 1.0, ma)
smear = Image.fromarray(np.uint8(np.clip(np.where((ma < 0.02)[..., None], 235, fa), 0, 255))).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
result = np.where(weight > 0, canvas, np.asarray(smear, np.float32))
Image.fromarray(np.uint8(result)).save(out)
print(out, (W, H))
