# Painting world tiles

Run these from a working folder that holds `tiles/<col>_<row>.png` (one finished tile per cell; `0_0.png` is the village painting). `docs/lantern/README.md`, "The world is tiles", explains the method.

1. `window.py <col0> <row0> out/canvas.png` builds a 4 x 4 canvas whose top-left cell is `(col0, row0)`, with finished tiles in place and the empty cells smeared. At least a quarter of the canvas must be finished.
2. Write a prompt from `common.txt` (fill in WHERE and WHAT) and paint the canvas at 4K, 16:9: `gen.sh gemini-3-pro-image prompt.txt 4K out name out/canvas.png`.
3. `seams.py out/canvas.png out/name-01.jpg out/joined.png <finished cells>` pastes the finished tiles back, heals the joins and prints a ratio per join. About 1 is invisible; repaint when it is over 2.
4. Cut the new cells out of `joined.png` into `tiles/`.
5. `clean_all.py` removes writing from every tile into `clean/done/`.
6. `build.py <cleaned tiles dir> public/assets/lantern/worlds` writes the WebP tiles and the backdrop. Add a manifest record for each new file.

`gen.sh` is the only machine-specific part: it calls the image tool on the build machine with the key from the secret store. Swap it for any command that takes a model, a prompt file, a size, an output folder, a name and reference pictures.

Signs are single pictures: paint the prompt from `../signs/prompts/` with `gen.sh` at 1K and a shipped sign on flat #0000FF as the reference, then `../signs/cut.py` cuts it out and writes the WebP.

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

## Smeared joins (2026-12-07): check C3

Playtest 2026-12-05 found thin streaks hanging off the joins where a tree crosses them (top of `c0r1`). The `seams.py` heal carried the whole colour difference on the join line 64 px into the new tile, so each tree edge on the line became a streak. Now only the broad part of it reaches that far; the fine part fades within 6 px.

- `c3.py public/assets/lantern/worlds [--block]` lists every smeared strip on the shipped tiles (`--block`: the 3 x 3 launch block only) and exits 1 when there are any. Run it after `build.py`. A strip is a lead, not proof: it also flags some bamboo and birch trunks when run on cuts through the middle of tiles, so look at each one.
- `repaint_strip.py [--block] [--dry] [--apply]`, from the working folder, repaints each flagged strip in `tiles/`: the painter gets a crop across the join and only a feathered band on the smeared side is kept. Look at `out/strip-*/compare.jpg`; with `--apply` a tile is copied into `tiles/` only when C3 passes on that join. Run it again for strips that still fail (each run is a new take), then `build.py` and `c3.py`.
- `python3 -m unittest discover -s tools/lantern/world -p 'test_*.py'` (from the repo root) tests the detector and holds the launch block to C3.

## Restoring a block (2026-12-12): joins painted across, not patched

Playtest 2026-12-12: the launch block still showed streaked and banded trees, doubled things and straight haze lines at 9 of its 12 inside joins, and `c3.py` reported none. Pasting a window over finished tiles and blending the difference on the line, then repainting strips and feathering them in, is what made them: two pictures that do not agree are being mixed. `seams.py` healing and `repaint_strip.py` are kept for history; do not use them on tiles a child will see.

`restore_block.py` does it the other way round, from the working folder:

1. `restore_block.py paint 3` gives the painter four 2 x 2 windows of the block (top-left cells (-1,-1), (0,-1), (-1,0), (0,0)), three takes each, at 4K. Every inside join of the block is inside a window, so it is painted across. Each tile comes back at twice its size.
2. `restore_block.py review` prints how far each take moved things (it must stay under 6 px; ours were 0 to 4) and writes a small copy of each take. Pick one per window by eye: the one that mends the damage and adds or changes nothing.
3. `restore_block.py compose -1,-1=3 0,-1=1 -1,0=1 0,0=1 keep=-1,0@1356,1000` composes one master (8256 x 4608). Where two windows hold the same tile, the pictures are cut where they agree best, through the middle of tiles. `keep=<window>@<x>,<y>` says which window's paint to use at a spot when only one take mended it. It writes `cuts.jpg` (look at where the cuts run), `changed/` (the 20 most changed spots, before and after: each must be a repair) and the working tiles `restored/` and `restored2x/`.
4. Copy `restored/` over `tiles/` (keep the old ones in `backup/`), then `HOME_TILE=1 build.py tiles <worlds> restored2x` writes the small tiles, the home tile and the large tiles (`worlds/tiles2x`).
5. `npm run join-sheet -- --out <dir>` cuts a close-up of every inside join from the shipped files. Look at each. Add `--block=-3,-1,-2,3` (columns, rows) for land that is not open yet.
6. `npm run map-sheets` makes the picture map's small pictures again (`worlds/map`, `map_sheets.py`). A test fails until it has run after a tile of the open land was painted.
7. The picture map goes from stop to stop once the open land is wider or taller than 4 tiles. Each stop needs a window for its arrow: cut it in `map_arrows.py` from the land's best landmark, and name the stop in `src/core/lantern/mapArrows.ts`.

A tile full of small leaves never reaches the 42 dB of check C2, and `build.py` would go up to a lossless file of over a megabyte. Look at it; if it is clean, name it in `BUSY` in `c2.py` with its own limit. `build.py` and `audit.py` both use it.

`lemons.py <large tile 4,2 as PNG>` reads the lemons off the painted orchard and prints them as the `lemonTree(...)` lines of `src/core/lantern/islandThings.ts`: where each lies, and a patch of clean leaves to show when it is picked. Run it again after the orchard is painted again. The middles of the crowns in it are set by eye.

### Opening a new row: `extend_row.py`

Use this when a painted row below the open block is about to open. It cuts the damaged join out as a flat pink strip, sketches new paths as plain earth bands, and lets the painter fill both in 2 x 2 windows at 4K. Three takes a window, picked by eye. What we learned on the south (2026-12-29, 15 pictures, about $4):

- A smeared join that is only described in the prompt stays smeared. Cut out in pink, it was mended in every take.
- Stones sketched as discs come back as discs. A plain band comes back as real stones.
- An upright join needs its own `gaps` entry in the paths file; it is not found for you.
- Match the take's colours against the picture without the pink, or everything turns rosy.
- `ONLY="-1,1 -1,2" build.py ...` then writes just the changed tiles.
- `cross.py <cuts.json>` takes a part of one paid picture into the tiles along a line you draw through open ground, colours matched: for a retouch whose edges moved a little, where a straight mask would show.
- `MIN_Q=96 ONLY="-2,0" build.py ...` writes a tile a little finer: flat snow can put a join over 2.5 through compression alone.
- An upright join in plain ground that still shows as a straight line of colour: `blend_join.py <left.png> <right.png>`, once on the small pair and once on the large pair, before `build.py`. It costs nothing and moves only colour.

- A join that cuts through a thing (a house, a wheel): `mend_join.py paint`, then `mend_join.py compose`, on the large pair. The painter fills a narrow strip cut out in pink, and only a soft band across the join is kept; two takes cost two 2K pictures. First used for the line across the mill of the west (12-30). Make the small tiles from the large ones after it (half the size, Lanczos), then `build.py`.

### Opening a new column: `extend_col.py`

Use this when a painted column beside the open block is about to open (first used for the west). The new tiles are taken whole from the paint; a finished tile changes only in the spots you name, and every pixel outside them stays byte for byte the same. The block is two columns, C0 and C0 + 1, and the rows R0..R1; its windows are 2 x 2 tiles, each one row further down (rows -1..2 give three windows). From the working folder that holds `tiles/` and `restored2x/`:

```
export C0=-2 R0=-1 R1=2 OUT=out/col-2 PATHS=west-paths.json      # these are the defaults, but for PATHS (<OUT>/paths.json)
extend_col.py sketch                      # before.png, sketch.png, mask.png (white may change), w<c>_<r>/source.png
extend_col.py paint 3 --dry               # says how many pictures are missing and what they cost; sends nothing
extend_col.py paint 3 --limit 2.50        # three takes of every window, 4K
extend_col.py compose -1=2 0=1 1=3        # one take for each window, named by its upper row
```

The paths file, in block pixels at tile size from the block's top left. Each key may be missing; a key it does not know is an error:

```json
{
 "paths": [{"name": "over the bridge", "points": [[700, 1900], [1100, 1960], [1700, 1900]], "width": 78}],
 "gaps": [[1336, 768, 1416, 2304]],
 "repairs": [[1500, 900, 1640, 980]],
 "new": [[-2, -1], [-2, 0], [-2, 1], [-2, 2]]
}
```

- `gaps` are cut out in pink. No join is cut out unasked, not even the one between the two columns: name every strip.
- `repairs` are parts of a finished tile to take from the paint. The painter does not see them marked, so the prompt must say what is wrong there.
- The mask reaches at most 16 px past what is named, and the fade between old and new lies in those 16 px. `sketch` prints how much of each finished tile may change, and where the mask touches the outer edge of the block: there the join with the tile beyond changes too, so look at it.
- Words: `<OUT>/prompt.txt` is written with the prompt of `extend_row.py` when it is not there. Edit it before the first paid picture. A `prompt.txt` in a window's own folder goes before it for that window.
- After a change to the paths file run `sketch` again; `paint` and `compose` refuse until you do. Once there are takes, only `repairs` and `new` may still change, because the takes were painted from the sketch.

**The money limit.** `paint` sends nothing without `--limit` (dollars, for everything this tool ever sent from this working folder, whatever OUT is, not for one run; pictures made with other tools, such as signs, are not in it). Each picture counts at `--price` (default 0.27: check today's price first), also one that came back empty, and it is written to `out/spent.json` before it is sent. The picture that would pass the limit is not sent: the ones before it are saved and the tool exits with an error. The first take of every window comes before the second of any. Takes on disk are not paid for again; to get a new one, move the old one away. Everything the painter sent stays in `raw<n>-<take>/`. A picture of the wrong shape, or smaller than the master, is refused and stays there. If a run was stopped half way, the next one uses the pictures that still came in and pays for none twice. After three failures with nothing to show it stops.

Then: pick the takes by eye, `compose`, and look at `<OUT>/after.jpg` and `cuts.jpg` (magenta: where one window's paint passes into the next). `compose` prints the largest shift of each take and where it is: on new land that is fine, on a finished thing it means the thing has moved. The tiles are in `<OUT>/extended/` and `<OUT>/extended2x/` (not the shared `extended/` of `extend_row.py`, which holds older ones); `tiles/` and `restored2x/` are never written. Copy them over (old ones to `backup/`), then `ONLY="..." build.py` and the join meter below.

### Measuring the joins: `join_meter.py`

`join_meter.py public/assets/lantern/worlds` prints one line for each join between the shipped tiles, such as `-2,1|-1,1 12.8 4.1@688`. The first number is the mean colour step over the join line divided by the ordinary step beside it (the 14 steps that lie 2 to 8 lines away; `seams.py` takes six, so its numbers differ a little). It needs no working folder and always exits 0: it measures and does not judge. Before a build, on the working tiles: `python3 -c "import c3, join_meter as j; print(j.measure(c3.load_working('<folder>/tiles'), cols=[-3, -2, -1, 0], rows=[-2, -1, 0, 1, 2, 3]))"`, run from this folder. A join is measured only when both its tiles are named, so take in the closed tiles around the block: new paint must meet them no worse than before.

The last number is the worst short piece of the join (86 px), and where along it that piece starts: the colour step over the join less the largest step beside it, in levels of 255. It finds a line through one house, which the mean hides. The line across the mill gave 7.3; `test_west_joins.py` holds the open joins under 5, and under 6 on the large tiles (172 px pieces). It does not replace looking: a shadow cut off flat gave 4.5, no more than busy ground does.

What the first number can tell: about 1 is a join no different from the lines beside it; a high number is a straight line of colour that can be seen (the worst joins of the west gave 12.8 and 5.2). What it cannot tell: it is a mean over the whole join, so a short bad piece in a long good join hides in it (see the last number); and it sees only the 9 lines on each side, so a smear, a haze, a doubled tree or a road that ends at the join can all give 1. In flat snow a step too small to see can give a high number, and in busy ground a visible one a low number. Use it to compare a join before and after; whether the join is good is decided by eye on the join sheet.

What a number can and cannot tell: drift and the changed-spots list catch a moved or lost thing. Nothing here measures a streak; `c3.py` passed the damaged tiles. Streaks, ghosts and haze are caught by looking at the join sheet, which is why the release rule in `docs/dev.md` names it.

What the whole-canvas trial showed: one 4 x 4 window of the whole block also removes the streaks and moves nothing, but small things (cabins, stalls, the sled) lose their detail. Windows of 2 x 2 keep it.
