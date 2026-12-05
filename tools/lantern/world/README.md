# Painting world tiles

Run these from a working folder that holds `tiles/<col>_<row>.png` (one finished tile per cell; `0_0.png` is the village painting). `docs/lantern/README.md`, "The world is tiles", explains the method.

1. `window.py <col0> <row0> out/canvas.png` builds a 4 x 4 canvas whose top-left cell is `(col0, row0)`, with finished tiles in place and the empty cells smeared. At least a quarter of the canvas must be finished.
2. Write a prompt from `common.txt` (fill in WHERE and WHAT) and paint the canvas at 4K, 16:9: `gen.sh gemini-3-pro-image prompt.txt 4K out name out/canvas.png`.
3. `seams.py out/canvas.png out/name-01.jpg out/joined.png <finished cells>` pastes the finished tiles back, heals the joins and prints a ratio per join. About 1 is invisible; repaint when it is over 2.
4. Cut the new cells out of `joined.png` into `tiles/`.
5. `clean_all.py` removes writing from every tile into `clean/done/`.
6. `build.py <cleaned tiles dir> public/assets/lantern/worlds` writes the WebP tiles and the backdrop. Add a manifest record for each new file.

`gen.sh` is the only machine-specific part: it calls the image tool on the build machine with the key from the secret store. Swap it for any command that takes a model, a prompt file, a size, an output folder, a name and reference pictures.
