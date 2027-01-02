"""Check C2 for every shipped world tile against the painting it was built from.

usage: audit.py [<working tiles dir> [<public/assets/lantern/worlds>]]
The working dir is the one build.py read (<col>_<row>.png). It defaults to $LANTERN_TILES, then to
/pantheon/scratch/kids-learning-app/paint/tiles (the paintings are not in the repo; they live on dragon).
The worlds dir defaults to this repo's. Exits 2 when the paintings are not there. Prints one line per tile and exits 1 when any
tile is missing, blocky, or too far from its painting (limits in c2.py). A painting that is blocky itself
is named too: re-encoding cannot fix that, it has to be painted again.
"""
import glob, os, sys
import c2

HERE = os.path.dirname(os.path.abspath(__file__))
src = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('LANTERN_TILES', '/pantheon/scratch/kids-learning-app/paint/tiles')
worlds = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', '..', 'public', 'assets', 'lantern', 'worlds')
if not glob.glob(os.path.join(src, '*.png')):
    print(f'no paintings in {src}: pass the working tiles dir or set LANTERN_TILES'); sys.exit(2)
bad = []
for path in sorted(glob.glob(os.path.join(src, '*.png'))):
    c, r = (int(v) for v in os.path.basename(path)[:-4].split('_'))
    if (c, r) == (0, 0):
        continue
    name = f'c{c}r{r}'
    shipped = os.path.join(worlds, 'tiles', f'{name}.webp')
    if not os.path.exists(shipped):
        bad.append(name); print(name, 'MISSING'); continue
    painting = c2.rgb(path)
    s = c2.score(c2.rgb(shipped), painting, name)
    p = c2.score(painting, name=name)
    ok = c2.passes(s, name=name)
    note = '' if c2.passes(p) else '  (the painting itself is blocky)'
    print(f"{name} {'ok  ' if ok else 'FAIL'} psnr {s['psnr']:.1f} blocks {s['blocks']:.2f} square {s['square']:.2f}"
          f" | painting blocks {p['blocks']:.2f} square {p['square']:.2f}{note}")
    if not ok:
        bad.append(name)
print(f"{len(bad)} failing: {' '.join(bad)}" if bad else 'C2 ok: every tile is close to its painting with no 8 x 8 blocks')
sys.exit(1 if bad else 0)
