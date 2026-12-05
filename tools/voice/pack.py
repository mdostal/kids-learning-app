"""Put one voice's clips into the app.

usage: python3 tools/voice/pack.py <clips_dir> <voice> [--repo .]

<clips_dir> is the output of a voice run: <file>/<key>.ogg plus index.json
({"voice": ..., "lines": {line id: {"text", "file", "seconds"}}}).

Each distinct line text becomes one file, public/audio/voice/<voice>/<hash>.ogg,
where <hash> is FNV-1a 32 of the trimmed text (src/core/voicePack.ts computes the
same hash in the app). content/voice/<voice>.json lists the hashes. A clip is only
played for a line whose current text has that hash, so editing a line's words
retires its old clip on its own, and the line is spoken by the device until the
voice is run again. Lines with a {slot} (the child's name) are never packed.
Clips are only taken for texts that are still in content/lines.
"""
import argparse, glob, json, os, shutil, sys


def fnv1a(text: str) -> str:
    h = 0x811C9DC5
    for b in text.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('clips')
    ap.add_argument('voice')
    ap.add_argument('--repo', default='.')
    a = ap.parse_args()

    index = json.load(open(os.path.join(a.clips, 'index.json')))
    current = set()
    for f in glob.glob(os.path.join(a.repo, 'content/lines/*.json')):
        for v in json.load(open(f))['lines'].values():
            current.add(v['text'].strip())

    out = os.path.join(a.repo, 'public/audio/voice', a.voice)
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(out)
    by_hash, skipped_slot, skipped_gone = {}, 0, 0
    for entry in index['lines'].values():
        text = entry['text'].strip()
        if '{' in text:
            skipped_slot += 1
            continue
        if text not in current:
            skipped_gone += 1
            continue
        h = fnv1a(text)
        if h in by_hash:
            if by_hash[h] != text:
                sys.exit(f'hash clash: {by_hash[h]!r} and {text!r}; change one of the lines')
            continue
        by_hash[h] = text
        shutil.copyfile(os.path.join(a.clips, entry['file']), os.path.join(out, h + '.ogg'))

    missing = sorted(t for t in current if '{' not in t and fnv1a(t) not in by_hash)
    pack = {'voice': index['voice'], 'hashes': sorted(by_hash)}
    with open(os.path.join(a.repo, 'content/voice', a.voice + '.json'), 'w') as fh:
        json.dump(pack, fh, indent=0)
        fh.write('\n')
    size = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
    print(f'{a.voice}: {len(by_hash)} clips, {size / 1e6:.1f} MB; {len(missing)} current lines have no clip; '
          f'left out {skipped_slot} with a slot, {skipped_gone} no longer in the game')
    for t in missing[:20]:
        print('  no clip:', t)


if __name__ == '__main__':
    main()
