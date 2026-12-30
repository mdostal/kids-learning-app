# The west, painted (ow-09, 2026-12-30)

Every picture counted at $0.27 (the published price of a 4K picture is about $0.24; the 1K signs cost less). Limit $5.

| # | Picture | Used for | Kept |
|---|---|---|---|
| 1 | top window, take 1 | - | no: the snow hill came out green |
| 2 | middle window, take 1 | - | no: too much was cut out in pink, the painter invented its own scene |
| 3 | top window, take 2 | lake, deck, path over the snow, the wavy snow edge | yes |
| 4 | bottom window | orchard, river, easel, paint table, desk | yes |
| 5 | middle, second pass | path to the bridge, meadow by the mill, snow by the red book, bench, red book | yes |
| 6 | bottom, second pass | stone path down the bank | yes |
| 7 | columns -3 and -2, rows -1 and 0 | the end of the pond and the snow edge on the closed land beside it | yes |
| 8-11 | sign "Painting", round pictures for free draw, coloring, dot to dot | ow-10 and ow-11 | yes, in the painters' folder |

| 12 | columns -3 and -2, rows 0 and 1, after the review | whole apple trees and soft shadows at the west join | yes |
| 13 | columns -3 and -2, rows 1 and 2, after the review | trees and path at the west join | yes |
| 14 | the bank and the bridge, after the review | - | no: it left the cut stones and took the bridge path away |

**14 pictures, at most $3.78.**

## Joins (join_meter.py, shipped files)

Worst join of the block before: 12.8. Now 2.5 or less for every join of columns -2..1, rows -1..2, and for every join to the closed land around column -2. `test_west_joins.py` holds it.

The number is a mean over a whole join and hid short faults: a review by eye found a straight edge 30 px long, a line through a tree top, cut stones and a stray puff of snow. All were mended. Look at the sheet: `npm run join-sheet -- --block=-3,-1,-2,3 --out <dir>`.

The joins to the closed land in the west are as before. Those above and below column -2 measure higher than before (about 2 against 1): the new paint has a finer grain than the old. By eye they do not show.

## What was learned

- Cut out little. Rough the ground in with plain colour and ask for it to be finished; a lot of pink makes the painter start its own scene.
- Two passes: first the two good outer windows, then only the spots that are left.
- Where the paint moved an edge a little, a square mask shows. Cross over along a line where old and new agree: between trees, along a path.
- `cross.py` takes a part of a picture along a line you draw, with its colours matched.
- A few cut stones are quicker to mend by copying whole ones from the same path than by painting.
- Clear old rough copies from the working folder: one was read as a source.
- Two pictures that touch the same strip must be faded into each other, not picked pixel by pixel.
- Flat snow can measure over the limit through compression alone: `MIN_Q=96` with `ONLY`.

## Where things are

Painters' folder `/pantheon/scratch/kids-learning-app/paint`: `tiles/` and `restored2x/` (the sharp tiles of column -2 wait there until ow-10), the tiles from before in `backup/before-west/`, and `west/` with the prompts, plans, scripts and `west/signs/` with the four cut-outs.

## Not checked

Nobody but the painter's helper has looked at it yet; the founder sees it on the review page. Not seen on a real tablet. Small things left: a pale patch of haze on -2,0 near (877,197), and the last two stones of the lake path on -2,-1 near (1357,619) touch.
