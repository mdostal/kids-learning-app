# Grill Record — open-world, the islands (ow-21 on)

**Source draft:** `.pHive/epics/open-world/docs/islands-design.md` (version 1, 2027-01-01, on dev 666a7e82)
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** absent (heuristic pass; `east-design.md`, `grill-record-east.md`, `east-paint-record.md`, `docs/decisions.md` and the tests of the coast used in their place)
**round_number:** 1
**unresolved_count:** 22
**Generated:** 2027-01-01T22:24:00-06:00

## Summary

- Vocabulary mismatches: 3 findings
- Hidden assumptions: 10 findings
- Unresolved tensions: 5 findings
- Convention violations: 4 findings
- Posture mismatches: clean

"Draft" lines are lines of `islands-design.md`. Code was read, not run in the game. The painting of columns 3..6, rows -2..3 (`c3-6.png`) was looked at in full size at every point the draft names. Three things were run: the ring and the walks over the trail graph of `homeMap.ts`, `join_meter.py` on columns 3..6, and the far towns against both of their tests by hand. Short names: `homeMap.ts`, `signRooms.ts`, `mapStops.ts`, `worldMap.ts`, `worldThings.ts`, `culturalTowns.ts` are in `src/core/lantern/`; `openEast.test.ts` is in `tests/unit/`. Points are painting px, good to about 20 px. The screen shows 953 by 662 painting px (1180 x 820 at scale 1.2385), the guide in the middle. He walks 198 px a second. Most serious first within each category.

The crops and scripts behind the findings are in `/pantheon/scratch/kids-learning-app/open-world/islands/grill/` (`a-steps` to `k-sail`, `ring.py`, `meter.out`).

## Vocabulary mismatches

- **V1** — "Village" names four things, and one of them becomes a sign a child hears.
  - Draft location: line 92 ("From the village the islands are two taps away": the home village), lines 22-23, 31 (the white village), lines 26, 57 (the northern village), line 47 (the sign "Number Village")
  - Reference: both designs call Ramble Hollow's plaza "the village" (`east-design.md` lines 32, 79); the code calls the eight far towns villages (`culturalTowns.ts:2-5`).
  - Why it matters: the guide greets a child with the sign's name. "The village" is home.
  - Question for planner: which one keeps the word, and what are the other three called here and on the sign?

- **V2** — The table's "Door" column holds the two signs; the doors are in the column "Game".
  - Draft location: lines 45-53, against line 5 ("Door: a game that stands on the map")
  - Reference: in the code a door is a game with a round sign, a place to stand and a painted thing that opens it too (`homeMap.ts:557-561`). See H5 for the things.
  - Question for planner: is each row's door the game, and if so what is its round sign's spot and its thing?

- **V3** — "Counting Cove (plaza)" is not on the plaza, and it is two rooms.
  - Draft location: line 60; line 41 ("stay close to the plaza")
  - Reference: the sign "Counting" stands at (636, 1217) on tile 0,1, 2,343 px and 11.8 s from the plaza by trail, with Tide Pools and Hop Dock behind it (`homeMap.ts:472`). The farm shop's sign is 15.5 s away.
  - Question for planner: is the first of the "three places" the sign "Counting" with both rooms, and is 12 s "close"?

## Hidden assumptions

- **H1** — Draft calls part 6 of the ring "open sand, no path". At its east end there is no sand: a red rock and boulders stand from the cliff into the sea.
  - Draft location: line 27; line 86 ("if the painter cannot make them, the ring opens from the north side")
  - Seen (`h-pinch.jpg`, `c-shore.jpg`):
    - The point (7000, -420) lies on a boulder at the water's edge.
    - West of the northern village's grass the red rock's foot comes down to about y -560 at x 6760..6880, and a boulder fills x 6770..6880, y -560..-425 below it, with more boulders to x 7050. The water begins at y -430.
    - The sand of the bay ends at about (6740, -480). The grass begins at about (6800, -570). Between them is rock.
    - North of the rock the land leaves the open block (y -768).
    - A straight line from (7000, -420) to (5600, -50) runs through the sea: the shore bends north to about y -480 at x 6700 and the water is 300 px wide under the line. Along the foam the walk is about 500 px longer.
  - Why it matters: the ring does not close on the north side without paint, and section 5's repair list has nothing here. The fallback for the steps leans on this side.
  - Question for planner: how does a child get from the bay's sand onto the northern village's grass, is it a repair with money and an order in section 5, and what is the ring if neither this nor the steps can be painted?

- **H2** — Draft starts the steps at "the huts (5400, 1150)". That point is the back corner of the green hut, and no sand leads to it.
  - Draft location: lines 22, 74 ("across the join at x 5504, y about 1000..1250"), line 84 ("changes only inside the steps' window")
  - Seen (`j-huts.jpg`, `a-steps.jpg`):
    - The green hut stands on x 5270..5460, y 960..1170; the purple hut's roof begins at y 1180. Between the two there is about 10 px.
    - The rock wall runs x 5440..5660 behind the whole row. The only sand that reaches it is below the purple hut, at about y 1400..1440, 200 px south of the window.
    - The window of the steps, x up to 5504 and y 1000..1250, holds the back of the green hut and the purple hut's roof.
  - Reference: both huts are doors, with outlines measured to the pixel and held by tests (`homeMap.ts:572-574`, `openEast.test.ts:125-145`); a tap on a hut opens its game.
  - Why it matters: the walk to the steps goes through or behind two games' doors, and a repaint inside the window can move what those outlines were measured on.
  - Question for planner: where does the foot of the steps stand on sand, which way does the guide get there past the huts, and what in column 3 may the painter touch?

- **H3** — Draft says the steps "are needed for the ring". A grass hill already joins the coast to the white village, and the draft does not look at it.
  - Draft location: lines 22, 86
  - Seen (`i-hill.jpg`): the stones behind the lighthouse end at `duneEnd` (5150, 125), at the north-west foot of the green hill (`east-design.md` line 30). From there grass runs unbroken over the hill, about (5300, 230) (5700, 330) (6000, 420), to the olive trees and the houses above the stage. No rock crosses it. No path is painted on it either, as on part 6.
  - Measured: plaza to `duneEnd` is 25.0 s; over the hill to the stage about 1,370 px more, 31.9 s in all. Over the huts and the steps it is about 35 s.
  - Why it matters: it changes what the steps are for, what the ring is, and what happens if the steps fail.
  - Question for planner: is the hill a way in, and if so are the steps still in the first painting or only a second way?

- **H4** — The ring is about 17,000 px and a minute and a half, not 11,000 px and a minute. The draft gives no time to any of the five doors.
  - Draft location: line 29
  - Measured (`ring.py`): the new parts, straight between the draft's own points, 8,735 px (9,237 along the paint); the east arm from Shell Shore to the huts 3,385 px; the north arm to the clay ovens 4,853 px. Together 16,973 to 17,475 px, 86 to 88 s.
  - From the plaza on foot, at least: the sign "Number Village" 33 s, the stage 35 s, the sign "Number Islands" 42 s, the houses of the first island 45 s, the end of the stones on the second 48 s. The painting orchard is 18 s and Word Beach 26.5 s (`east-design.md` line 32). The first figure agrees with the dev site's: 26.2 s to the huts here.
  - Question for planner: what are the real lengths and times, and is 42 to 48 s on foot to a game the plan?

- **H5** — Draft gives four of the five doors a stretch of ground, not a thing. One of the spots is in the sea. The games' recorded lines are about a pier.
  - Draft location: lines 48-53, 55
  - Reference:
    - A door has a painted thing that opens it, and a test asks for it (`homeMap.ts:557-561`, `openEast.test.ts:107-115`). Only "the round stage" is one. "The village path", "by the houses" and "where the stones end" are not.
    - "The water's edge by the rowing boat, about (6700, 1000)" is about 250 px out from the sand, which ends at x 6400..6500 there. The boat lies at x 6750..6950, y 1110..1220 (`e-stage.jpg`).
    - In the room the five things are a pier post, a buoy, a toy fish, a toy seal and stepping stones (`places.ts:552-563`). The lines say "The frog hops along the pier... tap the plank", "Some planks lost their numbers! Put the right buoy in each gap", "The pier is fixed!", "The seals have number balls" (`content/lines/cove.json:54-70`). A real pier is painted at the lighthouse, in column 3.
    - Line 39 quotes "Hop across the stones" as a game. No game or line has that name; skip count says "Cross the water! Tap the stones in skip order".
  - Question for planner: which painted thing opens each game, where do its round sign and the guide stand, and do the lines about planks and a pier fit where the game is started?

- **H6** — The sign "Number Islands" has one of its two games on another island, and the room moves out to two signs where the rule was written for one.
  - Draft location: lines 43, 51-53, 56
  - Reference:
    - From the sign at (8050, 620) to the end of the stones at (9000, 100) is 1,083 px. The screen reaches 476 px to each side. The greeting of an open-air sign says the games are here: "Every little hut has a word game. Tap one!" (`content/lines/lantern.json:38`).
    - `movedOut` gives one sign, that of the room's first game (`signRooms.ts:19-22`). For Number Pier that is "Number Village". A child whose lock ends inside the room is put there (`src/main.ts:496-501`). The critter of a room that moved out stands in view of one junction (`homeMap.ts:654-657`).
    - Each sign needs its greeting in the recorded voice and its picture, by test (`openEast.test.ts:95-105`). The draft counts seven sign pictures and no voice.
  - Question for planner: what does a child at the sign "Number Islands" see and hear of skip count, which of the two signs is the room's for the critter and for leaving the room, and who records the two greetings?

- **H7** — Two of the things that "answer" cannot: the sailboat is never on the screen, and a boat that rocks needs what the draft says a boat ride lacks.
  - Draft location: lines 64, 66, 68
  - Seen (`k-sail.jpg`): the sailboat lies at x 7500..7740, its sail from y 915 and its hull at y 1100..1200. The nearest ground is the stones at y about 650; from there the screen ends at y 981. No trail of the draft shows more than the top 65 px of the sail.
  - Reference: `swing` turns a piece cut out of the painting (`worldThings.ts:71-76`). The boats are painted into the water. Line 68 gives "water painted behind it" as a cost of the ride; `east-design.md` line 66 says the same of any boat that moves.
  - Question for planner: from where is the sailboat seen, and what is under a rocking boat?

- **H8** — "`mapSheets` adds 6..6 and regrows nothing else" is wrong: the second sheet doubles.
  - Draft location: lines 90, 92
  - Reference: the sheets are cut at columns -2, 2 and 6 (`mapStops.ts:63-80`). `c2r-1` holds columns 2..3 today (215 KB) and would hold 2..5; `c6r-1` is new with one column. In memory a sheet counts as three tiles and stays once shown (`worldMap.ts:140-141`, `HomeScene.ts:1251`): three sheets after this step, two today.
  - Confirmed beside it: the stops are -2..1, 0..3 and 3..6, and the home village is two arrows from the islands.
  - Question for planner: do the 0.4 MB and the memory line count the sheet that grows and the third sheet?

- **H9** — "Most houses are in row 3" is wrong, and three tiles of the step have no trail, not two.
  - Draft location: line 33
  - Seen (`g-town.jpg`): of the town inside columns 5..6, the bell tower, the square and nine of about fourteen houses stand in row 2 (y 1790..2304). Row 3 has the harbor, the lower stairs and about five houses. The tower's tip is at y 1545, so "starts at y 1550" holds, and the screen does end at y 1191 from the island's south tip.
  - Reference: tile 5,1 is sea with two boats and has no ground either. For the coast a test asked that a trail leads onto every tile and that all are seen (`openEast.test.ts:50-54, 311`). Tiles 5,2 and 6,2 are 0.46 MB of the install, and each gets a sharp tile.
  - Question for planner: which tiles are named as looked at only, what does the test of the islands ask of them, and what does a child get for tapping a town on the picture map?

- **H10** — "The joins are not what is wrong here", with one join 0.03 under the limit and every tile made anew.
  - Draft location: lines 80, 84
  - Measured (`meter.out`): 5,-1 / 6,-1 has a mean of 2.47; the limit is 2.5 (`tools/lantern/world/test_west_joins.py:11`). The draft's other figures hold: worst piece 4.2, on 3,0 / 3,1. The normal tiles of all twelve come from a new 4K paint.
  - Reference: for the coast, "a join that does not pass keeps the coast closed" (`east-design.md` line 97). The draft states no such gate.
  - Question for planner: does the coast's gate hold for the islands, and is 5,-1 / 6,-1 in the order of repairs if it goes over?

## Unresolved tensions

- **U1** — "Each stone shows its number and the recorded voice says it" against "it never delays the walk".
  - Draft location: line 66
  - Tension: between the stage and the first island there are about thirty stones in 906 px, two and three abreast (`k-sail.jpg`). At 198 px a second he passes one every 0.2 to 0.3 s. "Seventeen" takes longer than that to say. The other two crossings are 320 and 776 px.
  - Also open: which stones of a cluster count, whether the way back counts down, and which of the three crossings count. The number words exist up to a hundred (`content/lines/numbers.json`).
  - Question for planner: which gives way, the walk's speed or a number for every stone?

- **U2** — "Nothing looks alive and stays silent" against what is open on the first day.
  - Draft location: lines 31, 62-66
  - Tension:
    - The orchard trail is a dead end made so that a child sees tile 4,2. Lemons answer in ow-23. On the day of ow-22 the trail ends at trees that do nothing.
    - About seventeen white houses have painted doors, and stone paths lead to several of them. Each answers a knock and lights a window. None opens. The coast's two knocks are on houses "where no path leads" (`docs/decisions.md`, ow-18).
    - "Missing number" stands "by the houses": if a house is its thing, one house of a cluster opens a game and its neighbours only knock.
  - Question for planner: what answers at the end of the orchard trail on the first day, and what does a child learn from a lit window behind a door he can walk up to?

- **U3** — The stage is a door and an instrument.
  - Draft location: line 50 ("the round stage, its rows of seats are steps"), line 66 ("the stage's seats, a note for each row")
  - Tension: a tap on a door's thing opens its game (`homeMap.ts:559-561`). The seats are the stage.
  - Question for planner: which part of the stage opens "Put in order" and which part plays?

- **U4** — "Serial. Each is fine if the next is late" against what ow-21 can put on dev.
  - Draft location: lines 99, 104
  - Tension: the build refuses files no open land uses, so the coast's tiles and signs waited on the next story's branch (`east-paint-record.md`, "Not in this change"). What ow-21 can land alone is its change to column 3, which is open: steps up a cliff to closed land. The coast's paint left a path running off the map in the same way.
  - Question for planner: what of ow-21 reaches dev before ow-22, and is the row "nothing new" true for column 3?

- **U5** — "Each a step further" against which game stands where.
  - Draft location: lines 41, 45-53, 60
  - Tension: by the plan's ages the hungry fish and skip count are for the oldest group alone, number line for the two older groups, put in order and missing number for the middle group (`docs/plan/activities.md:755-836`). The draft puts the hungry fish in the village and missing number on the far island. The coast put "the games for the youngest nearest the way in, the hardest at the far end" (`east-design.md` line 49). No game of the five is for the youngest group, and all are 33 to 48 s from the plaza.
  - Question for planner: is there an order from the village to the islands, and which is it?

## Convention violations

- **C1** — Counting in three far places, against "one place for each kind of learning".
  - Draft location: lines 11, 60, 108
  - Convention: founder, 12-26 and 12-29, quoted in the draft's own line 11; `homeMap.ts:605`. For words the coast's design named the two parts and why (`east-design.md` line 52). Here the reason given is distance. A fourth spot, the tide pool count, is at Shell Shore.
  - Question for planner: what is each place for, said the way the coast's design said it, or is this a stated deviation for him to see?

- **C2** — The 12-29 quote is cut before "and we can focus more on reading and doodling".
  - Draft location: line 10
  - Convention: the full sentence is in `east-design.md` line 10. The step opens twelve tiles and puts number games on them; nothing in it is reading or drawing.
  - Question for planner: is the cut meant, and does the step answer the second half of his sentence or say that it does not?

- **C3** — The third stop moves the picture map three columns, against "half a sheet on".
  - Draft location: line 92
  - Convention: "an arrow or a drag goes half a sheet on, so half of what a child saw is still there" (`docs/decisions.md`, ow-16). Stops -2..1 and 0..3 share two columns. Stops 0..3 and 3..6 share one, column 3.
  - Question for planner: does the decision change, or the stops?

- **C4** — Some thirty points and five lengths, and no picture.
  - Draft location: lines 5, 20-27, 45-53, 72-78
  - Convention: founder feedback, "define working terms once with a picture and sizes before giving numbers in them" (memory, `define-terms-with-a-picture.md`). Three of the draft's points are not on what the text says: H1, H2, H5. The gridded picture exists in the scratch folder and is not cited.
  - Question for planner: does the design carry the picture with its points marked?

## Posture mismatches

Clean.

## Notes

**Claims tested**

| Draft | Claim | Result |
|---|---|---|
| 16 | 12 tiles, 36 open; columns 5 and 6 outside columns -4..4 | Confirmed. Eight of the twelve are outside his 9 x 9 |
| 22 | rocks between the huts and the white village; nothing painted across | Confirmed. The foot point is on a hut, H2 |
| 23-26 | village path, stones to the first island, to the second, to the northern village: painted | Confirmed at every point |
| 27 | the sandy shore is open sand | Refuted at its east end, H1 |
| 29 | ring about 11,000 px, about a minute | Refuted: about 17,000 px, 86 to 88 s, H4 |
| 31 | orchard at x 5750..6900, y 1600..2300; a trail from (6000, 1350) | Confirmed: grass all the way (`b-orchard.jpg`). The trees run on into row 3 |
| 33 | 330 px below the guide, 475 to each side; view ends at y 1190 from (8750, 860) | Confirmed: 331 and 476; the tip is sand |
| 33 | the town starts at y 1550; most houses are in row 3 | First confirmed, second refuted, H9 |
| 39 | Number Pier is painted as outdoors, with buoys and stones | Confirmed (`places.ts:541-563`). "Piers": one |
| 40 | Number Pier has no studio; Hop Dock has the Folding Bench, open | Confirmed (`studioList.ts:51`, `studios.ts:14`) |
| 41 | Number Pier's games are the harder ones | Confirmed by the plan's ages |
| 43 | all five leave; the sign "Shapes" leads to the Shape Shop alone | Confirmed in the code's rule (`signRooms.ts:19-33`, `homeMap.ts:474`). Two signs: H6 |
| 58 | the label is "Shapes and numbers" today | Confirmed. The Shape Shop also has coins, change and two measuring games |
| 64, 66 | `swing`, `pick`, `note`, `puff`, a knock exist | Confirmed (`worldThings.ts:43`) |
| 80 | joins at most 2.5 mean (5,-1 / 6,-1), worst piece 4.2 | Confirmed: 2.47 and 4.2, H10 |
| 82 | the northernmost dome goes past the top of the open land | Confirmed: the line y -768 cuts the house about 80 px below the dome's top. The camera stops at the open block (`worldMap.ts:209`) |
| 85 | coast: 25 pictures, $6.75; 32 pictures are $8.70 | Confirmed (32 x $0.27 is $8.64) |
| 90 | 12 tiles are 2.4 MB | Confirmed for today's files: 2.35 MB. They are made anew; 6,1 alone is 0.68 MB |
| 90 | 47.3 MB now; 590 files | Not rebuilt. Twenty new files by the draft's own list |
| 91 | at most 16 tiles held on 36 | Confirmed by the rule itself: tiles farther than two are let go, and the block is four rows high |
| 92 | three stops: -2..1, 0..3, 3..6; two taps from the home village | Confirmed |
| 92 | a sheet 6..6 is added, nothing regrows | Refuted, H8 |
| 93 | Korea at columns 5..6, rows 4..6; China at column 3, rows 4..5; Japan stays | Confirmed against `tests/unit/cultural-towns.test.ts` and `openEast.test.ts:317-324`: every town keeps one tile from the open land and from each other, gates stay on open land. Both anchors must move with their boxes |

**Smaller things seen**

- The far towns fit for this step only. When row 3 opens, Korea, China, India and Greece each touch the open land.
- Korea stays marked "E" and China "SE" in the data (`culturalTowns.ts:93, 104`); after the move Korea lies south-east and China south. No test reads the direction.
- A game at a door never completes a place: Counting Cove's "all done" then asks for 15 games, and the islands have no such line, as at the orchard.
- Today's path, the sticker book and the picture map already lead to a game's door through one function (`signRooms.ts:96-102`), so the five follow without new code. The stickers keep their names: pier, buoy, seal, stepping stones.
- The teal line at y 1540, x 8800..9250 and the pale band at y 1536 are there as listed (`g-town.jpg`, `b-orchard.jpg`).

**Not checked:** the built game, a real tablet, the install's size today, what is spent of the $100, the founder's words (taken from the two designs and the memory notes), t-140 and t-146, whether a child can pan the screen without walking, how `pick` mends a lemon tree, and the sizes of the twelve sharp tiles in the background pack.

## Out of scope (this pass)

No solutions, no order of work, no verdict. Each finding ends with a question for the planner.
