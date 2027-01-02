# The islands, painted (ow-21, 2027-01-02)

Columns 4 to 6, rows -1 to 2: twelve tiles, and the edge of column 3. Every picture counted at $0.27. Limit $13.

**46 pictures, $12.42** (the limit was $13); the last one is the new lemon orchard of 2027-01-02, after the walk (ow-24). Each window was painted at least twice and the better take kept:

| Pictures | Used for | Kept |
|---|---|---|
| columns 3 and 4, 4 and 5, 5 and 6, each in three windows | the combed streaks, the stitch line, the cut rock, the pale band, the hard line in the sea, stones up the hill | one take of each window |
| the gap in the rocks | sand through the rocks to the grass of the north hamlet | one |
| the pier and its toys | pier, first post, buoy, toy seal, toy fish, toy frog | one |
| the sign "Number Pier" and five round game signs | ow-22 | six; two were painted a second time |
| four last spots, after the look by someone who had not painted | whole shadows in the desert, crisp stones on the hill, the blue door and the grass edge in the hamlet, two melted pots between the houses of the first island | one of each |
| one more spot, seen in the game itself | a heap of melted things beside the dome house at the pier became a clean wall and a flower pot | one |
| six more, found by a second look by someone who had not painted | melted pots, heaps and a see-through wall foot in the village by the theatre; two broken brown shapes before the theatre; a stepped shadow beside the dome house at the pier; crumpled boxes on the upper island; a bundle and a heap in the red-roof town (now a basket and two barrels); a lump behind an olive tree | one each |

Prompts of the signs are in `tools/lantern/signs/prompts/`. Painters' folder: `/pantheon/scratch/kids-learning-app/paint/islands` (`out/`, `signs/`, `tiles/`, `meter.py`, `moved.py`).

## Joins (join_meter.py, shipped files)

Inside columns 3..6, rows -1..2: worst mean 1.9 (was 2.5), worst piece 4.1 (was 4.2); limits 2.5 and 5. Sharp tiles pass under 6. `test_west_joins.py` holds it for columns -2..6.

Joins to closed land, before and now (mean, worst piece):

| Join | Before | Now |
|---|---|---|
| 3,-2 / 3,-1 | 1.4, 0.9 | 1.4, 0.9 |
| 3,2 / 3,3 | 1.1, 0.6 | 1.1, 0.6 |
| 4,-2 / 4,-1 | 1.7, 2.4 | 2.2, **5.6** |
| 4,2 / 4,3 | 1.2, 2.6 | 2.3, **12.7** |
| 5,-2 / 5,-1 | 1.5, 1.0 | 2.0, 3.0 |
| 5,2 / 5,3 | 1.5, 0.7 | 2.3, 4.4 |
| 6,-2 / 6,-1 | 1.8, 1.2 | **2.6**, **5.9** |
| 6,2 / 6,3 | 1.2, 0.8 | 2.0, **7.7** |

**Four of them are over the limit**, so AC1 is not met there. A child cannot see them: the camera stops at the edge of the open land. They are named in `OUTSIDE` in `test_west_joins.py` and **must be mended before row -2 or row 3 opens.**

## Two criteria changed

- **AC4 and AC5: the paint could not go to dev ahead of the code.** Column 4's new paint does not fit the old column 3: the worst pieces were 27.9, 25.9, 10.1 and 6.6 against a limit of 5, on land children walk today. So ow-21 and ow-22 go out in one pull request, with column 3, the sharp tiles and the signs.

## What stayed where it was

Measured by matching the old paint on the new in 605 patches with detail: 594 were found again, and all but 7 of these within 5 px. The seven, and the eleven not found, lie where things were painted on purpose (stones on the hill, the rock, the pier, the gap) or on plain sand, not on a house, the stage, the islands or a boat.

Where each thing is now stands in the code: `islandPaint.ts` (the pier's five things), `islandThings.ts` (houses, boats, lemons), `paintedGround.ts` (what the guide walks round), and the junctions in `homeMap.ts`.

## Left as they are

- From before: a doubled wall edge (3625, 3550), some lemons lying beside their trees, white specks in the olive trees, a grey slab in the arch of the dome house on the first island.
- New and small: scratches in the water under the pier, a chipped post top, a soft change of texture in the sea from x 5504, square pale patches under water (sharp 7320, 5470), marks on a tower a little like letters.
- The northernmost dome goes past the top of the open land.

## What was learned

- Measure the join to the land a child walks today before splitting paint and code into two deliveries.
- Ask for the look of someone who did not paint before the record, again: it found melted pots and half shadows.
- A round sign belongs beside its own thing: the buoy's sign first stood nearer to the frog than the frog's own. A unit test found it.

## Not checked

Not seen on a real tablet, and the founder has not seen it. A second look by a fresh eye found the repaired spots good and named the six more. Those six were then looked at only by the one who ordered them.

## Frame time

The same walk at the end of the coast, on dev and on this branch in turn, nine pairs, drawn by the graphics card with the processor slowed four times: 31.0 ms of work a frame against 29.8 (middle of the pairs: 5% more; the pairs run from 4% less to 13% more, because the machine was busy). The limit is 10%. The map keeps every thing of the whole world in its list, 645 now against 578, also what is far off the screen. Before the land grows much further that list should hold only what is near.
