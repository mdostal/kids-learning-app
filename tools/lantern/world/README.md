# Painting world tiles

Run these from a working folder that holds `tiles/<col>_<row>.png` (one finished tile per cell; `0_0.png` is the village painting). `docs/lantern/README.md`, "The world is tiles", explains the method.

1. `window.py <col0> <row0> out/canvas.png` builds a 4 x 4 canvas whose top-left cell is `(col0, row0)`, with finished tiles in place and the empty cells smeared. At least a quarter of the canvas must be finished.
2. Write a prompt from `common.txt` (fill in WHERE and WHAT) and paint the canvas at 4K, 16:9: `gen.sh gemini-3-pro-image prompt.txt 4K out name out/canvas.png`.
3. `seams.py out/canvas.png out/name-01.jpg out/joined.png <finished cells>` pastes the finished tiles back, heals the joins and prints a ratio per join. About 1 is invisible; repaint when it is over 2.
4. Cut the new cells out of `joined.png` into `tiles/`.
5. `clean_all.py` removes writing from every tile into `clean/done/`.
6. `build.py <cleaned tiles dir> public/assets/lantern/worlds` writes the WebP tiles and the backdrop. Add a manifest record for each new file.

`gen.sh` is the only machine-specific part: it calls the image tool on the build machine with the key from the secret store. Swap it for any command that takes a model, a prompt file, a size, an output folder, a name and reference pictures.

## Ring 1 (2026-12-05): what changed

Ring 1 took the world from 6 x 6 tiles to 12 x 12 (columns and rows -5 to 6). These lessons are now part of the tools:

- `paint.py <col0> <row0> [take] [words file]` does steps 1 to 4 for one window and writes everything to `out/w<col0>_<row0>-<take>/`; `accept.py out/<window>` copies the new cells into `tiles/`. `GRID=2` paints a 2 x 2 window at 2K instead.
- Words, not the plan picture, for most lands (`words/`): the plan draws houses and trees about three times too big, and the painter copies that size.
- Name only new things in the words. When the words list things that are already painted beside the window (a koi pond, a gate), the painter paints them a second time.
- South of a finished row, ask for a strip of open low ground along the top of the new part. Otherwise the painter puts houses right at the join, their roofs reach up into the finished row, and it redraws that row.
- Overlap the windows of a strip by one column, so every join between two windows is painted inside one of them.
- Paint three takes of each window and pick by eye. Join ratios find bad joins, but not copies.
- `CUT_DEPTH=192` (the strip depth in pixels; unset or 0 turns it off) lets `seams.py` stitch: inside each finished tile, in the strip next to a new tile, it switches to the new paint along the line where old and new agree best. The cut must come back to the join line where the strip ends, so a finished tile's other edges never change. `accept.py` also copies these restitched finished tiles, but only when it took every new cell of that window and the finished tiles are unchanged since it was painted; the first version of each restitched tile is kept in `backup/`.
- A 2 x 2 window with three finished tiles and one empty one does not work: the painter shrinks the whole scene into the empty tile.
- Skip `clean_all.py` for new tiles: its edit pass also changes things that are not writing (it took the threads off the craft meadow's spools). Instead, `find_text.py` asks a vision model which tiles show writing, people or animals; look at each flagged tile, and paint out only real problems with `spot_fix.py <tile> <x> <y> <half box> "<what>"`, which keeps the edit inside a small feathered box.
- After adding tiles, list each new snowy tile in `snow.py` and run it again.
