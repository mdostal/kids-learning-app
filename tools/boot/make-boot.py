#!/usr/bin/env python3
"""The loading screen (docs/dev.md "The loading screen"): cuts its pictures out of the game's own art and
writes them, with its styles, script and markup, between the boot marks of index.html.

    python3 tools/boot/make-boot.py            # needs Pillow and ffmpeg

Run it again when the opening clip, the guide's sprite, home-props.webp or this file changes. No new art:
  view   first frame of arrival/lantern-hollow.mp4, so the window's view IS where the opening clip starts
  guide  plush/lantern.webp, pose 0 (facing the child, like the native start picture)
  wood   places/dress-up-house.webp, a bare stretch of its cabin wall
  light  props/home-props.webp, the lantern of the lit lamp post
"""
import base64
import io
import re
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'public/assets/lantern'


def data(im: Image.Image, quality: int, name: str) -> str:
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=quality, method=6, alpha_quality=60)
    print(f'{name}: {im.width}x{im.height}, {len(out.getvalue())} bytes')
    return 'data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode()


frame = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(ART / 'arrival/lantern-hollow.mp4'), '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], capture_output=True, check=True).stdout
VIEW = data(Image.open(io.BytesIO(frame)).convert('RGB').resize((620, 431), Image.LANCZOS), 33, 'view')
GUIDE = data(Image.open(ART / 'plush/lantern.webp').convert('RGBA').crop((14, 8, 242, 310)).resize((174, 230), Image.LANCZOS), 58, 'guide')
props = Image.open(ART / 'props/home-props.webp').convert('RGBA')
LIGHT = data(props.crop((4 * 192 + 88, 2 * 192 + 58, 4 * 192 + 144, 2 * 192 + 138)), 62, 'light')

wall = Image.open(ART / 'places/dress-up-house.webp').convert('RGB')
WOOD = data(wall.crop((round(wall.width * 0.53), round(wall.height * 0.115), round(wall.width * 0.6), round(wall.height * 0.52))).resize((180, 260), Image.LANCZOS), 40, 'wood')

css = (ROOT / 'tools/boot/boot.css').read_text().replace('VIEW', VIEW).replace('GUIDE', GUIDE).replace('LIGHT', LIGHT).replace('WOOD', WOOD)
css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
css = re.sub(r'\s*\n\s*', '', css)
html = re.sub(r'\n\s*', '', (ROOT / 'tools/boot/boot.html').read_text())

page = (ROOT / 'index.html').read_text()
js = re.sub(r'/\*.*?\*/|^\s*//[^\n]*', '', (ROOT / 'tools/boot/boot.js').read_text(), flags=re.S | re.M)
js = re.sub(r'\s*\n\s*', ' ', js).strip()

for mark, block in (('css', f'<style>{css}</style>'), ('js', f'<script>{js}</script>'), ('html', html)):
    page, n = re.subn(rf'(<!-- boot:{mark}[^>]*-->\n).*?(\n\s*<!-- /boot:{mark} -->)', lambda m: m[1] + '    ' + block + m[2], page, flags=re.S)
    assert n == 1, f'no boot:{mark} marks in index.html'
    print(f'{mark}: {len(block)} bytes')
(ROOT / 'index.html').write_text(page)
