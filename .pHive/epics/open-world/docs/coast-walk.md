# The coast walked (ow-20, step `walk`)

2027-01-01. Deployed dev site, build `c5e8938630e0` (read on the page). Headless Chromium with the real graphics card, screen 1180 x 820, mostly at 1x, some at 2x. Fresh children, recorded voice, listening and how-to cards on, service worker on.

Pictures: `/pantheon/scratch/kids-learning-app/open-world/ow-20/walk/`, called `$S` here. Points are map pixels unless "on screen". The dev site has a bar at the bottom (Dev Mode, Replay Intro, Rich/Lite) that the public site does not have.

**In short.** The coast works. Every trail goes to its end. All six word games open from their hut and from their round sign, play to a star, and bring the child back to the beach. No page error, failed request or device voice was logged in any run. No high fault was found. The main one: a quick double tap on a hut or sign opens the card and closes it again, so a fast child sees no card. The frog sign does read as the green hut's sign. The Words sign gives a child no hint that six games moved to the beach.

## Faults

| # | Severity | What | Where | See it again | Picture |
|---|---|---|---|---|---|
| F1 | Medium | A double tap closes the card it just opened. Any tap outside the card means "not now", with no quiet moment first. Standing at the Rhymes sign, two taps 300 or 450 ms apart left no card. Four quick taps on the green hut: card open at 472 ms, closed at 859 ms. Eight quick taps flip it up to 7 times. It is the same card for every game on the map, not only the coast. The day's path and the map do have a quiet moment. | `src/scenes/askCard.ts:69-70` | Stand at the Rhymes sign, tap it twice within half a second | `data/fast.log`, `data/fast2.log` |
| F2 | Medium to low | The frog sign (Picture words) reads as the green hut's sign. It stands straight before the green hut's door, green on green. Its own hut is the blue striped one. The green hut's real sign, the drum (Rhymes), is 156 px away. Tapping the green hut opens the drum card. | `src/core/lantern/homeMap.ts:579` (frog), `:577` (drum) | Look from the Word Beach sign; tap the green hut | `sheets/frog.png`, `shots/hut-2x.png` |
| F3 | Low to medium | The Words sign gives no hint that six games moved. Its card and its room show only the six that stayed. The sticker book shows the beach sign, but tapping it only makes it bob. The day's path opens the game over the plaza, so the child never sees the beach. This is as designed; it is a choice for the founder. | Room Word Tree; `src/scenes/StickerBookScene.ts:509` | See "Finding the games" | `sheets/q-a.jpg` |
| F4 | Low to medium | The barn's lit loft window is an upright square on a slanted opening. It sticks out at the top and leaves the left part dark. Same in Calm. The lighthouse windows nearly fit. | `src/scenes/HomeScene.ts:3723`; window at (4577, 1914) in `worldThings.ts:280` | At barnView, tap the loft window | `sheets/barn.png` |
| F5 | Low | In Picture words the curtains fall over all the pictures, and the word, while the child drags a word. About 1 s. The child cannot see where to drop it. Drops still count (3 of 3). | `src/scenes/activities/letters/PictureWordView.ts:90` | Drag a word in Picture words | `shots/x-drag.png`, `sheets/r.jpg` |
| F6 | Low | In Picture words, tapping a picture before a word is picked makes no sound, only a small bounce. | `PictureWordView.ts:97` | Tap a picture first | none (sound log) |
| F7 | Low | Tapping the how-to card while the guide talks makes no sound. Only the pale "Let's play!" hops, and in Calm not even that. All six games. | `src/scenes/activities/TutorialOverlay.ts:156`, `:369` | Tap the middle of a first how-to card | none (sound log) |
| F8 | Low | After Rhymes the guide stands in front of the Word Beach sign and covers part of its picture. On the way at s50p5 he also overlaps the Missing letter sign. | `homeMap.ts:577`, stand (4962, 1160) | Play Rhymes to the end | `shots/g-rhyme-time-after1.png` |
| F9 | Low | Smoke from the back oven is faint grey on brown rock. In Calm the cloths move about 2 px and the spools about 2.5 px, which is hard to see. The sounds do play. | | Tap them with Calm on | `sheets/t-full.jpg`, `sheets/t-calm.jpg` |
| F10 | Low | From the top of the cloth line the ovens are in view, but a tap beside them sends him back round by the oasis: 7.3 s. There is no link between the two trails. | `homeMap.ts:404-413` | At oasisPalm, tap the ground by the ovens | `sheets/w-north.jpg` |
| F11 | Low | The Word Beach card on the map showed a plain room with a snow window before its picture loaded. Seen once, on the first opening; not in three later runs. | `src/scenes/MapScene.ts:862`, `:1219` | Fresh child, open the card at once | `sheets/q-a.jpg`, lower middle |

The X that did not close the first how-to card at 2x in the west (west F2) is mended: it closed in 0.27 s.

## Mended after the walk (2027-01-01)

- **F1:** a tap beside the card closes it only when the card has been open for 0.7 s and the child has stopped tapping for 0.45 s; after 2.5 s any tap does. The card's two buttons never wait (`src/core/shadeQuiet.ts`).
- **F2 and F8:** every round sign stands at the foot of its own hut's steps: the frog by the blue stripes, the drum by the green hut. The big sign stands a little lower, and after Rhymes the guide no longer stands before it. A test holds that the sign nearest to a hut's steps is its own.
  Its words, when a grown-up has them on, stand on the sand under its foot: over the board they covered the frog or the guide (found in review).
- **F4:** the barn's loft window and both windows of the lighthouse light up along their painted glass.
- **F6, F7:** a picture pressed before a word is picked says its word; a tap on the how-to card gives the soft sound.
- **F9, in part:** with Calm a light comes over the cloth or the spool that was tapped. The faint smoke of the back oven stays.
- **F11:** until its picture is there, the card of a place outdoors shows plain warm ground, not a room with a snow window. Not seen again, so this is by reading the code.
- **F5 is meant:** the see-through curtain while a word is said is the listening cue of every game (ruling L15, `listen-cue.spec.ts`).
- **F3** is the founder's choice, on the review page. **F10** and the back oven's smoke are in the triage queue.

## 1. The trails, by foot

Walking only, from the tap to standing still. The child taps along the path.

| From | To | Time | Design said |
|---|---|---|---|
| Plaza | Sandbar with the post box | 23.9 s | |
| Plaza | Word Beach sign | **26.5 s** | |
| Plaza | Pink hut, end of the row | **28.7 s** | about 27 s |
| Plaza | Oasis | **18.1 s** | about 15 s |
| Plaza | Top of the cloth line | 21.4 s | |
| Plaza | Clay ovens | 29.0 s | |
| Plaza | Green hill behind the lighthouse | 31.7 s | |
| Huts | Barn view | 4.0 s | |
| Huts | South bank | 5.1 s | |
| Huts | Starfish sand | 9.0 s | |
| Green hill | Ovens, oasis, Shell Shore | 2.7, 4.3, 22.5 s | |

The first step comes 10 to 30 ms after the tap (about 150 ms where a greeting or card starts). Going north, the Shell Shore sort card opens on the way and has to be answered. He did not get stuck, and in the frames looked at he does not walk through water or things.

Dead ends: the top of the cloth line, the green hill, the pink hut and the starfish sand. At the top of the cloth line the painted stones go on to land that is still closed; a tap there gives a soft sound and a nod.

## 2. The six games

Each was played by a fresh child from its hut to the star, with one wrong try, then again from its round sign. All twelve opened. The star is counted once. Afterwards the child stands on the beach by that game.

| Game | Hut tap to card |
|---|---|
| First sound | 1.87 s |
| Rhymes | 0.72 s |
| Picture words | 1.61 s |
| Blend it (started from s50p2) | 0.96 s |
| Missing letter (started from the pink hut) | 0.58 s |
| Clap | 1.25 s |

These times include the walk. Already standing there: 0.2 s. From "go" to the game: 0.7 s. A game took 11 to 31 s, and he is back on the map 10 to 12 s after the last answer. From the Word Beach sign the yellow and pink huts are out of view.

Closed with the X half way (Rhymes, 2 points, 2x): closed in 0.2 s, no star, nothing earned, and he stands on the beach by Rhymes.

Pictures: `sheets/g-a.jpg`, `sheets/g-b.jpg`.

## 3. Finding the games, for a child who knew Picture Pond

The result is the same for all six games: First sound, Rhymes, Picture words, Blend it, Missing letter, Clap.

| Way | Found? | Taps | What happens |
|---|---|---|---|
| Sign or pin "Words" | **Not findable** | | Shows only the six games that stayed. Nothing points to the beach. |
| Day's path | Yes, if it is in today's plan | 3 (lantern, stop, play) | Opens over the plaza. After the X he is still at the plaza. I put each game in the plan myself. |
| Sticker book | No | | Shows the beach sign and the game's grey sticker when it is next. Tapping the sign only makes it bob. |
| Jump list (grown-up) | Yes | Lock, hold 3 s and sum, Jump, Letters, game | Opens in 0.1 to 0.3 s, at the beach. |
| Map, pin Word Beach | Yes | 4 from the plaza, 3 from the huts | Map, arrow, pin, the game. |

## 4. What answers

All answer 0.15 to 0.19 s after the finger goes down (a 120 ms press). The guide stays where he is.

| Thing | Full | Calm |
|---|---|---|
| Post box | Lid up, orange face looks out, 2.6 s | Face fades in |
| Lighthouse windows | Light up, 2 s. The door and tower light the nearest window. | Light up |
| Lighthouse lamp | Beam sweeps, 3 s | Glows, no beam |
| Three ovens | Smoke, 2.6 s | Smoke stands still |
| Three cloths | Flap, 2.2 s | Hardly visible (F9) |
| Oasis pool, 4 spots | Splash, 1.7 s | A ring, no drops |
| Green, purple and red spools | Each its own note, a stretch, 0.8 s | Hardly visible (F9) |
| Barn loft window | Lights up, 2 s (F4) | Same |
| Mole at s55p6 | Comes out, with its voice | Not tried |

**Look alive but do not answer for themselves:** carved dogs and figures, big shells, starfish, the rug by the ovens, the crate, stools and baskets, cacti, pink flowers, palms, boulders, foam, sea and river. He walks to the nearest path, or there is a soft sound and a nod. None is silent. A child will most likely tap the carved dogs, shells, starfish, rug and crate. The starfish are painted as pink lumps and are hard to name. The carved dog behind the Word Beach sign gives the sign's greeting.

**Fingers.** Held for 2.5 s: nothing until the lift, then the normal answer. Huts, signs and the signpost do the same; that is the rule for the whole map. Six fast taps on a thing: one movement at a time, nothing stuck. Two fingers on two signs: the last one lifted wins. A palm resting on the sea does not block a tap. Fast taps on a hut or sign: F1.

## 5. The sliding map

It opens in 0.55 to 0.76 s, at the west stop from the plaza and the east stop from the huts. Arrow and drag always end on a stop. Two fast arrow taps give one stop. A drag of 400 px moves it; 40 to 60 px, or up and down, does not. All pins and names can be read at 1x and 2x, and none sits under an arrow.

"You are here" is clear beside Word Beach. At the plaza it is partly behind Counting Cove's pin. The arrow shows the lighthouse or the mill; the design said a sign. It also carries the lantern badge, and the guide's face when the child is on the other side.

Pictures: `sheets/m1.jpg`, `shots/m-2x-huts-east.png`.

## 6. The joins

Looked at in the game at 1x from 32 places with normal tiles and the same 32 with large tiles. All coast joins were also looked at in the files. **No line, smear or doubled thing.**

| Join | Looked at | Result |
|---|---|---|
| Columns 1/2 and 2/3 | Game and files | Clean |
| Rows -1/0, 0/1 and 1/2 | Game and files | Clean |
| c3r0/c3r1, x 4988 to 5074 | Enlarged; the meter's worst piece (4.23 normal, 2.27 large) | Clean. It is the edge of the yellow and pink huts. |
| Open sea, rowing boat, jetty | Files only | Clean |

On the older land, not the coast: a fence post by the house has one rail ending in the air, near (1885, 1600), at the join c1r1/c1r2.

Pictures: `sheets/join-j-*.png` (normal), `sheets/join-js-*.png` (large), `sheets/file-joins.png`, `sheets/file-c3r0-c3r1.png`.

## 7. Offline, locked, Calm, slow

- **Offline after one visit:** works. 559 files were saved after 20 to 30 s. The start, the map, the Word Beach card, the huts, the ovens and the barn view all came up. First sound was played to its star with the recorded voice.
- **Locked to Picture Pond:** the room with its six games. A game opens, and the X goes back to the room. No book or map. Unlocked, he stands at the huts.
- **Locked to all Letters:** the letters room. **Locked to one game:** it opens by itself, with no X.
- **Calm:** see the table above. Rhymes was played to its star.
- **Slow (processor at a quarter speed, 2x):** the map is up after 16 s, against 5 to 8 s. First step 25 to 45 ms. Walking is mostly 17 to 33 ms a frame, none over 100 ms. Opening a game has one frame of 650 ms; in the game frames are about 50 ms, the longest 150 ms. All 8 presses were answered.

Picture: `sheets/k.jpg`.

## 8. When to listen, when to answer

It is clear. While the guide talks he glows and curtains hang over the answers. At "your turn" the curtains lift and the answers glow, with two notes. A wait is 0.5 to 5 s per question.

- A press too soon gives a soft sound and a bob. It is not judged.
- On a second play a press skips the explanation; only the short question is then said.
- A finger already resting on the answer when the turn comes is not judged at the lift. The next press counts.
- After 15 s the question is said again and the cue is shown again.
- Presses without a sound: only F6 and F7. A card lost to a fast tap: F1.

## Not checked

- A real tablet or phone, and a real finger.
- Sound by ear. I know which clips and notes started, not how they sound.
- Other screen sizes, the public site, the store apps, and an update from an older build.
- Two children on one device. The device's own "less motion" setting (only Calm).
- Dusk and the seasons. A slow network.
- Hard and Play modes, and higher levels (Blend it opened level 2 the second time; that was played).
- Tapping the rowing boat and the jetty.
- A day's path the app planned by itself.
- The slow run is a throttled desktop with a real graphics card, not a slow tablet.

## Clips (no sound in them)

White rings show the finger. In `$S/clips/`:

1. `1-over-the-stones-to-the-huts.mp4`, 22 s
2. `2-first-sound-from-hut-to-star.mp4`, 37 s (slightly sped up, 1.07x)
3. `3-things-that-answer.mp4`, 31 s: pool, cloths, ovens, lamp, windows
4. `4-the-map-slides.mp4`, 25 s
