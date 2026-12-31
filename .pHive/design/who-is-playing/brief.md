# "Who is playing?" (t-129): design brief (screen, 2 renditions)

PROPOSAL, not signed off: nobody could be asked. Frame0 is not installed; the renditions are working pages at 1180 x 820.
Open `r1.html` / `r2.html` with `?n=2|3|4`, `&press=1`, `&calm=1`, `&still=1` (no entrance), `&kids=bear,cat`, and for R2 `&felt=` (today's animals).
`art.py` cuts the pictures, `who.js` lays them out, `shoot.mjs` makes the sheets, `contrast.py` and `check.mjs` measure.

## Recommendation: R1, the cabin
The room is quiet and darker than the badges, so the badges are the first thing seen. It is the same kind of wooden cabin as the
loading screen, and it needs no new painting. R2 follows the loading screen without any seam and costs nothing to
load, but its village is soft (a 620 px picture) and busy, and it only pays off once the animals are repainted.
Felt animals can later go into R1's seats with no change of layout.

| | R1 the cabin | R2 in the clearing |
|---|---|---|
| Place | cabin; badges in a row on the floor, guide on the little chair | the loading window's own view; badges in an arc round the guide on a snow mound |
| Seat | cream felt with peach braid and bow | navy felt with teal knit rim, as the top bar's buttons |
| Animals | today's | felt heads, PLACEHOLDERS made with a filter |
| Added download | 52 KB (room 41.1, ring 11.3) | 0 KB with today's animals; felt heads extra, not measured |

## Layout (design px; box = left, top, diameter of the touch circle)
| | R1 | R2 |
|---|---|---|
| 4 | 98,567 / 360,567 / 622,567 / 884,567; 210 | 71,391 / 343,541 / 619,541 / 891,391; 219 |
| 3 | 162,538 / 472,538 / 782,538; 248 | 118,418 / 468,533 / 818,418; 245 |
| 2 | 258,507 / 648,507; 285 | 150,430 / 750,430; 280 |
| Animal picture for 4 / 3 / 2 | 188 / 223 / 256 | 196 / 219 / 251 |
| Smallest gap, 4 / 3 / 2 | 52 / 62 / 105 | 57 / 123 / 320 |

- Use a circle hit area of the diameter above. R1's cream rim is drawn 5 px outside it.
- One badge, back to front, S = ring picture's size (R1 228 / 270 / 310, R2 250 / 280 / 320): floor shadow; cream rim circle
  (R1 #fff3d6, 5 px out; R2 #fffdf6, 3.5% out); animal at .825 S (R2 .783 S); ring at S; big-kid mark.
- Big-kid mark: .4 of the animal's size, centre at +.335 of the touch diameter right and down, above the ring.
- Guide R1: box 497,199, 212 x 265 (one 256 x 320 plush cell), feet on the red chair seat at 603,455; small seat shadow 92 x 14.
- Guide R2: 264 x 330 for 3 and 4 with feet at 590,425; 312 x 390 for 2 with feet at 590,610; snow mound under him.
- R1 room: over the picture a #1b2239 rectangle at .24, then a warm glow 760 x 560 at 603,330 (#ffca6a, .5 to 0).
- R2: over the view a #e6eefb rectangle at .42.

## Art and crops
| Picture | From | Crop / change |
|---|---|---|
| `art/room.webp`, 1652 x 1148, 41.1 KB | places/dress-up-house.webp (292 KB, 2360 x 1640) | whole picture, smaller, q70. Do not load the original here |
| `art/ring-cream.webp`, 256 x 256, 11.3 KB | places/sky-medallion.webp | centre 128,127.5, radius 99 cut out; the bow is kept |
| `art/ring-navy.webp`, 224 x 224 | ui/hud/map.png | centre 111,110, radius 80 cut out. In the game the badge can simply lie on map.png, which is loaded: 0 KB |
| `art/view.webp`, 620 x 431 | the loading screen's picture, already inside index.html | whole |
| `art/snow1.png` | props/home-props.webp, loaded with the map | frame 1 (192, 0, 192, 192) |
| `art/guide-wave.png` | plush/lantern.webp, loaded with the map | cell 2,1 (512, 320, 256, 320) |

The rings are 224 and 256 px pictures shown at up to 640 device px on a 2x tablet, so the braid is a little soft. See the cut-outs on the sheets.

## States and motion
| Moment | Full motion | Reduced motion or Calm |
|---|---|---|
| Enter R1, 380 ms | room and guide start at 2.1x on the cabin window (830,264) and step back, fading in over the first 133 ms | room fades in, 200 ms |
| Enter R2 | the view is already there; the haze should fade in over 200 ms (the mock shows it at once) | same |
| Badges, both | .7 to 1.04 to 1 and fade in, 260 ms, 40 ms apart, 380 ms in all | fade in, 200 ms, together |
| Asking | the guide waves; the line starts; badges take taps from the first frame | he stands in the wave pose or the still one |
| Tap | tone; badge to 1.12 and back, 90 ms each way; amber glow behind it | glow only, no size change |
| Pick | 180 ms after the FIRST tap; more taps change nothing | same |
| Leave, 220 ms after the pick | other badges fade in 120 ms; R1's room goes to 1.5x toward the window and fades; R2's fades; the chosen badge stays put and fades last | everything fades, 220 ms |

Badges never move with the room, so a tap during the entrance lands. No idle hints or loops.

## For the build
- `pick()` stops this scene and then restarts the map. For the fade, keep this scene on top until the map's CREATE event, then fade
  220 ms and stop. Take no input meanwhile. The mock fades to plain navy, not to the map.
- From reading the code, not from a run: HomeScene calls `holdBoot()` and waits 300 ms on its own clock for the opening clip, but this
  screen pauses HomeScene, so the clip may never start. The loading screen would then cover this one until its 1.5 s limit, while the
  guide is already asking. Release it when this scene is drawn. The restart also finds the arrival marked as played, so brothers and
  sisters may never see the opening. Please check both.
- The guide may be another character, in clothes. `Tex.Guide` is one still picture; the wave needs the live puppet (`PuppetView`, `wave`),
  or keep the still picture with its feet on the same point.
- Nobody is chosen yet, so whose Calm counts? Proposal: calm if the device asks for it or if any child on the tablet has Calm on.
- `textures.ts` draws the badge SVGs at 120 x 120 and the big-kid mark at 48 x 48. Here they show at up to 256 and 102 px, twice that on a
  2x screen, so they would blur. Load this screen's own copies of the 2 to 4 badges at 512 and the mark at 208 (same SVG files).
- Load the room and ring only when there is more than one child. If either is missing, show the badges on plain wood brown.

## Contrast (measured on the pictures, 4 children, 40 points round each badge, the big-kid mark left out)
| Edge | Worst | Middle |
|---|---|---|
| R1 cream rim against the room (rug, boards, shadow) | 3.55 (on the red rug) | 6.3 |
| R2 teal braid against its own cream rim, from two sampled colours | 3.0 (light stitch) | 5.0 (usual stitch) |
| R2 teal braid against the scene behind the rim | 1.36 (in the shadow under the fox) | 3.6 |
| R2 cream rim against the snow | 1.0 | 1.2 |

R1 meets 3:1 all round. R2 only does so inside its own two-colour edge, never by the rim against the snow.
Pressed and entrance moments were not measured.

## Accessibility
- Keep the mirrors as they are (child's name, else the animal's name; modal; order left to right, which is also R2's visual order).
- Focus ring: outside the rim, white with a navy line. Animal, ground colour and place in the row are three separate cues.
- R1's bow covers the tips of the bunny's ears a little; the animal still reads.

## Left out
Names under the badges (no words); a "new child" button (that is for grown-ups); the last player shown bigger (it would push children
to the wrong badge); idle bounces; a change to the badges in the top bar or the grown-ups' page.
