"""Make the picture map's sheets from the tiles: one small picture for each 4 x 4 open tiles (ow-16).

usage, from the repo root: npm run map-sheets   (python3 tools/lantern/world/map_sheets.py)

Run it after a tile is painted or land is opened. It reads OPEN_BLOCK from src/core/lantern/tileBlocks.ts and writes
public/assets/lantern/worlds/map/<first tile>.webp, its record in manifest.json, and map_sheets.json beside this
file: which tile pictures each sheet was made from. tests/unit/mapStops.test.ts fails when a tile is newer than its
sheet. A sheet of land that is no longer open is removed. src/core/lantern/mapStops.ts has the same grid and size.
"""
import datetime, hashlib, json, os, re
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))
ART = os.path.join(ROOT, 'public/assets/lantern')
RECORD = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'map_sheets.json')
MANIFEST = os.path.join(ART, 'manifest.json')
SPAN, COL0, ROW0 = 4, -2, -1
TILE = (564, 315)
QUALITY = 86


def open_block():
    text = open(os.path.join(ROOT, 'src/core/lantern/tileBlocks.ts'), encoding='utf-8').read()
    m = re.search(r'OPEN_BLOCK = \{ cols: \[(-?\d+), (-?\d+)\], rows: \[(-?\d+), (-?\d+)\] \}', text)
    assert m, 'OPEN_BLOCK not found in tileBlocks.ts'
    return tuple(int(v) for v in m.groups())


def tile_path(c, r):
    return os.path.join(ART, 'worlds/winter-isometric-map.jpg' if (c, r) == (0, 0) else f'worlds/tiles/c{c}r{r}.webp')


def short_hash(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()[:16]


def groups(first, last, origin):
    at = origin + (first - origin) // SPAN * SPAN
    while at <= last:
        yield range(max(at, first), min(at + SPAN - 1, last) + 1)
        at += SPAN


def main():
    c0, c1, r0, r1 = open_block()
    os.makedirs(os.path.join(ART, 'worlds/map'), exist_ok=True)
    old = json.load(open(RECORD)) if os.path.exists(RECORD) else {}
    text = open(MANIFEST, encoding='utf-8').read()
    manifest = json.loads(text)
    record = {}
    for rows in groups(r0, r1, ROW0):
        for cols in groups(c0, c1, COL0):
            file = f'worlds/map/c{cols[0]}r{rows[0]}.webp'
            path = os.path.join(ART, file)
            tiles = {f'c{c}r{r}': short_hash(tile_path(c, r)) for r in rows for c in cols}
            had = old.get(file)
            if had and had['tiles'] == tiles and os.path.exists(path) and short_hash(path) == had['sheet'] and file in manifest['files']:
                record[file] = had
                print(file, 'is up to date')
                continue
            # All tiles joined first and made small once, so no line shows where two meet.
            whole = Image.new('RGB', (len(cols) * 1376, len(rows) * 768))
            for j, r in enumerate(rows):
                for i, c in enumerate(cols):
                    whole.paste(Image.open(tile_path(c, r)).convert('RGB'), (i * 1376, j * 768))
            sheet = whole.resize((len(cols) * TILE[0], len(rows) * TILE[1]), Image.LANCZOS)
            sheet.save(path, 'WEBP', quality=QUALITY, method=6)
            record[file] = {'tiles': tiles, 'sheet': short_hash(path)}
            manifest['files'][file] = {
                'provider': 'none',
                'model': 'none',
                'made': datetime.date.today().isoformat(),
                'prompt': 'none: built from the tiles',
                'steps': 'up to 4 x 4 open tiles joined and made small, for the picture map (tools/lantern/world/map_sheets.py)',
                'approved_by': None,
            }
            print(file, sheet.size, os.path.getsize(path) // 1024, 'KB')
    for name in sorted(os.listdir(os.path.join(ART, 'worlds/map'))):
        file = f'worlds/map/{name}'
        if file not in record:
            os.remove(os.path.join(ART, file))
            manifest['files'].pop(file, None)
            print(file, 'removed: its land is not open')
    for path, data, end in ((RECORD, record, '\n'), (MANIFEST, manifest, text[len(text.rstrip()):])):
        with open(path, 'w', encoding='utf-8') as f:
            f.write(json.dumps(data, indent=2, ensure_ascii=False) + end)


if __name__ == '__main__':
    main()
