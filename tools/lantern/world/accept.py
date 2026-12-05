"""Copy the new cells of painted windows into tiles/, and the finished tiles the stitch changed next to them.
usage: accept.py out/<window> ...

A stitched tile is copied only if every new cell of its window was taken and the finished tiles are still the
ones the window was painted from; otherwise it would sit beside new tiles from another take. The first version
of each tile a stitch replaces is kept in backup/."""
import glob, hashlib, json, os, shutil, sys
for w in sys.argv[1:]:
    took, skipped = 0, 0
    for f in sorted(glob.glob(f'{w}/cells/*.png')):
        dst = f'tiles/{os.path.basename(f)}'
        if os.path.exists(dst):
            print('skip (already finished)', dst); skipped += 1; continue
        shutil.copy(f, dst); print('accepted', dst); took += 1
    edited = sorted(glob.glob(f'{w}/edited/*.png'))
    if not edited:
        continue
    if skipped or not took:
        print(f'not stitching {w}: some of its new cells were not taken'); continue
    sums = json.load(open(f'{w}/window.json')).get('finished', {})
    stale = [os.path.basename(f)[:-4] for f in edited
             if hashlib.sha1(open(f'tiles/{os.path.basename(f)}', 'rb').read()).hexdigest() != sums.get(os.path.basename(f)[:-4])]
    if stale:
        print(f'not stitching {w}: finished tiles changed since it was painted: {stale}'); continue
    os.makedirs('backup', exist_ok=True)
    for f in edited:
        dst = f'tiles/{os.path.basename(f)}'
        if not os.path.exists(f'backup/{os.path.basename(f)}'): shutil.copy(dst, f'backup/{os.path.basename(f)}')
        shutil.copy(f, dst); print('stitched', dst)
