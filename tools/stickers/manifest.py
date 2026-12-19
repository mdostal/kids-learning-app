#!/usr/bin/env python3
"""Write the free-play stickers' records into public/assets/lantern/manifest.json (sticker-playscape epic).

usage: manifest.py [--approved-by NAME]

Every file under public/assets/lantern needs a record of where it came from (tests/unit/lantern.test.ts).
The stickers ship packed, one sheet per place (tools/stickers/pack.py), so this writes one record per
place's sheet and one per play page. A sheet's record lists its frames in order: each sticker's id, the
painted sheet and cell it was cut from, and what was asked for; the sheet's model and provider are those
of its painted sheets' .meta.json in art/stickers/. Records of sheets or stickers no longer in the catalog
are dropped. approved_by stays as it was (null for a new file)
unless --approved-by is given.
"""
import argparse
import json
import math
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

    places: dict[str, list[dict]] = {}
    for s in cat['stickers']:
        places.setdefault(s['place'], []).append(s)
    for place, stickers in places.items():
        frames, metas = [], []
        for s in stickers:
            src, meta = source(f"sheet-{s['sheet']}")
            metas.append(meta)
            frames.append({'id': s['id'], 'source': f'art/stickers/{src.name}', 'cell': s['cell'], 'prompt': s['draw']})
        rows = math.ceil(len(stickers) / 8)
        cols = math.ceil(len(stickers) / rows)
        both = {k: ', '.join(sorted({str(m.get(k)) for m in metas})) for k in ('provider', 'model')}
        made = max((m.get('created') or m.get('date') or '')[:10] for m in metas)
        key = f'sticker-play/sheets/{place}.webp'
        files[key] = {
            'kind': 'sticker-sheet',
            'provider': both['provider'],
            'model': both['model'],
            'made': made,
            'size': f'{cols * 256}x{rows * 256}',
            'grid': f'{cols}x{rows} cells of 256x256, frame i at column i % {cols}, row i // {cols}',
            'steps': 'each sticker cut from its painted sheet cell by tools/stickers/cut.py (keyed off the flat backdrop, cream die-cut edge and soft shadow baked in; art/stickers/cut/<id>.webp, WebP q80), then packed in catalog order by tools/stickers/pack.py, WebP q80 with lossless alpha',
            'prompt': '; '.join(f"{i}: {s['draw']}" for i, s in enumerate(stickers)),
            'frames': frames,
            'approved_by': a.approved_by if a.approved_by else old.get(key, {}).get('approved_by'),
        }
    for p in cat['pages']:
        src, meta = source(f"page-{p['id']}")
        record(f"sticker-play/pages/{p['id']}.webp", src, meta, p['draw'], {
            'kind': 'sticker-page', 'size': '1518x675',
            'steps': 'middle cropped to the page shape and resized by tools/stickers/cut-page.py, WebP q78',
        })
    MANIFEST.write_text(json.dumps(data, indent=2) + '\n')
    print('wrote', len(places) + len(cat['pages']), 'records to', MANIFEST)


if __name__ == '__main__':
    main()
