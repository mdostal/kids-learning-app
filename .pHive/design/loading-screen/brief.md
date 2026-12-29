# Loading screen: design brief (surface: screen, 3 renditions)

Text layout specs; Frame0 is not installed. Brand: `.pHive/brand/brand-system.yaml`.

## Job
A child of 3 to 7 who cannot read sees that something nice is coming and how far along it is (1 to 30 s).
Before: native start picture, flat navy #1a2f4e, guide's face centred. After: the snow village from above, by day.

## Shared rules
- Inline in `index.html`, under 40 KB with picture data. Picture budget about 28 KB of base64.
- No words, sound or taps. `aria-hidden="true"`, `pointer-events: none` (as now).
- Stage: a 100 × 100 vmin square centred in the window; only backgrounds bleed past it. So wide, upright, phone and
  quarter-turned pages all show the whole scene. (x, y) below are vmin from the stage's top left.
- Only `transform` and `opacity` animate. No flashes; no idle cycle faster than 0.8 s.
- Hooks: `.boot-lantern` is animated from the first frame (inline CSS, no script); `.boot-bar` is the progress element.
- Progress reads only `--boot-progress` (0..1). Fill: `transform: scaleX(var(--boot-progress))` or `translateX`,
  `transition 0.25s ease-out` (no overshoot). Today's fill animates `width`; that must change.
- Step k lights only at its threshold t: `opacity: clamp(0, calc((var(--boot-progress) - t + .001) * 1000), 1)`.
  Never early, never back. No minimum-width fill: 0 % looks empty.
- Hand-over fits the current 300 ms fade (`bootScreen.ts` FADE_MS); anything longer needs that constant changed.
- Start: the background is navy #1a2f4e in the first frame, so it follows the native picture without a jump
  (today's #bfe8ff does not). Set the page's first paint to match.

## Contrast and accessibility
- Lit against unlit: at least 3:1 (gold #ffd34d on #3f4d63 passes; verify painted colours in the build).
- Also differ in shape or size: unlit is a small hollow outline; lit is filled, 1.25× larger, with a halo.
- Progress marks against their surroundings: at least 3:1. Give each a dark #1b2239 rim so snow cannot swallow it.
- The count of lit things is readable in a still picture; no colour-only, motion-only or sound-only meaning.
- Reduced motion (`prefers-reduced-motion`): no travel, sway, hop or zoom. Steps fade in over 0.2 s. `.boot-lantern`
  keeps a slow halo breathe (opacity 0.7 to 1, 2.4 s) so the screen is visibly alive. The grown-ups' Calm
  setting is not covered unless inline script reads it.

## A. Lamp path (side view, dusk)
Layout: sky gradient navy to #313e65 (full bleed); snow hill from y 68 down (full bleed); five wooden posts at
x 12, 27, 42, 57, 72, base y 72, height 20; cottage at x 80 to 98, y 45 to 74; path at y 76, x 6 to 88;
guide 16 tall, starting at x 2.
Layers, back to front: sky, hill, cottage (dim window, door-glow layer), path (`.boot-bar`: footprint track plus a
gold fill scaled from the left), posts (unlit cap plus lit overlay plus halo), guide. All CSS and inline SVG, about 12 KB.

| progress | picture |
|---|---|
| 0 % | five dark lamps, guide left of the first, window dim, path empty |
| 25 % | lamp 1 lit, guide under lamp 1, path a quarter gold |
| 50 % | lamps 1 and 2 lit, guide at lamp 2, path half |
| 75 % | lamps 1 to 3 lit, guide at lamp 3, path three quarters |
| 100 % | all five lit, guide at the door, window and door glow |

Thresholds .2, .4, .6, .8, 1. The guide's place steps with them (0.25 s slide with an arc).
Idle: `.boot-lantern` is a hand lantern the guide carries, swaying ±5° (1.1 s); the guide breathes (scaleY 1 to 1.03,
2 s). Gentle hops in place every 2.4 s. It never walks forward while the value stands still.
Hand-over: door halo scales up (transform) while the screen fades to the village, 300 ms.
Reduced: the guide cross-fades between lamp places.
Risks: a dusk side view does not match the day top view, so the end is a change of scene; an SVG guide may look
flat beside the painted one (a small cut-out raster costs 6 to 10 KB); five posts are about 8 vmin wide at most,
small on a phone but still countable.

## B. The village wakes (the game's own view, at night)
Layout: a small webp of the game's first frame without HUD, `cover` cropped with the same anchor as the game's
camera; a navy wash over it; five lanterns round the ring path (about x/y % of picture: 30/68, 30/45, 50/36, 70/45,
70/68), each 9 vmin; guide at the game's standing spot (about 50 %, 32 %), 18 vmin. Upright or narrow windows
keep the lanterns inside the stage square, not fixed to the picture.
Layers: picture (soft, about 480 × 334, about 24 KB), navy wash, light pools (radial gradients), `.boot-bar`
(container of the five lantern steps plus a dotted ring trail between them), guide, `.boot-lantern` on the guide.

| progress | picture |
|---|---|
| 0 % | village dim under navy (wash .70), five unlit lanterns, guide with a lit lantern |
| 25 % | lantern 1 lit with a warm pool, wash .58 |
| 50 % | lanterns 1 and 2 lit, wash .45 |
| 75 % | lanterns 1 to 3 lit, wash .33 |
| 100 % | five lit, wash 0: the daytime picture |

Wash opacity = `calc(.7 - .5 * var(--boot-progress))` until 1, then fades to 0. The next unlit lantern has a
soft outline ring so the child sees what comes next.
Idle: guide's lantern sways (1.1 s); light pools breathe (opacity .85 to 1, 2.2 s, out of step); 6 to 8 snowflakes
drift by `translate`. No lantern lights without progress.
Hand-over: wash and pools fade, then the screen cross-fades to the live game, 300 ms. The guide should land on
the live guide's spot.
Reduced: no snow or sway; wash and pools change by opacity only.
Risks: alignment. The game's framing depends on window shape and saved place, so the guide or houses may jump
(double image) on some screens and for a returning child elsewhere in the world; a soft picture stretched to a
tablet looks blurry (the wash hides it until the end); tightest on the 40 KB limit; the picture must be re-made
when the village art changes; wash plus full-screen layers cost some fill rate on slow devices.

## C. Frosty window (cosy cottage, looking out)
Layout: warm wood wall (full bleed, #8a5a2e / #7a4a2a); window 76 × 76 vmin at x 12, y 8; 2 × 2 panes, each
34 × 34, wood bars 4; a lantern on the sill at x 18, y 82, 14 tall; guide peeks from the lower right pane edge, 22 tall.
Layers: lit village (small webp, about 18 KB, or CSS and SVG), guide, frost (`.boot-bar`: four pane overlays),
window frame and bars, wall, sill, lantern (`.boot-lantern`).

| progress | picture |
|---|---|
| 0 % | all four panes frosted white, lantern lit on the sill |
| 25 % | top left pane clear |
| 50 % | top two panes clear |
| 75 % | three panes clear; guide appears outside |
| 100 % | all clear, guide waves, window opens |

Each pane's frost fades from 1 to 0 across its own quarter (`opacity: clamp(0, calc(q - p * 4), 1)`), so progress
is continuous; the four pane pips on the sill fill at .25, .5, .75, 1 to give the shape cue.
Idle: lantern flame sways and halo breathes (1.1 s); snow falls outside; frost sparkles drift slowly.
Hand-over: window group scales up about 1.5× and fades with the wall over 300 ms, onto the game.
Reduced: no zoom or snow; frost fades; cross-fade out.
Risks: frost half-faded is hard to read as progress and white-on-snow is under 3:1, so the sill pips are required;
"waiting indoors" is a new scene the game never shows; the waving guide arrives late, so little happens early in
a 30 s load; the zoom may not fit 300 ms smoothly.

## Comparison
| | A | B | C |
|---|---|---|---|
| progress clearest to a non-reader | best | good | weakest |
| continuity into the game | weak | best | fair |
| weight and build risk | lowest | highest | medium |
| screen-shape safety | best | weakest | good |

## Checks for the build
`tests/e2e/boot.spec.ts` needs `.boot-lantern`'s computed transform to change within 300 ms (so the transform sits on
that element itself) and `.boot-bar` to have a size while progress rises. Add: reduced-motion, upright, phone and
quarter-turned screenshots at 0 and 50 %; total inline size under 40 KB.

## Built (t-126): C, improved
Where this differs from the C spec above, this wins. The guide stands inside, at the window's lower right, facing the child, 25 em wide.
The four marks are lanterns on a cream board with a wooden rim (unlit small, dark and grey; lit 1.4 times larger, amber, glowing) at
.235, .47, .705 and .94. Panes clear top left, bottom right, bottom left, top right. The first frame is the native start picture's navy
with the guide in the middle; the room lights up and he hops to his place in 0.8 s. At the end the window grows into the game's
rectangle in 0.3 s and its view is the opening clip's first frame. Touchpoints 1 and 2 (choosing, sign-off) were made by the builder
from the panel's scores, because nobody could be asked.
