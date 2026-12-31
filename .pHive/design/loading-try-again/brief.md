# Loading screen, "it did not come, press this": design brief (screen, 2 renditions)

Proposed, not signed off: nobody could be asked. Frame0 is not installed, so the renditions are working pages.
Open `r1.html` or `r2.html` with `?p=0|0.5|0.95&state=waiting|pressed|trying`; also `loading` (today), `enter`
(loading, then waiting) and `done` (the game arrives by itself). Pressing the button runs 2.4 s of trying, then settles back.
Sources: `r1.css` + `r1.frag.html`, `r2.css` + `r2.frag.html`; `build.py` puts them into the real index.html blocks.

## Recommendation: R1, "the lamp in the window"
The button sits where the child was already looking, is alone in a dimmed room, and is far from every edge.
R2 is more charming, but its button lies on fur of nearly its own colour (only the dark rim parts them), covers two
of the lanterns, sits 20 px from the edge on a phone, and blows the guide's 174 px picture up to about 450 px.

| | R1 lamp in the window | R2 the guide holds it out |
|---|---|---|
| Idea | Room goes to dusk, one big golden button lights up in the middle of the window | Guide steps forward, large, with the button in front of his belly |
| Icon | round arrow (try again) | play triangle (go) |
| Button at 1024x768 | 225 px, 246 with rim, 287 hit area | 225 px, 256 with rim, 287 hit area |
| Added bytes, minified | 2,984 (css 2,724, html 260) | 2,588 (css 2,384, html 204) |

The icons can be swapped. The triangle is probably better known to a 3 year old, the arrow to a grown-up; R1 does not
depend on either, because the glow, the ring and the button dipping by itself say "touch".

## Layout (1em = 1% of the stage's width)
- R1 button: left 39, top 17.5, 22 x 22. Halo 11 beyond it. Guide keeps his place at the lower right.
- R2 button: left 39, top 44, 22 x 22. Guide: `translate(-35em) scale(1.75)` from his feet.
- Hit area reaches 3em past the button on all sides.
- Width elsewhere: upright phone 390x844 123 px, 1600x600 190 px, 480x768 desktop window 106 px.

## Components
- `button#boot-again`, last child of the second `.boot-stage`, so it lies above `.boot-dark`. Always in the page, `display: none`.
- `.boot-base`: the button's brown edge. `.boot-face`: gold face with a felt-navy rim, raised 2.4em (R2 2.6em). Inline SVG icon.
- R1: `.boot-halo` (glow), `.boot-ring` (the ring a touch makes). R2: `.boot-ring` is the small light that circles while trying.
- The dusk is the existing `.boot-dark` layer at part opacity; nothing new is painted over the room.
- Brand colours: gold #ffd34d, amber #ffca6a, felt navy #1b2239. New shades: face #fff0b0 to #ffc83a, edge #a3621a, ring #ffe9a8.

## States (classes on `#boot`)
| State | Class | Room | Guide | Snow | Button |
|---|---|---|---|---|---|
| Loading | none | warm, bright | hops | falls | absent |
| Waiting | `boot-wait` | dusk .68 (R2 .70); lit lanterns stay readable | R1 leans to the button and back; R2 breathes | R1 fades out; R2 goes on, dim | dips by itself every 3.2 s; R1 sends out a ring |
| Pressed | `:active` | same | same | same | face goes down to its base in 90 ms and stays while held |
| Trying | + `boot-try` | half bright, .25 (R2 .45) | R1 hops again; R2 breathes | falls | stays down; R1 arrow turns, R2 light circles, 1.2 s a turn |
| Still no network | remove `boot-try` | dusk returns in .6 s | back to waiting | fades | comes up, can be pressed again. No shake, no red, no sound |
| Game arrives | `boot-done` | dusk and button gone in .2 s, then today's leaving | | | takes no taps |

## For the build
- The code that shows this and handles the press must be inline: the game's own script may be what did not arrive.
- Add `boot-wait` on `.boot-lantern`'s `animationiteration`, so the hop ends on the ground. With reduced motion there is no
  such event: add it at once. If the event has not come in 1.5 s, add it anyway.
- Ignore presses while `boot-try` is on. Show trying for at least 1.2 s even if the answer is instant, and end it on a
  whole turn (a multiple of 1.2 s), or the arrow jumps.
- `boot-done` can come in any state; leave `boot-wait` on, the CSS handles it.
- A press in the middle of R1's lean makes the guide jump up to 8 degrees into the hop. Small, not smoothed.

## Accessibility
- Accessible name "Try again" (`aria-label`), never drawn. A native button, so Enter and Space work.
- `#boot` has `aria-hidden="true"` today, which would hide the button: remove it. Everything else in it is empty `<i>`, so
  nothing else is announced. `#boot` keeps `pointer-events: none`; only the button takes taps.
- Focus: white .7em outline outside the rim. While trying, set `aria-busy="true"`; do not use `disabled`, it drops the focus.

## Reduced motion
Nothing hops, leans, turns or rings. R1: only the halo and lantern light breathe (3 s; halo 1 s while trying).
R2: the guide is simply in the middle, without the walk; the small light stands still and breathes while trying.
The face still goes down under the finger (90 ms): it answers the touch.

## Contrast
| Pair | R1 | R2 |
|---|---|---|
| Icon on face, lightest / darkest gold (from the colour values) | 13.8 / 10.2 | same |
| Face against its rim, all round it (from the colour values) | 10.2 or more | same |
| Darkest gold against the brightest spot of the dimmed room (pixels, waiting, 2 of 4) | 3.16 | 3.4 |
| Darkest gold against the usual room pixel | 7.4 | not measured |
| Face against what lies just outside the rim | under 2 (its own halo) | about 1.2 (fur) |

So the 3:1 against what is behind holds for the room in the waiting state, and at the button's edge through the navy rim.
While trying, the room is brighter and the rim alone carries it.

## Left out
No crossed-out wifi for grown-ups: the screen also appears when the network is fine and a file failed, so it could be wrong.
