# Train table: the pictures and the "neat things"

Research for backlog t-108, 2026-12-26. Nothing was generated, built or run. One small measurement was made with ImageMagick in scratch (two pictures re-saved to see their size) and the scratch was removed.

Founder: "We're gonna have to re-generate some of the imaging and make it work where it does some neat things."

## Short answer

- The table should look like a real wooden railway on a felt meadow mat, seen from above, with every building, tree and the train standing up towards the top of the screen. Same materials and light as the painted props the game already has.
- Draw the rails by code on one canvas, with a small painted wood grain as their skin. Paint only the things that have a shape: bridge, tunnel, stations, cottages, trees, engine, wagons. Joins cannot show a seam this way, turning costs nothing, and the rails cost 0 bytes.
- Passengers need no new picture. The plush cast already has seated pictures in the first download.
- About 0.66 MB of new pictures, in eight files. None of it fits in the first download (0.30 MB of room, shared with code and voice). It must come after install.
- The brief says painted places are fetched after install. They are not: they are 11.06 MB of the first download. The only after-install loading that exists carries voice clips. It can carry the train pictures with a small change to the service worker. Until the pictures arrive, the table shows a drawn version, the way story props already do.
- 24 neat things are listed. Build these five first: pieces click together, the engine lives on the table and always comes back, a visible turn handle with a ghost preview, the tunnel and bridge do something, friends ride in wagons.

## Words used here, with a picture

- **Design pixel:** the tablet screen is 1180 x 820 design pixels (`docs/lantern/README.md:77`).
- **Picture pixel:** pictures are made at 2 picture pixels per design pixel, so a full screen picture is 2360 x 1640 (`docs/lantern/README.md:76`).
- **Cell:** one square of the table. Today a cell is about 122 design pixels on the free table (8 by 5) and about 130 in the lessons (6 by 4). Measured on `walk/15-free-start.jpg` and `walk/08-tunnel.jpg`.
- **Sheet cell:** one box of a sprite sheet. Here 256 picture pixels wide, so one sheet cell covers one table cell at 2x.
- **Turn:** a quarter turn of a piece. A straight has 2 turns, a curve has 4 (`src/core/lantern/train.ts:382-386`).

```
One sheet cell for a thing that stands up: 256 wide, 320 tall (picture pixels)

  +------------------------+  -
  |   roof, tree top,      |  | 64 px of head room. It overlaps the
  |   top of the hill      |  | square behind by up to a quarter.
  +------------------------+  -
  |                        |  |
  |========================|  | the rail: about 38% of the cell wide,
  |========================|  | two grooves, ends at the middle of a side
  |                        |  |
  +------------------------+  -  256 px = one table cell at 2x
  |<------- 256 px ------->|
```

## 1. The look

### What the painted look is

Read from `docs/lantern/style-bible.md:5-10`, the place prompt in `docs/lantern/places-plan.md:98`, and four pictures: `places/sprout-patch-shed.jpg`, `props/home-props.webp`, `worlds/winter-isometric-map.jpg`, `art/stickers/cut/garden-train.webp`.

- Soft 3D rendered toys, never flat shapes with outlines. Round, chunky, no sharp points.
- Materials you could touch: carved and rounded wood with visible grain, wool felt, knit, plush.
- Warm lantern light from the upper left, a soft shadow under each thing, a little golden edge light.
- No letters, numbers or words in any picture. No people. Original designs (`docs/lantern/places-plan.md:11-12`, `:107`).
- Props are single things on a clear ground, seen from the front and a little from above (`props/home-props.webp`: kettle, bell post, lantern posts).

Today's table has none of this. It is flat colour squares, three-stripe rails and emoji (`src/ui/train.ts:18-110`). Its own plan said so: "Flat canvas tiles and the existing emoji picture style ... No new art assets" (`docs/plan/train-table.md:24-25`). The sign that opens it on Cloud Meadow is also an emoji drawn on a brown board (`src/scenes/lantern/WorldScene.ts:285`).

### What a painted wooden-railway table should be

The game already owns two painted toy trains. Use them as the reference, so the table's train is a toy the child has seen:

- `art/stickers/cut/garden-train.webp`: a wooden engine with a red felt boiler, blue felt cab, red roof, wooden wheels. No face.
- `places/sprout-patch-shed.jpg`: a wooden engine and wagons on a short track in the potting shed (the ABC train game's thing).

Part by part:

| Part | What it should be |
|---|---|
| Table top | A low wooden play table seen from above. A raised, rounded wooden rim. One full-screen picture. The play area is evenly lit so a grid of any size can sit on it. |
| Ground | A green wool-felt meadow mat inside the rim, with faint quilted stitch lines (Cloud Meadow's cushions are quilted the same way, `walk/01-meadow.jpg`). The stitch lines are drawn by code so they match whichever grid is in use. |
| River | A blue felt ribbon sewn onto the mat, with a stitched edge. Drawn by code from a small painted water texture, so it can run through any cells. |
| Hill | A stuffed green felt mound, stitched round the bottom. One painted sprite. |
| Track | Pale beech wood planks with two routed grooves, rounded edges, and real thickness (you see the near edge). Each piece is its own plank, so the grain changes at every joint. Joints are shown, not hidden: a round peg in a round hole, like the real toy (the peg and hole joint has been in mass production since about 1957, see Sources). An open end shows its bare peg. |
| Bridge | A wooden arch bridge with low side rails. The rails run over it. Two paintings: one for track running left to right, one for track running up and down. |
| Tunnel | The felt hill with two round wooden portals and a dark inside. Two paintings, as for the bridge. |
| Crossing (the "chime" piece) | A short wooden post with a brass bell beside the track, and two small striped gate arms. Post, bell and arm are three small sprites so code can swing them. |
| Switch | Two code-drawn rails that share one end, plus one painted lever with a round red knob that tips to the side the train will take. |
| Stations | Bakery: a little shop with a striped awning and a loaf on its picture sign. Reading Cabin: a small log cabin with a book on its sign (match `places/reading-cabin.jpg`). Shell Shore: a beach hut with a shell on its sign (match `places/tide-pools-hut.jpg`). Each stands on a short wooden platform. Picture signs only, no words. |
| Buffer | A wooden bumper with a red cross beam. |
| Cottages | Two small cottages with warm windows, so a table of cottages is not all the same. |
| Trees | A round felt tree, an apple tree and a fir, without snow (the fir already in the game, `village/tree-fir.webp`, is snowy). Trees are not a piece today; the only scenery piece is the cottage (`src/core/lantern/train.ts:12`). They can be a new piece or stand round the rim. |
| Engine | The sticker's wooden engine. Red boiler, blue cab, wooden wheels, a round chimney. No face and no number. Five painted views (see 2.4). |
| Wagons | An open wooden wagon with a low wall, so a seated friend shows above it. Five views. Natural wood with one colour band. |
| Passengers | The plush cast, sitting. Already painted: `public/assets/lantern/plush/<name>-seat.webp`, 256 x 320, for twelve characters. Today the riders are four emoji (`src/ui/train.ts:13`). |
| Buttons | Painted picture buttons in place of the emoji (`src/ui/train.ts:143-149`). Which buttons exist is for the design work; six are counted below. |

## 2. Track pieces: the technical choice

### 2.1 Why today's table shows seams

- Every cell is its own `<canvas>` inside its own button (`src/ui/train.ts:171-178`).
- The grid has a 2 px gap, each cell has 10 px round corners, and the table's sand colour shows between them (`src/ui/train.css:52-53`, `:59`).
- So every rail is cut at every cell edge. See `walk/20-free-cover.jpg`.
- The engine is an emoji in a `<span>` that only slides. It never turns to face the way it goes (`src/ui/train.ts:213`, `:263`).

### 2.2 Three ways, judged

Counts used: 25 pictures are needed if each piece and turn is painted (straight 2, curve 4, bridge 2, tunnel 2, crossing 2, switch 4 turns x 2 lever sides = 8, four lesson stops, one cottage).

| | A. Rails by code over painted ground | B. One painted sprite per piece and turn | C. Painted sheet, turned by code, joins drawn by code |
|---|---|---|---|
| Seams | None possible. One function draws every rail end, so both sides of a join are the same pixels. | The hard case. 25 paintings must each end in the same rail shape, to the pixel, at the middle of a side. An image model does not hold that. A tool would have to redraw every end. | A drawn peg joint covers each cell edge. A step still shows if a painted end is a pixel off, so the ends need the same tool pass as B. |
| Turning | Free. Any turn, and any new shape later, is geometry. The light stays upper left whatever the turn, because code adds the light after turning. | Best in theory: each turn is painted with the right light. Costs a painting per turn. A new piece costs 2 to 4 more. | The painted light turns with the piece. A piece turned twice is lit from the lower right. Only fixed by painting the pieces flat and adding light by code, which is most of A. |
| Memory while open | Two canvases the size of the table box (about 10 MB each at 2x). No piece textures. | About 6.5 MB for the 25 sprites, plus the same canvases. | About 2 MB for 7 to 9 sprites, plus the same canvases. |
| Download | 0 bytes for rails. 8 KB if a painted grain is used. | About 325 KB for the pieces (25 x about 13 KB). | About 100 KB. |
| Risk | Rails may still read as drawn, not painted. | Seams, cost, and every change needs new paintings. | Light and ends, as above. |

### 2.3 Recommendation

**A for the rails, with a painted skin. Painted sprites for everything that stands up.**

Reasons:

1. A wooden track piece is the simplest thing on the table: a plank with two grooves. Code can draw that well. A bridge, a cottage or an engine it cannot. So paint goes where paint matters.
2. Seams are the founder-visible fault of the current table and A is the only choice where they cannot happen.
3. Bridge, tunnel, crossing and switch are all "rails plus a thing". If rails are code, each special piece is one painted thing laid over rails that already join. They inherit the seamless joins.
4. It costs nothing in the first download, which has no room.
5. It lets the rails have thickness and a fixed light, which a turned sprite cannot.

How the rails are drawn (one canvas for the whole table, redrawn only when a piece is laid, turned or lifted):

1. Ground: the table picture, then the river ribbon, then faint stitch lines on the cell edges.
2. Shadow: every rail path stroked once in soft dark, moved a little down and right, blurred.
3. Thickness: the same paths stroked in dark wood, 5 design px lower. This is the near edge of the plank.
4. Top: each piece stroked with the painted wood grain as a pattern. The pattern is turned with the piece, so each plank has its own grain direction. A real curved piece is cut from a flat board, so straight grain across a curve is correct.
5. Grooves: two thin darker lines along the path, each with a light inner edge.
6. Bevel: a light line on edges that face up and left, a dark line on edges that face down and right.
7. Joints: at a joined edge, a hairline and the round peg. At an open end, a rounded end with the bare peg.
8. Painted things on top, back rows first, so a tree in front covers the train behind it. The train sits in the same order on its own layer.

Notes for the build:

- A curve should be a quarter circle about the cell's corner. Today it is a quadratic curve (`src/ui/train.ts:27`). With a circle, the grooves and the wagon path are simple offsets.
- Keep one button per cell, transparent, over the canvas. The buttons carry the names a screen reader and the browser test use (`src/ui/train.ts:210`).
- The 2D canvas accepts a pattern as a stroke style, and a pattern can be given its own transform (see Sources). This was read, not tried in a browser here.

The gate before any piece is painted: render one still of code rails with a painted grain next to the engine, and look at it beside `props/home-props.webp`. If the rails read as drawn, fall back to C with only two painted rail sprites (one straight, one curve, painted flat, lit by code). Every other piece is unchanged by that fallback, so the choice is cheap to reverse.

### 2.4 The view, and the engine's views

Use a flat square grid for the ground, and draw every thing as seen from the front and a little above, standing up towards the top of the screen. This is how `props/home-props.webp` is already painted.

- Cells stay square, so tap targets and the rules do not change.
- Tall things overlap the cell behind. Keep the overlap to a quarter of a cell and let taps fall through it to the cell under the finger.
- A thing that depends on the track's direction needs two paintings (left-right, up-down): bridge, tunnel. A thing that stands beside the track needs one (bell post, lever, buffer with a turned copy).

The engine and wagon need a view for each way they travel:

- Paint five: going right, down-right, down (towards you), up-right, up (away).
- Mirror three for the left side. The light flips on those. At engine size this is hard to see. If it bothers, paint the left view too.
- On a curve the engine steps through three views. Its position follows the path smoothly.
- Wagons follow at a fixed distance behind along the same path, so they swing through curves.
- A seated friend is drawn in the wagon, then the wagon's near wall is drawn again over the friend's legs. The sled already works this way (`tools/lantern/sled/README.md`, the `rail` line).

If five views drift apart when generated, the fallback is three (right, down, up) with a quick hop at each quarter turn.

### 2.5 Download: what must load after install

What the limit is:

- The first download is every file in the service worker's install list, at most 55 MiB (`scripts/budget.mjs:19-22`). It is at 54.70 MB, with 0.30 MB left (`docs/dev.md:392`).
- That list takes every `js, css, png, jpg, webp, json, ogg...` file under the build (`vite.config.ts:119`) except what `globIgnores` names (`vite.config.ts:125`).
- Code is in it too (3.47 MB). So is each new recorded line (about 10 KB a clip). The 0.30 MB is shared by all the train work, not just pictures.

A correction to the brief. It says new pictures can be "fetched after install the way the painted places are". Painted places are in the first download: 11.06 MB of it (`scripts/budget.mjs:38`, `docs/dev.md:392`). `src/core/lantern/assets.ts:183` says a place's picture is loaded when the place opens, but that is loading from the saved copy, not from the network. The rule in `docs/lantern/README.md:57` is "Everything is cached at install."

What does come after install today:

| Thing | How | Where |
|---|---|---|
| The default voice's later clips (8.3 MB) | Left out of the install list. At each launch the page asks the service worker, which fetches the packs into their own cache. Until a pack arrives, the clip is asked from the server for 1.5 s, then the device speaks the line. | `vite.config.ts:125`, `src/main.ts:600`, `src/core/voiceDownload.ts:101-111`, `public/sw-update.js:232-260`, `:206-216` |
| World tiles outside the launch block | Left out of the install list. Only loaded from the server with `?world=all`. Never saved. | `vite.config.ts:35-42` |
| A second voice | Same worker code, behind a switch that is off. | `src/core/voiceDownload.ts:17` |

So the after-install loading that exists is for voice only. It is voice-only in three places: the folder it reads (`audio/voice/<name>.packs/`, `sw-update.js:233`), the name check (`:230`), and the fetch handler, which answers only voice clips and the arrival clip (`:178-199`). A picture asked from a folder outside the install list goes straight to the network and is not saved.

How it could carry the train pictures (about 60 lines, plus tests):

1. Put the train pictures in their own folder, for example `public/assets/lantern/later/train/`, with an `index.json` that lists the files. Give each file a name that changes when its content changes, as voice packs do (`sw-update.js:253`). Use the same `packs` key so the worker's loop is shared.
2. Add `assets/lantern/later/**` to `globIgnores` (`vite.config.ts:125`). The files still ship with the site; they leave the install list.
3. In `public/sw-update.js`, give `saveVoice` its folder and cache name as arguments, and add a message for a picture set. Add one branch to the fetch handler: a request under `assets/lantern/later/` is answered from the saved copy (the `saved()` helper at `:95` already looks in every cache), else from the network with a short wait, else it fails.
4. In `src/main.ts`, ask for the train set right after the later voice clips (`:600`).
5. In the train screen, load each picture with an `Image`. Draw the code version until it has loaded. This is the story props' pattern: "draws a frame when it is loaded, and the old drawing in code when it is not" (`tools/lantern/story/README.md`, `src/scenes/lantern/storyPictures.ts:61-67`).
6. Tests and rules to change on purpose: add the new list to `tests/unit/lantern.test.ts:356` (it fails on any painted file the app does not list), add a record for every file to `manifest.json`, and reword rule 3 in `docs/lantern/README.md:57`.

What a child sees:

- A new web install that has been open for about a minute has the pictures. The later voice download finished about 63 s after first paint at 10 Mbit/s (`docs/dev.md:388`). 0.66 MB more adds about half a second.
- A tablet that went offline in its first minute sees the drawn table: code rails (the same as the final rails, minus the painted grain), simple drawn buildings and engine. So the drawn version must be good enough to play, and must not use emoji.
- The store apps are not affected. They carry the whole build inside the app and run no service worker (`src/main.ts:595-596`, `capacitor.config.ts`, `docs/dev.md:372`). The pictures are just there. The Android app grows from 98.1 MB by about 0.66 MB.

What stays in the first download: the code, the drawn fallback, and at most the painted sign on Cloud Meadow (about 8 KB), because the sign is seen before the table is opened.

A lead that would remove the need for all of this. The 26 place pictures are JPG. Two were re-saved as WebP at quality 80, the setting the world tiles already use (`docs/lantern/README.md:40`):

| Picture | JPG now | WebP q80 |
|---|---|---|
| `places/sprout-patch-shed.jpg` | 453,370 bytes | 169,370 bytes |
| `places/cloud-meadow-sky.jpg` | 337,224 bytes | 116,096 bytes |

If the rest shrink alike, place pictures go from 11.06 MB to about 4 MB and the first download gains about 6 to 7 MB of room. Then the train pictures could simply be in the first download. Not done here: nobody looked at the WebP copies for quality, and they were made from JPGs, not from the originals. This is for the planners to weigh.

### 2.6 Memory while the table is open

My arithmetic from the sizes below, at 4 bytes a pixel:

- Table picture 2360 x 1640: 15.5 MB.
- Three sprite sheets: 2.6 + 5.2 + 1.3 = 9.1 MB.
- Two canvases the size of the table box at 2x (about 2000 x 1250): 20 MB.
- About 45 MB in all, freed when the table closes.
- Cloud Meadow stays loaded behind it (the scene is paused, `WorldScene.ts:296`). Its sky and layers come to about 50 MB by the same sum.
- The art pipeline's starting cap for one area is 256 MB (`docs/lantern/art-pipeline.md:108`).
- On the Lite quality tier (`src/core/lantern/quality.ts`), use the table picture at half size and canvases at 1x. That is about 18 MB.
- Cap the canvas at 2 picture pixels per design pixel, even on a 3x phone.

## 3. Pictures to make

### How the byte figures were reached

From files already in the game (WebP at quality 80 with alpha unless said):

| File | Size in px | Bytes | Per cell |
|---|---|---|---|
| `props/home-props.webp` | 1152 x 576, 18 cells of 192 | 131,138 | 7.3 KB |
| `story/props.webp` | 1792 x 672, 24 cells of 224 | 200,870 | 8.4 KB |
| `plush/pip.webp` | 1024 x 640, 8 cells of 256 x 320 | 124,552 | 15.6 KB |
| `plush/ember-seat.webp` | 256 x 320 | 21,776 | |
| `places/cloud-meadow/rainbow-kite.webp` | 256 x 256 | 7,900 | |
| `sticker-play/pages/meadow.webp` (a felt backdrop) | 1518 x 675 | 29,324 | |
| A place as WebP q80 (measured above) | 2360 x 1640 | 116 to 169 KB | |

So: about 16 KB for a 256 x 320 sheet cell, about 13 KB for 256 x 256, about 4 KB for 128 x 128. These are estimates. The build's own print-out gives the real figure.

### The list, in the order to make them

| # | Picture | Size in px | Est. bytes | Ships | Why in this order |
|---|---|---|---|---|---|
| 0 | Look key: the whole table as it should look, with track, train and a few buildings | 2K, 3:2 | 0 (not shipped) | no | The reference for every later picture, as the cabin is for places. The founder's look gate. |
| 1 | The engine alone, going right | 1K, then cut to 256 x 256 | 0 (becomes part of 4) | no | The anchor for "the toy". References: the train sticker and the shed's train. |
| 2 | Wood grain strip, tiles in both directions | 512 x 128 | 8 KB | later | Needed for the rail proof (the gate in 2.3). |
| 3 | Table top: wooden rim, felt meadow, evenly lit play area | 2360 x 1640 | 150 KB | later | The largest single change to how the screen looks. |
| 4 | Train sheet: engine in 5 views, wagon in 5 views | 1280 x 512 (5 x 2 cells of 256 x 256) | 130 KB | later | Paint all ten on one picture so they stay the same toy. |
| 5 | Big things sheet, first half: bridge left-right, bridge up-down, tunnel left-right, tunnel up-down, hill, engine shed (where the train starts), buffer left-right, buffer up-down | half of 2048 x 640 (cells of 256 x 320) | 128 KB | later | The lesson pieces. |
| 6 | Big things sheet, second half: bakery, reading cabin, shell shore hut, cottage A, cottage B, round tree, apple tree, fir | other half of 2048 x 640 | 128 KB | later | Stations and scenery. |
| 7 | Small things sheet: bell post, bell, gate arm, lever, turn handle, bush, flowers, duck, toy boat, fish, bird, loaf, book, shell, steam puff x 2, and four spare | 640 x 512 (5 x 4 cells of 128 x 128) | 75 KB | later | Things code swings, drops or carries. |
| 8 | Water texture, tiles in both directions | 256 x 256 | 6 KB | later | The river ribbon. |
| 9 | Button pictures, six | 528 x 352 (3 x 2 cells of 176 x 176) | 30 KB | later | After the design work says which buttons exist. |
| 10 | The sign on Cloud Meadow: the engine on a ring of track | 256 x 256 | 8 KB | first download or later | Replaces the emoji sign (`WorldScene.ts:285`). |
| | **Total shipped** | | **about 0.66 MB** | | |

A first slice that is enough for the five first neat things: rows 2, 3, 4, 5 and the lever and turn handle from row 7. About 0.42 MB.

### What needs no new picture

- Passengers: `plush/<name>-seat.webp` (seated), and each character's 8-frame sheet for standing, waving and cheering (`plush/<name>.webp`; in `plush/pip.webp` these look like frames 0, 6 and 3). Studios already show these in a DOM dialog (`src/ui/bandJam.ts:74`).
- Sun and moon medallions for a day and dusk switch: `props/home-props.webp` frames 6 and 7 (`src/core/lantern/assets.ts:62-81`).
- Stitch lines, grooves, shadows, glows, steam and sparkles: code.

### How to make them

Follow the story props' tool, which already does this job (`tools/lantern/story/README.md`):

- Paint 3 x 3 sheets of separate things on a flat navy backdrop, with `props/home-props.webp` and a kept sheet as references. Navy, because on a pale backdrop the model drew flat illustrations. A thing that is itself navy or dark blue goes on a second sheet with another backdrop colour.
- Keys come from Portunus at run time through `dostal-tools-internal with-keys gemini` (`docs/lantern/README.md:64-69`).
- Full pictures (the look key, the table top) follow the place steps: two 1K takes, pick by eye, redraw at 2K (`docs/lantern/places-plan.md:111-117`).
- Run the originality check on every kept picture (`tools/lantern/places/check.py`).
- Put the scripts in `tools/lantern/train/` with a README: `gen.sh`, `build.py` (cut, fit to cells, pack, write a review sheet on meadow green and on navy), and `picks.json`. `build.py` should also write `src/core/lantern/trainArt.json`: each frame's index, where its foot stands, each tunnel's portal lines, the wagon's near-wall line. The sled's tool does the same (`tools/lantern/sled/README.md`).
- Every shipped file gets a record in `public/assets/lantern/manifest.json` with model, prompt and `approved_by: null` until a person approves (`tests/unit/lantern.test.ts:369-376`).

## 4. Neat things the train and the table could do

Sizes: **small** is under a day of code and no new picture. **Medium** is one to three days, or needs a painted picture. **Large** is more than three days, or new rules.

In Calm Mode or with reduced motion (`src/ui/train.ts:114`), each one shows its end state without the movement and plays its sound at 0.6 volume, as the map toys do (`src/core/lantern/foleyToys.ts:42`). Each trigger is a press that may be held, and none needs reading.

| # | Neat thing | What triggers it | What the child sees | What the child hears | Size | First |
|---|---|---|---|---|---|---|
| 1 | Pieces click together | A piece is laid next to another | The piece drops a little and settles. The peg slides into the hole. A small sparkle at each new joint. An open end keeps its bare peg, with a soft glow, so she can see where track is missing. | A wooden clack. Each joint in a row plays the next note up, so a long line plays a rising tune. | small | **1** |
| 2 | The engine lives on the table | Press the engine where it stands, or drag it onto any track | The engine waits by its shed, on the table, not in the button bar. Pressed, it rocks back, puffs and pulls away, slow then faster. It turns to face the way it goes. | A toot, then chuffs that speed up. A click-clack at each joint. | medium | **2** |
| 3 | The train always comes back | The train reaches an open end or a buffer | It slows, bumps softly, squashes a little, and rolls back the way it came. On a line it shuttles. On a loop it laps. Nothing she builds is "wrong". The open end glows with a see-through piece: "one more goes here". | A soft thud, then the chuffs again. No spoken line after the first time. | medium | **2** |
| 4 | A turn handle | A piece on the table is pressed once | A round wooden knob with a curled arrow appears on that piece. Press the knob (or the piece again): the piece spins a quarter turn and settles. Fixes confirmed fault 2. | Two quick wooden ticks. | small | **3** |
| 5 | Ghost preview | A chosen piece is held or dragged over a cell | A see-through copy shows how the piece will sit, already turned to join its neighbours (the game already works this out, `src/core/lantern/train.ts:89-110`). | Nothing. | small | **3** |
| 6 | Tunnel peek-a-boo | The train enters a tunnel | The engine goes into the dark. The hill wobbles. A puff of steam pops out of the top. A lamp glow shows in the far portal a moment before the engine does. | The chuffs go quiet and low. A soft echo of the toot. | small | **4** |
| 7 | Bridge that plays | The train crosses a bridge | Each plank dips as the wheels cross. Rings spread on the water. A duck bobs. | One wooden note a plank, going down the scale, as the footbridge on the map does. | small | **4** |
| 8 | Friends ride | Press the friend button, or press a friend on a platform | A wagon is added behind the engine with a plush friend sitting in it, up to three. Wagons swing through curves. Press a riding friend: it waves. | A hop sound and a giggle. | medium | **5** |
| 9 | Stations | The train reaches a station | It stops for a moment. The station lamp lights. A friend hops off and waves, another hops on. | Three rising notes, a small bell. | medium | |
| 10 | Crossing gates | The train is two cells from a crossing | The gate arms swing down. The bell swings. A friend waiting at the gate waves. The arms lift after the last wagon. | Ding, ding, in time with the bell. | medium | |
| 11 | A lever she can throw | Press the lever, even while the train runs | The lever tips. The point blades slide. A line of light runs down the branch the train will take. | A clunk. | small | |
| 12 | The loop lights up | The last piece closes a loop | A ripple of light runs once round the ring. The pieces do a small wave. The train laps until the engine is pressed again. | A run of rising wooden notes. | small | |
| 13 | Cottages wake up | The train passes, or a cottage is pressed | The windows glow. The chimney puffs. The door opens and a friend peeks out. | A door creak and a bright "hi" note, then soft puffs. | small | |
| 14 | Trees and birds | A tree is pressed, or the train passes | The tree sways. A few leaves fall. A bird flies to another tree. | A soft rustle, a tweet. | small | |
| 15 | River life | The river is pressed | A fish jumps, or a toy boat drifts down and under the bridge. | A small splash. | small | |
| 16 | The whistle is its own thing | Press and hold the whistle | A jet of steam for as long as the finger is down. The train does not start. Fixes confirmed fault 4, where one button both toots and sends the train. | A toot as long as the hold, up to a limit. | small | |
| 17 | Lifting without words | Drag a piece off the table, or press it with the lift tool | The piece hops up, shrinks and flies to the toy box. Fixes confirmed fault 1. | A soft plop. No spoken line. | small | |
| 18 | Tidy up | Press the toy box | The pieces lift row by row and fly into the box. | A soft run of notes going down, with clacks. | small | |
| 19 | Dusk | Press the sun medallion on the rim | The table turns to dusk. Windows and station lamps glow. The engine's lamp throws a cone of light along the track. Fireflies drift. Press the moon to go back. | Two soft bell notes. | medium | |
| 20 | Wind-up key | Press and hold the engine | A key on the engine turns while held. On release the train runs further the longer it was wound. | Clicks that rise while winding. | medium | |
| 21 | Cargo | The train stops at the bakery, then the cabin | A loaf hops into a wagon at the bakery and hops out at the next stop. Shells at the shore. | A pop in, a pop out. | large | |
| 22 | Her railway on the sign | The table is closed | The sign on Cloud Meadow shows a small picture of the railway she built, drawn from her saved table. | Nothing. | medium | |
| 23 | Ride along | Press and hold a riding friend | The view moves in and follows the engine for one lap. Off in Calm Mode. | The chuffs, a little louder. | large | |
| 24 | Seasons on the table | Later, with the game's seasons | The felt mat changes: snow, blossom, leaves. | Nothing new. | large | |

### The five to build first, and why

1. **Pieces click together (1).** She covers the table in track. This rewards exactly that, and the open pegs show where a line is not joined.
2. **The engine lives on the table and always comes back (2 and 3).** This answers "firing the train off" and "nothing says where the train starts or why it stops". A three-year-old's railway always does something.
3. **Turn handle and ghost (4 and 5).** The founder could not find turning. A handle on the piece shows it without words.
4. **Tunnel and bridge do something (6 and 7).** Cheap, and peek-a-boo is the right game for three.
5. **Friends ride (8).** No new pictures. It puts the game's own characters on her train.

## 5. Sounds needed (not speech)

How sound works here: every effect is a short list of notes played by oscillators (`src/core/sound.ts:218-244`). There are no effect files; the only audio files are three music tracks and the voice. There is no noise source: the sound context offers oscillators and gain only (`src/core/sound.ts:12-19`). So a real steam hiss is not possible without adding one. A chuff built from low notes fits the game's rule of original sounds made in code (`src/core/sound.ts:45`).

The train uses three sounds today: `Tones.tap` for every lay and switch (`src/ui/train.ts:228`, `:242`), `Tones.toot` (`:253`) and `Tones.chime` (`:265`).

| Sound | Used for | Already in the game? |
|---|---|---|
| Whistle | The whistle, the start | Yes: `Tones.toot` (`sound.ts:161-165`). A held toot needs a longer copy. |
| Crossing bell | Crossing | Yes: `Tones.chime` (`sound.ts:167-170`). |
| Wooden clack | A piece lands | Close: `Tones.bead`, a hollow click (`sound.ts:123-126`), and the `wood` foley tone (`foleyToys.ts:57`). Today it is a 660 Hz beep. |
| Rising notes per joint, bridge planks, loop run | Things 1, 7, 12 | Yes: `toyNote('marimba', ...)` and `toyRun` (`foleyToys.ts:80-101`). |
| Two ticks | Turning a piece | Close: `Tones.crabClick` (`sound.ts:47`). |
| Plop | Lifting a piece | Yes: `Tones.pick` (`sound.ts:77-80`) or `Tones.pop` (`:142-145`). |
| Chuff | The train moving | **New.** `Tones.puff` is two low breaths for a chimney (`sound.ts:93-97`). The train needs one short breath that can repeat faster and slower. |
| Click-clack | Wheels over a joint | **New.** Two low wooden knocks. Small. |
| Soft thud | Buffer, bump at an open end | Yes: `Tones.stomp` (`sound.ts:75`), played softly. Not `oops`. |
| Clunk | Lever | Yes: `Tones.stomp` with `crabClick`. |
| Quiet chuff and echo toot | Tunnel | Made from the two above at lower volume. No new notes. |
| Station arrival | Station | Yes: `Tones.door` (`sound.ts:49-53`), `Tones.swing` (`:88-91`). |
| Giggle, hop | A friend gets on | Yes: `Tones.giggle` (`sound.ts:147-153`), `Tones.pop`. |
| Door and peek | Cottage | Yes: `Tones.peek` (`sound.ts:99-103`), `Tones.puff`. |
| Rustle, tweet | Tree and bird | Yes: `Tones.shake` (`sound.ts:82-86`), `Tones.rustle` (`:138-140`), the bird in `src/core/tune.ts`. |
| Splash | River | **New.** A short glide down with a high tick. Small. |
| Tidy up | Clear | Yes: `Tones.shake`. |
| Wind-up clicks | Wind-up key | Made from `crabClick`, rising. |
| Sparkle | Loop closed | Yes: `Tones.sparkle` (`sound.ts:54-57`). Do not use `allDone`; it is kept for the end of a game (`sound.ts:58`). |

So three new sounds (chuff, click-clack, splash), each a few lines in `Tones`. A few bytes of code.

One thing to reuse: `VoiceBudget` (`foleyToys.ts:113-165`). A small child taps fast with several fingers. It stops notes stacking up and clipping, and drops a note over the limit instead of playing it late. The train table does not use it today.

## 6. Risks

1. **Code rails may still look drawn.** Hold the gate in 2.3 before painting anything else. The fallback (two painted rail sprites) leaves every other picture as planned.
2. **Five views of one engine may not match.** Image models drift between takes. Paint all views on one sheet with the approved engine as the reference. Fallback: three views.
3. **The engine may look like a known one.** No face, no number, not a blue tank engine. Run `check.py` on it. The sticker's red and blue wooden engine is already the game's own.
4. **There is no after-install path for pictures today.** It has to be built in the service worker, which also runs updates. A fault there reaches every device. Copy the voice code's shape and its tests (`tests/unit/voicePacks.test.ts`, the offline test at `tests/e2e/smoke.spec.ts:184`).
5. **The 0.30 MB is shared.** New code and new recorded lines land in the first download. The drawing code is my guess at 15 to 25 KB, not measured. Three new clips cost about 42 KB on 2026-12-26 (`docs/dev.md:392`). Watch the build's print-out on every change.
6. **Offline in the first minute.** That tablet sees the drawn table. It must be playable and must not be emoji.
7. **Tall things hide and steal taps.** A roof that overlaps the cell behind can cover track and take a tap meant for that cell. Keep the overlap to a quarter cell, let taps pass through it, and fade a tall thing while a piece is dragged behind it.
8. **Mirrored views flip the light.** Hard to see at engine size. Paint the left view if it shows.
9. **Phone in landscape.** With a bar above and a rack below, five rows get very little height on a phone. Sprites must read at about 50 design px, so keep shapes chunky. The layout itself is for the design work.
10. **Lessons and free play use different grids** (6 by 4 and 8 by 5, `src/core/lantern/train.ts:179-240`, `:254-255`). One painted table top works for both only because the play area is plain and the river, hill and stitch lines are drawn over it. Do not paint a river into the table top.
11. **Rules and tests that will object.** `tests/unit/lantern.test.ts:354-376` fails on any painted file the app does not list or that has no manifest record. `docs/lantern/README.md:57` says everything is cached at install. Both need a deliberate change.
12. **Approval.** Every picture ships with `approved_by: null` until a person approves it. The look key is the founder's gate. Under the play-test bar he should see it on the deployed site, not as loose files.
13. **Too many neat things at once.** Each one adds motion and sound. Build the five, watch a child use them, then choose the next.

## 7. Not checked

- No picture was generated, so the look of code rails beside painted props is a judgement, not a result.
- A pattern as a canvas stroke was read in the spec and MDN, not run in a browser.
- All byte figures for new pictures are estimates from files of the same kind.
- The WebP figures are from two place pictures, re-saved from JPG, not looked at.
- The task named `docs/art-pipeline.md`. In this checkout the file is `docs/lantern/art-pipeline.md`.

## 8. Sources

In the checkout `/pantheon/code/worktrees/kids-learning-app/train-dive`:

- `.pHive/epics/train-table/docs/brief.md`
- `docs/lantern/README.md`, `docs/lantern/style-bible.md`, `docs/lantern/art-pipeline.md`, `docs/lantern/places-plan.md`
- `docs/plan/train-table.md`, `docs/dev.md:310`, `:372-392`, `docs/android.md:16`, `:112`
- `tools/lantern/story/README.md`, `tools/lantern/sled/README.md`, `tools/lantern/footbridge/README.md`, `tools/lantern/toyland/README.md`, `art/stickers/README.md`
- `src/ui/train.ts`, `src/ui/train.css`, `src/core/lantern/train.ts`, `src/ui/bandJam.ts:74`
- `src/core/lantern/assets.ts`, `src/core/lantern/plushSprites.ts:46-50`, `:313`
- `src/core/sound.ts`, `src/core/lantern/foleyToys.ts`, `src/core/tune.ts`
- `vite.config.ts:35-42`, `:119-125`, `scripts/budget.mjs`, `public/sw-update.js:71-279`, `src/core/voiceDownload.ts`, `src/main.ts:595-601`, `capacitor.config.ts`
- `src/scenes/lantern/WorldScene.ts:285-305`, `src/scenes/lantern/storyPictures.ts:61-67`
- `tests/unit/lantern.test.ts:345-378`, `tests/e2e/smoke.spec.ts:164-184`
- Pictures looked at: `public/assets/lantern/places/sprout-patch-shed.jpg`, `props/home-props.webp`, `props/toyland.webp`, `worlds/winter-isometric-map.jpg`, `village/tree-fir.webp`, `plush/ember-seat.webp`, `plush/pip.webp`, `sticker-play/pages/meadow.webp`, `art/stickers/cut/garden-train.webp`
- Walk-through: `/pantheon/scratch/kids-learning-app/train-dive/walk/steps.md` and pictures 01, 08, 15, 20, 26, 29

On the web (generic searches only):

- [Wooden toy train, Wikipedia](https://en.wikipedia.org/wiki/Wooden_toy_train): the peg and hole joint in mass production from 1957; grooved wooden track.
- [woodenrailway.info](https://woodenrailway.info/?p=16): connector sizes (a peg of about 11.5 mm on a 7 mm neck; a socket of 15 to 17 mm). One fan site; used only for proportion.
- [MDN: CanvasRenderingContext2D.createPattern()](https://developer.mozilla.org/en/docs/Web/API/CanvasRenderingContext2D/createPattern): a pattern is used by setting it as `fillStyle` or `strokeStyle`.
- [MDN: CanvasPattern](https://developer.mozilla.org/docs/Web/API/CanvasPattern): `setTransform()` turns a pattern.
- [W3C HTML Canvas 2D Context](https://www.w3.org/TR/2015/REC-2dcontext-20151119/): `strokeStyle` accepts a string, a gradient or a pattern.
