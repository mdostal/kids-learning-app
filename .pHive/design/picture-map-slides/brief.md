PROPOSAL, not signed off: nobody could be asked.

# The picture map slides: design brief (screen, 2 renditions)

Frame0 is not installed; the renditions are working pages at 1180 x 820, in `/pantheon/scratch/kids-learning-app/open-world/ow-16/design/`.
Open `r1.html` or `r2.html` from disk with `?stop=east`, `calm=1`, `press=1`, `stops=1`, `hand=left`, `lantern=<sign id>`, `grid=9`,
`drag=282` (half way), `still=1` (no entrance, no hint). Sheets: `v1.jpg` and `v2.jpg` here.
`art.py` cuts the pictures, `settle.js` is the game's pin settling plus arrows, `test.mjs` and `contrast.py` check and measure.
Rules come from `accessibility-constraints.md` (A11y) and `animations-constraints.md` (Motion); this brief does not repeat them all.

## Recommendation: R2, the round window
| | R1 the signpost arm | R2 the round window |
|---|---|---|
| What | a wooden arrow board nailed across the sheet's side edge | a knitted round window hung by a cord from the top of the frame, with a cream arrow pointing off the sheet |
| Shows the land by | the picture of a sign that stands over there | a painted piece of that land, its landmark standing out over the knit: lighthouse (east), water mill (west) |
| Strong | the whole thing is an arrow; no new picture per stop | shows a place, not a game; the top buttons' knit says "press me" |
| Weak | the sign looks like one more pin, so a child may expect a game to open | one small picture for each stop (about 7.5 KB) |

**Would a 3-year-old see that there is more land?** Likely: the lighthouse is not on this stop, and the arrow breaks out of the frame.
After the slide the same lighthouse stands on the land, big and with no pin on it. **And find the way back?** Likely: the window is now
at the other side, shows the mill, and the village is still in view. This is a judgement, not a test with children.

## Where the arrow can sit (the finding that decided both)
Both arrows sit at the same height because stop east leaves no choice. With a 132 px wide arrow on its left edge, pins settle cleanly
only with the arrow's middle between about y 224 and 248. Much higher or lower, pins touch. So the two differ in mount and make, not in height.

## Exact boxes (design px: left, top, right, bottom; the box is the touch area)
| | R1 | R2 (build this) |
|---|---|---|
| Right arrow | 1034,178,1166,294 | **1030,178,1166,294** |
| Left arrow | 14,178,146,294 | **14,178,150,294** |
| Up, for 9 x 9 | 494,148,626,264 | 502,146,618,282 |
| Down, for 9 x 9 | 839,678,971,794 | 872,658,988,794 |
| Size on 1024 x 768 | 115 x 101 | 118 x 101 |
| Lantern disc, middle inside the box, 48 across | right 14,102; left 118,102 | right 14,103; left 122,103; up 12,116; down 12,22 |

R2 from back to front, measured inside its box:
| Part | Right arrow | Left arrow | Up / down |
|---|---|---|---|
| Cord and peg (not pressable, stays put) | peg at x 1087, y 138 | peg at x 93, y 138 | none |
| Ring picture, 140 x 140 with its shadow | middle 57,58 | middle 79,58 | middle 58,78 / 58,58 |
| Land picture, same size and place | same | same | same |
| Arrow tab, 52 x 76 (up and down 76 x 52) | left 84, top 20 | left 0, top 20 | 20,0 / 20,84 |
| Lantern disc, only when it leads to today's place | as above | as above | as above |

The lantern on a **pin**: disc 44 across, middle 26 left and 42 above the pin's middle, lantern 34 high; cream with a 3 px brown line.
On the **arrow**: disc 48, lantern 37 high. Farther out on the pin does not work: Hanukkah then no longer fits between its neighbours.

## Pins (settled; two-digit stars on every pin; chevron right and left both kept free)
| | West stop | East stop, R2 |
|---|---|---|
| Least gap pin to pin / to arrow / to chevron, for the lantern on any pin | 4 / 50 / 65 | 5 / 17.5 / 8.5 |
| Furthest a pin stands from its sign | 60 | 101 (Whisper Woods, moved right to make room) |

West: christmas 636,360; hanukkah 770,366; kwanzaa 878,399; letters 468,548; sounds 302,554; words 467,697; writing 468,398; mail 602,509;
numbers 725,548; shapes 751,697; woods 719,210; shore 1052,408; maker 875,548; calm 340,354; house 1063,569; painting 135,523.
East: christmas 91,399; hanukkah 225,361; kwanzaa 333,396; numbers 123,548; shapes 173,697; woods 248,210; shore 467,408; maker 273,545;
house 501,569; word-beach 1067,547. Without a lantern; with one, the pins round it shift a little.

## Art and crops (2x, WebP; all cut from the game's own pictures, none generated)
| Picture | From | KB |
|---|---|---|
| `art/ring.webp` 280 x 280 | `ui/hud/map.png`, knit only, shown 98 across; cream felt line from `places/sky-medallion.webp`; 3 px `#3a2415` outside | 12.0 |
| `art/win-east.webp` 280 x 280 | `stop-east.jpg` (2752 wide), middle 2328,420, radius 122; lighthouse cut out by hand | 7.4 |
| `art/win-west.webp` 280 x 280 | `stop-west.jpg`, middle 461,750, radius 124; mill cut out by hand | 7.6 |
| `art/tab-right`, `tab-left` | cream felt, brown line, chevron baked in | 3.8, 3.9 |
| the same with `-p` (pressed in Calm) | face `#e8c88a` | about 4 each |
| R1: `art/board-*.webp` 312 x 280 | wood wall of `places/dress-up-house.webp`, lightened, with a cream felt face | 7.4 to 8.2 each |
R2 adds about 39 KB for two stops, then about 7.5 KB a stop. The cord is drawn. Lantern: the SVG already in the game.

## States and motion
| Moment | Normal | Calm or reduced motion |
|---|---|---|
| Press | ring, land, tab and lantern to 0.9 in 70 ms; the cord stays | tab turns `#e8c88a`, no size change |
| Tap | land slides 564 px in 380 ms, Sine.easeInOut; old arrow fades 120 ms, new one comes at settle in 160 ms | pale cover 80 ms in, 120 ms out |
| Drag | land follows after 28 px; 140 px or more goes on, less goes back; at the end it gives less than 24 px | follows the finger; the settle is the fade |
| Today's place on another stop / on this stop | lantern on the arrow / on the pin, never both; two slow swings, then still | hangs still |
| Hint, once | 600 ms after opening the land moves 32 px and back, 860 ms | none |
| Second tap where the arrow was, 400 ms | cream ring and tap sound, nothing else | ring fades only |
| Place card open | arrows gone, no slide | same |
| One stop | no arrow, lantern, drag or hint: as today | same |

## Contrast (measured)
| Pair | Result |
|---|---|
| Brown line and cream together against the land behind the arrow | worst pixel 3.63; middle 6.05 (west), 10.14 (east) |
| Brown line alone / cream alone, share of land pixels at 3:1 | 92 and 94% / 24 and 10%: keep both |
| Chevron on cream / on the pressed face | 12.7 / 8.7 |
| Lantern red / its dark rim on cream | 4.06 / 9.36 |
| Without colour at 1024 x 768 | the disc and lantern shape still show which arrow (last panels of the sheets, judged by eye) |

## What the build must know
- Feed the shown stop's arrow boxes into `settle()` with a 16 px gap, and count the lantern disc in `pinBoxes`. Settle each stop by itself.
- `settle()` keeps clear of the globe (`GEO.open`, 96,184), which children never see. It lies under the left arrow: leave it out when hidden.
- `settle()` can turn for ever on tiny fractions; the mock ignores moves under 0.02 px and then ends in about 50 rounds.
- `guideMarkerAt` must keep off the arrows too. The mock puts the guide at 719,469 (west) and 230,479 (east) when he stands in the village.
- Bake ring, land, tab and lantern into one texture per arrow. Keep the cord outside it, so it does not shrink on a press.
- The focus ring fits: the box ends 14 px from the screen. Focus goes to the way back after Enter. Names: "See the beach side", "See the orchard side".
- If a land picture is missing, the ring shows plain navy felt and the cream arrow still works.
- During a slide, pins of two stops may pass over each other for a moment (Paper Porch's stars over Christmas). At rest nothing overlaps.

## Checked in headless Chromium with touch events, both pages
Arrow there and back, cancel by sliding off, short and long drag, drag from a pin, the give, a touch taken away, a resting palm, a pin
tapped while it slides, the second tap, Enter and focus, hint once, Calm, one stop, four arrows. All passed.

## Open points
1. **9 x 9 needs its own work.** Four arrows fit on today's two stops. But half-screen steps up and down cut through the crowded village:
   on those trial stops pins overlapped in the mock. Choose the up and down stops, or fewer pins there, before that land opens.
   The left, up and down pictures in the mock are stand-ins.
2. Up and down arrows are not in the middle of their sides (x 560 and 930), as Whisper Woods, Word Tree and Shape Shop stand there.
3. Word Beach's ring colour is a guess (sand). Not tried: real tablet, Canvas mode speed, a screen reader, children.

## Revised after the design review (2027-01-01) — this section wins where it differs from the text above
Review: `.pHive/audits/design-review/2027-01-01T143500/report.md`. Built in ow-16 (`src/scenes/mapSlider.ts`, `src/core/lantern/mapSlide.ts`, `mapPins.ts`).
- **Opening:** the map opens on the stop whose middle is nearest the child. Every stop shows the guide's marker, or the arrow towards him wears his
  face: cream disc, 48 across, middle 24,24 (right arrow) or 112,24 (left), "you are there" in its name.
- **Lantern on an arrow:** middle 24,92 (right) and 112,92 (left), wholly inside the touch box. Both discs can show at once.
- **The guide and names:** he stays under the plates, and where the map slides at most 8 px of his rim may lie under a name.
- **One finger has the land:** once it drags, every other finger that is down is spent. No card opens while the land moves; a pin pressed then opens at rest.
- **Pins:** the east stop settles from where the west stop's pins were, so shared pins hardly wander. A pin that stands on one stop only fades
  over the 30% of the way next to the stop that has it not. Measured again in `tests/unit/mapSlide.test.ts`, for the lantern on any pin.
- **One thing moves at a time:** sheet, then hint, then the lantern's two swings. The guide does not bob while the land moves.
- **Hint:** at most three openings in all, and never again after a finished drag (`kla.mapHint`). A finger during it sends the land home in 160 ms.
- **Late picture:** the sheet beside is asked for once the map has opened; one that arrives during a move waits for rest, then fades in over 180 ms.
- **Focus:** today's place first, then pins from left to right, other arrows, "Back to play". After a move the focus is on the way back and a
  polite status line says where the map is. In Calm the new arrow is there as soon as the cover is full, and a press on it counts.
- **Mill:** cut again on pale ground, lighter, its wheel clear of the tab.
