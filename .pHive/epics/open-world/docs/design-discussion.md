# Open the rest of the painted map (t-127): design discussion

Draft 2, 2026-12-29, after grill round 1 (22 findings, `grill-record.md`; answers in section 8). Facts: `research-brief.md`.

## 1. What are we doing?

A child walks 9 of the 144 painted tiles. We open the rest land by land. A land opens when it has a painted path a child can follow, something to do, clean joins, and a reason to go.

**This epic is the first opening: the south.** Three tiles (-1,2 / 0,2 / 1,2): the schoolhouse, the farm shop, the duck pond. It goes with the split the founder asked for on 12-25: no more than two rooms side by side. After it no room of Letters, Counting or Writing is more than one archway from its door.

**Not in it:** the west, north and east (section 3.6 says what each is for), the far towns, new games, new rooms, the 3D work, Christmas's three rooms.

## 2. What I found

- All 24 rooms are painted. What is wrong is how they are chained: Letters has 5 in a row, Counting 4, Writing 4.
- The chains can be cut without reordering anything: each cut leaves neighbours that already share an archway.
- The signs, critters, outfits and treasures are the last pictures stored as PNG. As WebP (quality 88) they go from 3.06 MB to about 0.5 MB. That is about 2.5 MB more room under the 55 MB limit, against 0.26 MB today.
- So the south's three tiles fit in the first download, small and large. **No later download is needed for this opening.** Draft 1's riskiest part (a second download, two states of the world, tiles that go stale) is gone.
- No painted path leads south today. The school's path stops in the grass and the shop's runs only east.

## 3. Proposed approach

### 3.1 Where the chains are cut

| Place on the map | Rooms (left, right) | Sign |
|---|---|---|
| **Book house** (-1,1), sounds | Reading Cabin | new sign |
| **Toy blocks** (-1,1), letters | Sprout Patch shed, Block Bridge playroom | the Letters sign, where it stands today |
| **Schoolhouse** (-1,2), words | Picture Pond clearing, Word Tree library | new sign |
| **Market** (0,1), counting | Tide Pools hut, Hop Dock | the Counting sign, as today |
| **Farm shop** (0,2), shapes and coins | Number Pier, Shape Shop | new sign |
| **Books** (-1,0), printing | Big Letters cabin, Little Letters garden room | the Writing sign, as today |
| **Red letter box** (-1,0), joined writing and cards | Loop Lane attic, Paper Porch | new sign |

Four new signs, two of them on land already open. A sign goes in by its place's main room (schoolhouse: the library; farm shop: the shop; letter box: the porch); the other room is through the archway that is already painted.

World ids, zone ids, game ids and their order do not change, so stars, stickers, levels, critters and locks stay as they are.

### 3.2 An archway at a cut

The painted arch stays and still works: it leads **outside**, to the map, at that place's sign. No repainting, no dead arch, nothing a child presses is lost.

**A child locked to a place** (grown-ups' lock) has no map. For them every archway leads to the next room exactly as today. One function answers it: `archway(world, zone, side, lock)` gives a room or the map. Everything else asks that function.

### 3.3 Signs that name a room

- `HomeSpot` gets `zoneId` (the main room) and `zoneIds` (all of them). `spotForPlace(placeId)` becomes `spotFor(placeId, zoneId?)`: the sign whose rooms hold that zone, else the place's first sign. Every caller passes the zone it knows: coming out of a room, the exit moment, the picture map, today's path, find-this-sticker.
- The card and the grown-ups' word label speak for the sign's rooms, not the whole place. Four new words and lines, in the recorded voice.
- Today's path keeps opening its game straight away, as now; the sign it shows is the right one of the place.
- Signposts keep 260 px between them (the unit test stands). The village itself gets no new sign.

### 3.4 The land

- `LAUNCH_BLOCK` becomes `OPEN_BLOCK`, one block with one meaning again: walked, installed, and with large tiles. It grows to columns -1 to 1, rows -1 to 2. A tile outside it stays out of the install, small or large (the build rule learns about `tiles2x`).
- **Paths are painted**, two of them: from the letters yard down to the schoolhouse, and from the market down to the farm shop; and the school's path is joined to the shop's. Edits to four tiles, with the painter tools we have, each judged by eye at full size, at most $5.
- Joins between row 1 and row 2 are repaired in the same pass (worst today 3.8 against an ordinary 1.6).
- Trails drawn as strokes, baked with `devmap:apply`; blockers for the school, the shop, the pond, the well, the haystacks. The stone bridge at the east edge is not walked: the trail turns at the pond, before the edge.
- The picture map grows from 3 x 3 to 3 x 4 with pins worked out from the signs, not placed by hand.
- Something to find on each new tile: one critter that already exists in Picture Pond or Shape Shop, ducks and the school bell that answer a touch.
- At most 16 tiles are held; 3 x 4 needs 12. Measured on the slow-tablet setting before merge.

### 3.5 Order (each ships alone to dev)

1. Pictures as WebP. Nothing changes to the eye. Room for the rest.
2. Signs name rooms, the archway rule, the map pins from signs. The book house and letter box signs go up. **Founder sees this one before a public release.**
3. The south painted: paths, joins, large tiles.
4. The south opened: block, trails, blockers, school and farm shop signs, things to touch.
5. The whole walk as a child would do it, on the built game, and the review page.

If 3 or 4 is late for the release (week of 2027-01-11), 1 and 2 stand alone: the cut before Picture Pond and before Number Pier stays joined until their signs exist. The rule in code: a chain is cut only where the next room has a sign.

### 3.6 What the other lands are for (planned later, one epic each)

| Land | Reason to go | Needs |
|---|---|---|
| West (orchard, mill, frozen lake) | sliding on the ice; painting at the easel in the orchard | the ice slide built; path past the mill; worst join on the map (14.4) |
| North and north-east (forest, canyon, camp fire, oasis) | Ember's home; stories by the fire | stories; music |
| East (bay, beach) | the boat | the boat; first step to the far towns |
| The far towns | sailing or flying there | the 3D ride and `culturalTowns.ts` |

From the west on, land will not fit in the first download. That needs a second download or a higher limit, and the limit is the founder's question.

## 4. What could go wrong

- **high** A child cannot find a game that moved behind another door. Answer: the arch at the cut leads outside and the guide stops at the place's own sign; the picture map shows every sign; stickers still say where their game is.
- **high** Painted edits spoil finished tiles. Answer: only masked areas change; the rest of each tile is compared byte for byte before encoding.
- **medium** Green south against snowy windows in the library and shop. Accepted for this opening; said on the review page.
- **medium** Many tests hold the old shape (zone chains, 3 x 3, one sign per place). They are listed in the stories and changed only where the story makes them untrue.
- **medium** WebP edges on signs: judged at full size on a 2x screen.
- **low** The classic look is untouched: it keeps its zones and arrows.

## 5. Dependencies

First download stays under 55 MB, with 0.3 MB kept free for the train redo. New lines need the recorded voice. Painting needs the Gemini key through Portunus. No clash with the train branch; the 3D epic reads the same tiles, so it takes the new ones after step 3.

## 6. Open questions (defaults are used until he says otherwise)

1. The place list in 3.1. Default: as written; shown to him as a picture.
2. Holiday cabins after New Year. Not part of this.

## 7. Verification

- Unit: every sign reaches its rooms and every room has exactly one sign; the archway rule in the three cases (cut, joined, locked); every junction reachable; no trail through a blocker; joins under the limit; every installed picture is one the game loads.
- Browser: each new door in and out; an arch at a cut; a child locked to Letters reaches all five rooms; a saved position from the version before; offline after install; 1180 x 820, 1024 x 768, 844 x 390.
- By eye: every join and path at full size; a recorded walk from the plaza to the school and the shop on the built game.
- Size and frame rate against the limits in `docs/dev.md`.

**Scale: medium.** Run as `--lite`: one design, one grill, stories.

## 8. The grill's findings, answered

| Finding | Answer |
|---|---|
| V1 Letters sign stands at the toy blocks | kept there; the book house gets the new sign (3.1) |
| V2 sign count | four |
| H1 locks | locked children keep every archway (3.2) |
| H2, H3 size | WebP first; build rule covers large tiles (3.4, 3.5) |
| H4 no painted paths | two are painted, one joined (3.4) |
| H5 dead arches | arches lead outside (3.2) |
| H6 one sign per place in the code | `spotFor` with a zone (3.3) |
| H7, H8, U2, C2 second download | not used in this opening |
| H9 picture map | grows, pins from the signs (3.4) |
| H10 memory | 12 tiles, measured (3.4) |
| H11 tests | named in the stories |
| H12 odd pairings | mill, deck and bridge dropped; school, shop, letter box kept; winter windows accepted and said |
| H13 cut bridge | the trail stops before it (3.4) |
| H14 far towns' gap | their test measures from the open block and still has a clear tile with row 2 open; checked in story 4, and if a town loses its gap the finding goes to that epic |
| H15 today's path | corrected (3.3) |
| U1 other rooms of a place | each has its own sign or is one arch away |
| U3 crowding | the village tile gets nothing; one sign each on -1,1 and -1,0 |
| C1 one place per kind | places are now by kind: sounds, letters, words, counting, shapes and coins, printing, joined writing |
