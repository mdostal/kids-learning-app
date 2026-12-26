#!/usr/bin/env python3
"""Read the Sound Audit's saved takes out of a Firefox profile, without touching the profile.

  python3 tools/voice/firefox-takes.py list [--profile <storage/default dir>]
  python3 tools/voice/firefox-takes.py copy <origin> <out dir> [--profile <storage/default dir>]

`list` shows every IndexedDB database the game's sites hold (site, database, rows, files, first and last
write), so you can see where new takes are. `copy` writes the takes of one site (`kla-sound-audit`) to
<out dir>/phoneme-<id>.<ogg|webm|wav|m4a>, ready for `build-phonics-library.mjs --clips` or `--new`.
<origin> is the site as `list` prints it, for example
kids-learning-app-git-dev-mathew-dostals-projects.vercel.app.

Why this exists: the Sound Audit (`?soundAudit=1`) keeps takes in the browser until someone exports them.
Reading them here saves the person recording from downloading a zip after every sitting.

It only reads. Each database is copied (with its -wal file, where recent writes sit) into a temp folder
under the out dir, or under $TMPDIR for `list`, and the copy is opened. Nothing is sent anywhere.
The default profile is the first one under ~/.mozilla/firefox.
"""
import argparse
import datetime
import glob
import os
import shutil
import sqlite3
import sys
import tempfile

SITES = ('kids-learning', 'ramblehollow')
DB_NAME = 'kla-sound-audit'


def default_profile():
    found = sorted(glob.glob(os.path.expanduser('~/.mozilla/firefox/*/storage/default')))
    if not found:
        sys.exit('No Firefox profile found. Pass --profile <.../storage/default>.')
    return found[0]


def open_copy(db, work):
    copy = os.path.join(work, os.path.basename(db))
    shutil.copyfile(db, copy)
    if os.path.exists(db + '-wal'):
        shutil.copyfile(db + '-wal', copy + '-wal')
    return sqlite3.connect(copy)


def key_text(raw):
    """An IndexedDB string key as Firefox stores it: 0x30, then each character plus one, then 0."""
    b = bytes(raw)
    if not b or b[0] != 0x30:
        raise ValueError(f'not a string key: {b[:4]!r}')
    out = []
    for c in b[1:]:
        if c == 0:
            break
        if c >= 0x80:
            raise ValueError('key is not plain ASCII')
        out.append(chr(c - 1))
    return ''.join(out)


def kind_of(head):
    if head[:4] == b'OggS':
        return 'ogg'
    if head[:4] == b'\x1aE\xdf\xa3':
        return 'webm'
    if head[:4] == b'RIFF':
        return 'wav'
    return 'm4a'


def stamp(t):
    return datetime.datetime.fromtimestamp(t).isoformat(timespec='minutes')


def list_all(profile):
    work = tempfile.mkdtemp(prefix='firefox-takes-')
    try:
        for origin in sorted(glob.glob(os.path.join(profile, 'https+++*'))):
            name = os.path.basename(origin)
            if '^' in name or not any(s in name for s in SITES):
                continue
            for db in sorted(glob.glob(os.path.join(origin, 'idb', '*.sqlite'))):
                try:
                    c = open_copy(db, work)
                    db_name = c.execute('select name from database').fetchone()[0]
                    rows = c.execute('select count(*) from object_data').fetchone()[0]
                except sqlite3.Error as e:
                    db_name, rows = f'unreadable ({e})', -1
                files_dir = db[: -len('.sqlite')] + '.files'
                times = sorted(os.path.getmtime(os.path.join(files_dir, f)) for f in os.listdir(files_dir)) if os.path.isdir(files_dir) else []
                span = f'{stamp(times[0])} .. {stamp(times[-1])}' if times else '-'
                print(f'{name[len("https+++"):]:72} {db_name:22} rows={rows:4} files={len(times):4} {span}')
    finally:
        shutil.rmtree(work, ignore_errors=True)


def copy_takes(profile, origin, out):
    src = os.path.join(profile, 'https+++' + origin)
    if not os.path.isdir(src):
        sys.exit(f'No such site in the profile: {origin}. Run `list` to see the sites.')
    os.makedirs(out, exist_ok=True)
    work = os.path.join(out, '.db')
    os.makedirs(work, exist_ok=True)
    n = 0
    try:
        for db in sorted(glob.glob(os.path.join(src, 'idb', '*.sqlite'))):
            c = open_copy(db, work)
            if c.execute('select name from database').fetchone()[0] != DB_NAME:
                continue
            files_dir = db[: -len('.sqlite')] + '.files'
            for raw_key, file_ids in c.execute('select key, file_ids from object_data'):
                if not file_ids:
                    continue
                sound = key_text(raw_key)
                take = os.path.join(files_dir, file_ids.split()[0].lstrip('.'))
                with open(take, 'rb') as f:
                    head = f.read(4)
                dst = os.path.join(out, f'phoneme-{sound}.{kind_of(head)}')
                shutil.copyfile(take, dst)
                print(f'{sound:12} {os.path.getsize(take):7d} B  {stamp(os.path.getmtime(take))}')
                n += 1
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print(n, 'takes copied to', out)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    for name in ('list', 'copy'):
        p = sub.add_parser(name)
        p.add_argument('--profile', help="a Firefox profile's storage/default folder")
        if name == 'copy':
            p.add_argument('origin')
            p.add_argument('out')
    a = ap.parse_args()
    profile = a.profile or default_profile()
    if a.cmd == 'list':
        list_all(profile)
    else:
        copy_takes(profile, a.origin, a.out)


if __name__ == '__main__':
    main()
