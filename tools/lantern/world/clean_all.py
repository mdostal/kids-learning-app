"""Clean-up pass over every new tile: remove writing (and living animals), keep everything else.
The model's picture is used only where it really changed something, and never within 48 px of a tile edge, so joins stay exact."""
import glob, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs('clean/in', exist_ok=True); os.makedirs('clean/out', exist_ok=True); os.makedirs('clean/done', exist_ok=True)
names = sorted(os.path.basename(f)[:-4] for f in glob.glob('tiles/*.png') if os.path.basename(f) != '0_0.png')
def one(name):
    src = f'clean/in/{name}.png'
    Image.open(f'tiles/{name}.png').convert('RGB').save(src)
    out = f'clean/out/t{name}-01.jpg'
    if not os.path.exists(out):
        subprocess.run([os.path.join(HERE, 'gen.sh'), 'gemini-3-pro-image', os.path.join(HERE, 'clean-prompt.txt'), '1K', 'clean/out', f't{name}', src], capture_output=True)
    if not os.path.exists(out):
        return name, None
    A = np.asarray(Image.open(src), np.float32)
    B = np.asarray(Image.open(out).convert('RGB').resize((1376, 768), Image.LANCZOS), np.float32)
    B -= (B - A).reshape(-1, 3).mean(0)
    d = np.abs(A - B).mean(2)
    m = np.asarray(Image.fromarray(np.uint8((d > 28) * 255)).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(6)), np.float32) / 255
    m[:48] = 0; m[-48:] = 0; m[:, :48] = 0; m[:, -48:] = 0
    share = float((m > 0.5).mean()) * 100
    if share > 12:   # the model repainted too much: keep the original and flag it
        Image.open(src).save(f'clean/done/{name}.png'); return name, -share
    Image.fromarray(np.uint8(A * (1 - m[..., None]) + np.clip(B, 0, 255) * m[..., None])).save(f'clean/done/{name}.png')
    return name, share
with ThreadPoolExecutor(5) as pool:
    for name, share in pool.map(one, names):
        print(name, 'FAILED' if share is None else ('KEPT ORIGINAL %.1f%%' % -share if share < 0 else '%.1f%%' % share), flush=True)
