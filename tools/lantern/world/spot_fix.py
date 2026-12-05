"""Remove one small thing from a tile: the painter edits the whole tile, only a feathered box round the spot is kept.
usage: spot_fix.py <tile name> <x> <y> <half box px> "<what to remove and what to paint instead>" """
import os, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
name, x, y, hb, what = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
out = f'out/fix-{name}'; os.makedirs(out, exist_ok=True)
src = f'tiles/{name}.png'
open(f'{out}/prompt.txt', 'w').write(f'Edit this picture and change one thing only: {what}. Everything else stays exactly as it is: same buildings, trees, paths, water, light, camera, size and position of everything.')
subprocess.run(['sh', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen.sh'), 'gemini-3-pro-image', f'{out}/prompt.txt', '2K', out, 'fix', src], capture_output=True)
A = np.asarray(Image.open(src).convert('RGB'), np.float32)
B = np.asarray(Image.open(f'{out}/fix-01.jpg' if os.path.exists(f'{out}/fix-01.jpg') else f'{out}/fix-01.png').convert('RGB').resize((1376, 768), Image.LANCZOS), np.float32)
B -= (B - A).reshape(-1, 3).mean(0)
m = np.zeros((768, 1376), np.float32); m[max(0, y - hb):y + hb, max(0, x - hb):x + hb] = 255
m = np.asarray(Image.fromarray(np.uint8(m)).filter(ImageFilter.GaussianBlur(hb / 4)), np.float32)[..., None] / 255
Image.fromarray(np.uint8(np.clip(A * (1 - m) + B * m, 0, 255))).save(f'{out}/fixed.png')
Image.fromarray(np.uint8(np.clip(np.concatenate([A, A * (1 - m) + B * m], 1), 0, 255))[max(0, y - 2 * hb):y + 2 * hb]).save(f'{out}/compare.jpg')
print('done', out)
