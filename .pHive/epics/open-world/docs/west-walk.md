# The west walked (ow-13, step `walk`)

2026-12-30, on the deployed dev site, build `5e68a196b9d9` (`data-build` read on the page; its Vercel status is success), real GPU (WebGL), 1180 x 820. Touches at 2x, joins at 1x. Fresh profile unless said.
Pictures: `/pantheon/scratch/kids-learning-app/open-world/ow-13/` (`sheets/`, `shots/`, `clips/`), called `$S` here. Points are map pixels unless "on screen".

**In short.** Every sign, door, listed thing and trail of the west answers. No page error, console error or failed request was logged in any run. A returning browser gets the west and loses nothing. Two faults should be mended before the founder looks: a straight line across the mill (F1), and the X that does not close a first-time game on a sharp screen (F2, new on dev, in every game).

## Faults

| # | Severity | What | Where | See it again | Picture |
|---|---|---|---|---|---|
| F1 | medium | **AC3 fails on one join.** A straight level line runs over the sand, the river, the mill's window and wall, and the wheel. The window frame and spokes are broken at it and the top of the stone wall is cut flat. It shows at 1x and 2x, with the normal and the sharp tiles. | Join of tiles -2,0 and -2,1 (y = 768), x about -2190 to -1680 | Stand on the bridge, or walk from the lake past the bench. Second proof: `npm run join-sheet -- --target dev`, picture `below-c-2r0`. In the files the step there is 4 to 15 levels above the painting's own grain, and about 1 on the rest of that join. `test_west_joins.py` passes (2.08, limit 2.5) because it takes the mean of the whole join. | `$S/sheets/zoom-768.png`, `mill-big.jpg`, `js-below-c-2r0.jpg` |
| F2 | medium | **On a 2x screen the X does not close a game while the guide says its opening line the first time.** The press only makes a soft sound; pressing on, the game closed after about 4 s. A press high up at half the X's distance (538,89 on screen) closes the game instead. At 1x the X works. Not only the west: every game with a how-to card. Not on `main`. | `src/scenes/activities/TutorialOverlay.ts:134` gives `p.x, p.y` (canvas pixels) to `leaveAt` (`ActivityScene.ts:695`), which compares design pixels; other views use `p.worldX, p.worldY` | New profile, 2x, open Free draw, press the X after 1.5 s. Pressed at both points at 1x and 2x: the four results fit this cause. | none: it is a press; numbers above |
| F3 | low | **Calm: the mill's picture answer is hard to notice.** Two small white drops at the foot of the wheel, about 1 s. The water sound still plays. With the sound off a child may see nothing. | mill wheel, Calm on | Calm on, stand on the bridge, tap the wheel | `$S/sheets/mill-big.jpg`, lower row |
| F4 | low | **Taps on the ground between the top bar's buttons give nothing at all**: no sound, no step. By the Painting sign the stones of the path to the lake lie there. Taps on the stones closest to the sign's post are taken by the sign. The path does answer lower down, left of the sign. | `HomeScene.ts:156` (`TOP_BAND`) and `:2345`; on screen y under 118 | Stand at the Painting sign, tap 540,60 or 500,110 | `$S/sheets/sign-path.png` |
| F5 | low | **One small dot is almost lost on the easel**: about 4 px wide. It is there and in the right place, but only if you look for it. | the easel | Draw one dot with the crayon as it comes, finish | `$S/sheets/easel-close.jpg`, middle |
| F6 | low | **Things that look like the ones that answer, but do not.** The third basket (pears), cut by the lower edge, gives only the guide's nod. A dark red apple between the back trees sends the guide away to the path, about 670 px. | about (-2425, 2280) and (-2650, 1836) | Stand at `orchardApples`; tap 360,790 and 79,240 on screen | `$S/sheets/odd.jpg`, top row |
| F7 | low | **A painted thing nobody can name**: like a wooden spoon with half a shell. | about (-1835, 1912) | On the bank path to the apples | `$S/sheets/odd.jpg`, lower left |
| F8 | low | **When the wheel turns, its inside turns flat dark brown and the lower spokes get bright**, then it goes back. It stays inside the rim and rests as painted. For the founder's eye. | `src/scenes/lantern/millWheel.ts` | Tap the wheel with motion on | `$S/sheets/mill-big.jpg`, upper row |
| F9 | low, known | Haze on the grass: a soft pale patch, reads as mist. | -2,0 near (877,197) in the tile | Path from the lake to the orchard | `$S/sheets/zoom-known.png`, top |
| F10 | low, known | Three stones run into one lump, not two that touch. | -2,-1 near (1357,619) in the tile | Road to the lake | `$S/sheets/zoom-known.png`, below |

**For the founder, not faults:** after the check in Free draw it takes 9 to 10 s, with the guide speaking, before the map and the easel show (2 s with Calm on and the sound off). "Look, your picture!" was then said about 15 s after the check, when a heart was won. On the ice the whole guide tips over sideways, his shadow too; the same `spin` answer is used on the village pond.

## Mended after the walk (2026-12-31)

- **F1:** two stretches of the join were painted anew (`tools/lantern/world/mend_join.py`): the mill, and, found by the review, the shadow of the bench, which was cut off flat at x about -2400 to -2360. The worst short piece of this join (86 px) is now 1.1 levels, was 7.3; on the large tiles under 1, was 7.5 at the shadow. `test_west_joins.py` holds every open join under 5 on the small and 6 on the large tiles. Looked at in the built game at rest, turning and at rest again, 1x and 2x, and in the files: no line. `$S/sheets/mill-mended.png`, `grass-step.png` (right: the bench; left: a very faint step in the grass south of the village that is older, in the triage queue).
- **F2:** `TutorialOverlay` and the picture map now read design pixels (PR 410, on dev). The same fault sent the guide to a wrong place from a tap on open ground of the picture map at 2x; that one is in the public 1.1.6 too and goes out with the next release.
- **F3:** with Calm three splashes, half as large again, come and go in place along the foot. The part of the picture there that plainly changes went from 17% to over 30%.
- **F4:** the land between the two groups of buttons is walked and tapped like any other now, so the stones to the lake lead there. Only a tap within 24 px of a button walks nobody; it gives the soft sound and the guide waves.
- F5 to F10 are in the triage queue (t-153 to t-159; the queue is not in the repo).

## What was tapped, what answered

Times are from the finger going down. The finger stayed 0.13 s; most things answer when it lifts, so about 0.03 to 0.1 s after the lift.

| Tapped | Answer | First sign of it |
|---|---|---|
| Ground, village to the Painting sign: 9 taps | the guide walks, stays on the path and the bridge's deck; 2 to 3 s a tap | under 0.03 s |
| Painting sign | he walks there, then "The painting orchard! Paint, color, or join the dots. Tap one!"; no card | walk 0.18 s, voice 3 s (0.16 s when he is there) |
| Round signs: Free draw, Tap to color, Dot to dot | he walks, the name is said, the card shows; go opens the game over the map; X comes back to the same spot | sound 0.17 s, card 1.5 to 1.9 s, game 0.7 s after go |
| Easel sheet, paint table, desk | the same three cards | 0.2 s (he stood there) |
| 7 apples | the tapped one glows, flies up and is gone; clean grass; grows back | 0.17 to 0.28 s |
| Clay and wooden basket | the fruit flies out, the basket stays, dark inside; comes back | 0.17 s |
| Mill wheel | turns, splashes, five water notes; rests after 3 s | 0.17 s |
| Caterpillar | hops, two notes | 0.19 s |
| Lake ice | he walks onto it and spins, with chimes | 0.17 s |
| Deck lantern | swings and glows, 2 s | 0.2 s |
| Stool | opens the desk's card | 0.17 s |
| Crayon box, table, spoon thing, river, bridge wall, backpack, deck and its fire, snow | the guide walks to the nearest path | under 0.06 s |
| Tree crown and trunk by the guide | soft sound, he nods | under 0.01 s |
| Map, Painting pin, from the plaza and the orchard | the greeting and a card with three games; each opened in the orchard; the green button goes to the sign | card 0.5 s, game 0.4 to 0.7 s |

**Calm on:** apples and fruit fade in a ring of soft lights, nothing flies. The wheel stands still (F3). The caterpillar stays, with lights. The lantern stirs 2 degrees and glows. On the ice he walks out and stands, with lights.

**Trails, all to their ends:** Cloud Meadow, lake road, deck, shore, down past the bench to the bridge; bridge to easel; bridge, bank, table, apples. No dead end and no walk through water.

**The easel.** House and sun in thick crayon: known at a glance, lies along the sheet. Dark full sheet: a painted sheet with a pale edge, no hole. Dot: F5. With Calm on and sound off the drawing hangs and "Look, your picture!" shows as words. The guide stands right of the easel; there is no way to walk him in front of or behind the drawing.

**The map.** All names can be read from both places. In the plaza the "you are here" face is half behind the Christmas and Hanukkah pins; that is not new land.

## AC2: a returning browser: passes

Builds `7d83291c` (last before the west) and `5e68a196`, one after the other on port 4414, same profile.
- Old to new: "New version ready" shows; nothing changes until Update is tapped. 9 s later the new build is up with the sign and the west tiles. Same badge, 3 stars, same saved place.
- New to old: place saved as `painting`, 4 stars, a drawing on the easel. The old build opens on the plaza with 4 stars and no error.
- The public site (`a31bd1cd9a3c`), opened with `homeAt: painting`: plaza, star kept, no error.
- `?look=classic` looks the same on dev and public.

Pictures: `$S/sheets/ac2.jpg`, `public.jpg`.

## AC3: the joins at 1x: one failed, mended since (F1)

Looked at in the game from 26 places, with the normal tiles (first visit) and from 25 with the sharp ones (later visits), and whole in the join sheets of the dev site.

| Join | Seen |
|---|---|
| -2,-1 / -1,-1 (lake, deck, road) | no line |
| -2,0 / -1,0 (snow, green edge) | no line; y about 480 to 700 is not in view from the places stood at, looked at in the files |
| -2,1 / -1,1 (bridge road) | no line; the green runs softly into snow. Under a magnifier a faint upright line near y 1290 |
| -2,2 / -1,2 | no line; below y about 2135 looked at in the files only |
| -2,-1 / -2,0 | no line |
| **-2,0 / -2,1** | **line, F1** |
| -2,1 / -2,2 | no line; one tree top near (-2040, 1590) has a ragged right edge |

The map stops at the outer edges of the west, so its joins to closed land are never on screen.

Pictures: `$S/sheets/join-j-*.png` (normal), `join-js-*.png` (sharp), `file-V.jpg`, `file-H.jpg`, `join-sheet-dev/`.

## Not checked

- A real tablet or phone, a real finger, a slow device, how sharp the pictures are on its screen.
- Any sound by ear. The log shows which clips and notes were started, not how they sound, or whether two overlap.
- Coloring and Dot to dot to the end; both were opened and closed. Free draw was played to the end.
- The device setting for less motion; only the game's own Calm.
- Bringing back a progress copy in the grown-ups' area (ow-11); two children with a drawing each.
- The update inside the store apps.
- The painted firs by the lake: none is in the list of things that answer, and none was tapped.
- Dusk and other seasons.

## Clips (no sound in them)

White rings show the taps. `$S/clips/`
- `1-over-the-bridge.mp4`, 13 s, 1.2 MB
- `2-draw-then-the-easel.mp4`, 34 s, 1.2 MB, played 1.6 times as fast
- `3-mill-apples-baskets.mp4`, 26 s, 1.3 MB, one cut in the middle
