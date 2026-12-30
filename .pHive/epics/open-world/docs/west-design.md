# The west: draft design (ow-08, epic open-world, t-127)

Draft 1, 2026-12-30, before the grill. Facts and line numbers: `research-brief-west.md`.

Words used here. **Tile**: one painted picture of the map (1376 x 768); "-2,1" is column -2, row 1. **Open block**: the tiles a child can walk, always a rectangle. **Join**: the line where two tiles meet. **Second door**: a game that can be started from two places and is one game: same id, level, star and sticker. **Sharp tile**: the same tile at twice the size, fetched in the background, not part of the install.

## 1. The recommendation

Open the four tiles west of the village and make the orchard **the place for drawing and painting**. No new room and no new game: the painter already put an easel, a paint table and a desk there, standing outdoors, and three games we have fit them.

| Painted thing | Game | Lives today in |
|---|---|---|
| Easel with a blank sheet | Free draw (`calm/free-draw`) | Cloud Meadow |
| Table with paint bottles | Coloring (`calm/coloring`) | Cloud Meadow |
| Desk with book and paper | Dot to dot (`calm/dot-to-dot`) | Cloud Meadow |

They get a second door in the orchard and stay in Cloud Meadow until the founder says otherwise. One new thing follows: **the child's last drawing hangs on the easel.**

## 2. What a child does there, and why go

1. From the village, past the letters yard, to the book house (sounds and reading). The road goes on over a stone bridge. So the west road is reading, then doodling.
2. On the bridge: a water mill, whose wheel turns when touched.
3. Over the bridge: easel, paint table and desk, all on one screen. Tap one, the guide walks to it, the usual card asks, the game opens over the map. **No room at all: nothing is deeper than the map.**
4. A short path down the river bank to a table under the apple trees, with fallen apples and baskets to pick from.
5. North, by the other road: the frozen lake. The guide spins on the ice.

The reason to come back is the easel: my picture is still there.

It is about 19 seconds on foot from the plaza, 3 more than the farm shop. The picture map and today's path shorten it as they do for every place.

## 3. What is on the land

**Sign.** One signpost, "Painting" (a brush on the board), on the grass by the west foot of the bridge, at least 260 px from any other. It leads to no room, so "at most two rooms" holds. As at the Maker Barn there is no "go in?" card: the guide greets the child where the things stand. It gets a pin on the picture map. No sign at the lake or the mill: they are things to touch.

**Trails** (drawn in Dev Mode's format, baked with `devmap:apply`):
- `s9p4`, over the join and the bridge, past the desk, to a stop between easel and table. The stones that now run on into a smear are repainted to end at the easel. A new short path is painted from the desk down the open river bank to the table on -2,2, clear of the trees.
- `s36p0`, along the founder's own stroke, to the lake's south shore.
- No trail on the second bridge: its far foot is on row 3, which stays closed. A tap on it gets the guide's wave, not silence.

**Ground no trail crosses:** mill, river (both sides of the bridge), lake, boulders, easel, two tables, desk, the orchard's trunks, the deck.

**Things that answer a touch**

| Thing | Reaction | New work |
|---|---|---|
| Lake | the guide spins (exists on the plaza pond) | data; spin spot at about (-1760, -560), as high as he may walk |
| Fallen apples, fruit baskets | pop out, grow back (exists) | data |
| The lantern on the deck | swings, glows (exists) | data |
| Mill wheel | turns once round, with a water sound | cut out of the painting, as the school bell was; no painting |
| One small animal on the orchard | hops, chirps (exists) | data |

**Left alone:** the village. Nothing is added to it, and nothing to the letters yard.

## 4. Paintings and joins

| Repair | Why |
|---|---|
| -2,1 / -1,1, value 12.8 | the road crosses it; a straight line from green to snow |
| -2,1 / -2,2, 3.6 | smears, cut treetops, the road's end, the new bank path |
| -2,0 / -1,0, 5.2, and the fog over the mill tile | a third of the land is mist |
| -2,-1 / -1,-1, 3.1 | runs through the lake |
| Trodden footprints from the sled track to the lake | no painted path leads there |
| Two broken benches on -1,0, letter-like marks on the red book | same windows, no extra cost |

All in **three windows** of 2 x 2 tiles at 4K, top to bottom, which also give the four sharp tiles. Column -1 changes only inside the masked areas; the outer edges keep their pixels.

Cost at the south's rate, about $0.27 for a 4K picture: 3 windows x 3 takes = 9 pictures, **about $2.50**. The sign: 3 tries, about $0.40. Six spare pictures: $1.60. **Total $4.50 at most, under the $5 limit.** The $0.04 to $0.13 we were given fits smaller sizes; today's price is to be checked first. If the money runs out before all joins pass, the land stays closed; nothing is lowered.

Needed first: a tool that opens a **column** (today's do a row or a fixed block) and one that measures joins on shipped tiles. Code only, both kept in `tools/lantern/world/` with a page in its README.

## 5. New recorded lines

1. Greeting in the orchard: "The painting orchard! Paint, color, or join the dots. Tap one!"
2. When the easel shows a saved drawing (story 4): "Look, your picture!"

Two clips, about 20 KB, in the recorded voice. Game names and the star lines exist. The line for all stars names Cloud Meadow; that stays true, since the stars are its own.

## 6. Sizes

| | Now | After | Limit |
|---|---|---|---|
| Install | 46.49 MB, 532 files | about 47.4 MB, 538 files | 55 MB, 550 files |
| Sharp pack | 8.20 MB, 12 files | about 10.9 MB, 16 files | none; counts apart |
| Tiles held at once | 12 (48 MB) | 16 (65 MB) | 16 |

The tighter cap in `open-south.spec.ts` (46.7 MB, 535 files) moves to 47.6 MB and 540. The 55 MB limit is not touched. The grown-ups' line about sharper pictures counts to 16 by itself; after an update a family fetches the four new ones and the repainted ones, not all.

## 7. What stays the same

- **Ids.** Worlds, zones, games, critters: none changes. The orchard is a sign and three doors, not a new world.
- **Saved progress.** A star won in Cloud Meadow shows on the orchard's thing, and the other way round. Levels and pictures too. Stars are counted once.
- **Saved position.** New trail names, so an older version that meets one opens on the plaza, as for the south.
- **A child locked to one place** has no map, so sees none of this; Cloud Meadow keeps its six games for them. This is a second reason not to take the games out of the room.
- **Today's path and the sticker book** still name Cloud Meadow as the home of these games.
- **The first look** does not change.

**Reduced motion** (Calm, or the device's setting): the wheel moves a quarter turn and stops, slowly; apples fade out and in; on the ice the guide poses with a few sparkles and does not spin. Today's spin asks only the Calm setting; that is corrected for both ponds. No snowfall is drawn over the green orchard (the snow map already knows it).

## 8. Stories, each able to ship alone

1. **Paint the west.** Column tool, join meter, three windows. Ships the repaired normal tiles of columns -2 and -1, the sharp ones of -1, backdrop and snow map. A child sees cleaner snow at today's west edge and no benches in pieces. The sharp tiles of -2 wait in the painters' folder, since the build refuses them before the land opens. Limit: no join over 2.5, and each join looked at full size.
2. **Open the west.** The block, trails, blockers, the sign, the second doors, the lake, apples, lantern. Picture map 4 x 4, fitted to the paper's width (a tile there gets 4% smaller). The two far towns, below. *This is the story with the risk.*
3. **The mill turns.**
4. **My picture on the easel.** The last free drawing of this child, small, on the painted sheet; blank until there is one. Saved drawings are on one shelf for the whole tablet, so each child's progress remembers which one is theirs.
5. **The whole walk** on the built game, as a child would do it, and the review page.

The second doors are in story 2 and not after it: an easel that says nothing is the fault of t-142 again. Stories 3 and 4 can wait or be dropped.

Code for the second door: today a game stands on the map only when its whole place has moved there, and the place then loses its rooms. A small list beside `HOME_PLAYS` names games of other places, with a point and a standing spot. It must not make the place "played at home"; the reward on the map must accept these games too.

**Far towns.** Greece and Italy, planned in data only and seen by no child, must keep one free tile from the open land. Each gives up its nearest column (-3) and keeps its middle and its bridge or boat.

## 9. For the founder, and what goes without him

**Can ship without him** (it is what he asked for on 12-28 and 12-29): opening the four tiles, repairs, trails, second doors, things to touch, the sign in the style of the others. He sees it on the review page before a public release.

**His to approve**
1. Taking the three drawing games **out of** Cloud Meadow, so that drawing has one place. It would leave memory, mazes, jigsaw and the sky studios there. Children know them there. Default: leave them.
2. **Snow Yard** (the third Christmas room) moving to the west: snow friend by the lake, sticker scene in the orchard. It fits the land and brings Christmas to two rooms. Default: not now, his pick from the t-140 list.
3. Any new look: a season for the west, people or animals by the mill, a new painted room.

## 10. Left out

Inside the mill; a skating game; the deck as a reading corner (it is on open land and belongs with t-141); the second bridge and the path from the school door; row 3 and column -3; lands as packs (t-146); the path between school and shop (t-144).

## 11. Risks

- **High: memory.** Sixteen tiles is exactly the limit written in the code. Measure on the slow-tablet setting before merge; if it is worse than tile 0,1, let tiles go sooner (1.5 tiles away, not 2). A real tablet is not something we can test here.
- **High: painted edits spoil good tiles.** Only masked areas change; the rest is compared byte for byte; three takes, chosen by eye.
- **Medium: two doors to one game** can look like two games. The star shows on both at once.
- **Medium: snow to green in one step** at the bridge. The painters must make it a real edge of snow, as on the south.
- **Medium: the picture map** gets a 16th pin and smaller tiles; pins settle by code, but names must be read at tablet size.
- **Low: the lake's far shore** is cut by the edge of the open land. Accepted; it closes when the north opens.

## 12. Open questions (the default holds until answered)

1. Is Dot to dot right for the desk, or a writing game (My name)? Default: Dot to dot. Writing has its own two signs.
2. Does the easel show only free drawings, or colored pages too? Default: free drawings.
3. Drawings made before story 4 belong to no child in particular. Does the easel show them? Default: no, it starts blank.
4. Should today's path lead to the orchard for drawing? Default: no, until he decides question 1 of section 9.
5. Is the table under the apple trees enough of an end for the bank path? Default: yes, with baskets that answer.
6. Must story 1 wait for story 2? Default: no.
