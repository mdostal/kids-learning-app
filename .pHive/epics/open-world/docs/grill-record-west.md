# Grill Record — open-world, the west (ow-08)

**Source draft:** `.pHive/epics/open-world/docs/west-design.md` (draft 1, commit 2e9c2367)
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** absent as a field; `research-brief-west.md` section 9 used in its place
**round_number:** 1
**unresolved_count:** 13
**Generated:** 2026-12-30T09:50:27-06:00

## Summary

- Vocabulary mismatches: 1 finding
- Hidden assumptions: 8 findings
- Unresolved tensions: 2 findings
- Convention violations: 2 findings
- Posture mismatches: clean

"Draft" lines are lines of `west-design.md`. Code was read, not run in the game. The tile simulation and the join meter were run again; the shipped tiles were looked at in full size. Short names: `HomeScene.ts` is in `src/scenes/lantern/`, `homeMap.ts` and `worldMap.ts` in `src/core/lantern/`. Most serious first within each category.

## Vocabulary mismatches

- **V1** — "Sign" is used for a post that leads to no room. In the code every sign leads to a place's room or to a painted room.
  - Draft location: line 33 ("It leads to no room"), line 90 ("The orchard is a sign and three doors, not a new world"), line 109 (the code it says is needed: a list and the reward, nothing about the sign)
  - Reference, both ways of filling in today's sign fail:
    - Without a place: `ask` treats it as closed and says the "soon" line (`HomeScene.ts:2307-2312`), and the picture map looks up a world named after the sign and asks for its rooms (`src/scenes/MapScene.ts:70-73`), which has no answer for an id that is not a world.
    - With place `calm`: it is not "played at home", so the card "go in?" opens and leads into Cloud Meadow (`HomeScene.ts:2316-2341`). `tests/unit/signRooms.test.ts:28-31` allows each room behind one sign only, and wants each sign to have a room.
    - The picture map's card starts a game inside its room unless the whole place is played at home (`MapScene.ts:1078-1103`), so a drawing game picked from the orchard's pin would open in Cloud Meadow.
  - Question for planner: what kind of thing is the orchard's sign, and what do its tap, its pin, the pin's card, its stars and a game picked from that card each do?

## Hidden assumptions

- **H1** — Draft assumes "the child's last drawing" is always saved. It is not once the shelf is full.
  - Draft location: lines 17, 27 ("The reason to come back is the easel"), 104
  - Evidence: the shelf holds 30 pictures for the whole tablet, of every kind (decorated scenes, coloring pages, cards, drawings) and all children (`src/core/pictures.ts:32-34, 132-142`). When full, `save` keeps nothing; the game still finishes and gives its star (`src/scenes/activities/calm/kit.ts:156-168`). The app never removes a picture by itself (`pictures.ts:7-9`), and a grown-up can remove the one on the easel.
  - Why this matters: on a well-used tablet the easel stops changing for good. A child draws, comes back, and sees an old picture, or a brother's or sister's 30 pictures have left no room for any. This is the one new thing the west offers.
  - Question for planner: where does the easel's picture live if the shelf is full, and what does the easel show when its picture was removed?
- **H2** — Draft assumes the painted things are the doors, and never says what is drawn there. The code's game on the map is a round wooden sign with its own picture, a star, a badge and words.
  - Draft location: lines 11-15, 23 ("Tap one"), 91 ("shows on the orchard's thing"), 67 (cost), 82 (538 files), 109
  - Evidence: `addGame` draws a 100 px disc with star, badge and label (`HomeScene.ts:2473-2513`, `homeMap.ts:437`) from `signs/games/<game>.webp` (`src/core/lantern/assets.ts:176`). Eight such pictures exist, none for free draw, coloring or dot to dot. At the map's scale (1.24) the easel's sheet is roughly 80 by 135 screen px, so a disc on it hides it, and story 4's drawing with it. The drawing paper is wide, 780 x 545 (`calm/layout.ts:48`); the painted sheet is upright and leaning.
  - Why this matters: with discs, three more pictures are needed: 541 files against the draft's own new cap of 540 (line 86). At the sign's rate (3 tries, $0.40 each, line 67) that is $1.20 more, or about $5.60 in all, over the $5 limit unless spares are given up. Without discs, there is no code for a star, words or touch area on a painted thing.
  - Question for planner: disc or painted thing? Where does each stand so that the easel's sheet stays free, and what do three more pictures do to the money and the file count?
- **H3** — Draft lists fallen apples and fruit baskets as "exists", work: "data". The `pick` reaction only works on the farm garden's tile.
  - Draft location: line 47; research brief line 63 says the same
  - Evidence: `partTexture` always cuts from `GARDEN_TILE`, column 1, row 1 (`HomeScene.ts:3765-3776`, `worldThings.ts:92`). An apple at x -2497 would be cut from far outside that picture, so nothing pops out. `pick` also lays a patch of garden soil over the spot (`HomeScene.ts:3724`), which would be brown earth on grass or on a basket.
  - Why this matters: the end of the bank path (question 5, line 141) rests on "baskets that answer".
  - Question for planner: is a general `pick`, without the soil, part of story 2, or do the apples do something else?
- **H4** — Draft assumes the mill wheel can turn "once round" as a cut-out, "as the school bell was; no painting".
  - Draft location: lines 49, 97 (a quarter turn that then stops)
  - Evidence: tile -2,1, wheel at about (-1717, 790). It is painted at an angle: the front rim is a leaning oval, the drum's depth and its paddles show on the left, and its foot is in the water. A flat picture turned round its middle swings the oval's long side round and the drum with it. The bell only swings a little, behind a post (`tools/lantern/south/build.py:2-10`). The quarter turn is the worst place to stop. The bell also needed a picture of what is behind it.
  - Question for planner: what does the wheel do that looks right at this angle, and does it need painted frames?
- **H5** — Draft assumes the four tiles need trails on three. Tile -2,0 gets none.
  - Draft location: lines 35-38 (west road and bank path on rows 1 and 2, lake trail on row -1); line 60
  - Evidence: `tests/unit/home-map-spacing.test.ts:78-83` requires a junction on every open tile. The brief's list of what holds the 3 x 4 shape (section 8) does not name it. In the painting -2,0 is mist above, then the backs of the orchard trees, the river's bend and the mill's roof.
  - Why this matters: either a standing rule against dead land is loosened, or a path is painted that is not in the windows or the cost. It also leaves the lake and the orchard joined only through the open land to the east, a long way round between two halves of one land.
  - Question for planner: does a trail cross -2,0 (from the orchard to the lake, say), or is a tile nobody walks on accepted, and why?
- **H6** — Draft assumes the sharp tiles come out of the same windows while everything outside the masks stays byte for byte.
  - Draft location: line 65 ("which also give the four sharp tiles"), line 129 ("Only masked areas change; the rest is compared byte for byte")
  - Evidence: there is no sharp master for column -2 (brief line 17; confirmed). So a sharp tile of -2 is new paint all over, or the old small picture blown up with sharp patches. If it is new paint and the normal tile keeps its old pixels, the two differ, and the sharp one takes the normal one's place in front of the child (`HomeScene.ts:1073-1087`). Column -1 does have sharp masters, so the claim can hold there.
  - Question for planner: for column -2, is the normal tile made from the new paint (then the byte check does not apply), or is the sharp tile not really sharp?
- **H7** — Draft's safeguard for its highest risk is a measurement that could not be made last time, and a fallback that costs more than it says.
  - Draft location: line 128
  - Evidence: the brief says the south's walk could not measure frame rate on the slow-tablet setting (line 119). The simulation, run again: 16 held with today's rule; 14, not 12, when tiles go at 1.5; and tile loads rise from 990 to 2,005 over the same walks. The present distance exists so that a child walking to and fro over a join does not reload tiles (`worldMap.ts:11-15`). The 65 MB also leaves out up to four sharp tiles at about 17 MB each (`HomeScene.ts:102-103`).
  - Why this matters: "Measure before merge" may end in no number, and the story then has no rule for what to do.
  - Question for planner: what is measured, on what, with which number as the limit, and what happens if it cannot be measured?
- **H8** — Draft promises a calm version for the device's reduced-motion setting but corrects only the ice spin.
  - Draft location: line 97 ("Today's spin asks only the Calm setting; that is corrected for both ponds")
  - Evidence: `pick` and `swing` ask only Calm as well (`HomeScene.ts:3730, 3756`; `swing` at 3234-3249). With only the device's setting on, an apple flies up spinning a full turn and the lantern swings 16 degrees.
  - Question for planner: are `pick` and `swing` corrected too, here and where they are used today?

## Unresolved tensions

- **U1** — The land's reason to exist is in the story that "can wait or be dropped".
  - Draft location: line 27 against line 107; lines 94 and 140
  - Tension: without story 4 the orchard offers three games that Cloud Meadow already has, and Cloud Meadow's sign is nearer: about 10 s from the plaza against 19 s (trail lengths 1,987 and about 3,780 px). Today's path and the sticker book go on sending children to Cloud Meadow. The bank path adds about 4 s more to reach a table with no game.
  - Question for planner: is story 4 part of what must ship with the land, and if it is not, what brings a child there a second time?
- **U2** — Story 1 ships half of a mended join to children before the other half is open.
  - Draft location: lines 58, 101, 131, 142; also line 67 ("If the money runs out before all joins pass, the land stays closed")
  - Tension: the worst join is green grass against snow, right at today's western edge. If the change from snow to grass is painted into column -1, children see a strip of green at the edge of the map with nothing behind it, for as long as story 2 takes, or for good if the land stays closed. Line 101 promises only "cleaner snow".
  - Question for planner: on which side of the join does the snow end, and is the column -1 half held back if the west does not open?

## Convention violations

- **C1** — Draft makes a second place for one kind of learning, by default and without the owner's yes.
  - Draft location: line 9 ("**the place for drawing and painting**") against lines 17, 94, 118
  - Convention: one place per kind of learning (`grill-record.md:147`, `design-discussion.md:131`). With the default, drawing has two places, and the game itself names the other one as home. The draft puts the question to the founder (line 118) but opens the second place before the answer. Taking the games out later then removes something children have learned, in one place or the other.
  - Question for planner: may the second doors open before he answers, or is his answer needed first?
- **C2** — Draft counts the second doors as something "he asked for on 12-28 and 12-29".
  - Draft location: line 115
  - Convention: new art direction and moved rooms need the owner's yes. What the epic quotes from 12-28 is "Let's try to start getting the rest of the map blown out" (`epic.yaml`, source). No quotation about second doors, or a drawing place in the orchard, was found in the epic, its documents or `docs/decisions.md`. The triage notes the draft leans on (t-140, t-142) are not in this repo, so this could not be settled.
  - Question for planner: which words of his cover second doors? If none do, does this move to "his to approve"?

## Posture mismatches

Clean. No room deeper than the map, ids kept, closed until ready, and each story leaves a working game, apart from U2.

## Notes

**Claims tested**

| Draft | Claim | Result |
|---|---|---|
| 11-15 | easel, paint table and desk are painted there, on one screen | Confirmed on tile -2,1; view is 953 x 662 painting px |
| 29 | 19 s from the plaza, 3 more than the farm shop | Confirmed: about 3,780 px x 1.24 / 245; shop 15.6 s |
| 36 | the bank is open, clear of trees | Confirmed on tile -2,2: grass between the last trees and the river |
| 38 | a tap on the second bridge gets a wave | Refuted in part: the guide walks to the nearest junction; he waves only if he already stands there (`HomeScene.ts:671-694`) |
| 46 | spin exists; -560 is as high as he may walk | Confirmed: limit -599 (`HomeScene.ts:122`), spin at 3587 |
| 47 | `pick` needs data only | Refuted, H3 |
| 48, 50 | swinging lantern and a tapped animal exist | Confirmed (`HomeScene.ts:3234`; `ambientCreatures.ts:1-6`) |
| 49 | wheel works as the bell did | Refuted from the picture, H4 |
| 58-61 | joins 12.8, 3.6, 5.2, 3.1 | Confirmed, meter run again |
| 67 | about $0.27 a 4K picture | Confirmed as the south's rate (`tools/lantern/world/README.md:51`); today's price could not be told |
| 69 | no tool opens a column or measures shipped joins | Column: confirmed (`extend_row.py` header). Meter: not searched beyond the README |
| 82 | 47.4 MB, 538 files | Adds up only without game discs (4 tiles, 1 sign, 1 wheel sheet; clips are inside packs, `vite.config.ts:144`). Today's figures were not rebuilt |
| 84 | 16 tiles held, limit 16 | Confirmed by the simulation; "about sixteen" in `worldMap.ts:15` |
| 93 | a locked child has no map | Confirmed (`BootScene.ts:22`, `navigation.ts:247-258`, `areaLock.ts:151`) |
| 97 | no snowfall over the orchard | Confirmed: zeros for -2,1 and -2,2 in `worldSnow.json` |
| 102 | 4 x 4 must fit the paper's width | Confirmed: paper 1128 x 654 (`layout.ts:395-404`) |
| 109 | a place on the map loses its rooms; reward only for such places | Confirmed (`HomeScene.ts:2316, 2444`) |
| 111 | Greece and Italy lose their free tile; dropping column -3 mends it | Confirmed; both anchors are on column -4 (`culturalTowns.ts:128-140`) |
| 132 | names on the picture map stay readable with 16 pins | Could not tell without drawing it |

**Not checked:** the built game, frame rate, a real tablet, today's price, whether the sign fits between the paint table, bridge and desk with its words, and the triage notes.

## Out of scope (this pass)

No solutions, no order of work, no verdict. Each finding ends with a question for the planner.
