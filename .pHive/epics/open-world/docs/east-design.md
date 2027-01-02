# The east coast and the islands: design (ow-16 on, epic open-world, t-127)

Version 2, 2027-01-01, after the grill (`grill-record-east.md`, 29 findings; each is answered in section 10). Version 1 is replaced. Written by the orchestrator.

Words used here. **Tile**: one painted picture of the map (1376 x 768); "2,1" is column 2, row 1. **Open block**: the tiles a child walks, which are also the tiles in the install and the ones with a sharp tile; one rectangle, one constant, as today. **Join**: the line where two tiles meet. **Door**: a game that stands on the map and is started there, in no room. **Sharp tile**: the same tile at twice the size, from the background pack `sharp`.

## 1. What he asked for

- 2027-01-01: three more tiles on each side of the public 3 x 3, 9 x 9 in all, "at least through the islands"; "we can continue to build out the wider map specs as we go"; not today; roughly when.
- 2026-12-29: "different places and they have more icons and more parts for us to see, and we can focus more on reading and doodling".
- 2026-12-26 and 29: one place for each kind of learning; two rooms behind a sign, now and then three, never a chain.
- 2026-12-23, still in force: eight studios, the Puppet Theater and Quilt Corner among them, stay closed until their hands-on revamp.

## 2. The two steps

| Step | Tiles | Open after it | Where the land ends, and why there |
|---|---|---|---|
| A, the coast | columns 2..3, rows -1..2 (8) | 24 | x 5504: the painted cliff behind the beach huts. The white village starts at about x 5590, so nothing is cut in half |
| B, the islands | columns 4..6, rows -1..2 (12) | 36 | open sea |

Version 1 cut at column 4, through the stage; cutting at column 5 goes through the first island. Column 3 is the only clean edge.

Step A is planned here in full (ow-16 to ow-20). Step B is outlined (section 9) and gets its own short design and grill when the coast has been walked, so that it uses what the coast taught.

## 3. What a child does on the coast

Two arms from Shell Shore, no ring yet (step B closes it):

1. **East**: over **new stepping stones** from Shell Shore's bird rock (3380, 1300) to the **sandbar** with the red post box, and on over the stones that were there to the **beach huts**. (Changed by ow-17: the painter made no crossing at the river's mouth in either take, and this one is the nicer walk. The south bank, from (3480, 1480) to the huts, has no way over the river yet.)
2. **North**: along the painted stones from Shell Shore's north beach to the **oasis**, the cloth line and the **clay ovens**. From the cloth line a second row of stones now runs down behind the lighthouse to the green hill, ending at about (5180, 160).

On foot from the plaza, measured on the dev site (ow-20): the sign of Word Beach 26.5 s, the last hut 28.7 s, the oasis 18.1 s, the clay ovens 29 s (the painting orchard is 18 s). A pin on the picture map goes there at once, and the day's path leads there.

**Seen but not walked to:** the sewing barn (its path and the foot of the stone bridge lie in row 3, which is closed), the lighthouse rock (its stones end at the foot of the green hill; whether the last steps to the tower can be walked is measured in ow-18, and if they can, it is walked to). Both answer a tap, section 5. The bridge stays without a trail until row 3 opens.

## 4. Six word games come out of Picture Pond

Picture Pond is a room painted as outdoors (t-140). All six of its games move to the hut beach and nothing else is open in it, so **the sign "Words" leads to the Word Tree alone** and the room is no longer entered.

| Door | Game |
|---|---|
| Hut nearest the river (purple roof) | First sound |
| Green roof | Rhymes |
| Blue stripes | Picture words |
| Yellow | Blend it |
| Pink, the far end | Missing letter |
| The striped deck chair | Clap the word |

- The games for the youngest stand nearest the way in, the hardest at the far end.
- **The rule of ow-14 holds unchanged** (`livesAtDoor`): a child a grown-up has locked in, and the flat look, keep the room as today. Ids, stars, levels and stickers do not change. Picture Pond's critter gets a place on the beach, as the same find.
- **One open-air sign**, "Word Beach", no room behind it, with a greeting in the recorded voice. Six round signs, at least 180 px apart, on the sand left of the huts and not in front of a door.
- **Words in two places, on purpose:** the beach is for hearing and building words (the sounds), the Word Tree for reading and spelling them. He sees this split before a public release; if he says no, each door is one line of data and the room has its game back.
- The row of huts is about 730 px tall and the screen shows about 660 less the top bar: four of the six are in view from the sign, the rest after a few steps.

No studio moves. Sand Beach stays in the Tide Pools hut. So a door stays "a game", and nothing has to be taught about studios.

## 5. Nothing looks alive and stays silent

On the day the coast opens (ow-18):

- **Lighthouse and barn**: a tap is a knock (sound), the window lights up for a moment and the guide turns to look. No card, no "soon" line, no walk to a place he cannot reach.
- Huts: the door's game, from the round sign and from the hut.

After it (ow-19), each through a kind that exists unless it says new: lighthouse lamp (new: the beam sweeps once), post box (peek), thread spools, each its own note (`note`), ovens (`puff`), cloth line (`swing`), splash in the oasis pool (the well's `splash`). With Calm or reduced motion each has a still version.

**No boat in step A.** Nothing in the code carries the guide over water, and the boats are painted into the sea. It is offered for step B with its real cost (code, a boat cut-out, water painted behind it).

## 6. Install, files, memory

- **No land pack.** 9 tiles wide the install runs out of room, not now: 44.6 MB today, about 47 MB after the coast, about 49.5 MB after the islands, limit 55 MB. So everything open stays in the install, works offline as today, and H1 to H5 do not arise. t-146 moves to before the north and must answer them first.
- **Files: our own test numbers** (545 and 550, `tests/e2e/open-south.spec.ts`, `smoke.spec.ts`), set on 12-12 from his worry about requests on the host. Count after the coast: 541 + 8 tiles + 1 sign + 6 round signs + 2 map sheets = 558. The tests go to **570 files and 48.5 MB**, with a line in `docs/decisions.md`. `scripts/budget.mjs` is not touched.
- **Memory**: 24 tiles hold no more at once than 16 do (16, simulated up to 36 tiles). Tiles are still let go at 2 tiles; 1.75 bought nothing. The sharp rule (at most 3 above 12) stays.

## 7. The picture map slides

With six columns a tile falls from 282 to 188 px and 17 pins do not fit.

- It shows **4 x 4 tiles at a time, in fixed stops**: columns -2..1 and 0..3 now; more stops as land opens. It opens on the stop whose middle is nearest the child. A drag or a large arrow goes to the next stop and always settles on one. So pins are settled once per stop, clear of the buttons and arrows.
- **From the village the huts are one tap away.** The arrow shows a small picture of what lies there (the sign of the next land), and wears the day's-path badge when the day's place is that way.
- Drawn from **one sheet for each 4 x 4 tiles** (columns -2..1, columns 2..5; closed tiles left out), made by a script from the tiles, with a test that it is not older than they are. Two files, about 22 MB in memory against 64 MB today. A sheet that does not load: the soft picture shows, pins work.
- It is a screen: the real `/hive:design` first, then design review. With four columns open there is one stop and no arrow, so ow-16 can ship before the coast and change nothing but what it is drawn from.

## 8. Paintings

The 4K paint is the master of columns 2 and 3; the normal tile is made from it (as for column -2). Open tiles of column 1 change only inside named spots and are compared byte for byte outside them. **Every point in this document is measured again on the result.** What must stay where it is, within 20 px: the huts, the lighthouse, the post box, the barn, the pool, the ovens.

| Repair | Why |
|---|---|
| Stepping stones from Shell Shore to the sandbar (planned: at the river's mouth) | no crossing today |
| Five whole huts, each with a door to the beach | the green one is a roof on a strip of yellow |
| The corner (2752, 1536): cut rose bush, green streak | worst piece 12.7 and 6.8, limit 5 |
| 1,0/2,0 (mean 3.5), 1,-1/2,-1 | over or near the 2.5 limit |
| Grey band along 2,-1/2,0 and 3,-1/3,0, smear 3,1/3,2 | seen by eye |

The west's join tests (mean at most 2.5, worst piece under 5) hold for the coast before it opens, outer joins no worse than today.

**Money.** The west used 14 pictures for 4 tiles, $3.78. At that rate 8 tiles are 28 pictures, $7.60, and seven signs about $2.80: **about $10.40; the painting stops at $13** and I look again. His limit is $100 in all. If money or time stops early, the order is: crossing, huts, corner, joins. A join that does not pass keeps the coast closed.

**Far towns** (data only): Korea becomes columns 5..6, rows -1..1; China rows 4..5. Japan stays. That passes the spacing test for step A. For step B the grill found one fit (Korea 5..6 x 4..6, China one column); decided there.

## 9. Stories

| | Story | After it a child has |
|---|---|---|
| ow-16 | The picture map slides (design first) | the same map, drawn lighter |
| ow-17 | Paint the coast: joins, crossing, five huts, signs | nothing new; joins on open land mended |
| ow-18 | Open the coast: block, trails, six doors, knocks, towns, limits | the coast, complete, nothing silent |
| ow-19 | More to touch on the coast | lamp, post box, spools, ovens, cloth, pool |
| ow-20 | The coast walked as a child would, and the review page | |

Order: 16 and 17 do not touch the same files and may go in either order; 18 needs both; 19 needs 18; 20 needs 19. Each is fine if the next is late.

**Outline of step B** (numbers from ow-21, planned after ow-20): paint and open columns 4..6; steps in the rocks from the huts to the white village; stones counted aloud on the way to the islands; the four number games of Hop Dock on the two islands (and what then becomes of Hop Dock, which would keep only the Folding Bench); something open to play at the stage, a studio only if it is one of the open ones; the boat; the red-roof town is looked at and answers a knock.

## 10. Answers to the grill

| | Answer |
|---|---|
| V1 studio at a door | Dropped. No studio moves; a door stays a game |
| V2 what a tap on a house does | Section 5: a knock, the window lights, he looks. No water ring |
| V3 "open block" means three things | They stay one: no land pack now. To be split when t-146 is planned |
| H1, H2, H3, H4, H5 | Arise from the land pack only. All open land stays in the install. Noted on t-146 as what it must answer |
| H6 files | Counted in section 6; test numbers raised with a reason |
| H7 rooms left empty | All six games leave and the room is not entered; the Clay Hut is closed and will need a home when it is rebuilt. Hop Dock is not touched in step A. Recorded room lines are then only heard by children who still have the games in the room |
| H8 stage cut | Step A ends at the cliff |
| H9 bridge and barn path in row 3 | Neither is walked to in step A |
| H10 no ring | Said plainly: two arms |
| H11 times | 27 s and 15 s by the grill's measure; real trails are timed in ow-20 |
| H12 boats, lamp | No boat in A; the lamp is counted as new |
| H13 huts close together | Section 4; the spacing test holds the six signs |
| H14 worst pieces | In the repair list; the west's tests apply |
| H15 master | Section 8 |
| H16 money | Section 8, at the west's real rate |
| H17 towns | Section 8 |
| H18 1.75 | Dropped |
| H19 Pattern quilt | Not moved |
| U1 youngest farthest | The easiest game stands nearest. Reading Cabin keeps its four sound games close to the village, so the first sounds are still near |
| U2 pins out of sight | One tap, with a picture on the arrow; stops, not free sliding |
| U3 sea tiles | Not in step A. In B a named list of tiles that are only looked at |
| U4 order | Section 9 |
| C1 closed studios | They stay closed |
| C2 words in two places | Two parts of reading, named; his to see before a public release. It goes to dev before that, as he was told on 2027-01-01 |
| C3 silent houses | Answers ship with the opening |

## 11. For the founder

**Goes to dev without him:** tiles, repairs, trails, things to touch, the sliding map. **His to see before a public release:** the six word games on the beach, the sign, the sliding map. Told to him wrongly on 2027-01-01 and to be corrected: the puppet theater and the second quilt activity do not open; the stage and the barn get something else or wait for the revamp.

## 12. Facts (2027-01-01, dev 2e16490f)

- Columns 2..3 x rows -1..2 are about 1.2 MB of normal tiles; all 20 of the east 3.6 MB. Install 44.64 MB, 541 files.
- Joins (mean): 1,-1/2,-1 2.2; 1,0/2,0 3.5. Worst piece: 1,2/2,2 12.7; 2,1/2,2 6.8.
- No sharp tile exists for columns 2..6.
- Guide's speed 198 painting px a second. Everything else is in the grill record's table of claims.
