#!/usr/bin/env python3
"""Write the free-play stickers' records into public/assets/lantern/manifest.json (sticker-playscape epic).

usage: manifest.py [--approved-by NAME]

Every file under public/assets/lantern needs a record of where it came from (tests/unit/lantern.test.ts).
For each sticker in content/stickers.json and each play page, this writes one: the model and provider from
its source sheet's .meta.json in art/stickers/, the sheet and cell it was cut from, and what was asked for.
Records of stickers no longer in the catalog are dropped. approved_by stays as it was (null for a new file)
unless --approved-by is given.
"""
import argparse
import json
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
MANIFEST = REPO / 'public/assets/lantern/manifest.json'


def source(prefix: str) -> tuple[Path, dict]:
    found = sorted(p for p in (REPO / 'art/stickers').glob(f'{prefix}-*') if p.suffix in ('.jpg', '.png'))
    if len(found) != 1:
        raise SystemExit(f'want exactly one art/stickers/{prefix}-*.jpg|png, found {[p.name for p in found]}')
    return found[0], json.loads(Path(str(found[0]) + '.meta.json').read_text())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--approved-by', default=None)
    a = ap.parse_args()
    cat = json.loads((REPO / 'content/stickers.json').read_text())
    data = json.loads(MANIFEST.read_text())
    files = data['files']
    old = {k: v for k, v in files.items() if k.startswith('sticker-play/')}
    for k in old:
        del files[k]

    def record(key: str, src: Path, meta: dict, prompt: str, extra: dict) -> None:
        rec = {
            'kind': extra.pop('kind'),
            'provider': meta.get('provider'),
            'model': meta.get('model'),
            'made': (meta.get('created') or meta.get('date') or '')[:10],
            'source': f'art/stickers/{src.name}',
            **extra,
            'prompt': prompt,
            'approved_by': a.approved_by if a.approved_by else old.get(key, {}).get('approved_by'),
        }
        files[key] = rec

    for s in cat['stickers']:
        src, meta = source(f"sheet-{s['sheet']}")
        record(f"sticker-play/{s['id']}.webp", src, meta, s['draw'], {
            'kind': 'sticker', 'size': '256x256', 'cell': s['cell'],
            'steps': 'cut from its sheet cell by tools/stickers/cut.py (keyed off the flat backdrop, cream die-cut edge and soft shadow baked in), WebP q80',
        })
    for p in cat['pages']:
        src, meta = source(f"page-{p['id']}")
        record(f"sticker-play/pages/{p['id']}.webp", src, meta, p['draw'], {
            'kind': 'sticker-page', 'size': '1518x675',
            'steps': 'middle cropped to the page shape and resized by tools/stickers/cut-page.py, WebP q78',
        })
    MANIFEST.write_text(json.dumps(data, indent=2) + '\n')
    print('wrote', len(cat['stickers']) + len(cat['pages']), 'records to', MANIFEST)


if __name__ == '__main__':
    main()
