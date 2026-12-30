# Research brief: the west (t-127, story line ow-08)

Measured 2026-12-30 on `feat/ow-08-the-west` (level with dev, `01484695`). Facts first; the plan is in `west-design.md`.
Points are painting pixels (px) of the whole map, as in `homeMap.ts`. A **tile** is one painted picture, 1376 x 768 px. "-2,1" is column -2, row 1. The **open block** is the rectangle of tiles a child can walk. A **join** is the line where two tiles meet.

The proposal tested: `OPEN_BLOCK` (`src/core/lantern/tileBlocks.ts:20`) grows from columns -1..1 to columns -2..1, rows -1..2: 12 tiles to 16. **It holds, with conditions (section 8).** The block must be a rectangle, so the four tiles open together or not at all.

## 1. Sizes

| | Now | With the west |
|---|---|---|
| Normal tiles added | | 201,434 + 200,086 + 212,316 + 257,978 bytes = **0.83 MB**, 4 files |
| Install (limits 55 MB, 550 files) | 46.49 MB, 532 files | **47.32 MB, 536 files**, before new signs and voice |
| Sharp tiles (a pack of its own, not in the install) | 8.20 MB, 12 files (0.27 to 0.96 MB each, mean 0.68) | about **10.9 MB, 16 files**; estimate, see below |

- The install figures now are those of `review-ow-07.md`; no build was run here. Repainted tiles will change their size a little.
- **No sharp tile of column -2 exists**, in the repo or in the painters' folder (`/pantheon/scratch/kids-learning-app/paint/restored2x`, `extended2x` hold columns -1..1 only). They have to be painted. The tablet apps carry the normal tiles already and grow by the sharp ones, about 2.7 MB. The normal masters are there (`paint/tiles/-2_*.png`).
- A sharp tile of land that is not open fails the build (`scripts/budget.mjs:111`), so the sharp files can join the repo only with the block.
- `tests/e2e/open-south.spec.ts:79-80` holds the install tighter than the limits: 46.7 MB and 535 files. The west breaks both.

## 2. Painted paths, and where they break

| Path | From, to | State |
|---|---|---|
| **West road** | book house on -1,1 → join at (-1376, 1033) → stones → stone bridge (-1640, 1050 to -2060, 1220) → past the desk → bottom of -2,1 at (-2512, 1536) | Unbroken to the bridge and past it. The trail already ends 16 px before the join: `s9p4` (-1360, 1028), `homeMap.ts:211`, from the founder's stroke of 12-19 |
| Its end | join -2,1 / -2,2 at x -2512 | **Broken**: a grey smear, then an apple tree. The stones go on at (-2762, 1610), on tile -3,2, which stays closed |
| Lake | none | **No painted path.** The founder's stroke of 12-20 comes up the sled track and stops at the edge of the open land: `s36p0` (-1370, -188), `homeMap.ts:236`. The shore is about 390 px further, over open snow |
| School's front path | school door on -1,2 → join at y 2180 → second bridge on -2,2 | Unbroken to the bridge. **The bridge's west foot is about (-1810, 2350), 46 px into row 3**, which stays closed. No trail reaches this path today (`homeMap.ts:386`) |
| Mill; south orchard (-2,2) | none | No path. The mill stands in the river and is seen from the bridge |

Walk from the plaza at 245 px of screen a second (`stride.ts:10`): easel about 19 s, lake shore about 15 s. For comparison, the farm shop is about 16 s.

## 3. Joins

Number: the colour step across the join divided by the ordinary step next to it (1 cannot be seen). The formula is that of `tools/lantern/world/seams.py:138`. That tool measures painted windows only and **no tool in the repo measures the shipped tiles**; these come from a scratch script (`/pantheon/scratch/kids-learning-app/open-world/ow-08/joins.py`). The older brief has 14.4, 5.4 and 3.4 for the first three, from its own script.

| Join | Value | What is seen |
|---|---|---|
| -2,1 / -1,1 (the west road crosses it) | **12.8** | a straight upright line, green on one side and snow on the other |
| -2,0 / -1,0 | **5.2** | mist against clean snow, a faint straight line |
| -2,1 / -2,2 | **3.6** | smears along the whole line; treetops cut flat; a trunk with no tree |
| -2,-1 / -1,-1 (through the lake) | **3.1** | a slight change of blue in the ice; the deck's lamp post crosses it cleanly |
| -2,-1 / -2,0; -2,2 / -1,2; -2,0 / -2,1 (the mill) | 1.8; 1.7; 1.2 | mist; good; good |

- South's limit was 2.5 (story ow-03, AC3): four of the seven fail it. Worst join inside today's block: 2.0 (-1,1 / -1,2).
- `c3.py` passes all of them. It misses the smears at -2,1 / -2,2, as its README warns; looking is the check.
- The top half of -2,0 is fog. The lake's top (about 50 px) is on row -2, which stays closed: the map's edge cuts it.
- Two old faults on open land lie in the same area: two broken benches on -1,0 (about x -425, y 160) and letter-like marks on the red book's spine (about x -1160, y 745).
- Tools: `extend_row.py` opens a row below; `restore_block.py` composes its four fixed windows. **Neither does a column.** `blend_join.py` moves colour only, not enough for the 12.8 join.
- Cost: the south took 15 pictures at 4K for about $4 (`tools/lantern/world/README.md`), so **about $0.27 a picture at 4K**, not $0.04 to $0.13; those are smaller sizes.

## 4. What is painted that a child would tap

| Tile | Things (middle, px) |
|---|---|
| -2,1 | **easel with a blank sheet** (-2552, 1343); **paint table**, bottles and paper (-2307, 1163); **desk** with a book, blank paper and a stool (-2117, 1388); bridge; boulders; apple trees; fallen apples (-2497, 1018) |
| -2,0 and -2,1 | **water mill**, wheel at about (-1717, 790); a ladder and a bench under the trees |
| -2,-1 and -1,-1 | **frozen lake** (x -2102 to -1310, y -820 to -448); snowy firs, too far west to be seen from the shore; on already open land the **deck** with rug, cushions, boxes and a lantern (its second lantern hangs on row -2, closed) (x -1420 to -950, y -690 to -410), silent today |
| -2,2 | about 12 apple and pear trees, a table (-2032, 2186) with baskets and fallen apples beside it, open grass along the river bank, the second bridge |

The easel, paint table and desk stand within 440 px of each other: all three fit one screen (953 x 662 px).

Taps that exist and could be used with data only: `spin` (guide pirouettes on ice), `pick` (a thing pops out and grows back), `shake` (firs), `swing` (lanterns), `src/core/lantern/worldThings.ts:29-33`. A turning wheel does not exist.
- The guide cannot walk above y -599 (`HomeScene.ts:122`), so a spin on the lake must be at about (-1760, -560).
- `spin` looks at the Calm setting only, not at the device's reduced motion (`HomeScene.ts:3587`; `motionStill` at 1329 is the one that knows both).

## 5. Rooms and games for drawing, painting and reading

| Sign (`homeMap.ts`) | Rooms behind it | Games of this kind |
|---|---|---|
| Clouds `calm` :398 | Cloud Meadow, Music Pond | **coloring, free-draw, dot-to-dot**, mazes, beside memory, jigsaw and 3 studios. Its label is "Calm and music": nothing says drawing |
| Writing `writing` :389 | Big Letters, Little Letters | tracing shapes, letters, numbers |
| Mail `mail` :391 | Paper Porch, Loop Lane | free letters, words, my name, greeting card, joined writing |
| Sounds `sounds` :385 | Reading Cabin (one room) | sound bench, bee, sled, read and reveal; puppet theater |
| Words `words` :388 | Word Tree library, Picture Pond | words, sentences, spelling |
| Letters `letters` :383 | Sprout Patch, Block Bridge | letters and their sounds |
| Christmas `christmas` :378 | 3 rooms | coloring (first room); sticker scene on an easel and snow friend (third) |
| Hanukkah, Kwanzaa | 2 each | one coloring page each |

- Every room is its sign's own or one arch away, but Snow Yard, the third of Christmas.
- The book house (sounds) stands at the near end of the west road, one bridge before the easel.
- Drawings are saved on the device ("My pictures", at most 30, `src/core/pictures.ts:32`), **on one shelf for all children of the tablet** (`CHILD`, :34). Nothing on the map shows them.
- Games on the map exist for whole places only: `HOME_PLAYS` (`homeMap.ts:439`), Maker and Shore. A place in it **loses its rooms** (`playedAtHome`), and a finished game is rewarded only for such a place (`HomeScene.ts:2444`). One game of another place cannot stand on the map yet.

## 6. Second rooms painted as outdoors (t-140)

| Room | Fits the west? |
|---|---|
| **Snow Yard** (sticker scene on an easel, snow friend) | **Yes**: snow by the lake, an easel in the orchard. It is also the only third room |
| Music Pond | Weak: a green pond at dusk; and music is not the west's kind |
| Hop Dock, Number Pier; Picture Pond | No: counting by the sea; words, belongs to the school |
| Firefly Glen, Window Street, Harvest Yard | No: woods at night, two holidays |

## 7. Tiles held in memory

- Simulated with the game's own `tilePlan` over every trail there and back, west trails added: **most held 16** (12 today). 4 MB each once unpacked: 64.5 MB against 48.4 MB.
- The code's stated limit is sixteen (`worldMap.ts:15`, `tests/unit/worldMap.test.ts:183`), so 16 meets it with nothing to spare. The south's own test says twelve (`openSouth.test.ts:250`).
- Sharp tiles: at most 4 at a time (`HomeScene.ts:103`), unchanged by the west.

## 8. What holds the 3 x 4 shape

| Where | What must change |
|---|---|
| `src/core/lantern/culturalTowns.ts:123, 134, 242` | **Greece (columns -5..-3, rows 3..5) and Italy (columns -5..-3, rows -1..1) lose their one clear tile**; both gaps go from 1 to 0. Held by `cultural-towns.test.ts:71` and `openSouth.test.ts:240` |
| `src/core/layout.ts:404` | The picture map is `3 x 4`, as tall as the paper. **4 x 4 at that height is 1172 px wide and the paper is 1128**: it must fit the width instead (1128 x 630; a tile goes from 293 to 282 px) |
| `tests/unit/openSouth.test.ts` | :60-85 block, tiles, sharp tiles; :160-184 the map's corners; :240 towns; :250 twelve held |
| `tests/unit/worldMap.test.ts:257, 264` | the block and the list of tiles |
| `tests/unit/lantern.test.ts:374` | names c-2r0 as outside |
| `tests/e2e/open-south.spec.ts:71-80, 109` | installed tiles, 46.7 MB, 535 files, at most 12 held |
| `tests/e2e/packs.spec.ts:17, 136`, `pack-helpers.ts:49` | twelve sharp tiles |
| `tools/lantern/world/c3.py:36`, `tools/devmap/picture.mjs:23` | own copy of the block (the latter also its own origin) |
| Words only | `docs/dev.md:744` (17 joins become 24), `docs/lantern/README.md:49`, `docs/decisions.md:286` |

`scripts/packs.mjs`, `vite.config.ts`, `mapPins.ts`, `MapScene.ts` and `join-sheet.mjs` read the block and follow by themselves. `src/core/packList.ts` is written by the build. A saved place on new land opens on the plaza in an older version, if the new trail names are new (`openSouth.test.ts:208`).

## 9. Not established

- What the sharp tiles will really weigh, and today's price of a 4K picture.
- Frame rate on the slow-tablet setting (the walk of the south could not measure it either) and on a real tablet with 16 tiles.
- Whether three takes a window are enough for the fog on -2,0 and the smears above -2,2.
