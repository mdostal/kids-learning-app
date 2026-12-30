# Grill Record — open-world

**Source draft:** `.pHive/epics/open-world/docs/design-discussion.md` (draft 1, 2026-12-29)
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** present
**round_number:** 1
**unresolved_count:** 22
**Generated:** 2026-12-29T01:20:00-06:00

## Summary

- Vocabulary mismatches: 2 findings
- Hidden assumptions: 15 findings
- Unresolved tensions: 3 findings
- Convention violations: 2 findings
- Posture mismatches: clean

Findings are ranked by likely harm inside each category. "Draft" lines are lines of the source draft. Code was read, not run; no test suite or browser was used. Pictures were judged from the tile files themselves.

## Vocabulary mismatches

- **V1** — "The book house, as today" is not where the Letters sign is today. The sign stands at the toy blocks, which the draft gives to a different room.
  - Draft location: lines 28 and 30 ("the big toy blocks by the book house"; "the book house, as today")
  - Reference: `src/core/lantern/homeMap.ts` `HOME_SPOTS`: letters sign at (-460, 1140), junction at (-370, 1019). On tile -1,1 the painted blocks cover about x -523 to -188, y 1025 to 1393, so the sign's foot is inside them. The book house is near x -1010, and its front is about 330 px from any trail. `tests/unit/home-map-spacing.test.ts` also requires every two signs to be at least 260 px apart.
  - Question for planner: does the Letters sign move to the book house (a visible change to a known sign), or does Block Bridge get a different door?

- **V2** — "New sign pictures (9)" does not match the door table, which has 10 new doors.
  - Draft location: line 78 against lines 26 to 38
  - Reference: 13 rows less the 3 marked "as today" (Reading Cabin, Tide Pools, Big Letters) is 10.
  - Question for planner: which door has no new sign, or is the count 10?

## Hidden assumptions

- **H1** — Draft assumes removing archways only affects children who can reach the map. A child locked to a whole place cannot.
  - Draft location: line 46 ("the archway to the next room goes away and the way out leads to the map"); locks are not mentioned anywhere
  - Why this matters: a lock on a whole world opens its first room (`src/core/navigation.ts:138`), hides the way home (`src/scenes/WorldScene.ts:153`, `areaLock.allowsHome`) and blocks the picture map and book (`src/scenes/UiScene.ts:162,184`). Archways are the only way between rooms (`WorldScene.ts:161-166`). Without them, a child locked to Letters has the Reading Cabin's 4 games and no way to the other four rooms. A room whose "way out" becomes the map also needs the `allowsHome` check, which only room 0 has today.
  - Question for planner: how does a child locked to a place move between its rooms, and what does the way out do in a room under a one-room lock?

- **H2** — Draft assumes the new signs are "small" and fit the first download. At today's sizes they do not.
  - Draft location: line 78 ("both small, both counted in the budget"), line 77 (55 MB is not raised)
  - Why this matters: the 11 place signs in `public/assets/lantern/signs/` are 79 to 117 KB each, about 99 KB on average. Nine is about 0.85 MB and ten about 0.94 MB, against 0.26 MB of room (`build.log`, "room left 0.26 MB"). `scripts/budget.mjs` fails the build above 55 MB. Every `HOME_SPOTS` sign is also loaded with the scene (`src/core/lantern/assets.ts:170`).
  - Question for planner: do the signs arrive with their land, get made smaller, or does something else leave the install? What do the four doors in step 3 use, since they need no new land?

- **H3** — Draft assumes large tiles made in step 1 stay out of the install. The build only leaves out small ones.
  - Draft location: lines 52 and 59 (large tiles first; "each step ships on its own")
  - Why this matters: `outerTiles` in `vite.config.ts:36-42` reads only `worlds/tiles`. Nothing in `globIgnores` (line 149) names `worlds/tiles2x`, and the install pattern takes every `webp`. Seven large tiles at today's average of 0.69 MB add about 4.9 MB, so step 1 on its own would fail the budget check.
  - Question for planner: which step teaches the build about large tiles outside the launch block, and does the later download carry them?

- **H4** — Draft assumes painted paths lead to the new doors. For the south, the mill and the deck there are none.
  - Draft location: line 63 ("A path leads off the bottom of the old map"), line 16, line 11 (no new painting apart from repairs)
  - Why this matters, tile by tile:
    - No path crosses the bottom edge of -1,1, 0,1 or 1,1. It is plain snow and grass, plus a fence end on 1,1.
    - The school's path runs west to a bridge into the orchard (-2,2) and south-east until it stops in the grass. It does not go north to the village or east to the shop.
    - The shop's path runs only east, past the pond, to the bridge at 2,2.
    - The orchard path on -2,1 stops at the join with -2,2, where trees begin.
    - The mill stands in the water with no path, and no door shows, only a window and the wheel.
    - The deck on -1,-1 has no path. The nearest trail is about 395 px away, at its south-west.
    - Only the orchard desks are joined to the village by a painted path (the stone bridge to -1,1).
  - Question for planner: is a trail over unpainted grass acceptable to a child who follows paths, or is path painting part of this epic?

- **H5** — Draft assumes an archway can "go away" in code. The archways are painted into the room pictures.
  - Draft location: line 46, line 15 ("mostly map work, not art work")
  - Why this matters: the arch or inner door is part of the flat picture in `public/assets/lantern/places/` (for example `reading-cabin.jpg`, `big-letters-cabin.jpg`, `hop-dock.jpg`, and `number-pier.jpg` with two). The code only lays a tap area over it (`wayOn` and `wayBack` in `places.ts`). With the tap area gone, a lit, open arch stays on screen and does nothing. The attic's way back is a stair down, and the garden room's way on is stairs up.
  - Question for planner: what does a child see and get when they tap an arch that no longer leads anywhere?

- **H6** — Draft assumes a `zoneId` on a sign is enough for a room to be found and returned to. Several lookups take the first sign of a place.
  - Draft location: line 45 ("Leaving a room puts the guide at that room's own door ... the same lookup")
  - Why this matters: `spotForPlace` returns the first match by place (`homeMap.ts:556`). It decides where the guide stands on return, the exit moment's door and the map hop (`HomeScene.ts:351, 686, 1195, 1373`), and the sign pictures (`MapScene.ts:330`, `StickerBookScene.ts:279`, `learningTrailOverlay.ts:119`). `spotCritterNode` (`homeMap.ts:453`) does the same for critters. The "go in?" card shows the whole place's stars (`HomeScene.ts:2300`, `starsIn(place.id)`) and opens `enterWorld`, not a room. All five Letters signs would carry the same skill label (`addSign`, `place.skill`).
  - Question for planner: what do a room's card, stars, label and voice line say, and which of these lookups mean "the place" and which "the room"?

- **H7** — Draft assumes the voice download's pattern carries over to tiles. Three parts of it do not.
  - Draft location: line 47 ("as it does for the later voice clips"), line 94 ("existing patterns for each")
  - Why this matters:
    - A saved voice pack is never fetched again, which is safe because its name changes with its content (`public/sw-update.js:244, 253`). Tile names never change (`c-1r2.webp`), so a tile repaired in a later version would stay old.
    - The worker's fetch handler answers only voice clips and the arrival clip (`sw-update.js:178-199`). A saved tile would still be asked from the network, with `?v=<build>` added (`HomeScene.ts:1157`), and fail offline.
    - An update deletes every cache whose name does not start with `kla-v2-` (`sw-update.js:57-65`).
  - Question for planner: how is a repaired tile replaced, what serves saved tiles offline, and what happens when an update arrives with a land half saved?

- **H8** — Draft names the wrong saved-position risk.
  - Draft location: line 70 ("then opens an older version of the game must land somewhere valid")
  - Why this matters: an older version already copes, because an unknown junction falls back to the plaza (`trailNode`, `homeMap.ts`). The open case is the same version with the land not on the device: progress copied to another tablet, or the browser clearing the cache. The junction is then known, so `startNode()` (`HomeScene.ts:350-353`) puts the guide on land that is not shown. `nearestNode` would also still choose hidden junctions.
  - Question for planner: what makes a junction closed while its land is absent, for starting, walking, tapping and hopping?

- **H9** — Draft assumes the picture map only needs a shared lookup. It is built as exactly 3 x 3.
  - Draft location: lines 45 and 67; the picture map's extent is not mentioned
  - Why this matters: `MapScene.ts:49-52, 291-307` fixes the origin, a span of three tiles and `LAUNCH_BLOCK`. The 11 pins are hand-placed screen points (`MAP_PINS`, `src/core/layout.ts:422`). In the new land the "you are here" mark would be clamped to the edge, and a tap could not reach the new tiles. Showing 4 x 4 shrinks each tile by a quarter and moves every pin.
  - Question for planner: does the picture map grow, and does it change size on the day a land arrives?

- **H10** — Draft assumes a wider map does not raise memory. It does.
  - Draft location: line 72 ("about 16 tiles are held at most today; a wider map does not raise that")
  - Why this matters: a child's world has only 9 tiles today, so 9 is the most that can be held. Running the `tilePlan` rule (`worldMap.ts:229`, reach 1, keep 2) over a random walk held at most 9 tiles on the 3 x 3 and 16 on the 4 x 4. At the file's own figure of about 4 MB a tile, that is about 36 MB to 64 MB before any large tiles.
  - Question for planner: is 64 MB acceptable on the cheapest tablet, and who measures it?

- **H11** — Draft assumes the tests at risk are those that walk Letters. Many more encode the order of rooms and the 3 x 3.
  - Draft location: line 71
  - Why this matters: `tests/unit/lantern-places.test.ts:100` requires a way on in every room but the last. `nothing-closed.spec.ts` reaches every game in every world by `zone-next` and goes home by `zone-back`. Six more browser specs use those signs (`lantern`, `greenhouse`, `band`, `jigsaw`, `origami`, `lantern-craft`). `worldMap.test.ts:257-264` fixes the shown block to 3 x 3 and line 290 says no large tile exists outside it. The things, treasures, stories, errands and cocoa tests require everything to be inside `LAUNCH_BLOCK`.
  - Question for planner: which of these rules are changing, and what replaces the check that every game can be reached on foot?

- **H12** — Draft assumes the outside of a door suits the room behind it.
  - Draft location: line 16, and the table at lines 24 to 38
  - Why this matters, from the room pictures:
    - Every room in the table shows snow or winter water outside, while the south and west are green summer land. Picture Pond is a snowy clearing behind a summer duck pond.
    - The farm shop among haystacks opens a shop with the sea in its windows.
    - A stone river bridge opens a wooden pier on the open sea.
    - The mill opens an attic with ribbons and a quill, and nothing of a mill.
    - Outdoor desks among apple trees open a glass room at night in snow.
    - The schoolhouse opens a library inside a hollow tree.
  - The toy blocks, the vegetable garden, the letter box and the deck do share something with their rooms.
  - Question for planner: which of these would a 4-year-old accept or remember, and is that tested before the trails are baked?

- **H13** — The Number Pier's bridge is cut by the edge of the opened land.
  - Draft location: line 32 ("the bridge by the pond, at its near end"), line 9 (columns -2 to 1)
  - Why this matters: only the bridge's near end is on 1,2. The rest is on 2,2, which stays closed, and the camera stops at the world's edge (`cam.setBounds`, `HomeScene.ts`). The child sees part of a bridge at the screen's edge that cannot be crossed.
  - Question for planner: does a cut-off, uncrossable bridge read as a door?

- **H14** — The stated fix for the far towns' test would make it fail.
  - Draft location: line 73 ("it should measure from `OPEN_BLOCK`", rated low)
  - Why this matters: the test wants one clear tile between a town and the block. Italy (columns -5 to -3, rows -1 to 1) and Greece (columns -5 to -3, rows 3 to 5) in `culturalTowns.ts:128,139` would then have a gap of 0 by `tileBlocksGap`, because the west opens column -2.
  - Question for planner: do Italy and Greece move, or does the one-tile rule change?

- **H15** — Draft assumes today's path sends a child to a room. It never does.
  - Draft location: line 45 ("The picture map, today's path, the Jump list and the sticker book use the same lookup")
  - Why this matters: `launchGame` in `src/main.ts:303-316` opens the game directly with no room or map behind it. The path shows the place's sign beside the game (`learningTrailOverlay.ts:119, 351`), so a game from the garden or the school would carry the Letters sign. The sticker book uses the lookup only for a picture.
  - Question for planner: should a stop show the room's sign, and is a path that never shows the child the new door acceptable?

## Unresolved tensions

- **U1** — The old sign "must still lead to it", but only the picture map is given that job.
  - Draft location: lines 46 and 67
  - Tension: a child who walks to the Letters sign and goes in gets the Reading Cabin. With the archways gone, nothing there says that the other four rooms exist or where they went.
  - Question for planner: what does a child who only walks, and never opens the picture map, find at the old sign?

- **U2** — The same game is reached in two different ways depending on whether a download has arrived.
  - Draft locations: line 47 ("the archways stay as they are today") and lines 54 and 59 (step 3 removes some archways before any land opens)
  - Tension: an offline web player, a new web player and a store player would have different ways through the same place. It switches between visits, and would switch back if the browser cleared the cache. While only step 3 is live, three Letters rooms have doors but two are still chained behind one of them. The draft does not say which archways exist in each state.
  - Question for planner: which archways exist before the land, after each land, and if a land is lost? Could archways stay in every state?

- **U3** — Step 3 adds signs to land the founder called "WAY overcrowded".
  - Draft location: line 54 (toy blocks, garden, letter box, deck, all on the open 3 x 3)
  - Tension: `research-brief.md` line 42 records his complaint about the home area. The new land that was meant to spread things out comes later, and the letter box and toy blocks are beside the existing Writing and Letters signs.
  - Question for planner: is the 3 x 3 allowed to get busier first, and what leaves it?

## Convention violations

- **C1** — Draft spreads one kind of learning over separate single-room doors. The founder described one place whose sections sit together.
  - Draft location: lines 9 and 24 to 38. Letters is on -1,1, 1,1, -1,2 and 1,2; Counting is on 0,1, 0,2, 1,2 and -1,-1.
  - Convention: `research-brief.md` line 40 (t-111, "one place per kind of learning"). The memory `kids-app-games-deep-dive.md` records his place layout of 12-25: at most two rooms side by side with no transition, plus maybe a garden. The draft cites neither.
  - Question for planner: is this scatter a deliberate change from his layout? If so, is it put to him as that, and not only as "is the door list right?" (line 83)?

- **C2** — Draft fetches land in the background without addressing the rule against it, though the brief flags it.
  - Draft location: line 47
  - Convention: `docs/lantern/README.md:57`, "Everything is cached at install. Nothing is fetched from a server while a child plays." The voice clips are an existing exception, asked for at each launch (`src/main.ts:703`), so the fetch does run during play. The seven small tiles are 1.4 MB, and large ones would add about 4.9 MB.
  - Question for planner: is the rule being changed, by whom, and are the large tiles part of that download?

## Posture mismatches

Clean.

## Notes

- Claims that held up: `enterZone` opens a room directly; 9 to 16 tiles; Letters 5 to 3 and Writing 4 to 3 after step 3; stars and critters are keyed by ids that do not change; 0.26 MB of room.
- A one-room lock still opens the right room (`enterLocked` finds it by id).
- Hidden trails already have a way to keep an edge closed until it is found (`HIDDEN_EDGES`, `nodeOpen`). The draft does not mention it.
- The shown block is fixed when the page loads (`SHOWN_BLOCK`, `WORLD_TILES`, `WORLD_BOUNDS`, and tables at the top of `HomeScene.ts`). "Opens at the next visit to the map" (line 47) therefore means either a page load or changing those.

## Out of scope (this pass)

Grill does not propose solutions, score quality, gate work, or prioritize the plan. Each finding ends with a question for the planner.
