"""Paint one 4x4 window of world tiles from the finished tiles in tiles/ and the whole-world plan (GRID=2: a 2x2 window at 2K).

usage: paint.py <col0> <row0> [take] [words file]     writes out/w<col0>_<row0>[-take]/: canvas, plan crop, prompt, painted picture,
joined picture (finished tiles pasted back, joins healed), the new cells, and a preview with the grid drawn on.
Nothing goes into tiles/ until accept.py is run on the folder.
"""
import json, math, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
from PIL import Image, ImageDraw
TW, TH = 1376, 768
N = int(os.environ.get('GRID', '4'))
# The whole-world plan picture and where its tiles are (kept with the planning notes, outside the repo).
PLAN = os.environ.get('WORLD_PLAN', 'plan/world-map-v0-4k.jpg')
MAP = json.load(open(os.environ.get('WORLD_PLAN_MAP', 'plan/plan-mapping.json')))
c0, r0 = int(sys.argv[1]), int(sys.argv[2])
take = sys.argv[3] if len(sys.argv) > 3 else ''
name = f'w{c0}_{r0}' + (f'-{take}' if take else '')
out = f'out/{name}'
os.makedirs(out, exist_ok=True)
# A rerun starts clean: never pick up a picture, cells or stitched tiles from an earlier run of this window.
import glob, hashlib, shutil
for f in glob.glob(f'{out}/painted-01.*'): os.remove(f)
for d in ('cells', 'edited'): shutil.rmtree(f'{out}/{d}', ignore_errors=True)
subprocess.run([sys.executable, os.path.join(HERE, 'window.py'), str(c0), str(r0), f'{out}/canvas.png'], check=True, capture_output=True)
done = [tuple(int(v) for v in s.split(',')) for s in open(f'{out}/canvas.png.cells').read().split()]
assert len(done) >= N * N // 4, f'only {len(done)} finished cells: a quarter of the window must be finished'
assert len(done) < N * N, 'every cell of this window is already finished'
# With a 2 x 2 window and a single empty cell the painter shrinks the whole scene into that cell.
assert N > 2 or len(done) <= 2, 'a 2 x 2 window needs at least two empty cells'

# The plan for this window: the same 4x4 cells cut from the whole-world plan (2x scale of the mapping).
plan = Image.open(PLAN)
tw, th = MAP['tile_px'][0] * 2, MAP['tile_px'][1] * 2
ox, oy = MAP['origin_px'][0] * 2, MAP['origin_px'][1] * 2
x0 = ox + (c0 - MAP['origin_tile'][0]) * tw
y0 = oy + (r0 - MAP['origin_tile'][1]) * th
plan.crop((round(x0), round(y0), round(x0 + N * tw), round(y0 + N * th))).resize((1376 * 2, 768 * 2), Image.LANCZOS).save(f'{out}/plan.jpg', quality=90)

# Words: where the empty cells are, and which lands they belong to (from the plan's directions).
empty = [(cx, cy) for cx in range(N) for cy in range(N) if (cx, cy) not in done]
def side(cells):
    xs = [c for c, _ in cells]; ys = [r for _, r in cells]
    parts = []
    L = N - 1
    if max(ys) - min(ys) < L or max(xs) - min(xs) < L:
        if min(ys) == 0 and max(ys) < L: parts.append('top')
        if max(ys) == L and min(ys) > 0: parts.append('bottom')
        if min(xs) == 0 and max(xs) < L: parts.append('left')
        if max(xs) == L and min(xs) > 0: parts.append('right')
    return ' and '.join(parts) or 'outer'
filled_share = len(done) / (N * N)
where = (f'The finished part is about {round(filled_share * 100)}% of the canvas; the empty part is the {side(empty)} '
         f'{"part" if len(empty) < N * N else ""} of the canvas ({len(empty)} of {N * N} equal cells in a {N} by {N} grid).')
LANDS = [  # (angle in degrees, 0 = east, counter-clockwise; north is up), description
    (90, 'the Great Pine Wilds and, further north, a lakeland of many small blue lakes among birch trees with little red wooden cabins, jetties and rowing boats'),
    (135, 'steep snowy mountains cut by deep blue fjords, red boathouses at the water, a dark timber hall with a stepped roof'),
    (180, 'the Cloud Mountains: high soft snowy peaks, mountain huts, rope bridges, mist in the valleys'),
    (45, 'the Sunstone Desert: wide dunes, sandstone mesas and rock bridges, a green oasis with palms, clay ovens'),
    (0, 'Lighthouse Bay opening into a calm teal sea dotted with small sunny islands of white cube houses with blue domes, olive groves and a tiny stone theatre'),
    (-40, 'a warm coast of terraced lemon groves, a hill town with terracotta roofs and a bell tower, fishing boats, a small smoking volcano island offshore'),
    (-90, 'rolling market farmland, then a valley of courtyards glowing with rows of little clay oil lamps, marigold garlands, coloured patterns on the ground and a stepped stone pool'),
    (-112, 'a river valley with a tall tiered pagoda, a round moon bridge, tea terraces on the hills and a street of red paper lanterns'),
    (-135, 'a quiet garden land: a koi pond with stepping stones, a red gate by a small shrine, steaming hot-spring pools among rocks, an old thatched wooden farmhouse, maple and cherry trees, a slender red lattice tower'),
    (-160, 'gentle hills with a village of curved grey-tiled roofs round courtyards, rows of big brown clay jars, a small stone pagoda and persimmon trees'),
]
ecx = sum(c0 + cx + 0.5 for cx, _ in empty) / len(empty) - 0.5
ecy = sum(r0 + cy + 0.5 for _, cy in empty) / len(empty) - 0.5
ang = math.degrees(math.atan2(-ecy * TH, ecx * TW))
near = sorted(LANDS, key=lambda l: abs((l[0] - ang + 180) % 360 - 180))[:2]
what = ('The second image is the rough plan of the whole world cut to this same canvas: paint in the empty part what the plan shows there, '
        'in the same places, but in the finished paint\'s style and at the finished paint\'s scale (the plan is small and blurry; take only what goes where from it, never its look or its scale). '
        'In the plan every building, tree and boat is drawn about three times too big. In the painting they are exactly the size of the finished ones: a house is about one tenth of a cell wide, a tree about one twentieth. '
        f'This part of the world is {near[0][1]}; where it meets the neighbouring land it blends gradually into {near[1][1]}.')
words = sys.argv[4] if len(sys.argv) > 4 else ''
if words:  # words only: no plan picture (the plan draws things too big for some lands)
    what = open(words).read().strip() + (' Every building, tree and boat is exactly the size of the finished ones: a house is about one tenth of a cell wide, a tree about one twentieth.' if N == 4 else ' Every building, tree, bridge and boat is exactly the size of the finished ones right beside it; nothing new is bigger than a finished cottage.')
prompt = open(os.path.join(HERE, 'common.txt')).read().replace('WHERE', where).replace('WHAT', what)
open(f'{out}/prompt.txt', 'w').write(prompt)
# What each finished tile looked like when this window was painted, so accept.py can refuse stitched tiles that no longer fit.
sums = {f'{c0 + c}_{r0 + r}': hashlib.sha1(open(f'tiles/{c0 + c}_{r0 + r}.png', 'rb').read()).hexdigest() for c, r in done}
json.dump({'c0': c0, 'r0': r0, 'done': done, 'finished': sums, 'angle': round(ang), 'lands': [n[1][:40] for n in near]}, open(f'{out}/window.json', 'w'))
refs = [f'{out}/canvas.png'] + ([] if words else [f'{out}/plan.jpg'])
r = subprocess.run(['sh', os.path.join(HERE, 'gen.sh'), 'gemini-3-pro-image', f'{out}/prompt.txt', '4K' if N == 4 else '2K', out, 'painted', *refs], capture_output=True, text=True)
if not os.path.exists(f'{out}/painted-01.jpg') and not os.path.exists(f'{out}/painted-01.png'):
    sys.exit(f'no picture: {r.stdout[-500:]} {r.stderr[-500:]}')
painted = f'{out}/painted-01.jpg' if os.path.exists(f'{out}/painted-01.jpg') else f'{out}/painted-01.png'
s = subprocess.run([sys.executable, os.path.join(HERE, 'seams.py'), f'{out}/canvas.png', painted, f'{out}/joined.png', *[f'{c},{r}' for c, r in done]], capture_output=True, text=True, check=True)
open(f'{out}/seams.txt', 'w').write(s.stdout)
joined = Image.open(f'{out}/joined.png')
os.makedirs(f'{out}/cells', exist_ok=True)
for cx, cy in empty:
    joined.crop((cx * TW, cy * TH, (cx + 1) * TW, (cy + 1) * TH)).save(f'{out}/cells/{c0 + cx}_{r0 + cy}.png')
# finished tiles the stitch changed (only inside, near a join with a new tile; their other edges are untouched)
os.makedirs(f'{out}/edited', exist_ok=True)
for s_ in open(f'{out}/joined.png.edited').read().split():
    cx, cy = map(int, s_.split(','))
    joined.crop((cx * TW, cy * TH, (cx + 1) * TW, (cy + 1) * TH)).save(f'{out}/edited/{c0 + cx}_{r0 + cy}.png')
prev = joined.resize((1376, 768), Image.LANCZOS)
d = ImageDraw.Draw(prev)
cw, ch = 1376 // N, 768 // N
for i in range(1, N):
    d.line([(i * cw, 0), (i * cw, 768)], fill=(255, 0, 255), width=1)
    d.line([(0, i * ch), (1376, i * ch)], fill=(255, 0, 255), width=1)
for cx, cy in done:
    d.rectangle([cx * cw + 2, cy * ch + 2, cx * cw + cw - 2, cy * ch + ch - 2], outline=(0, 255, 255), width=2)
prev.save(f'{out}/preview.jpg', quality=85)
ratios = [float(l.rsplit('ratio', 1)[1]) for l in s.stdout.splitlines() if 'ratio' in l]
print(name, 'joins max %.2f mean %.2f' % (max(ratios), sum(ratios) / len(ratios)) if ratios else 'no joins', flush=True)
