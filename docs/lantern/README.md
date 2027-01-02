# The lantern look

The painted, soft-3D storybook look. It is what opens (founder, 2026-12-05); places not painted yet open as their flat screens from `docs/art`.

## Seeing it

Just open the app. To see the first flat look instead, add `?look=classic`; the device remembers it until you open `?look=lantern`. Most browser tests still start in the classic look (`pinLook` in `tests/e2e/test.ts`); a test that is about the Lantern look says `?look=lantern` or `test.use({ pinLook: null })`. The choice is stored under its own key (`src/core/look.ts`) and never touches a child's stars, stickers or levels.

## What is built

- **Home base** (`src/scenes/lantern/HomeScene.ts`): one painted map, larger than the screen. It takes the hub's scene key, so the top bar, sticker book, map button and "who is playing?" work unchanged.
  - Tap a sign: the guide walks the trail there, then a card asks before going in. Stay keeps you home. Nothing is on a timer.
  - Tap the snow, or hold a finger down and drag: the guide follows along the trails and the map scrolls with it.
  - Signs show a symbol only. The word appears on the card after a tap.
  - Every sign sways and takes a small hop in turn, so a child can see it is something to tap. The "fewer animations" setting turns this off.
  - The map button still jumps anywhere. That is the quick way for a grown-up.
  - The guide is where the child left it: the trail junction where it last came to rest is saved on the device with that child's progress, and a fresh start opens the map there. Coming out of a place puts the guide by that place.
- **The guide** is the Lantern Sprite (a working name). **Bramble** the fox stands by the trail to the woods. Both are skins on one shared rig (`src/lantern/rig.ts`) drawn by the puppet engine (`src/puppet`, Phaser-free, tested in `tests/unit/puppet.test.ts`).
  - Its part pictures are stored at the size they are drawn: `GUIDE_TEXELS` (2) picture pixels per rig pixel, each drawn at 1 / `GUIDE_TEXELS`. Without that, the GPU shrinks a big picture several times over with no mipmaps and it sparkles and crunches, which is what broke the old eyes. `tools/lantern/guide/parts.py` writes them: body parts are shrunk from the original slices (read from git), and the five eyes are drawn in code to match `sheets/lantern-model-sheet.jpg`, all one size so a blink never moves them. `tests/unit/guideParts.test.ts` checks that no part is stretched past one picture pixel per screen pixel on a 2x screen at the largest size the app shows the guide, and checks the eyes' size and spacing.
- **Painted places** (`src/core/lantern/places.ts`, `src/scenes/lantern/WorldScene.ts`): a zone of a world shown as the inside of somewhere, with each game on a thing in the picture.
  - Built so far: **Big Letters** (Doodle Path's first zone) is a writing cabin. The ladybug, the sun, the bunting, the kite, the rainbow and the goldfish bowl are its six games: the same things as the stickers they give and the pictures on the games' name plates.
  - The ways out follow one rule in every room (ow-06, `roomWays` in `src/core/navigation.ts`): the big door leads outside to the map, and a room next door is behind an arch with a picture of that room in it. `door` says which painted opening is the door (the left one when not said), `show` where the picture fills an opening, `arch` where a small arch stands on the floor when no opening is left. The pictures are cut from the room paintings by `tools/lantern/south/ways_out.py`: a new or repainted room needs a line in its `ROOMS`, with the room's most telling thing in the middle. They are all on one sheet (`places/arch-rooms.webp`, each one's place on it in `src/core/lantern/archCells.ts`), so a first visit asks for one file. `tests/unit/roomDoors.ts` holds what is painted in each room.
  - Each thing has a soft ring of light (it breathes; it rests once the star is earned) the game's star pinned to it, pale until earned, and a small plaque with the game's picture sign, so a child can tell which game a thing opens (PANT-2044; the painted things predate signs that show the task).
  - Tap a thing: the guide says the game's name, walks over and the game opens. The guide is the Lantern Sprite here too.
  - The top bar, the stars, the shy critter and the game panel are still the flat set.
  - A finished game leaves its gold star on the thing. The flat view's pop-up decorations are not shown in a painted room; something lasting in the room itself would need painted art.
- **Small places on the map** (`HOME_PLAYS` in `src/core/lantern/homeMap.ts`): a place played on the map has no screen of its own in this look. Its games stand on the home map as round picture signs at `HomePlay.node` (beside its signpost, or down a trail on another tile), and each one opens over the map.
  - Built so far: **Maker Barn** (build a house, my room, the quilt) on the snow under the Making signpost, and **Shell Shore** (shell sort, color hunt, rhyme basket, tide pool count, treasure map) on the sand at the `sands` junction on tile `c1r0`, east along the trail from its village signpost.
  - Tap a game's picture: the guide says its name, walks over and the game opens. Going to the place (tapping its signpost, choosing it on the picture map, or coming home to it from another world) walks or places the guide at `HomePlay.node` and says its `lantern.here.<id>` line there, with no "go in?" card.
  - The star is pinned to the sign, pale until earned, and flies to the star counter when it is won. The place's shy critters peek out on the map too, one for each screen the place has in the classic look (Shell Shore has two: by the rocks and by the tide pool), so the parade can still be finished. A tap sends the guide to the nearest standing spot and the critter hops into the sticker book.
  - Stars, stickers and levels are saved under the same place and game as in the classic look. `Navigator` sends any trip to such a place back to the home map (`at: placeId`), where `spotNode` lands the guide at `HomePlay.node`, so its flat screen never opens in this look.
- **Things that answer a tap** are painted on the map and listed in `WORLD_THINGS` (`src/core/lantern/worldThings.ts`). A `pick` thing pops out of the painting and grows back; `leaves` says what shows in between: soil (the farm garden), the grass beside it (the orchard's fallen apples) or the empty basket. Grass and basket parts need a `mend`: the fruit's outline, the outline to take away (shadow included) and where clean paint lies (`src/core/lantern/mendPatch.ts`).
  - The mill wheel (`MILL_WHEEL`, `src/scenes/lantern/millWheel.ts`) turns once at a tap: copies of one painted spoke, cut from the tiles as they are on show, go round under the painted rim and hub, and all of it is let go when the wheel rests. If the painted wheel changes, measure the numbers at the top of that file again. With motion still the wheel stands and three large splashes fade in and out along its foot, big enough to be seen with the sound off.
  - The small animals are rows in `AMBIENT_CREATURES`. With "fewer animations" on, or a device that asks for less motion, a pick and a tapped animal stay where they are: they fade or light up, with sparkles that do not travel, and keep their sound.
- **Doors on the map** (`HOME_DOORS`, beside `HOME_PLAYS`; ow-10, ow-14; once called "second doors"): a game of a place with rooms of its own can stand on the map. In the painting orchard Free Draw, Coloring and Dot to Dot each have a round sign and a painted thing (the easel, the paint table, the desk); a tap on either walks the guide there and opens the game over the map.
  - **A game with a door lives at its door, and only there** (founder, 2027-01-01: one place per kind of learning). The orchard's three are not in Cloud Meadow's room, not on its card and not in its count; the Painting sign's card lists them, its pin counts their stars, and the big map, the grown-ups' Jump list and the sticker book's sign lead to the orchard. Today's path opens its games over itself, these three like all others, and goes back to the path. A game won is rewarded where it was opened, also when the lock was taken off meanwhile. Cloud Meadow's first room keeps mazes, memory and the jigsaw, spread over its painted things (`spread` in `places.ts`), and Music Pond behind it. "You got every star in Cloud Meadow!" asks for those seven.
  - **Two children cannot reach a door, and keep the game in its room:** in the flat look there is no map, and a child a grown-up has locked to a place, a room or a game cannot walk out to the orchard. They see six games in the room, as before.
  - **Word Beach** (ow-18): the six word games of Picture Pond stand by the five beach huts and the deck chair (`beachHuts.ts` has their outlines). All of that room's games have moved, so the room itself is left out for this child (`movedOut` in `signRooms.ts`): no archway, tab or jump leads to it, and a child whose lock ends in it comes out at the sign of the beach. Its shy critter sits on the beach path and is the same find.
  - **Number Pier** (ow-22): the five games of the room of that name stand at a real pier (`islandPaint.ts` has the outlines of post, buoy, seal and fish; skip counting is at the flat stones by the stage). The room is left out in the same way. Shapes now leads to the Shape Shop alone.
  - **Round the bay** (`islandThings.ts`): white houses are knocked on and light a window, rowing boats make rings on the water, lemons are picked and grow back. Houses no trail comes near stay silent on purpose.
  - **One rule, in one place:** `livesAtDoor(place, game, visitor)` in `src/core/lantern/homeMap.ts`. Every reader of a place's games asks through it: `roomGames`, `placeGames`, `signActivities`, `signStars` and `spotForActivity` in `signRooms.ts`, and `Navigator.openActivity`. `main.ts` says who is looking (`visitor` in `src/services.ts`: the look and the lock). Do not read `zone.activities` to decide what a child meets in a room.
  - Nothing earned moves: the games keep their ids under `calm`, so stars, levels, stickers and saved pictures stay where they were saved. Cloud Meadow is not "played on the map" (`playedAtHome`).
  - Pictures of the room and the two cards, to look at after a change: `E2E_MEASURE=1 E2E_MEASURE_OUT=<folder> npx playwright test 'drawing-in-orchard'`.
  - They stand by an **open-air sign**: a spot in `HOME_SPOTS` with `doors` in place of a room. A tap walks the guide to it and he greets (`lantern.here.<id>`), with no "go in?" card. Its pin's card on the picture map lists the games; a game picked there opens at the sign, over the map. The pin counts the stars of those games (ow-14).
- **The drawing on the easel** (ow-11; `src/core/lantern/easel.ts` where it hangs, `src/scenes/lantern/easelPicture.ts` how it is painted): each child's last free drawing, kept in a slot of its own beside My pictures (`Pictures.last`, same IndexedDB store, not in the progress copy). It is painted once, in parts, into one picture the size it is shown at, and let go with the easel's tile. The guide says "Look, your picture!" once for each. Removing the picture or the child, or resetting that child's progress, empties that slot; bringing back a progress copy empties every child's. If the painted easel moves, measure `HANGS` again: `tests/e2e/easel.spec.ts` holds the drawing to the painted paper.
- Places keep the ids from `src/core/places.ts`, so progress is shared between the two looks. A zone with no painting yet shows the classic view.

## The world is tiles

The home map is a grid of 1376 x 768 paintings laid side by side (`src/core/lantern/worldMap.ts`).

- **Coordinates:** world coordinates are the home painting's own pixel coordinates, extended in every direction. The home painting is tile `(0, 0)`. Tile `(col, row)` covers `x` in `[col * 1376, (col + 1) * 1376)` and `y` in `[row * 768, (row + 1) * 768)`. Columns and rows can be negative as the world grows west and north, so existing points and saved positions stay valid.
- **Loading and dropping:** only the home tile and a small blurred world backdrop (`worlds/backdrop.webp`) are preloaded. When the scene starts and whenever the guide moves into a new cell, `tilePlan` loads every tile in the 3 x 3 block centred on the guide's cell (nearest cell first) and fades each one in over the backdrop. Tiles whose middle is more than 2 tiles from the guide are destroyed and removed from the texture cache, so walking back and forth across a join does not make tiles flicker. The home tile is let go too when the guide is far out (ow-22), so at most sixteen are held anywhere.
- **Adding a tile:**
  1. Put the 1376 x 768 image under `public/assets/lantern/worlds/tiles/` as WebP (about 75 KB each at quality 80).
  2. Name it after its cell (`c1r0.webp` is one tile east of home, `c-1r-2.webp` one west and two north) and widen `PAINTED_BLOCK` in `src/core/lantern/worldMap.ts` if it lies outside the block. The block has no holes.
  3. Add its record to `public/assets/lantern/manifest.json`.
  4. Rebuild `public/assets/lantern/worlds/backdrop.webp` so the blurred backdrop covers the new world bounds.
  5. Join its trail junctions to a neighbouring tile in `src/core/lantern/homeMap.ts`. `tests/unit/worldMap.test.ts` checks that tiles join cleanly and every point and edge sits on the grid.

- **How tiles are painted** (scripts in `tools/lantern/world/`): new tiles are painted outwards from finished ones, never one at a time on their own. `window.py` builds a canvas of 4 x 4 tiles with the finished tiles in place and the empty cells filled with a soft smear; an image model paints the rest from a short description of what lies where; `seams.py` pastes the finished tiles back, undoes the model's small colour shift and heals each join, then prints how big the step across each join is next to ordinary neighbouring pixels (about 1 is invisible). At least a quarter of the canvas must already be finished or the model redraws everything at a different size. `paint.py` runs one window end to end and `accept.py` takes its new tiles; with `CUT_DEPTH` set, `seams.py` also stitches each join along the line where the old and new paint agree best, without touching a finished tile's other edges. `find_text.py` asks a vision model which tiles show writing, people or animals, and `spot_fix.py` paints out a real one inside a small box. `build.py` writes the WebP tiles and the backdrop. The model and prompt for each tile are in the manifest, and `tools/lantern/world/README.md` lists what ring 1 taught (words rather than the plan picture, open ground below a finished row, three takes picked by eye).
- **Painted so far:** 12 x 12 tiles, columns and rows -5 to 6 (ring 1, 2026-12-05), round the first 6 x 6 core (`PAINTED_BLOCK`). The whole-world plan is now 24 x 24 tiles, after launch. Painted is not the same as shown: see the next line.
- **Shown to children:** the village, the eight tiles round it (founder, 2026-12-05), the row south of them with the school, the farm shop and the duck pond (ow-04, 2026-12-29), the column west of those with the frozen lake, the mill and the painting orchard (ow-10, 2026-12-30), the coast in the east with Word Beach, the lighthouse and the oasis (ow-18, 2027-01-01), and the islands beyond it with Number Pier, the white hill, the round stage and the lemon trees (ow-22, 2027-01-02): `OPEN_BLOCK` in `src/core/lantern/tileBlocks.ts`, columns -2 to 6, rows -1 to 2, 36 tiles. The west was walked whole on 2026-12-30 (`.pHive/epics/open-world/docs/west-walk.md`); west, coast and islands are for testers until the founder has seen them. It is what a child walks and what has large tiles. Its middle, `CORE_BLOCK` (columns -2 to 2, 20 tiles), has its small tiles in the install; the small tiles of the rest arrive in the background (rule 3 below). Every place and trail is inside it. The rest of the painted world keeps being improved behind it: add `?world=all` to the address to walk the whole painted map (not remembered, so a child's device always opens on the open block). Tiles outside the core are left out of the install download.
- **The guide is one size everywhere.** The paintings have no perspective, so a size that changed down the map would not match them across a tall world.

## Rules for painted art

Painted files are not palette-locked like `docs/art`. Their rules are:

1. Every file lives under `public/assets/lantern/` and is listed in `src/core/lantern/assets.ts`. Nothing else may be in that folder.
2. Every file has a record in `public/assets/lantern/manifest.json`: the model, the prompt, the steps after generation and who approved it (`null` until someone has).
3. Everything is cached at install, except the large map tiles (`worlds/tiles2x`) and the small tiles of open land outside the core. On the website those arrive in the background once the game is saved, one at a time (docs/dev.md "Background packs"). Until a large tile is on the device its small tile shows; until a small tile is, the map cuts it from the picture map's sheet, a little softer. A child's walk never downloads anything once the game is saved. Play never waits for the network. A large tile joins the repo when its land opens: one outside `OPEN_BLOCK` fails the build.
4. Painted art stays out of `src/scenes/textures.ts`, and flat SVGs stay out of the lantern scenes.

`tests/unit/lantern.test.ts` enforces 1, 2 and 4.

## Making art

```
dostal-tools-internal with-keys gemini -- dostal-tools art generate-image \
  --provider gemini --prompt-file <prompt.txt> --ref public/assets/lantern/worlds/winter-isometric-map.jpg \
  --aspect 1:1 --out <dir> --name <id>
dostal-tools art clean-sprite <dir>/<id>-01.jpg <id>.png --bg '#FF00FF' --tolerance 150 --feather 2 --trim --pad 6
```

Signs are generated on flat magenta, cut out, resized to 320 px high and stored with `python3 tools/lantern/to_webp.py <picture.png>`: WebP, same size, same edges, a sixth of the bytes (all signs, critters, outfits and treasures are stored so since 2026-12-29). Keys come from Portunus at run time and are stored nowhere.

## Adding a painted place

1. Paint the room: one picture, 3:2, with one clear thing per game (the thing on the game's sticker), a way out on the left, a way on on the right when there is a next zone, and an empty floor across the bottom third. No letters or numbers in the picture. Generate at 2K with the home map as the style reference.
2. Fit it to the screen (2360 x 1640, twice the design size) and save it under `public/assets/lantern/places/`. Leave about 60 px of plain ceiling at the top, under the top bar.
3. Add the place to `PAINTED_PLACES` in `src/core/lantern/places.ts`: the box of each thing, where the guide stands for it, the floor, the ways out. Points are design pixels (1180 x 820).
4. Add the file's record to `manifest.json`.
5. `tests/unit/lantern-places.test.ts` checks the rest: a thing for every game, big enough to tap, none overlapping, the guide never standing in front of the thing it came for, no star under the top bar.
6. Take pictures with a spec like `tests/media/big-letters-place.spec.ts` and look at them.

No scene code is needed for a new place.

## Snow falls where the ground is snowy

The falling snow is drawn over the screen, but each flake shows only as strongly as the ground under it is snowy (`snowfallAt` in `src/core/lantern/worldSnow.ts`): full over the village and the hills, nothing over the sand, the meadow or the sea, thinning out across the edge. The map of where it is snowy (`worldSnow.json`) is made from the tiles themselves:

```
python3 tools/lantern/world/snow.py public/assets/lantern/worlds src/core/lantern/worldSnow.json
```

Colours alone are not reliable (pale rocks and surf look like snow, lantern light looks like sand, a fir forest looks like meadow), so the tool lists every tile by eye as snow all over, mixed, or no snow, and reads only the mixed ones from the picture. When tiles are added or repainted, look at each one, add it to the lists at the top of the tool and run it again. A unit test fails if the map no longer covers the painted tiles, and others check the snowy tiles and the snow-free ones by name.

## Putting a small place on the map

1. Add the place to `HOME_PLAYS`: set `node` to the trail junction where its games stand (either its signpost's junction, or another junction down the trail on another tile), then for each game list the middle of the sign and where the guide stands (just behind the sign), plus where each critter peeks out (`critters`, one for each of the place's classic screens, in their order). Points are painting pixels. The camera keeps the guide in the middle, so put the junction behind the middle of the row of signs (the guide greets the child there and must not stand in front of a sign), with every sign on screen from it and every critter in view from the junction or a standing spot.
2. Replace its `lantern.ask.<id>` line with a `lantern.here.<id>` line in `content/lines/lantern.json`.
3. `tests/unit/lantern.test.ts` and `tests/unit/worldMap.test.ts` check the rest: the place has a signpost, `node` is a reachable trail junction, every game is on the map once, each sign, standing spot and critter sits on a tile, each sign is a full tap target clear of signposts, houses and other game signs, the guide never stands on a sign or a critter and hides no sign from the junction, and there is one critter for each classic screen, each in view from where the guide stops to find it.
4. Look at it: draw the spots over the painting first, then take a picture of the running map.

No scene code is needed. Games and stars are kept by place and game, so two places may share a game id.

## Other documents here

- `world-lore.md`, `cast.md`: the world and who lives in it (working names).
- `stories.md`: the rules for stories with the cast, Story 1 (Nubbin's Missing Mitten) and the next ones.
- `style-bible.md`, `art-pipeline.md`: how the look is described to an image model and how parts are cut.
- `sheets/`: character model sheets used as references.

## Checking it like a person would

`tests/simman/lantern-home-map.yaml` is a SimMan walk of the home map. SimMan looks at the screen and taps what it sees, so it works inside the game canvas, where page-structure tools cannot. Its verdicts come from a vision model: read a failure before acting on it. How to run it is at the top of the file.

`scripts/guide-check.mjs` (playtest check C4) checks that the guide looks as good in the app as in its test bed. It opens the app with `?guide=still` (the guide holds one pose facing the child) on a 2x screen, crops the guide and its eyes, and compares them with `tests/reference/guide-c4/`, which `proof/guide.html` renders. Run `npm run check:guide -- <app url>` (default `npm run preview`'s address). After the guide's look changes on purpose, render new references with `node scripts/guide-check.mjs --update <dev server url>` and look at them before committing. The crops and a side by side go to `test-results/guide-c4/`.
