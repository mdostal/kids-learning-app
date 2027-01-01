# The west: draft design (ow-08, epic open-world, t-127)

Version 2, 2026-12-30, after the grill (`grill-record-west.md`, 13 findings). **Section 13 answers each one, and wins where an older line still differs.** Facts and line numbers: `research-brief-west.md`.

Words used here. **Tile**: one painted picture of the map (1376 x 768); "-2,1" is column -2, row 1. **Open block**: the tiles a child can walk, always a rectangle. **Join**: the line where two tiles meet. **Second door**: a game that can be started from two places and is one game: same id, level, star and sticker. **Sharp tile**: the same tile at twice the size, fetched in the background, not part of the install.

## 1. The recommendation

Open the four tiles west of the village and make the orchard **the place for drawing and painting**. No new room and no new game: the painter already put an easel, a paint table and a desk there, standing outdoors, and three games we have fit them.

| Painted thing | Game | Lives today in |
|---|---|---|
| Easel with a blank sheet | Free draw (`calm/free-draw`) | Cloud Meadow |
| Table with paint bottles | Coloring (`calm/coloring`) | Cloud Meadow |
| Desk with book and paper | Dot to dot (`calm/dot-to-dot`) | Cloud Meadow |

They get a second door in the orchard and stay in Cloud Meadow until the founder says otherwise. One new thing follows, and it is the reason to go: **the child's last drawing hangs on the easel.** The land does not reach the public without it, nor before the founder has answered section 9, question 1.

## 2. What a child does there, and why go

1. From the village, past the letters yard, to the book house (sounds and reading). The road goes on over a stone bridge. So the west road is reading, then doodling.
2. On the bridge: a water mill, whose wheel turns when touched.
3. Over the bridge: easel, paint table and desk, all on one screen. Beside each stands its round game sign, as at the Maker Barn, never over the easel's sheet. Tap the sign or the painted thing, the guide walks to it, the usual card asks, the game opens over the map. **No room at all: nothing is deeper than the map.**
4. A short path down the river bank to a table under the apple trees, with fallen apples and baskets to pick from.
5. North, by the other road: the frozen lake. The guide spins on the ice.

The reason to come back is the easel: my picture is still there.

It is about 19 seconds on foot from the plaza, 3 more than the farm shop. The picture map and today's path shorten it as they do for every place.

## 3. What is on the land

**Sign.** One signpost, "Painting" (a brush on the board), on the grass by the west foot of the bridge, at least 260 px from any other. It leads to no room, so "at most two rooms" holds. It is a new kind of sign, an **open-air sign** (section 13, V1): a tap walks the guide to the things and he greets the child there; its pin's card shows the three games, and a game picked there opens over the map at its own spot. No sign at the lake or the mill: they are things to touch.

**Trails** (drawn in Dev Mode's format, baked with `devmap:apply`):
- `s9p4`, over the join and the bridge, past the desk, to a stop between easel and table. The stones that now run on into a smear are repainted to end at the easel. A new short path is painted from the desk down the open river bank to the table on -2,2, clear of the trees.
- `s36p0`, along the founder's own stroke, to the lake's south shore.
- A new trodden path over -2,0, from the lake's shore down behind the orchard to the bridge's west foot, so that the lake and the orchard are one walk and no open tile is dead land.
- No trail on the second bridge: its far foot is on row 3, which stays closed. A tap on it walks the guide to the nearest junction, as a tap on any ground does.

**Ground no trail crosses:** mill, river (both sides of the bridge), lake, boulders, easel, two tables, desk, the orchard's trunks, the deck.

**Things that answer a touch**

| Thing | Reaction | New work |
|---|---|---|
| Lake | the guide spins (exists on the plaza pond) | data; spin spot at about (-1760, -560), as high as he may walk |
| Fallen apples, fruit baskets | pop out, grow back | `pick` made general: cut from the tile it stands on, no garden soil |
| The lantern on the deck | swings, glows (exists) | data |
| Mill wheel | see section 13, H4 | a trial, judged by eye; splash and sound alone if it looks wrong |
| One small animal on the orchard | hops, chirps (exists) | data |

**Left alone:** the village. Nothing is added to it, and nothing to the letters yard.

## 4. Paintings and joins

| Repair | Why |
|---|---|
| -2,1 / -1,1, value 12.8 | the road crosses it; a straight line from green to snow |
| -2,1 / -2,2, 3.6 | smears, cut treetops, the road's end, the new bank path |
| -2,0 / -1,0, 5.2, and the fog over the mill tile | a third of the land is mist |
| -2,-1 / -1,-1, 3.1 | runs through the lake |
| Trodden footprints from the sled track to the lake, and on over -2,0 to the bridge | no painted path leads there |
| The easel's sheet becomes wide, about 200 px across | drawings are wide; today's sheet is upright and small |
| Two broken benches on -1,0, letter-like marks on the red book | same windows, no extra cost |

All in **three windows** of 2 x 2 tiles at 4K, top to bottom, which also give the four sharp tiles. Column -1 changes only inside the masked areas; the outer edges keep their pixels.

Cost at the south's rate, about $0.27 for a 4K picture: 3 windows x 3 takes = 9 pictures, $2.50. The sign and three game pictures: $1.60 at most. Three spare pictures: $0.80. **Total $4.90, and the painting stops at $5.** Today's price is checked before the first picture. If the money runs out before all joins pass, the land stays closed; nothing is lowered.

Needed first: a tool that opens a **column** (today's do a row or a fixed block) and one that measures joins on shipped tiles. Code only, both kept in `tools/lantern/world/` with a page in its README.

## 5. New recorded lines

1. Greeting in the orchard: "The painting orchard! Paint, color, or join the dots. Tap one!"
2. When the easel shows a saved drawing (ow-11): "Look, your picture!"

Two clips, about 20 KB, in the recorded voice. Game names and the star lines exist. The line for all stars names Cloud Meadow; that stays true, since the stars are its own.

## 6. Sizes

| | Now | After | Limit |
|---|---|---|---|
| Install | 46.49 MB, 532 files | about 47.5 MB, 541 files | 55 MB, 550 files |
| Sharp pack | 8.20 MB, 12 files | about 10.9 MB, 16 files | none; counts apart |
| Tiles held at once | 12 (48 MB) | 16 (65 MB) | 16 |

The tighter cap in `open-south.spec.ts` (46.7 MB, 535 files) moves to 47.8 MB and 545. The 55 MB limit is not touched. The grown-ups' line about sharper pictures counts to 16 by itself; after an update a family fetches the four new ones and the repainted ones, not all.

## 7. What stays the same

- **Ids.** Worlds, zones, games, critters: none changes. The orchard is a sign and three doors, not a new world.
- **Saved progress.** A star won in Cloud Meadow shows on the orchard's thing, and the other way round. Levels and pictures too. Stars are counted once.
- **Saved position.** New trail names, so an older version that meets one opens on the plaza, as for the south.
- **A child locked to one place** has no map, so sees none of this; Cloud Meadow keeps its six games for them. This is a second reason not to take the games out of the room.
- **Today's path and the sticker book** still name Cloud Meadow as the home of these games.
- **The first look** does not change.

**Reduced motion** (Calm, or the device's setting): the mill's splash fades in and out and nothing turns; apples fade out and in; on the ice the guide poses with a few sparkles and does not spin. Today's spin, pick and swing ask only the Calm setting; that is corrected wherever they are used. No snowfall is drawn over the green orchard (the snow map already knows it).

## 8. Stories, each able to ship alone to dev

1. **ow-08 Tools for a column.** The column painter and the join meter. No money, nothing a child sees.
2. **ow-09 Paint the west.** Three windows, the sign, three game pictures. Ships the mended tiles of column -1. The tiles of -2 ship with it but stay closed; their sharp ones wait in the painters' folder.
3. **ow-10 Open the west.** Block, trails, blockers, the open-air sign, the second doors, the lake, the lantern, the picture map at 4 x 4, the memory rule, the far towns. *The story with the risk.*
4. **ow-11 My picture on the easel.** Must be in the same public release as ow-10.
5. **ow-12 More to touch.** Apples and baskets, the mill, an animal; the calm version of all of them. May be dropped.
6. **ow-13 The whole west walked**, and the review page.

Code for the second door: today a game stands on the map only when its whole place has moved there, and the place then loses its rooms. A small list beside `HOME_PLAYS` names games of other places, with a point and a standing spot. It must not make the place "played at home"; the reward on the map must accept these games too.

**Far towns.** Greece and Italy, planned in data only and seen by no child, must keep one free tile from the open land. Each gives up its nearest column (-3) and keeps its middle and its bridge or boat.

## 9. For the founder, and what goes without him

**Goes to dev without him:** opening the four tiles ("the rest of the map blown out", 12-28), repairs, trails, things to touch, the sign in the style of the others.

**His to approve, before a public release**
1. **Drawing's place.** His rule is one place for each kind of learning. His words of 12-29 ("spreading it out ... more icons and more parts for us to see, and we can focus more on reading and doodling") point this way but do not mention these games. So the second doors are built and testers see them, and he then picks: the orchard only (the games leave Cloud Meadow), Cloud Meadow only (the doors go, the easel stays as a thing to look at), or both. Until he answers, the west does not go from dev to main. **Answered 2027-01-01: the orchard only** ("let's put the drawing in the orchard that's solid"); story ow-14. Built in ow-14: sections 1, 7 and 12.4 above describe the time before it. The three games are now in the orchard only (but for a child locked in, and the flat look), today's path and the sticker book show the Painting sign for them, and Cloud Meadow's room has three signs.
2. **Snow Yard** (the third Christmas room) moving to the west: snow friend by the lake, sticker scene in the orchard. It fits the land and brings Christmas to two rooms. Default: not now, his pick from the t-140 list.
3. Any new look: a season for the west, people or animals by the mill, a new painted room.

## 10. Left out

Inside the mill; a skating game; the deck as a reading corner (it is on open land and belongs with t-141); the second bridge and the path from the school door; row 3 and column -3; lands as packs (t-146); the path between school and shop (t-144).

## 11. Risks

- **High: memory.** Held in check by a rule and not by a hoped-for measurement: section 13, H7. A real tablet is not something we can test here.
- **High: painted edits spoil good tiles.** On column -1 only masked areas change and the rest is compared byte for byte. Column -2 is new paint all over (H6). Three takes, chosen by eye.
- **Medium: two doors to one game** can look like two games. The star shows on both at once.
- **Medium: snow to green in one step** at the bridge. The painters must make it a real edge of snow, as on the south.
- **Medium: the picture map** gets a 16th pin and smaller tiles; pins settle by code, but names must be read at tablet size.
- **Low: the lake's far shore** is cut by the edge of the open land. Accepted; it closes when the north opens.

## 12. Open questions (the default holds until answered)

1. Is Dot to dot right for the desk, or a writing game (My name)? Default: Dot to dot. Writing has its own two signs.
2. Does the easel show only free drawings, or colored pages too? Default: free drawings.
3. Drawings made before ow-11 belong to no child in particular. Does the easel show them? Default: no, it starts blank.
4. Should today's path lead to the orchard for drawing? Default: no, until he decides question 1 of section 9.
5. Is the table under the apple trees enough of an end for the bank path? Default: yes, with baskets that answer.
6. Must ow-09 wait for ow-10? Default: no.

## 13. Answers to the grill

| | Answer |
|---|---|
| **V1** a sign to no room | A spot may carry `doors` in place of `placeId`: the games of other places that stand there. Tap: walk and greet, never the "soon" line, never a "go in?" card. Pin: caption "Painting", the card lists the three doors. A game picked on the card travels to the spot and opens over the map. The pin shows no star of its own; each door shows its game's star. The test "every sign has a room" becomes "a room or doors, never both, never neither" |
| **H1** a full shelf | The easel does not read the shelf. The last free drawing of each child is kept in a slot of its own, on this device, one per child, written over each time, whether or not the shelf has room. If a grown-up removes that picture from the shelf, or the child's profile is removed, the slot is emptied too. Empty slot: blank sheet |
| **H2** disc or thing | Both answer. The disc stands beside its thing, its middle at least 90 px from the easel's sheet. Three new pictures, counted in sections 4 and 6 |
| **H3** apples | `pick` takes its picture from the tile the thing stands on; the soil belongs to garden things only. Goes to ow-12 |
| **H4** mill wheel | The front face is turned inside its own leaning oval (squash, turn, unsquash) and the drum stays still. A short clip decides. If it looks wrong the wheel stays still and a tap gives splashes and the sound of water. Reduced motion: the splash fades in and out, no turning |
| **H5** tile -2,0 | It gets a real path, lake to bridge, inside windows already paid for. The rule "every open tile has a junction" stays as it is |
| **H6** sharp tiles of -2 | The new 4K paint is the master of column -2: the normal tile is made from it, so both show the same land. No byte check there. Its outer edges must fit the closed tiles beyond them no worse than today. Points on the land are measured again after painting, not taken from the brief |
| **H7** memory | Rule: with more than 12 normal tiles held, at most 3 sharp ones, not 4. Decoded total then stays at about 115 MB, level with today's worst case of about 116. Tested by numbers, no tablet needed. Tiles are still let go at 2 tiles away. Frame time is compared with dev on the same walk; more than 10% worse blocks the merge; if it cannot be measured, that is written in the pull request and on the review page |
| **H8** reduced motion | `spin`, `pick` and `swing` all ask `motionStill`, everywhere they are used today. Spin and swing in ow-10, pick in ow-12 |
| **U1** reason to go | ow-11 must be in the same public release as ow-10 |
| **U2** green strip | Snow reaches the west edge of column -1. The change to grass is painted wholly on column -2, by the bridge. Column -1 is right on its own if the west never opens |
| **C1, C2** the owner's rule | Moved to "his to approve"; the west waits on dev for his answer |

Not settled here, and checked in the stories: whether the sign fits by the bridge (ow-10), whether 16 names stay readable on the picture map (ow-10), today's price (ow-09).
