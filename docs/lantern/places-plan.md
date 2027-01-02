## Painted places: the plan for the other 22 screens (PANT-1834)

Big Letters is the sample: a writing cabin, one painting, one entry in `src/core/lantern/places.ts` (see "Adding a painted place" in `README.md`). This page lists every screen still to be painted: what place it becomes and which thing in the room stands for each game. With this list, painting a place means copying its layout into the cabin prompt below and placing the hotspots.

**Status:** the founder approved the cabin look and this order (2026-12-07). Doodle Path is painted (4 of 4 places). Next is Letter Garden. 19 places are still to paint.

### The rules every place follows

- **The thing is the sticker.** Each game is the same thing as the sticker it gives (`sticker` in `src/core/worlds.ts`), so the room, the name plate and the sticker book all show one picture.
  - *Since PANT-2044 (founder playtest, 2026-12-05):* a game's sign must show the task (a tracing game shows the letter to trace), and the Doodle Path rooms were painted before that, with a kite or a snail on a tracing game. Until those rooms are repainted, the painted thing is decor and a small plaque with the game's own sign sits on it (`PLAQUE` and `plaqueAt` in `src/core/lantern/places.ts`). A repaint should make the thing match the sign (a slate with an E on it, an alphabet block), and then the plaque can go.
- **No letters or numbers in a painting** (style bible, art pipeline). Things whose sticker carries a letter or number (the letter block, the letter wheel, the name sign, the pier) are painted blank. The game's sign and name card give the letter.
- **Holidays:** things are drawn accurately from `docs/sources.md` and the style bible's holiday accents. No people in any painting, no faces on holiday objects.
- **Layout:** 3:2. The way back is on the left, the way on is on the right when there is a next zone, and the bottom third is empty floor or ground. 3 to 6 things spread at about the same height, with clear space between them.
- **Where it plays:** only places that stay screens are listed. Maker Barn and Shell Shore are already played on the home map (PANT-1835). If the founder moves more places onto the map (W21f), they come off this list.

### Order

One world at a time, inside the launch block first (founder, 2026-12-05: "the games, the fun, the insides"). Every place on this list is inside the launch block.

1. **Doodle Path**, the rest of it (3 places). It is the sample's own world, so a child walks cabin, porch, attic, porch without the look changing.
2. **Letter Garden** (4)
3. **Counting Cove** (4)
4. **Cloud Meadow** (2)
5. **Whisper Woods** (2)
6. **The holiday houses** (7): Christmas, Hanukkah and Kwanzaa. Seasonal, so they open in winter and can follow the learning places.

### The places

The things are listed left to right in the order the prompt places them. The game id is in brackets.

#### Doodle Path (writing)

| Zone | Place | Things (game) |
|---|---|---|
| main | Writing cabin (**done**) | ladybug, felt sun, bunting, kite, felt rainbow, goldfish bowl |
| little-letters | A glass garden room behind the cabin (**done**) | snail on a flowerpot (print-lower-c), wooden ladder against a shelf (print-lower-down), a framed picture of three humped hills (print-lower-humps), zigzag ribbon on a gift box (print-lower-rest), two felt hearts hanging, one big and one small (letter-partners) |
| loop-lane | A quiet attic study under the roof (**done**) | ribbon in three loops on a hook (cursive-warm-up), quill in a stand (cursive-lower-1), ink pot on the desk (cursive-lower-2), golden crown on a cushion (cursive-upper), toy caterpillar of round segments (cursive-joins) |
| paper-porch | A covered front porch with a writing desk (**done**) | pencil in a cup (free-letters), open notebook on the desk (write-words), a blank wooden name sign by the door (my-name), card in an envelope in a little mailbox (greeting-card) |

#### Letter Garden (letters)

| Zone | Place | Things (game) |
|---|---|---|
| main (Sprout Patch) | A potting shed opening onto the garden (**done**) | a big felt flower (find-letter), seed pot (letter-pairs), toy bee by a hive (letter-sounds), little wooden toy train on a track (abc-train), a magnifying glass on a flower pot (look-find) |
| block-bridge | A playroom with a toy-block bridge across it (**done**) | a blank letter block (spin-blocks), a blank wooden wheel (letter-wheel), a block with a holiday ribbon (holiday-words), letter tiles on a tray (letter-tiles), a big toy die on a rug (letter-dice), one big soft block (big-blocks) |
| picture-pond | A garden pond clearing (**done**) | toy frog (picture-word), big bubble (missing-letter), lily pad (first-sound), toy drum (rhyme-time), drum sticks (syllable-clap), toy robot on a stump (blend-it). Since ow-18 only for a child locked in: the six games stand at Word Beach |
| word-tree | A little library inside a hollow tree (**done**) | small tree in a pot (word-family), bubble wand (sight-pop), cards on a table (sight-memory), big puzzle piece (compound-words), blank speech-bubble sign (sentence-builder), bee badge on a cushion (spelling-bee) |

#### Counting Cove (numbers)

| Zone | Place | Things (game) |
|---|---|---|
| main (Tide Pools) | A beach hut by the water (**done**) | toy crab (count-tap), bucket (match-amount), little toy boat (ten-frame), fishing net (more-or-less), toy turtle (quick-look) |
| hop-dock | A wooden dock (**done**) | log with a toy frog (hop-in), bird on a post (fly-away), apple basket (make-ten), balance scale (balance) |
| number-pier | The end of the pier (**done**) | a blank pier post (number-line), buoy (missing-number), toy fish (hungry-fish), toy seal (order-numbers), stepping stones in the water (skip-count). Since ow-22 only for a child locked in: the five games stand at the real Number Pier |
| shape-shop | A little corner shop (**done**) | striped awning (shape-hunt), shape sorter box (shape-sort), string of beads (patterns), coin purse (coins), shop bell on the counter (shop-change), ribbon tape measure (measure) |

#### Cloud Meadow (calm)

| Zone | Place | Things (game) |
|---|---|---|
| main (Puzzle Clouds; was Crayon Hill, and its coloring, free-draw and dot-to-dot moved to the painting orchard with ow-14) | A quiet art room (**done**; later repainted as an open sky) | crayon box (coloring), paintbrush on an easel (free-draw), wooden maze toy (mazes), dot picture on the wall (dot-to-dot), cards on a low table (memory), puzzle on the floor mat (jigsaw) |
| music-pond | A pond clearing at dusk (**done**) | toy xylophone (xylophone), big shell to listen to (sound-match), drum shaped like a frog (rhythm), soft cloud floating low (breathing) |

#### Whisper Woods (woods)

| Zone | Place | Things (game) |
|---|---|---|
| main (Leafy Trail) | A forest clearing (**done**) | basket of leaves (leaf-sort), one big leaf on a branch (letter-leaves), basket by a stump (first-sound-hunt), wooden shape sign (shape-walk), small tree in four seasons (season-sort) |
| firefly-glen | The same woods at night (**done**) | jar with fireflies (firefly-numbers), checklist on a clipboard by a stump (scavenger-list) |

#### Christmas (christmas)

| Zone | Place | Things (game) |
|---|---|---|
| main | A living room with a fir tree (**done**) | fir tree (tree), one ornament (count), present (presents), sled by the door (maze), snowman seen through the window (coloring) |
| gingerbread-lane | A warm kitchen (**done**) | basket of ornaments (ornament-hunt), wreath on the door (wreath-walk), big tree in the corner (trim-the-tree), gingerbread house on the table (gingerbread-house) |
| snow-yard | A snowy back yard (**done**) | snow friend (snow-friend), empty picture frame on an easel (sticker-scene) |

#### Hanukkah (hanukkah)

| Zone | Place | Things (game) |
|---|---|---|
| main | A family dining room at evening (**done**) | menorah on the window sill (menorah), dreidel (dreidel), plate of latkes (latkes), crayons on the table (coloring) |
| window-street | A street of house windows at night (**done**) | gelt pouch (gelt-hunt), dreidel on a step (dreidel-letters), a lit window (window) |

#### Kwanzaa (kwanzaa)

| Zone | Place | Things (game) |
|---|---|---|
| main | A family room | kinara (kinara), harvest basket (harvest), mkeka mat (pattern), unity cup (coloring) |
| harvest-yard | A harvest yard (**done**) | mazao (fruit and vegetables) (harvest-walk), muhindi (ears of corn) (corn-for-each), the Kwanzaa table (table) |

### Prompt template

The cabin's prompt is in `public/assets/lantern/manifest.json` (`places/big-letters-cabin.webp`). Keep everything in it except the room and the numbered list:

> A game background for a young children's learning game: **{place}**, seen straight on like a stage set, slightly from above. Same look as the reference image: soft 3D rendered plush-toy world, rounded chunky shapes, felt and wool textures, warm golden lantern light, gentle shadows{, snowy winter evening seen through the windows}.
>
> Layout, left to right, with clear space between the things so each can be tapped on its own:
> 1. Far left: **{the way back}**.
> 2. to n. **{one thing per game, from the table}**.
> n+1. Far right: **{the way on}** (only when the zone has a next zone).
>
> The bottom third of the picture is empty floor, free of furniture, where a character can walk from left to right. All the things sit above the floor line, at about the same height, evenly spread across the picture.
>
> No characters, no people{, no animals other than ...}. No letters, no numbers, no words, no writing anywhere. No borders or frames. Original design.

Reference: `worlds/winter-isometric-map.jpg`, and the cabin itself so the places match each other. Make two candidates, pick one by eye, then redraw it at 2K with the cabin's `second_prompt`. Each painting is checked for originality and gets its manifest record with `approved_by`.

### Tools

`tools/lantern/places/` holds the three scripts used for the Doodle Path places (Python 3, with Pillow for `fit.py` and `check.py`; the key comes from `GEMINI_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY`):

1. `gen.py <prompt-file> <out.png> 1K|2K <ref>...` makes one picture with `gemini-3-pro-image` at 3:2. Make two 1K candidates with the map and the cabin as references, then redraw the chosen one at 2K with the candidate as the reference.
2. `fit.py <in.png> <out.webp>` fits the 2K picture to 2360x1640, WebP at quality 90 (the ceiling's edge fills the few rows the 3:2 picture is short) and writes a 1180x820 `-design.png` for measuring hotspots in design pixels.
3. `check.py <image>...` is the originality check: a vision model is asked whether the picture resembles a known character, brand or game, and whether it has writing, numbers, people or live animals in it. Anything it flags is fixed (painted out or redrawn) and checked again before the picture goes in.

Then measure each thing's box and where the guide stands, add the entry to `places.ts`, and run `tests/unit/lantern-places.test.ts`: it checks touch size, overlap, that the guide doesn't cover the thing it came for, star pins, the picture plaques (set `plaque` on a thing whose top left corner is crowded), and the critter.

### Questions for the founder

1. Is the cabin the look you want for the insides? Yes means painting the 22 places above in this order.
2. Should Whisper Woods (7 games) also move onto the home map, like Maker Barn and Shell Shore? If so, it comes off this list.
3. Snow Yard and Firefly Glen hold only 2 games each. Should they stay screens, or join the place next to them?
