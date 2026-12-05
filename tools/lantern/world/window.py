"""Build an outpainting canvas for a 4x4 window of world cells from the finished tiles in tiles/.
usage: window.py <col0> <row0> <out.png>   prints the finished cells in canvas coordinates"""
import os, subprocess, sys
N = int(os.environ.get('GRID', '4'))
c0, r0, out = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
args, cells = [], []
for cx in range(N):
    for cy in range(N):
        p = f'tiles/{c0 + cx}_{r0 + cy}.png'
        if os.path.exists(p):
            args.append(f'{cx},{cy}={p}'); cells.append(f'{cx},{cy}')
subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_canvas.py'), str(N), str(N), out, *args], check=True)
open(out + '.cells', 'w').write(' '.join(cells))
