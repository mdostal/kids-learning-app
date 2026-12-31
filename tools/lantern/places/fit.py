"""Fit a painting to 2360x1640: resize to 2360 wide, fill the top from the ceiling's edge. usage: fit.py in out.webp"""
import sys
from PIL import Image, ImageFilter
if len(sys.argv) != 3 or not sys.argv[2].endswith('.webp'):
    sys.exit(__doc__)
im = Image.open(sys.argv[1]).convert('RGB')
W, H = 2360, 1640
h = round(im.height * W / im.width)
im = im.resize((W, h), Image.LANCZOS)
pad = H - h
out = Image.new('RGB', (W, H))
out.paste(im, (0, pad))
if pad > 0:
    strip = im.crop((0, 0, W, 6)).resize((W, pad), Image.BILINEAR).filter(ImageFilter.GaussianBlur(4))
    out.paste(strip, (0, 0))
out.save(sys.argv[2], 'WEBP', quality=90, method=6)  # 90: below it skies break into blocks (t-136)
small = out.resize((1180, 820), Image.LANCZOS)
small.save(sys.argv[2].replace('.webp', '-design.png'))
print(sys.argv[2], 'from', im.size, 'pad', pad)
