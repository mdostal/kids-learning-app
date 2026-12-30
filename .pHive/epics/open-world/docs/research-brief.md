# Research brief: open the rest of the painted map (t-127)

Measured 2026-12-29 on dev `f9c599b3`. Written by the orchestrator (no separate researcher was run).

## Facts

1. **Painted and shown.** 12 x 12 tiles are painted (`PAINTED_BLOCK`, columns and rows -5 to 6). A child walks 3 x 3 (`LAUNCH_BLOCK`, -1 to 1). `?world=all` shows all of them today; trails, signs and things to do exist only in the 3 x 3.
2. **What the next ring already has painted** (picture: `docs/plan` review page, "the next ring"):
   | Tile | Painted there |
   |---|---|
   | -1,2 | schoolhouse with a bell, blackboards, desks with paper, a well; stone path to the bridge |
   | 0,2 | farm shop with a striped awning, haystacks, a signpost; stone path east |
   | 1,2 | duck pond with stepping stones and reeds, berry bushes |
   | 2,2 | stone bridge, patchwork hill with a yarn-spool fence |
   | -2,0 | water mill |
   | -2,1 | apple orchard with an easel, paint bottles and writing desks; stone path over a bridge to -1,1 |
   | -2,2 | apple and pear orchard, a table |
   | -2,-1 | frozen lake, beside the wooden deck with cushions on -1,-1 |
   | -2,-2 | snow hills |
   | -1,-2 and 0,-2 | fir forest, a trail north, an owl post |
   | 1,-2 and 2,-2 | red canyon, camp fire |
   | 2,-1 | oasis with palms, a stone path east |
   | 2,0 and 2,1 | bay, rowing boat, beach with shells and driftwood |
3. **Rooms are already painted.** 24 rooms (`src/core/lantern/places.ts`) cover every zone of every place. Splitting a deep place does not need new rooms.
4. **How deep games sit today** (rooms from the map, `src/core/worlds.ts`): Letters 5 rooms in a row, Counting 4, Writing 4, Christmas 3, and 2 each for Clouds, Woods, Hanukkah, Kwanzaa. The archways chain them.
5. **Going straight to a room is already code**: `Navigator.enterZone(worldId, zoneId)` (`src/core/navigation.ts:93`). A signpost (`HOME_SPOTS`) cannot name a room yet: it has `placeId` only.
6. **Trails** come from strokes drawn in Dev Mode, baked by `npm run devmap:apply` (walk points every ~50 px, crossings, checks). `npm run devmap:picture` draws the graph.
7. **First download** on dev: 54.74 MB of 55.00 MB, 0.26 MB left. The 55 MB limit is the founder's.
8. **Sizes.** Outer tiles average 0.23 MB small. The 16 tiles of the next ring are 3.6 MB small; large (2x) ones cost about 0.7 MB each, 11 MB for the ring. Only the launch block has large tiles.
9. **Store apps** already carry all 143 small tiles (33.7 MB inside Android 1.1.6) and run no service worker. Opening land there adds only the large tiles.
10. **A later download exists** for voice (`fetchLaterClips`, `leda-later.packs`): after the game is saved, the service worker fetches it into its own cache; nothing waits for it.
11. **Joins.** Step across a join divided by ordinary steps next to it (1 is invisible). Inside the 3 x 3 the median is about 1.6. Worst on the way out: `-2,1|-1,1` 14.4 (the trail to the orchard crosses it), `-2,0|-1,0` 5.4, `1,0|2,0` 4.6, `-1,1/-1,2` 3.8, `-2,-1|-1,-1` 3.4. The launch tiles were repainted after the ring, which is why its edge shows.
12. **An older plan for the far rings** exists as data: `src/core/lantern/culturalTowns.ts` (8 towns, by foot, boat or bridge), used by the geography scene and its tests only. Its test holds that every town keeps one tile clear of `LAUNCH_BLOCK`.
13. **Season.** The village shows Christmas, Hanukkah and Kwanzaa cabins. The south and west of the ring are green, not snowy; `worldSnow.json` already covers every painted tile.
14. **Clash with other work.** The train redo (`feat/train-table-floor`, merge by 2027-01-08) does not touch the home map. The 3D epic (t-044) reads the same tiles.

## Founder's words that bind this

- 12-25 (t-094): "they're not gonna go three rooms deep ... once we've got the full world in place after the new year, you gotta split that up".
- 12-26 (t-111): one place per kind of learning, "the block garden as letters, and then ... a section where it's like reading and it's the book one".
- 12-05: launch 3 x 3 first, "build the rest as we go"; fewer repeats on the big map; the greater map is planned at 24 x 24.
- 12-12 (t-007): the home area is "WAY overcrowded".
- 12-28 (t-127): "Let's try to start getting the rest of the map blown out."
- Standing: play never waits on a download; nothing a child presses is lost silently; do not switch off or remove what players see without his yes.

## inconsistency_risk_signals

- "Every game at most one room from the map" against "do not remove what players see" (the archways).
- "Nothing is fetched while a child plays" (`docs/lantern/README.md` rule 3) against a later download.
- `LAUNCH_BLOCK` means three things today: what a child walks, what the install carries, which tiles have large pictures.
- The far towns' test measures distance from `LAUNCH_BLOCK`.
