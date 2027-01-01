# Grill Record — open-world, the east coast and the first islands (ow-16 on)

**Source draft:** `.pHive/epics/open-world/docs/east-design.md` (version 1, 2027-01-01, on dev 2e16490f)
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** absent (heuristic pass; the earlier records and `docs/decisions.md` used in their place)
**round_number:** 1
**unresolved_count:** 29
**Generated:** 2027-01-01T12:50:00-06:00

## Summary

- Vocabulary mismatches: 3 findings
- Hidden assumptions: 19 findings
- Unresolved tensions: 4 findings
- Convention violations: 3 findings
- Posture mismatches: clean

"Draft" lines are lines of `east-design.md`. Code was read, not run in the game. The 24 tiles of columns 1..6, rows -1..2 and the row below the barn were looked at in full size. Three small measurements were run: walking times along today's trails, held tiles at each keep distance, and the far towns against their spacing rule; `join_meter.py` was run again. Short names: `HomeScene.ts` is in `src/scenes/lantern/`, `homeMap.ts`, `worldMap.ts`, `signRooms.ts`, `studioList.ts` in `src/core/lantern/`, `sw-update.js` in `public/`. Points are painting px (column x 1376 + x, row x 768 + y); those read off a picture are good to about 20 px. Most serious first within each category.

The pictures and numbers behind the findings are in `/pantheon/scratch/kids-learning-app/open-world/east/grill/`.

## Vocabulary mismatches

- **V1** — "Door" is stretched to cover a studio. In the code a door is a game: it has a place, a star, a level, a sticker and a round picture.
  - Draft location: line 5 ("Door: a game that stands on the map"), line 50 ("a studio may have a door... `HOME_DOORS` gets doors that open a studio"), lines 44-46
  - Reference:
    - `signDoors` keeps a door only when its id is a game of its place (`signRooms.ts:37-44`), and the map draws doors only from that list (`HomeScene.ts:2674-2676`). A studio is no game, so it is dropped and nothing is drawn.
    - A studio is reached today by going into its room first: `openStudio(worldId, zoneId, studio)` (`src/core/navigation.ts:201`). Three readers find it by the painted room it lives in (`studioList.ts:13-18, 32-33`): the room's sign (`src/scenes/lantern/WorldScene.ts:286`), the picture map's card (`src/scenes/MapScene.ts:577, 1147`) and the grown-ups' Jump list (`src/main.ts:566-569`). The list was made because the founder could not find the train table (`studioList.ts:8-11`).
    - A door with no sign is played from the plaza (`homeMap.ts:563-565`). Sand Beach (line 46) stands by none of the four signs of line 52.
    - "The striped cloth" fits three painted things: the cloth line by the ovens (about 4650, -400), the towel by the lighthouse's top (4950, -80) and the deck chair on the hut beach (5000, 1330).
  - Why it matters: a grown-up who looks for Sand Beach in the Jump list, or a child who taps its picture on the map's card, is led into a room where it no longer is, or nowhere.
  - Question for planner: what is a studio on the map (its picture, its star or none, its count at its sign), which sign does Sand Beach stand by and at which cloth, and what do the Jump list and the map's card do for a studio that has no room?

- **V2** — "Answer a tap the way the village's buildings do since ow-15 (ring and drops)" joins two different things.
  - Draft location: line 53
  - Reference: since ow-15 a building walks the guide over and opens the card of the sign beside it (`docs/decisions.md:311`). The ring and the drops are the well's water (`HomeScene.ts:3642-3650`, `splash`). The white houses, the lighthouse and the town have no sign, so no card; a ring of water on a house wall is new and not drawn anywhere.
  - Why it matters: "what looks like a thing that answers must answer" (`docs/decisions.md:306`). There are about seven white houses in step A and about eight more in step B, most with a painted blue door.
  - Question for planner: what exactly does a child see and hear on tapping a white house, and is it the same for the lighthouse door and the town?

- **V3** — "Open block" is one constant with three meanings, and the draft now needs them apart.
  - Draft location: line 5 ("Open block: the tiles a child can walk"), line 63 (the install holds 3 x 3 only)
  - Reference: `OPEN_BLOCK` is "what a child walks, what the install holds, and what has large tiles" (`src/core/lantern/tileBlocks.ts:16-20`). The install list is cut from it (`vite.config.ts:35-36`), the sharp pack is made from it (`scripts/packs.mjs:27-35`), the home map adds an address suffix by it (`HomeScene.ts:1292`), and a test wants the install's tiles to be exactly the open ones (`tests/e2e/open-south.spec.ts:82-84`).
  - Question for planner: which words name "walked", "in the install" and "has a sharp tile" from ow-16 on?

## Hidden assumptions

- **H1** — Draft assumes a missing land tile only means soft ground. At the first screen it means the game does not open.
  - Draft location: line 64 ("No net and not saved: the soft picture... lies there already"), line 124, line 137
  - Evidence: the first scene loads the nine tiles round the junction where the guide was left (`HomeScene.ts:398-402`, `startNode` at 411-414). Any picture that is not on the list of small ones is "needed" (`HomeScene.ts:393-394`), and a tile is not on it. One needed picture missing stops the game with the try-again button (`src/scenes/firstLoad.ts:31-38`, `src/core/boot.ts:64-67`). The rule is decided: the game "never opens the map with holes in it" (`docs/decisions.md:307`).
  - Who is hit: the guide rests where the child last came out. The signs of Counting, Making, Letters, Sounds, Words, Shapes, Writing, Mail, Clouds, Painting and the House all stand on tiles whose neighbours lie outside the 3 x 3. Only the three holiday cabins and the Woods are safe, and the Shore until column 2 opens.
  - Why it matters: a family in a car or a plane, whose land pack has not finished (or never will, H3), opens the game and gets a gold button that cannot work. Today the same launch works, and a test holds it: "works offline on the new land: the guide wakes by the pond" (`tests/e2e/open-south.spec.ts:90`).
  - Question for planner: what does the first screen do when a tile round the guide is not on the tablet and there is no net?

- **H2** — Draft assumes a land tile comes from the server "as it is today for every tile". Today every open tile comes from the install, and the server's copy is not tied to the game's version.
  - Draft location: line 64
  - Evidence: open tiles are in the install list (`vite.config.ts:35-36, 145`) and are asked by their plain address (`HomeScene.ts:1292-1293`). The rule of the packs was "a pack file is asked for by its content... an old picture can never lie over a new map" (`packs-design.md` decision 2; `sw-update.js:207-220`). A plain address has no such check. An update can wait for its tap for days; meanwhile the old game gets the newest painting from the server under its own old trails, doors and tap areas. Its pack, asked by hash, then refuses that tile as "wrong" (`sw-update.js:216`), so it is never saved for that game. A sharp tile of the old version can also lie over a normal tile of the new one.
  - Why it matters: ow-18 and later stories repaint stones, steps and paths. A child on last week's game walks a trail that is painted somewhere else.
  - Question for planner: by what address is an unsaved land tile asked, and what does a game do when the server only has a newer painting of it?

- **H3** — Draft calls offline play on soft ground rare and speaks of the east. It is the south and the west as well, and for some families it never mends.
  - Draft location: lines 63, 65, 124 ("walks the east on a blurred picture. It is rare... it mends itself")
  - Evidence:
    - Today's seven tiles outside the 3 x 3 leave the install (line 63). They hold the school, the farm shop, the duck pond, the lake, the mill and the painting orchard, where drawing, coloring and dot-to-dot now live only (`docs/decisions.md:310`).
    - The pack starts after the map has been up 10 s, after the voice's later clips, with 150 MB free, with no update on the way, and stops after two spoilt tries (`src/core/packs.ts:45-51, 279, 293`). "Keep the download small" starts switched on where the browser's data saver is on (`packs.ts:236-245`). A failed update on a full tablet deletes every pack file (`sw-update.js:247-251`).
    - The server sends tiles with `max-age=0, must-revalidate` (`vercel.json`, `/assets/lantern/(.*)`), so a tile fetched directly is asked again at every visit and is no use offline.
    - A pin on the picture map moves the guide at once (`HomeScene.ts:1374-1398`): all nine tiles are missing together, which a walk never causes.
  - Why it matters: families with data saver on, with a full tablet, or in a browser with no worker lose offline play of places they have today. These are the families with the weakest lines.
  - Question for planner: which land must work offline from the first saved visit, and what does a family that never gets the pack have?

- **H4** — Draft assumes "signs, doors, trails and things stand on" the soft picture. Things that are cut from a tile, and the child's drawing, need the tile.
  - Draft location: line 64
  - Evidence: a moving part is cut out of the loaded tile and is "null while any tile under it is not loaded" (`HomeScene.ts:4103-4116, 4133, 4287-4293`); a tap then plays its sound and glow with nothing moving (`HomeScene.ts:4188-4196`). The child's drawing shows on the easel only when the easel's tile is fully in (`HomeScene.ts:2821`); that tile, -2,1, leaves the install.
  - Why it matters: lemons, apples, the cloth line and the bell answer with a flash and no picture, and the drawing a child just made is not on the easel.
  - Question for planner: what does each kind of thing do on soft ground, and does the easel show the drawing there?

- **H5** — Draft treats the land pack as "one more pack". The tools know a pack as a whole folder, fetched only on devices that draw sharp tiles.
  - Draft location: lines 63, 65, 106 ("seen by a child: no")
  - Evidence:
    - A pack is a folder, and every file in it must be in the pack or in the install, "never in neither" (`scripts/packs.mjs:21`, `scripts/budget.mjs:104-113`). `worlds/tiles` holds 143 files: 8 for the install, 27 for the land at 36 tiles, 108 in neither.
    - Nothing is fetched on a device that does not draw sharp tiles (`packs.ts:279, 293`), and there the grown-ups get no switch and no line (`packs.ts:219-220`). The line's words are "Sharper pictures: ..." (`src/core/installHelp.ts:122-128`).
    - `packs.mjs:38-41` reads a sharp tile for every open tile and stops the build when one is missing.
    - The test of the install wants exactly the open tiles in it (`tests/e2e/open-south.spec.ts:82-84`).
  - Why it matters: the weakest tablets, which need the switch most, are the ones without it. A grown-up reads "sharper pictures" about whether the land is there at all.
  - Question for planner: what does a grown-up read about the land, on which devices, and what does the one switch stop?

- **H6** — Draft says files are what runs out, then adds files without counting them, against a limit that is tighter than it states.
  - Draft location: line 61 ("541 of 550 files"), lines 52, 78, 96
  - Evidence: the limit a test holds is 545 files and 47.8 MB (`tests/e2e/open-south.spec.ts:77, 86-87`), not 550 and 55. Each sign is a file and each game on the map is a file, all loaded with the map (`src/core/lantern/assets.ts:175-177`): four signs and ten round pictures (five huts, Clap the word, four island games; none of the ten exists in `signs/games/`). The picture map's small pictures are 36 more (line 78), 81 at 9 x 9. No boat, lamp or step picture is counted either.
  - Sum with the draft's own 541: less 7 tiles is 534; plus 14 is 548; plus 36 is 584.
  - Question for planner: where do the picture map's pictures live (install, pack, one sheet), and what is the file count after each story?

- **H7** — Draft says Picture Pond "keeps the Clay Hut". The Clay Hut is closed, so the room is left with nothing, and the guide still names the games that left.
  - Draft location: line 51, lines 43-44, 47
  - Evidence: all six games of Picture Pond move (five to the huts, Clap the word to the stage; `src/core/worlds.ts:397-468`). `CLAY_HUT_OPEN = false` since 12-22 (`src/core/lantern/clay.ts:12-16`). All four games of Hop Dock move (`worlds.ts:616-667`); the Folding Bench stays. On coming in the guide says "The Picture Pond! Listen to the sounds in words." (`content/lines/letters.json:196`) and "This is the Hop Dock! Frogs hop in and birds fly away here." (`content/lines/cove.json:4`). Both are recorded. The picture map's card gives each room a tab with its games (`src/scenes/MapScene.ts:604`).
  - Why it matters: behind "Words" a child walks into a clearing with nothing to tap. In Hop Dock the guide promises frogs and birds that are on an island 40 s away.
  - Question for planner: what is in Picture Pond and in Hop Dock on the day their games leave, and what does the guide say there?

- **H8** — Draft assumes step A can ship alone with the stage in it. The stage lies across step A's east edge.
  - Draft location: lines 20, 30, 44, 110
  - Evidence: the stone theatre spans about x 6580..7000, y 480..740 (`e-stage.jpg`). Column 4 ends at x 6880. The camera stops at the open block's edge (`HomeScene.ts:707`) and the guide 60 screen px before it (`HomeScene.ts:134-136`). The painted stones to the island start at about x 7050, beyond the edge.
  - Why it matters: for as long as step B takes, the place of two doors is cut at the side of the screen, with a third of its seats gone.
  - Question for planner: does the stage open with step A, and if so what is at its right side?

- **H9** — Draft sends the south leg "over the painted stone bridge to the sewing barn". The bridge's foot, the whole painted path and half of one table lie in row 3, which stays closed.
  - Draft location: line 33, line 45 ("its two tables"), line 90, line 135 ("bridge... stones on to the barn")
  - Evidence (`j-bridge.jpg`, `i-barn.jpg`): row 2 ends at y 2304. The bridge spans y 2130..2380. The stones leave its east end at about (2880, 2330) and run east at y 2350..2560 to (4100, 2550) before they turn up to the barn door. The barn's second table spans y 2220..2420. North of that line, between bridge and barn, are grass, a blue quilt patch and the spool fence. Today's trail in that corner ends at (2100, 2108) (`homeMap.ts`, `s42p22`), 600 px short of the bridge.
  - The repair list names a path from the bridge north to the beach (line 90), none from the bridge to the barn.
  - Why it matters: a child sees a bridge and a stone path sliced by the bottom of the screen, and the guide walks beside it on bare grass.
  - Question for planner: where does the guide walk from the bridge to the barn, what is painted there, and which table is the second door's thing?

- **H10** — Draft describes a ring "walked either way". In step A there is no ring.
  - Draft location: lines 16, 27-33
  - Evidence: the only way from the stage back to the oasis is step 3, over the islands (line 31, step B). Between the white village on 4,0 and the sand on 4,-1 is open water (`c-islands.jpg`). The lighthouse rock has painted steps down to its jetty and no way to the hut beach (boulders from about (4620, 400) to (5100, 650), `h-light.jpg`).
  - So step A is two dead ends from Shell Shore: north to the oasis and ovens, and east to huts, village and stage, with a branch south.
  - Question for planner: what is the walk in step A, and what brings a child back from the stage other than the way they came?

- **H11** — The walking times are too short, and the boat's time needs a boat faster than the guide and a landing that is not painted.
  - Draft location: line 37, line 127
  - Evidence: the guide walks 197.8 painting px a second (245 screen px over a scale of 1.2385). By today's trails the Shore's sands are 9.1 s from the plaza and the painting orchard 17.7 s, not 19. Along the draft's own route in straight pieces from the nearest junction of today: huts at least 26 s, stage at least 35 s, first island at least 42 s. The draft's 31 s for the stage is the straight line from the plaza across the sea (30.6 s).
  - The boat: from the sands to the lighthouse jetty is about 2,000 px of water. For "about 15 s" in all the boat covers it in 6 s, 1.7 times walking speed. It lands at the lighthouse, from where no way leads to the huts (H10). Shell Shore has no painted jetty; the only rowing boat near is painted at the lighthouse end.
  - Question for planner: how long is each trail once drawn, how fast is a boat, and where does the boat set the guide down so that the huts are near?

- **H12** — Draft lists the boats and the lamp under things that exist. The ride that exists is the sled, and a painted boat cannot move without paint behind it.
  - Draft location: line 55 ("rowing boat and sailboat (ride)", "`dusk` exists"), line 111, line 119 ("rides" go to dev without him)
  - Evidence: `ride` walks the guide to the sled and back to where it started (`HomeScene.ts:3429-3436, 3469`). Nothing carries the guide from one junction to another over ground with no trail. `dusk` turns the whole map to evening (`src/core/lantern/worldThings.ts:36`); a lamp that sweeps is not it. The boats are painted into the water. The west found that a painted thing that moves needs a picture of what is behind it (`grill-record-west.md`, H4). Section 7 has no boat, no water under a boat, no lamp. The sailboat is painted on 5,1, a step B tile, while "Boats" is a step A story.
  - Why it matters: the draft's answer to its own distance risk (line 127) rests on these.
  - Question for planner: what is a boat ride in code and in paint, which story pays for it, and where is the sailboat in step A?

- **H13** — Draft assumes five huts give five doors on one screen. There are four huts with walls, closer together than the rule for round signs, in a row taller than the screen.
  - Draft location: lines 29, 43, 94
  - Evidence (`b-huts.jpg`): pink, yellow, blue-striped and teal huts have walls; the green one is a roof on a strip of yellow (the draft's repair, line 94). Their middles are about 150 px apart. Round signs of one place keep 180 px (`tests/unit/home-map-spacing.test.ts:129-138`); the orchard's three keep 181 or more. The row runs from about y 560 to y 1290, 730 px; the screen shows 662 px of painting, less the top bar. Two huts show a door; the others show a side wall and a ramp.
  - Why it matters: each hut needs its round sign, its name, its star and a place for the guide, on a narrow beach between water and rocks.
  - Question for planner: where does each of the five signs stand, and what does a child see of the five at once?

- **H14** — Draft's list of joins to mend goes by the mean. The rule since 12-31 also limits the worst short piece, and two joins at one corner fail it by far.
  - Draft location: lines 91-93, 133
  - Evidence: `join_meter.py`, run again, confirms the draft's means. Its second number: 1,2/2,2 has 12.7 and 2,1/2,2 has 6.8, both at the corner (2752, 1536). The limit for open land is 5 (`tools/lantern/world/test_west_joins.py:12`, `docs/decisions.md:299`). There a rose bush is cut in half at the join, with a bright green streak beside it (`k-corner.jpg`). Tile 1,2 is open today. The grey band of line 92 also runs along 2,-1/2,0 from x 2752 to about 3450 (`l-band.jpg`), where the draft names no repair.
  - Question for planner: are these in the nine windows, and does the east get the same two tests as the west before it opens?

- **H15** — Draft takes the sharp tiles "from the same windows" and keeps "the rest compared byte for byte". For 20 tiles with no sharp master that means all 20 are painted anew.
  - Draft location: line 84, line 125, line 136
  - Evidence: the west settled this: "the new 4K paint is the master... the normal tile is made from it... Points on the land are measured again after painting" (`west-design.md:155`). The east has no sharp tile at all (line 136, confirmed: `worlds/tiles2x` holds the 16 open ones). The build needs one for every open tile (`scripts/packs.mjs:38-41`).
  - Why it matters: every point in the draft (the river mouth, the steps, the huts, the stones, the stage) is read off pictures that will be replaced, with three takes "picked by eye". The west's painter "invented its own scene" on one take (`west-paint-record.md`, picture 2).
  - Question for planner: which picture is the master of each east tile, and what holds the huts, the stage and the stones where they are?

- **H16** — The money does not reach at the west's own rates.
  - Draft location: line 96
  - Evidence: 45 pictures at $0.27 is $12.15, as the draft says. The west planned 9 window pictures and used 14 (`west-paint-record.md`). At that ratio the east uses 70, $18.90. The west counted its sign and three round pictures at $1.60, $0.40 each (`west-design.md:69`); four signs and ten round pictures are $5.60, not "about $3". Together about $24.50 against a stop at $18. Nothing is counted for the boats, the water behind them, the lamp, the path to the barn (H9), the corner of H14 or the picture map's pictures.
  - Question for planner: what is spent of his $100 so far, what does the east cost at the west's real rate, and which repairs go first if the money stops?

- **H17** — Draft leaves the far towns to "the unit test". The test refuses both of the draft's answers, and step A already breaks it.
  - Draft location: line 100
  - Evidence (measured with `tileBlocksGap`, `src/core/lantern/culturalTowns.ts:205-212`; rule in `tests/unit/cultural-towns.test.ts:71-98`): with columns 2..4 open, Korea and China touch open land. Japan keeps its free tile and need not move. Korea at 5..6, 4..6 touches China at 3..5; China moved to 1..3 touches Diwali at -1..1. In the north Korea at 5..6 touches Japan. What fits is one town cut to a single column.
  - No story in section 9 names the towns, and ow-19 cannot pass its tests without them.
  - Question for planner: where does Korea go, which town gets smaller, and in which story?

- **H18** — Draft lets tiles go at 1.75 tiles for memory. By its own numbers that saves one tile, and it loads more.
  - Draft location: line 71, line 134
  - Evidence: 40 random walks with the game's `tilePlan` on 36 tiles: the most held was 16 beside the village with 2 and with 1.75; tiles loaded went from 6,052 to 6,399. The distance of 2 exists so that a child walking to and fro over a join keeps the tiles behind them (`worldMap.ts:11-15`). For land that is not saved, each reload is now a request to the server (H3).
  - Question for planner: what does 1.75 buy on a real walk, and is it worth reloading land over the net?

- **H19** — Pattern quilt would be the first game to leave a place that is played on the map. The door rule was written for places with rooms.
  - Draft location: line 45, line 49
  - Evidence: a door is "a game of a place with rooms of its own" (`homeMap.ts:501-506`). The Maker Barn has none; its three games stand on the map by its sign (`homeMap.ts:474-484`). From the picture map's card a game is started at the place's junction before the door's is looked at (`HomeScene.ts:1345`), so Pattern quilt would open with the guide at the Maker Barn, about 3,700 px from the sewing barn.
  - Question for planner: is Pattern quilt a door by "Sewing" or a Maker Barn game that stands far away, and where does its star count?

## Unresolved tensions

- **U1** — "With reading first" against where reading's first step is put.
  - Draft location: line 23, lines 43-44, line 127
  - Tension: Clap the word and Rhymes are the first rung of reading (`src/core/learningGraph.ts:128-131`), the games for the youngest. They go to the stage (35 s or more) and the huts (26 s or more), the farthest doors of step A. The draft says itself that 41 s is long at 3.
  - Question for planner: which games go farthest, and is it right that a three-year-old's first sound games are among them?

- **U2** — "Boats and pins are the answer" to distance, against "pins outside the window are not shown".
  - Draft location: lines 77-79, 127
  - Tension: opened in the village, a window of 4 x 4 shows columns -2..1, which is today's map. None of the east's four signs is on it. At half a window a tap, the huts (column 3) are one arrow away, the stage two, the islands three. The badge of line 79 only helps for the place the day's path names. Pins are also settled once for a sheet that does not move, clear of fixed buttons and edges (`mapPins.ts:32, 134`); a window that slides brings any pin under them and under the new arrows.
  - Question for planner: how does a child in the village find the huts on the picture map, in how many taps?

- **U3** — "The open block is always a rectangle" against the sea.
  - Draft location: line 5, line 21, line 128
  - Tension: of step B's eight tiles, 5,1 and 5,2 are open sea, 6,1 is sea with the tip of an island, and 6,2 is a whole town with no way to it. The draft's list of looked-at tiles has two (line 128). By walking, the town never comes on screen: the island's south tip is at about y 870, the screen reaches 331 px below the guide, the town starts at y 1536. Yet it is to "answer a tap" (line 53). Each of these tiles still costs paint at its joins, room in the pack and a column of the picture map.
  - Question for planner: which tiles of step B does a child ever see, and what is done on the ones they do not?

- **U4** — "16, 17 and 18 do not depend on each other", "each able to ship alone", and the table's "seen by a child".
  - Draft location: lines 16, 104-115
  - Tension:
    - ow-16 is marked not seen. It changes what works offline in the south and west (H1, H3, H4).
    - ow-17 is marked seen. With 16 tiles open a 4 x 4 window shows all of it; nothing slides until ow-19. Its pictures are made from tiles that ow-18 repaints, and where they live is ow-16's question (H6).
    - ow-18 is marked not seen. It mends 1,0/2,0 and 1,-1/2,-1, whose left halves are open today (the west's U2 again).
    - ow-19 opens the coast with the five huts. Clap the word and Pattern quilt are games, not studios, and are in no story. Buildings and things only answer from ow-21, so ow-19 alone ships silent houses (C3) and a stage with nothing in it.
    - ow-23 is one story for what took the west five (paint, open, doors, things, walk and review), plus counting stones and a sailboat.
  - Question for planner: what is the real order, and what does a child find after each story if the next one is late?

## Convention violations

- **C1** — Draft opens two studios the founder's rule closed, and calls it "no new game".
  - Draft location: line 23, lines 44-45, line 110
  - Convention: the Puppet Theater and Quilt Corner are closed since 12-23, with six others, because "you have to use these buttons at the bottom and the sides... it's not intuitive, it's not fun"; "each studio opens after a hands-on revamp" (`docs/decisions.md:158`; `src/core/lantern/studios.ts:4-14`; `tests/e2e/studios-hidden.spec.ts`). The draft's "lives today in Reading Cabin" is true of the data only: nothing leads to either.
  - Why it matters: the stage and the sewing barn are the two showpieces of the coast. Their doors would open the panels he turned down, or two revamps that are in no story and no cost.
  - Question for planner: do these two open as they are, after a revamp (whose, when), or does something else play at the stage and the barn?

- **C2** — Draft splits words and counting over two far places each, and opens them on dev before he has said so.
  - Draft location: lines 11, 23, 43-47, 119-120
  - Convention: "one place for each kind of learning" (line 11; `docs/decisions.md:310`). After the move, word games stand in the Word Tree by "Words" at (-570, 1860) and at the huts about 5,700 px east; counting in the cabin by "Counting" and on the islands. Rhymes would be on two beaches: the hut, and Shell Shore's rhyme basket at (1681, 110) (`homeMap.ts:492`). For the orchard the order was his word first, then the move (`docs/decisions.md:293, 310`).
  - Question for planner: is "Word huts" a second place for words or the place for a named part of reading, and does the move wait for his yes?

- **C3** — Between ow-19 and ow-21 the coast has painted doors that do nothing.
  - Draft location: line 53 against lines 109-111
  - Convention: "what looks like a thing that answers must answer" (`docs/decisions.md:306`); the draft's own "nothing looks like a door and stays silent".
  - Question for planner: do the houses, the lighthouse and the ovens answer on the day the coast opens?

## Posture mismatches

Clean. No new room, ids kept, land closed until its joins pass. "Each story leaves a working game" is broken by ow-16 as written; that is H1 and H3.

## Notes

**Claims tested**

| Draft | Claim | Result |
|---|---|---|
| 23 | 12 word games behind "Words", six in Picture Pond | Confirmed (`worlds.ts:397-539`, `homeMap.ts:420`) |
| 29, 88 | no crossing at the river's mouth | Confirmed: a stream 100 to 150 px wide at (3300, 1550); east of it sand runs unbroken to the hut beach |
| 30, 89 | rocks cut the huts from the white village | Confirmed |
| 31, 135 | painted stones: stage to island one, on to island two, to the house on 5,-1, sand to the oasis | Confirmed. Island one is mostly on column 6 |
| 32, 135 | stones from the oasis to Shell Shore's north beach | Confirmed: they end at about (2750, -450), 380 px of sand from the treasure map's sign |
| 135 | "none from the huts to anything" | Refuted in part: painted stones lead from the hut beach to the sandbar with the post box, about (4450..4750, 1080) |
| 33 | spool fence, lemon grove, barn | Confirmed on 2,2, 3,2 and 4,2 |
| 37 | times on foot | Refuted, H11 |
| 51 | Reading Cabin keeps four sound games | Confirmed (`worlds.ts:189-222`) |
| 51 | Picture Pond keeps the Clay Hut | Refuted, H7 |
| 61 | 541 of 550 files | Not rebuilt; the tested limit is 545, H6 |
| 63 | seven tiles, about 1.5 MB, leave the install | Seven, and 1.78 MB |
| 66 | 86 px a tile; at 172 ground is still ground | Confirmed: the backdrop is 1032 x 576 for 12 x 12 tiles. Made by hand at 172: huts and stones can be told apart (`m-soft.jpg`); at 86 they cannot |
| 69, 132 | tile sizes; 16 MB at 81 tiles | Confirmed: 1.86, 1.72, 17.3, 32.5 MB; 72 tiles outside the 3 x 3 are 15.7 MB |
| 71, 134 | 17 held with 2, 16 with 1.75 | Not reproduced: 16 and 16 beside the village, H18 |
| 75 | 282 px a tile, 161 with seven columns, 20 pins | Confirmed (paper 1128 wide; 16 signs today and four new) |
| 75, 78 | 113 MB for 28 full tiles, 64 for today, 25 for 36 small | Confirmed as decoded size |
| 94 | two huts grown together | Confirmed |
| 100 | Japan and China give up a row | China yes. Japan need not, H17 |
| 133 | joins over 2.0 | Confirmed, all five; the second number was left out, H14 |
| 137 | a tile that fails leaves the backdrop in view | Confirmed on a walk (`HomeScene.ts:636-639`); it is asked again at the next cell or half tile. Not so at the first screen, H1 |

**Smaller things seen**

- A game at a door never completes a place (`HomeScene.ts:2935`), so five finished hut games get no "all done". The orchard is the same today.
- Today's path and the sticker book already lead to a game's door (`signRooms.ts:79-85`); for the game doors line 126 holds.
- The picture map has no answer for a tile that does not load: the land stays a pale green box with pins on it (`src/scenes/MapScene.ts:335-351, 367`).
- The amphitheatre is a ring of stone seats round a floor about 100 px wide. The draft calls it a stage for a puppet theater.

**Not checked:** the built game, a real tablet, frame rate, how long the land pack takes on a first visit, today's price of a picture, what is spent of the $100, the founder's words of 12-26 and 12-29 (taken from the draft), and the triage notes t-127, t-140, t-141, t-146.

## Out of scope (this pass)

No solutions, no order of work, no verdict. Each finding ends with a question for the planner.
