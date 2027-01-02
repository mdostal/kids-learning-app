# The islands walked (ow-24, step `walk`)

2027-01-02. Deployed dev site, build `8c071d798661` (read on the page). Headless Chromium with the real graphics card, screen 1180 x 820, mostly at 1x, the pictures at 2x. Fresh children, recorded voice, how-to cards on.

Pictures: `/pantheon/scratch/kids-learning-app/open-world/ow-24/walk/`, called `$S` here. Points are map pixels unless "on screen".

**In short.** The islands work. Every trail that was walked goes to its end, and the whole ring can be walked. All five number games open from their thing and from their round sign, play to a star, and bring the child back to the same spot. No page error, failed request or device voice was logged in any run. No high fault was found. The weakest place is the lemon orchard: its paint is broken in several spots, and most of its lemons cannot be picked. At the round stage the sign of Skip count is hidden under the lock and sound buttons.

## Faults

| # | Severity | What | Where | See it again | Picture |
|---|---|---|---|---|---|
| F1 | Medium | The paint of the lemon orchard is broken. A square yellow patch sticks to the edge of one tree, green and yellow lumps hang in the air between two trees, and there are orange smears beside three. The crowns are smooth dark eggs with yellow balls; a child may take them for cactuses or cucumbers. Same in the normal and the large tiles. | Tile 4,2, about x 6040 to 6200, y 1830 to 2100 | Go to the end of the orchard trail and look left | `sheets/x-lemons-sharp.png` |
| F2 | Medium | Only 10 lemons can be picked, among many more that look the same. A tap on five of the others made the guide turn and walk away, back up the path. Two more spots gave only the soft "no" sound. | `src/core/lantern/islandThings.ts`, `LEMON_TREES` | At the end of the trail, tap the lemon at (178, 336) on screen: he walks off. The one at (344, 351) is picked. | `sheets/still-7-lemon-orchard.png`, `data/taps.log` |
| F3 | Medium | From the round stage, the sign of Skip count lies under the lock and sound buttons. It shows through them, pale. A tap on its middle gives only the soft "no" sound. Its lowest edge does open the card. | `src/core/lantern/homeMap.ts:657`, sign (7002, 512), seen from `stage` (6640, 765) | Stand at the stage, look top right, tap (1039, 97) on screen | `shots/sign-under-bar.png` |
| F4 | Low to medium | The pier cannot be walked on. A tap on its planks sends him to the path by the stage instead, from the sign and from the stage alike. A wooden pier asks to be walked on. | No trail on the pier, `homeMap.ts` | At Number Pier, tap the planks at (950, 400) on screen | `sheets/still-1-number-pier.png` |
| F5 | Low to medium | On the picture map, a tap on an island, the sea or the closed red-roof town closes the map. This is the rule of the map (a tap beside a pin puts it away), but the islands have no pin, so a child who taps the island he wants loses the map. A choice for the founder. | `src/scenes/MapScene.ts:246` | Open the map at its east stop, tap (850, 330) on screen | `sheets/m.jpg`, `data/maptaps.log` |
| F6 | Low | Skip count has the longest waits. On a second play, after the child has cut the opening short, he still waits 5.8 s in each of the two rounds while "10, 20, 30" is counted. The other four take about 2 to 2.5 s. | `src/scenes/activities/numbers/SkipCountView.ts` | Play Skip count twice | `data/g-skip-count.log` |
| F7 | Low | In Number line, while the voice speaks, the curtains of the frog's plank and its two neighbours hang lower than the rest, with no rod or stripes to be seen. They look as if they had slipped. They also point at the planks near the answer. | `src/scenes/activities/numbers/NumberLineView.ts` and the shared cue | Open Number line, close the how-to card | `shots/g-number-line-play.png` |
| F8 | Low | From the hamlet to the clay ovens there are no stones or marks on the sand. He walks there well, but nothing shows a child that the way goes on. The rest of the ring has stones. | Ring, x 5300 to 7200, y about -500 to 80 | Stand in the hamlet and look left | `sheets/v-d.jpg` |
| F9 | Low | From the junction above the pier, the round sign of Missing number is half under the lantern button. One step further, at the sign of the pier, it is free. | `homeMap.ts`, sign (6405, 1150), seen from `beachWay` | Come down the hill and stop at the fork | `shots/w-ringback-at-beachWay.png` |

## Mended after the walk (2027-01-02)

- **F1:** the orchard is painted again (one picture, $0.27): real leafy trees with whole lemons. Only the orchard itself was set into tile 4,2; the fields, the sand and the sea are the old paint, and two stray lemons in the grass were painted out. The land south of it, still closed, has the old round trees: mend them when row 3 opens.
- **F2:** 36 lemons on 15 trees can be picked: every one on the trees by the trail but one beyond the side of the screen. `tools/lantern/world/lemons.py` reads them off the painting, and a unit test looks for yellow in the painting that no listed lemon covers. A tap on the leaves picks one too. Two bits of lemon that show behind leaves, on `lemons-bend` and `lemons-path`, pick the tree's nearest whole one.
- **F3:** the sign of Skip count stands on the sand by its stones, (7060, 766), below the two buttons. A unit test holds that no sign of the pier lies under a button from the stage, the pier's sign and the stones.
- **F5** is the founder's choice, on the review page.
- **F4, F6, F7, F8, F9** are in the triage queue (t-178 to t-182).

Pictures `still-2`, `still-7` and clip `6` of the walk show the old orchard and the old place of the sign.

**As on the coast, by design:** the sign in the sticker book only bobs when tapped. The day's path opens the game over the plaza, and after the X he is still at the plaza.

## 1. The trails, by foot

Walking only, from the tap to standing still. The child taps along the path, as far ahead as he can see.

| From | To | Time | Design said |
|---|---|---|---|
| Plaza | Round stage | **35.4 s** | 32 s |
| Plaza | Number Pier | **32.6 s** (added up from its parts) | 34 s |
| Plaza | First island, west shore | **43.3 s** | 41 s |
| Plaza | First island, houses | 46.6 s | |
| Plaza | Second island | **about 51 s** (added up) | 47 s |
| Plaza | Hamlet | **about 61 s** (added up, by the islands) | |
| Hamlet | Ovens, along the bay | 12.3 s | |
| Number Pier | End of the lemon orchard | 5.3 s | |
| Ring round the bay, from and to the ovens | | **about 48 s** (added up) | 45 s |

- The first step comes 12 to 19 ms after a tap on the path, about 150 ms where a greeting starts.
- He did not get stuck. His position never jumped. In the pictures looked at he does not walk through water or houses.
- On the way north the sort card of Shell Shore opens and has to be answered.
- The flat stones on the sand by the stage are the thing of Skip count, so a tap there opens its card instead of walking on. The stones in the water walk on.
- **Dead ends:** the end of the lemon orchard and the south tip of the first island. Both look like ends.
- **Land that is not open, and open sea:** a soft sound and a nod, he stays. On the stones over the sea, a tap on the water near him moves him along the stones.

## 2. Number Pier and its five games

The big sign says "This is Number Pier! The planks, buoys and stones all have numbers." It opens no card, as meant. A second tap while it speaks gives the soft sound.

Each game was played by a fresh child from its thing to the star, with one wrong try, then again from its round sign. All ten rounds were won. The star is counted once.

| Game, its thing | Tap to card, with the walk | First play: child may answer after | Second play, opening cut short by a tap | Length, first play |
|---|---|---|---|---|
| Number line, frog | 1.9 s | 8.0 s | 3.3 s | 26 s |
| Put in order, seal | 2.6 s | 5.6 s | 3.2 s | 34 s |
| Missing number, buoy | 1.5 s | 4.2 s | 3.2 s | 35 s |
| Hungry fish, felt fish | 0.6 s | 5.6 s | 3.5 s | 29 s |
| Skip count, flat stones | 0.7 s from the shore | 8.5 s | 6.9 s | 37 s |

- Already standing there, the card comes after 0.2 s. From "go" to the game: 0.7 to 0.8 s. Lengths are from the game opening to its last answer.
- He is back on the map 9 to 12 s after the last answer, at the same game's sign. He covers no sign there.
- **The end of a wait is clear.** Curtains hang over the answers while the guide speaks and glows. They lift, the answers glow, and two or three notes sound. A wait between rounds is about 2 to 2.5 s, in Skip count 5.8 s.
- A press too soon gives a soft sound and a bob, and is not judged. A wrong try gets a hint, and the question again after about 6 s.
- The first how-to card closes by itself if the child pressed beside it while it spoke.

**Other ways in**

| Way | Opens? | Afterwards |
|---|---|---|
| Map card, Skip count | Yes, 0.35 s | He stands by its stones |
| Grown-ups' Jump list, Hungry fish | Yes, 0.4 s | He stands at the pier |
| Day's path, Missing number | Yes. I put the game in the plan myself. | At the plaza |
| Sticker book | No. It shows the pier's sign and the next grey sticker. | |

Pictures: `sheets/g-a.jpg`, `sheets/g-b.jpg`, `sheets/q.jpg`.

## 3. The things

93 spots on houses, boats, olive trees, lemons and the stage were listed for the walk. 88 were pressed and **all 88 moved or lit up and started a sound**, 0.13 to 0.17 s after the finger went down (a 110 ms press). The guide stays where he is.
The other five (four boat spots and one lemon) lay under the bar at the bottom from the junction they belong to. The pier, east and north boats were pressed at another spot; the south boat was seen but not pressed.

| Thing | Answer |
|---|---|
| Olive trees, 38 | Crown shakes, olives fall, rustling notes, 1.3 s |
| Windows, doors, domes of the white houses | Three knocks, a window lights, 2 s. A tap on a door lights the nearest window. |
| Rowing boats | Drops and a ring on the water, 1.7 s |
| Rows of the stage, 16 spots | The row lights up in yellow, wood and a note, 0.9 s. By reading: the lowest note at the floor, each row behind it higher. |
| Lemons that can be picked | Comes off, 0.9 s |
| Stepping stones | One note after the other, 8, 5 and 8 on the three crossings, both ways |
| Treasures: coin, star, ring | He walks there, chime, and it is gone from the map |
| Critters: bat, lizard, owl | Chime and a spoken line, at once |

- **Calm:** the 42 spots tried at six places all still answer, except one lemon under the bar. The stones are silent, as meant.
- **Sound off:** stays off after a fresh start. The stones were walked with it on. I checked the setting, not the silence by ear.
- **Finger held 2.5 s:** nothing until the lift, then the normal answer.
- **Fast taps:** two or eight fast taps give one movement at a time, nothing stuck. On the stage every tap plays its note. Two fast taps on a round sign at the pier left its card open, so the coast's double-tap fault is mended here.
- **Two fingers on two rows:** both rows play. A finger slid over the rows plays one note, for one row only.
- **Look alive but do not answer for themselves:** the jug, the flower pot, the cactus, the boulders, the stage floor and its outer wall, the pier's planks (F4), the other lemons (F2). He walks to the nearest path, with a soft sound. Only a tap on the big grey rock on the hill logged no sound (tried once).

Pictures: `sheets/t-full.jpg`, `sheets/x-stage.jpg`.

## 4. The look

- **Signs** can be read, but for F3 and F9. The picture of the number games' badge, a tiny number line, is too small to make out.
- **Joins between tiles:** looked at in the game at 2x with large tiles, near the stage, the stones, both islands and the pier. No line or doubled thing was seen. Not every join was looked at.
- **First visit at 2x:** the large tiles are there about 28 s after the start. Until then the land is a little soft.
- The pier, frog, seal, fish and buoy are clear at once.

Pictures: `sheets/v-a.jpg` to `v-d.jpg`, `sheets/x-pier.png`.

## 5. The picture map and the opening flight

- The map opens in 0.5 to 0.7 s. From the plaza, two taps on the arrow reach the islands. Number Pier's pin and name can be read, and its card lists the five games and says the pier's line.
- "Visit" puts him at the pier after 1.7 s.
- "You are here" shows him at the pier and on the second island.
- **Opening flight** with the guide left on the second island: it shows the home village first and ends on the second island, 11 s after the load began. Nothing broken was seen. Done once.

Picture: `sheets/m.jpg`, `shots/f-*.png`.

## Not checked

- A real tablet or phone, and a real finger.
- Sound by ear. I know which clips and notes started, not how they sound. The log does not give a note's pitch reliably.
- Other screen sizes, the public site, the store apps, an update from an older build.
- Offline, a slow device or a slow network. A child locked in by a grown-up.
- Hard and Play modes, and higher levels. Dragging the balls and buoys: I tapped them.
- The games in Calm or with the sound off.
- The X half way was tried only from the map, the jump list and the day's path, not from the signs.
- Dusk and the seasons. The closed tiles 5,2 and 6,2.
- A day's path the app planned by itself.

## Clips (no sound in them) and stills

White rings show the finger. In `$S/clips/`:

1. `1-over-the-stones-to-the-first-island.webm`, 11 s
2. `2-the-rows-of-the-stage.webm`, 14 s
3. `3-olive-trees.webm`, 11 s
4. `4-hungry-fish-won.webm`, 20 s (sped up, about 1.5x)
5. `5-a-treasure-and-a-friend.webm`, 11 s
6. `6-picking-lemons.webm`, 13 s

Stills, full screen at 2x, no dev bar, in `$S/sheets/`: `still-1-number-pier.png`, `still-2-the-round-stage.png` (shows F3), `still-3-stones-over-the-sea.png`, `still-4-first-island.png`, `still-5-second-island.png`, `still-6-the-hamlet.png`, `still-7-lemon-orchard.png` (shows F1), `still-8-down-the-green-hill.png`.
