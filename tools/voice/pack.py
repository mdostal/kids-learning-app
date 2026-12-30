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

What the set is for (label, confirmed, default, install: src/core/voicePack.ts VoicePack) is kept
from an existing content/voice/<voice>.json; --label sets the name grown-ups see. A new set is
not confirmed, so no child hears it until `node tools/voice/import-takes.mjs --voice <voice> --confirm`.
With --only, only the lines whose id matches are packed (a sample to audition), and the run's
clips are added to what the folder already has instead of replacing it.

Topping a set up (new lines were written, and the device speaks them until they have a clip):

    python3 tools/voice/pack.py <clips_dir> leda --add --later

--add keeps every clip the set has and adds the run's clips for words it has no clip for (a clip
that is there is never replaced). --later also lists the added clips in content/voice-later.json:
they stay out of the first download, which has a size limit (scripts/budget.mjs), and the saved
game fetches them afterwards (scripts/voice-sets.mjs, public/sw-update.js). Without --later the
added clips go into the install packs. Check the run first: tools/voice/check-clips.mjs.
"""
import argparse, glob, json, os, re, shutil, sys

META_KEYS = ('label', 'confirmed', 'confirmedAt', 'default', 'install')
LATER_COMMENT = ('Clips that arrive after the install, by voice set: <voice>: [clip hash]. They are packed apart '
                 '(scripts/pack-voice.mjs) and stay out of the first download, which has a size limit (scripts/budget.mjs); '
                 'the saved game fetches them from this same site (public/sw-update.js), and until then the device speaks '
                 'those lines. Written by tools/voice/pack.py --add --later.')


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
    ap.add_argument('--label', default=None)
    ap.add_argument('--only', default=None, help='regex on line ids: pack only those (keep the rest of the folder)')
    ap.add_argument('--add', action='store_true', help="keep every clip the set has, and add the run's clips for words with no clip")
    ap.add_argument('--later', action='store_true', help='with --add: the added clips arrive after the install (content/voice-later.json)')
    a = ap.parse_args()
    if a.voice == 'leda' and a.only:
        sys.exit('refusing a partial Leda pack')
    if a.later and not a.add:
        sys.exit('--later goes with --add')
    if a.add and a.only:
        sys.exit('--add takes the whole run: leave --only out')
    json_path = os.path.join(a.repo, 'content/voice', a.voice + '.json')
    old = json.load(open(json_path)) if os.path.exists(json_path) else {}
    meta = {k: old[k] for k in META_KEYS if k in old}
    if a.label is not None:
        meta['label'] = a.label
    only = re.compile(a.only) if a.only else None

    index = json.load(open(os.path.join(a.clips, 'index.json')))
    current = set()
    for f in glob.glob(os.path.join(a.repo, 'content/lines/*.json')):
        for v in json.load(open(f))['lines'].values():
            current.add(v['text'].strip())

    out = os.path.join(a.repo, 'public/audio/voice', a.voice)
    if os.path.isdir(out) and not only and not a.add:
        shutil.rmtree(out)
    os.makedirs(out, exist_ok=True)
    by_hash, skipped_slot, skipped_gone = {}, 0, 0
    added, kept = [], set()
    if a.add:
        # Every clip the set has stays, whatever its words (a line may come back); none is replaced.
        kept = {h for h in old.get('hashes', []) if os.path.exists(os.path.join(out, h + '.ogg'))}
        by_hash = {h: None for h in kept}
    if only:
        # A sample adds to the clips already there (still only for words that are lines today).
        for h in old.get('hashes', []):
            if os.path.exists(os.path.join(out, h + '.ogg')):
                by_hash[h] = next((t for t in current if fnv1a(t) == h), None)
        by_hash = {h: t for h, t in by_hash.items() if t is not None}
    for lid, entry in index['lines'].items():
        if only and not only.search(lid):
            continue
        text = entry['text'].strip()
        if '{' in text:
            skipped_slot += 1
            continue
        if text not in current:
            skipped_gone += 1
            continue
        h = fnv1a(text)
        if h in kept:
            continue
        if h in by_hash:
            if by_hash[h] != text:
                sys.exit(f'hash clash: {by_hash[h]!r} and {text!r}; change one of the lines')
            continue
        by_hash[h] = text
        added.append(h)
        shutil.copyfile(os.path.join(a.clips, entry['file']), os.path.join(out, h + '.ogg'))

    for f in os.listdir(out):
        if f.endswith('.ogg') and f[:-4] not in by_hash:
            os.remove(os.path.join(out, f))
    missing = sorted(t for t in current if '{' not in t and fnv1a(t) not in by_hash)
    pack = {'voice': index['voice'], **meta, 'hashes': sorted(by_hash)}
    with open(json_path, 'w') as fh:
        json.dump(pack, fh, indent=0)
        fh.write('\n')
    # Which of the set's clips arrive after the install: kept for the clips still there, plus this run's with --later.
    later_path = os.path.join(a.repo, 'content/voice-later.json')
    later = json.load(open(later_path)) if os.path.exists(later_path) else {'$comment': LATER_COMMENT}
    mine = (set(later.get(a.voice, [])) & set(by_hash)) | (set(added) if a.later else set())
    if mine or a.voice in later:
        later[a.voice] = sorted(mine)
        if not mine:
            del later[a.voice]
        with open(later_path, 'w') as fh:
            json.dump(later, fh, indent=0)
            fh.write('\n')
    size = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
    print(f'{a.voice}: {len(by_hash)} clips, {size / 1e6:.1f} MB; {len(missing)} current lines have no clip; '
          f'left out {skipped_slot} with a slot, {skipped_gone} no longer in the game')
    if a.add:
        add_size = sum(os.path.getsize(os.path.join(out, h + '.ogg')) for h in added)
        print(f'added {len(added)} clips, {add_size / 1e6:.1f} MB' + (f'; {len(mine)} clips arrive after the install' if mine else ''))
    for t in missing[:20]:
        print('  no clip:', t)


if __name__ == '__main__':
    main()
