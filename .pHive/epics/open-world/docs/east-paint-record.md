# The coast, painted (ow-17, 2027-01-01)

Every picture counted at $0.27, signs too, which cost less. Limit $13.

| # | Picture | Used for | Kept |
|---|---|---|---|
| 1-3 | columns 2 and 3, one window for each pair of rows, take 1 | the sea front, the lighthouse, the bottom window with the stones to the sandbar | the bottom one; the top two lost to take 2 |
| 4-6 | the same, take 2 | oasis, ovens, sea; the two whole huts of the bottom window | yes, the huts set into take 1 |
| 7-9 | columns 1 and 2, only the strip over their join, take 1 | cliff foot, path, boulders, fence, rose bushes | yes |
| 10-12 | the same, take 2 | - | no: a green smudge in the path, one bush far too big |
| 13 | columns 3 and 4, rows -1 and 0, take 1 | the shoreline going on past the lighthouse | yes |
| 14 | the same, take 2 | - | no: the other curve is softer |
| 15-21 | the sign "Word Beach" and six round game signs | ow-18 | five; two again, below |
| 22-23 | "Word Beach" without a face on the starfish; two hands, light and dark | ow-18 | yes |
| 24 | columns 2 and 3, rows 0 and 1, after the review, take 1 | the two lighthouse windows | yes |
| 25 | the same, take 2 | clean steps and doors of the yellow and striped hut, plain rock where a see-through patch was | yes |

**25 pictures, at most $6.75.**

Small spots were mended by copying ground from beside them, with no picture paid: crumbs by two huts' steps, specks on the purple door, the squiggle in the purple hut's round window, a brown smear by the driftwood log, a pink stain on the blue quilt patch, a square of wrong texture in the sea, two straight edges in the light on the sand. The outer edge of columns 2 and 3 fades into the paint from before over 32 px, so the closed land still fits.

## Joins (join_meter.py, shipped files)

Before: the worst short piece was 12.7 (columns 1 and 2, row 2), the worst mean 3.5.

Now, inside columns 1..3, rows -1..2: worst mean 1.7, worst piece 4.2 (limit 5), on the sharp tiles 2.3 (limit 6). `test_west_joins.py` holds it for the whole block, columns -2..3.

Joins to closed land, before and now (mean, worst piece):

| Join | Before | Now |
|---|---|---|
| 2,-2 / 2,-1 | 1.2, 0.9 | 1.2, 0.8 |
| 3,-2 / 3,-1 | 1.3, 0.9 | 1.4, 0.9 |
| 2,2 / 2,3 | 1.3, 1.3 | 1.3, 1.3 |
| 3,2 / 3,3 | 1.0, 0.6 | 1.1, 0.6 |
| 3,-1 / 4,-1 | 1.4, 0.1 | 1.3, 0.4 |
| 3,0 / 4,0 | 2.2, 1.2 | 2.1, 3.2 |
| 3,1 / 4,1 | 1.7, 0.6 | 1.8, 0.8 |
| 3,2 / 4,2 | 1.0, 0.1 | 1.0, 0.3 |

All are far under the limits. The few that went up did so by a tenth or two, except the piece on 3,0 / 4,0 (1.2 to 3.2): there the join cuts a repainted rock (y 602..688). 4,-1 and 4,0 were repainted at the shoreline; 4,-1 / 5,-1 went from 1.5, 0.7 to 1.8, 2.0.

**The numbers do not see everything.** In column 4, along x 5504..5570, the paint from before has combed streaks: worst on the boulder at y 1400..1490 and in the fields at y 1540..2270, with a broken stitch line near (5510, 1645), and a like band along y 1536 from x 5780 to 6880. The rock at y 615..770 has a new sunlit top that stops in a straight upright line at x 5504, where the old blue-grey rock carries on. The open land ends at x 5504, so step A does not show them. They must be mended before column 4 opens.

## Today's open land

Column 1 differs from the paint before only at x 1328..1375 of each tile, except the path stones (1,-1: from x 998, y 192..383) and the rose bushes (1,1 and 1,2: from x 1284, y 672 of the one to 191 of the other). Compared pixel by pixel on the working tiles; the shipped files are encoded anew, which changes other pixels by amounts nobody sees. In that strip a cut shadow, a step in the sea, a broken fence and some paving of the bridge were mended too.

**One new thing shows today:** a stone path starts at about (2385, -460) and runs off the edge of the open map. It leads somewhere once ow-18 is in; the two should reach a public release together.

## Where things are, for ow-18

World points, read off the new paint to about 10 px. Measured by matching the old paint on the new: **none of these moved** (crate: 1 px): lighthouse, pier, post box, oasis pool, cloth line, ovens, pink, yellow and striped hut, deck chair, crate, barn, stone bridge.

| Thing | Point |
|---|---|
| Stones, Shell Shore to the sandbar | bird rock (3380, 1300); (3490, 1310) (3600, 1270) (3725, 1255) (3800, 1205) (3935, 1195); ashore at (4010, 1150) |
| Sandbar | about 3910..4490 by 890..1180 |
| Stones, sandbar to the huts | (4480, 1060) (4550, 1090) (4625, 1080) (4705, 1105) (4735, 1150) (4810, 1135); ashore at (4870, 1130) |
| Foot of the steps: pink, yellow, stripes, green, purple hut | (4960, 740) (5055, 885) (5145, 985) (5230, 1150) (5215, 1350) |
| Doors, same order | (5035, 690) (5140, 780) (5230, 880) (5300, 1080) (5300, 1290) |
| Lighthouse windows, upper and lower | (4640, 51) (4622, 165), each about 30 by 35 |
| Deck chair | (5008, 1329) |
| North path | from about (2400, -460) by (3000, -420) (3400, -350) (3600, -270) to the fork at (4100, -290) |
| From the fork | up to (4650, -560), and down by (4300, -190) (4560, -130), behind the lighthouse, (4850, -20) (5050, 40) to (5180, 160) |
| Oasis pool | 3570..3960 by -560..-390 |

**Not in this change:** the eight sharp tiles of columns 2 and 3 and the seven signs. The build refuses files no open land uses, so they wait, finished, on the branch `feat/ow-18-open-the-coast`. That branch also makes `test_nor_on_the_large_tiles` hold all six columns; they pass today.

## What was learned

- Two huts grown together are quicker to put right by setting whole ones from the same picture in the sketch, in new colours, than by asking in words.
- Where new paint ends at closed land, look at the join there as well: sand ran into the next tile's sea in a straight line. One window over that join gave the coast its curve.
- The painter does not put a crossing where the sketch shows a band over running water. It likes stones from rock to island.
- "No face" in the general words is not enough for a starfish; say it beside the starfish.

- A reviewer who had not seen the painting found in four minutes what I had stopped seeing: toys melted into steps, windows that looked like writing. Ask for that look before the record is written.

## Tools

`tools/lantern/signs/cut.py` is new: it cuts a painted sign off its blue background. The signs' prompts are in `tools/lantern/signs/prompts/`.

Painters' folder `/pantheon/scratch/kids-learning-app/paint/east`: `all/` (every tile now), `all2x/`, `out/col1..3` with prompts and takes, `spots*.py`, `edges.py`, `rough.py`, `signs/`, `fix3.py` and `f3/` for the last pass.

## Not checked

Not seen on a real tablet, and the founder has not seen it yet. The coast stays closed until ow-18.
