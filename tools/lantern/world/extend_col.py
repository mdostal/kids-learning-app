"""Open a new column of tiles beside finished ones: new paint for the new tiles, and only named spots of the finished ones.

usage (from the working folder that holds tiles/ and restored2x/):
  extend_col.py sketch                 the block with the strips of PATHS cut out in pink and its paths as plain bands,
                                       the source of every window, and mask.png: what may change
  extend_col.py paint [takes] --limit <dollars> [--price <dollars>] [--dry]
                                       paint every window `takes` times (default 3), 4K each. Every picture sent counts at
                                       --price (default 0.27), also over several runs (<out>/spent.json); the one that would
                                       pass the limit is not sent. --dry sends nothing: look at the windows and prompt.txt first
  extend_col.py compose <r=take>..     one picture from one take per window, named by its upper row, e.g. -1=2 0=1 1=3
                                       writes <out>/master.png, after.jpg, cuts.jpg and all tiles to extended/ and extended2x/

The block is columns C0 and C0 + 1 (C0 default -2), rows R0..R1 (default -1..2). Its windows are 2 x 2 tiles, top to bottom,
each one row further down. OUT (default out/col<C0>) is the folder for the work. PATHS (default <OUT>/paths.json) names a JSON file:
{"paths": [{"name": "...", "points": [[x, y], ...], "width": 78}],
 "gaps": [[x0, y0, x1, y1], ...],     strips to cut out in pink; no join is cut out unasked
 "repairs": [[x0, y0, x1, y1], ...],  parts of a finished tile to take from the paint; not cut out, so say in the prompt what is wrong
 "new": [[c, r], ...]}                the tiles that are new paint; every other tile is kept
in block pixels at tile size from the block's top left. Each of the four may be missing.

The prompt is <OUT>/prompt.txt, written with the words of extend_row.py when it is not there; <OUT>/w<c>_<r>/prompt.txt, if
there is one, goes before it for that window.

How it differs from extend_row.py: a finished tile changes only inside the mask, and every pixel outside it is the old one. A new
tile is the paint whole, and its small tile is made from the large one, so both show the same land.
"""
import argparse, fcntl, json, math, os, subprocess, sys, threading
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import extend_row as er
import restore_block as rb
from restore_block import S

GROW = 16  # px at tile size the mask reaches past a strip, band or repair; the soft edge between old and new lies in there
FULL, SOFT = 9, 7  # of these, px that are all paint and half the width of the fade; together GROW
KEYS = ('paths', 'gaps', 'repairs', 'new')


class Job:
    """One column to open: the block, the folder for the work and what the paths file asks for."""

    def __init__(self, c0, r0, r1, out, plan, tw=rb.TW, th=rb.TH):
        if r1 <= r0:
            sys.exit(f'rows {r0}..{r1}: a window needs two rows')
        self.c0, self.r0, self.r1, self.out, self.tw, self.th = c0, r0, r1, out, tw, th
        self.cells = [(c, r) for r in range(r0, r1 + 1) for c in (c0, c0 + 1)]
        self.windows = list(range(r0, r1))  # each named by its upper row
        self.size = (2 * tw, (r1 - r0 + 1) * th)
        with open(plan) as f:
            self.plan = json.load(f)
        if set(self.plan) - set(KEYS):  # a misspelt key would be paid for before anyone saw it
            sys.exit(f'{plan}: unknown {sorted(set(self.plan) - set(KEYS))}; the keys are {KEYS}')
        self.paths, self.gaps, self.repairs, new = (self.plan.get(k, []) for k in KEYS)
        self.new = [tuple(c) for c in new]
        for x0, y0, x1, y1 in self.gaps + self.repairs:
            if not (0 <= x0 < x1 <= self.size[0] and 0 <= y0 < y1 <= self.size[1]):
                sys.exit(f'{plan}: {[x0, y0, x1, y1]} does not lie in the block of {self.size[0]} x {self.size[1]} px')
        if set(self.new) - set(self.cells):
            sys.exit(f'{plan}: new tiles {sorted(set(self.new) - set(self.cells))} are not in the block')

    def wdir(self, r):
        return f'{self.out}/w{self.c0}_{r}'

    def cell(self, c, r, size=1):
        """Where a tile lies in a block picture of `size` times the tile size."""
        x, y = (c - self.c0) * self.tw * size, (r - self.r0) * self.th * size
        return slice(y, y + self.th * size), slice(x, x + self.tw * size)


def tile(job, c, r, size=1):
    p = f'restored2x/{c}_{r}.png'
    old = size == 1 or not os.path.exists(p)
    im = Image.open(f'tiles/{c}_{r}.png' if old else p).convert('RGB')
    want = (job.tw, job.th) if old else (job.tw * S, job.th * S)
    if im.size != want:
        sys.exit(f'{"tiles" if old else "restored2x"}/{c}_{r}.png is {im.size}, not {want}')
    return im if im.width == job.tw * size else im.resize((job.tw * size, job.th * size), Image.LANCZOS)


def block(job, size=1):
    a = np.zeros((job.size[1] * size, job.size[0] * size, 3), np.uint8)
    for c, r in job.cells:
        a[job.cell(c, r, size)] = tile(job, c, r, size)
    return a


def total(a, n):
    """For each place the sum over the square that reaches n px to every side of it."""
    for _ in (0, 1):
        run = np.cumsum(np.pad(a.astype(np.int32), ((n + 1, n), (0, 0))), 0)
        a = (run[2 * n + 1:] - run[:-2 * n - 1]).T
    return a


def band(job):
    d = Image.new('L', job.size, 0)
    draw = ImageDraw.Draw(d)
    for path in job.paths:
        w = path['width']
        for x, y in er.along(path['points'], 6):
            draw.ellipse((x - w * .62, y - w * .4, x + w * .62, y + w * .4), fill=235)
    return d


def named(job):
    """True where a strip, a band or a repair lies."""
    a = np.asarray(band(job)) > 0
    for x0, y0, x1, y1 in job.gaps + job.repairs:
        a[y0:y1, x0:x1] = True
    return a


def share(job):
    """How much of the paint each pixel takes, 0 to 1: all in the named parts and the new tiles, fading out inside the mask."""
    a = total(total(named(job), FULL) > 0, SOFT) / np.float32((2 * SOFT + 1) ** 2)
    for c, r in job.new:
        a[job.cell(c, r)] = 1
    return a


def takes_of(job):
    return [f'{job.wdir(r)}/{f}' for r in job.windows if os.path.isdir(job.wdir(r))
            for f in os.listdir(job.wdir(r)) if f.startswith('take')]


def sketch(job):
    before = block(job)
    ground = np.asarray(Image.fromarray(before).filter(ImageFilter.GaussianBlur(12)), float)
    earth = np.where((ground.min(2) > 150)[..., None], np.array([176, 176, 190.]), np.array([150, 128, 84.]))
    im = before.copy()
    for x0, y0, x1, y1 in job.gaps:
        im[y0:y1, x0:x1] = er.PINK
    a = np.asarray(band(job).filter(ImageFilter.GaussianBlur(4)), float)[..., None] / 255
    im = np.uint8(im * (1 - a) + earth * a)
    # The takes on disk were painted from the sketch that is there: never swap it under them. A new mask is fine.
    if takes_of(job) and not (os.path.exists(f'{job.out}/sketch.png') and np.array_equal(np.asarray(Image.open(f'{job.out}/sketch.png')), im)):
        sys.exit(f'{job.out} holds takes that were painted from another sketch: move them away or use another OUT')
    os.makedirs(job.out, exist_ok=True)
    Image.fromarray(before).save(f'{job.out}/before.png')
    Image.fromarray(im).save(f'{job.out}/sketch.png')
    mask = total(named(job), GROW) > 0
    for c, r in job.new:
        mask[job.cell(c, r)] = True
    Image.fromarray(np.uint8(mask) * 255).save(f'{job.out}/mask.png')
    for r in job.windows:
        os.makedirs(job.wdir(r), exist_ok=True)
        y = (r - job.r0) * job.th
        Image.fromarray(im[y:y + 2 * job.th]).save(f'{job.wdir(r)}/source.png')
    with open(f'{job.out}/sketched.json', 'w') as f:
        json.dump(job.plan, f)
    for c, r in job.cells:
        if (c, r) in job.new:
            continue
        m = mask[job.cell(c, r)]
        print(f'kept tile {c},{r}: {m.mean():.1%} may change')
        for side, there, line in (('top', r == job.r0, m[0]), ('bottom', r == job.r1, m[-1]), ('left', c == job.c0, m[:, 0]), ('right', c > job.c0, m[:, -1])):
            if there and line.any():
                at = np.nonzero(line)[0]
                print(f'  the mask reaches its {side} edge at {at[0]}..{at[-1]} px: look at the join with the tile beyond the block')
    print('wrote', f'{job.out}/sketch.png', f'{job.out}/mask.png')


def same_plan(job):
    p = f'{job.out}/sketched.json'
    if not os.path.exists(p) or json.load(open(p)) != job.plan:
        sys.exit(f'the paths file is not the one {job.out}/sketch.png was made from: run sketch again')


def send(prompt_file, source, folder):
    """One paid picture: gen.sh paints `source` at 4K into `folder`. Returns the picture's path, or None when none came."""
    os.makedirs(folder, exist_ok=True)
    places = [f'{folder}/take-01.{e}' for e in ('jpg', 'png')]
    for p in places:  # a picture from an earlier call must not pass for this one
        if os.path.exists(p):
            os.remove(p)
    r = subprocess.run(['sh', os.path.join(rb.HERE, 'gen.sh'), 'gemini-3-pro-image', prompt_file, '4K', folder, 'take', source], capture_output=True, text=True)
    got = next((p for p in places if os.path.exists(p)), None)
    if not got:
        print(f'no picture: {r.stdout[-500:]} {r.stderr[-500:]}')
    return got


def spent(job):
    """What was sent so far: {"pictures": n, "dollars": sum}."""
    p = f'{job.out}/spent.json'
    if not os.path.exists(p):
        return {'pictures': 0, 'dollars': 0}
    with open(p) as f:
        return json.load(f)


def spend(job, price):
    """Write one more picture down, before it is sent. Returns its number."""
    s = spent(job)
    s = {'pictures': s['pictures'] + 1, 'dollars': round(s['dollars'] + price, 6)}
    with open(f'{job.out}/spent.json.new', 'w') as f:
        json.dump(s, f)
    os.replace(f'{job.out}/spent.json.new', f'{job.out}/spent.json')
    return s['pictures']


def paint(job, takes=3, limit=None, price=0.27, dry=False):
    if not dry and (limit is None or not math.isfinite(limit)):
        sys.exit('painting costs money: name the most it may cost with --limit <dollars>, or use --dry')
    if not (math.isfinite(price) and price > 0):
        sys.exit('--price must be more than 0')
    if all(os.path.exists(f'{job.wdir(r)}/source.png') for r in job.windows):
        same_plan(job)
    else:
        sketch(job)
    if not os.path.exists(f'{job.out}/prompt.txt'):
        with open(f'{job.out}/prompt.txt', 'w') as f:
            f.write(er.PROMPT)
    with open(f'{job.out}/spent.lock', 'w') as held:
        try:
            fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)  # two runs at once would each spend the whole limit
        except BlockingIOError:
            sys.exit(f'another run is painting in {job.out}')
        # the first take of every window before the second of any: if the money ends early, no window is left without one
        todo = [(r, t) for t in range(1, takes + 1) for r in job.windows if not os.path.exists(f'{job.wdir(r)}/take{t}.jpg')]
        had = spent(job)
        print(f'{len(todo)} pictures to paint, ${len(todo) * price:.2f}; sent so far {had["pictures"]}, ${had["dollars"]:.2f}')
        if dry:
            return
        fit = [i for i in range(len(todo)) if round(had['dollars'] + (i + 1) * price, 6) <= round(limit, 6)]
        lock = threading.Lock()

        def one(r, t):
            d = job.wdir(r)
            with lock:
                n = spend(job, price)
            got = None
            try:
                words = f'{d}/prompt.txt' if os.path.exists(f'{d}/prompt.txt') else f'{job.out}/prompt.txt'
                got = send(words, f'{d}/source.png', f'{d}/raw{n}')
                if got:
                    Image.open(got).convert('RGB').save(f'{d}/take{t}.jpg', quality=97)
            except Exception as e:  # the other pictures are paid for too: go on and save them
                got = None
                print(f'{d} take {t}: {e!r}')
            print(d, 'take', t, 'ok' if got else 'the painter returned nothing', flush=True)
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(lambda a: one(*a), todo[:len(fit)]))
    now = spent(job)
    print(f'sent {now["pictures"]} pictures in all, ${now["dollars"]:.2f} of ${limit:.2f}')
    if len(fit) < len(todo):
        sys.exit(f'stopped: the next picture (${price:.2f}) would pass the limit of ${limit:.2f}; {len(todo) - len(fit)} not sent')


def load_take(job, r, take):
    """The take at master size, its overall colour matched to the picture before the sketch, where nothing was sketched."""
    im = Image.open(f'{job.wdir(r)}/take{take}.jpg').convert('RGB')
    y = (r - job.r0) * job.th
    before, drawn = (np.asarray(Image.open(f'{job.out}/{f}.png'))[y:y + 2 * job.th] for f in ('before', 'sketch'))
    same = (before == drawn).all(2)
    if not same.any():
        sys.exit(f'window {r}: all of it is sketched over, there is nothing to match its colours with')
    low = im.resize((2 * job.tw, 2 * job.th), Image.LANCZOS)
    shift = np.median((np.asarray(low, np.float32) - before)[same], 0)
    d = rb.drift(rb.grey(Image.fromarray(before)), rb.grey(low))
    print(f'window {r} take {take}: colour shift {np.round(shift, 1)}, drift median {np.median(d):.1f} px')
    return np.asarray(im.resize((2 * job.tw * S, 2 * job.th * S), Image.LANCZOS), np.float32) - np.float32(shift)


def compose(job, picks):
    if set(picks) != set(job.windows):
        sys.exit(f'name one take for each of the windows {job.windows}')
    for r, t in picks.items():
        if not os.path.exists(f'{job.wdir(r)}/take{t}.jpg'):
            sys.exit(f'there is no {job.wdir(r)}/take{t}.jpg')
    same_plan(job)
    h = job.th * S
    flip = lambda a: a.transpose(1, 0, 2)
    cuts = []
    paint_ = np.zeros((job.size[1] * S, job.size[0] * S, 3), np.float32)
    for i, r in enumerate(job.windows):  # top to bottom, each cut into the last through the middle of the row both hold
        one = load_take(job, r, picks[r])
        if i:
            one[:h] = flip(rb.merge(flip(paint_[i * h:(i + 1) * h]), flip(one[:h]), 0, h, cuts, i * h))
        paint_[i * h:(i + 2) * h] = one
    mask = np.asarray(Image.open(f'{job.out}/mask.png')) > 0
    k = np.asarray(Image.fromarray(share(job)).resize((job.size[0] * S, job.size[1] * S), Image.BILINEAR)) * mask.repeat(S, 0).repeat(S, 1)
    for c, r in job.new:  # whole, up to its last line
        k[job.cell(c, r, S)] = 1
    m = block(job, S) * (1 - k[..., None]) + paint_ * k[..., None]
    del paint_
    master = Image.fromarray(np.uint8(np.clip(m, 0, 255) + .5))
    master.save(f'{job.out}/master.png', compress_level=1)
    low = master.resize(job.size, Image.LANCZOS)
    # a finished small tile: shrinking is not exact, so outside the mask it takes its old pixels
    small = np.where(mask[..., None], np.asarray(low), block(job))
    big = np.asarray(master)
    for a, size, folder in ((small, 1, 'extended'), (big, S, 'extended2x')):
        os.makedirs(folder, exist_ok=True)
        for c, r in job.cells:
            Image.fromarray(a[job.cell(c, r, size)]).save(f'{folder}/{c}_{r}.png')
    Image.fromarray(small).save(f'{job.out}/after.jpg', quality=92)
    seen = small.copy()
    for y, cut in cuts:
        at = (y + cut[::S]) // S
        for d in (-1, 0, 1):
            seen[np.clip(at + d, 0, len(seen) - 1), np.arange(len(at))] = (255, 0, 255)
    Image.fromarray(seen).save(f'{job.out}/cuts.jpg', quality=90)
    print('wrote', f'{job.out}/master.png', f'{job.out}/after.jpg', f'{job.out}/cuts.jpg', 'extended/', 'extended2x/')


def main(argv):
    cmd = argv[1] if len(argv) > 1 else ''
    if cmd not in ('sketch', 'paint', 'compose'):
        sys.exit(__doc__)
    env = os.environ.get
    c0 = int(env('C0', '-2'))
    out = env('OUT', f'out/col{c0}')
    job = Job(c0, int(env('R0', '-1')), int(env('R1', '2')), out, env('PATHS', f'{out}/paths.json'))
    if cmd == 'sketch':
        sketch(job)
    elif cmd == 'paint':
        p = argparse.ArgumentParser(prog='extend_col.py paint')
        p.add_argument('takes', nargs='?', type=int, default=3)
        p.add_argument('--limit', type=float)
        p.add_argument('--price', type=float, default=0.27)
        p.add_argument('--dry', action='store_true')
        a = p.parse_args(argv[2:])
        paint(job, a.takes, a.limit, a.price, a.dry)
    else:
        compose(job, {int(r): int(t) for r, t in (a.split('=') for a in argv[2:])})


if __name__ == '__main__':
    main(sys.argv)
