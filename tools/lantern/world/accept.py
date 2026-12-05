"""Copy the new cells of painted windows into tiles/. usage: accept.py out/<window> ..."""
import glob, os, shutil, sys
for w in sys.argv[1:]:
    for f in glob.glob(f'{w}/cells/*.png'):
        dst = f'tiles/{os.path.basename(f)}'
        if os.path.exists(dst):
            print('skip (already finished)', dst); continue
        shutil.copy(f, dst); print('accepted', dst)
    for f in glob.glob(f'{w}/edited/*.png'):  # finished tiles the stitch changed near a new join: keep the old one in backup/
        dst = f'tiles/{os.path.basename(f)}'
        os.makedirs('backup', exist_ok=True)
        if os.path.exists(dst) and not os.path.exists(f'backup/{os.path.basename(f)}'): shutil.copy(dst, f'backup/{os.path.basename(f)}')
        shutil.copy(f, dst); print('stitched', dst)
