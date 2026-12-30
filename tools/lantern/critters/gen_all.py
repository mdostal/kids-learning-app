"""Paint every peek-a-boo critter for the lantern look (PANT-2051).
usage: gen_all.py <outdir> [critter...]   (key: GEMINI_API_KEY; references: the home map and a sign)
Each critter is painted once at 1K, 1:1, on flat magenta, then keyed by key.py."""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', '..', 'public', 'assets', 'lantern')
REFS = [os.path.join(ROOT, 'worlds', 'winter-isometric-map.jpg'), os.path.join(ROOT, 'signs', 'calm.webp')]
out, *only = sys.argv[1:]
critters = json.load(open(os.path.join(HERE, 'critters.json')))
template = open(os.path.join(HERE, 'prompt.txt')).read()
os.makedirs(out, exist_ok=True)
for name, desc in critters.items():
    if only and name not in only: continue
    pf = os.path.join(out, f'{name}.txt')
    open(pf, 'w').write(template.replace('{critter}', desc))
    subprocess.run([sys.executable, os.path.join(HERE, '..', 'places', 'gen.py'), pf, os.path.join(out, f'{name}.png'), '1K', *REFS],
                   env={**os.environ, 'ASPECT': '1:1'}, check=False)
