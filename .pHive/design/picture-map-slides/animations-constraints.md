# Picture map slides: motion constraints

Design px (1180 x 820). "A11y 13" is rule 13 in `accessibility-constraints.md`. One stop to the next is two columns: **564 px**.
Feel: a big sheet of felt land pulled under a wooden frame. It has weight, stops where it should, and does not bounce.
"Calm" below means the child's Calm setting or the device's reduced motion (`this.still()`), asked each time a move starts.

## What moves and what stays
- **Moves as one:** land, pale land beyond, pins with plates, chips and lantern, the guide's medallion. One container, one number (`landX`).
- **Stays put:** wooden rim, paper edge, close chevron, arrows, top bar, the dimmed place behind. Nothing scales, tilts or moves at a second speed.
- Land and pins are clipped by the paper's inner edge, under the rim. Today only the land is clipped; the pins are not.
- **Pins on both stops** (the village) settle in slightly different spots on each. Keep one pin, and move it from its old spot to its new one in step with the slide (same progress, same ease). Never two copies, never a jump at the end.

## Numbers
| Moment | Normal | Calm |
|---|---|---|
| Slide after an arrow tap | 564 px, **380 ms, Sine.easeInOut**, no overshoot. Starts on the lift, does not wait for the squash | Cover fade (below), 200 ms |
| Following a finger | 1:1, no smoothing, sideways only. The first 28 px are subtracted, so the land starts from rest and does not jump | Same: the child moves it |
| Past the last stop, or along an axis with no stop | Land moves `24 * d / (d + 120)` px, d = finger travel past 28 px. Never reaches 24 | Same while held |
| Let go: on to the next stop, or back | `160 + 0.35 * distance left` ms, at most **320 ms, Quad.easeOut** | Cover fade, 200 ms |
| Let go from the give at the end | 180 ms, Quad.easeOut, no sound | Cut (under 24 px) |
| Arrow pressed (finger down) | Scale to 0.9 in 70 ms, Quad.easeOut. Held while down, back in 70 ms. The brand's button squash | No scaling: face turns `paper-edge` `#e8c88a` at once, back on lift |
| Old arrow leaves | Fades in place, 120 ms, Sine.easeOut. Takes no touch from the first frame | Goes under the cover |
| New arrow comes | At settle: alpha 0 to 1, scale 0.9 to 1, 160 ms, Sine.easeOut. Takes touch from its first frame | There when the cover lifts |
| Drag hint | Land moves **32 px** towards the next stop: 320 ms out, 120 ms hold, 420 ms back, all Sine.easeInOut. 860 ms in all | None |
| Late picture | Alpha 0 to 1, 180 ms, Sine.easeOut (as the tiles today) | Same fade |
| Lantern sway | 0 to 3 to -3 to 0 degrees, **2400 ms a swing, two swings**, Sine.easeInOut, hung from its top ring. Then it rests | Hangs still |
| Guide's medallion | The bob as today (7 px, 700 ms each way). Held still while the land moves | Still, as today |

**Cover fade:** one flat rectangle in the pale land colour `#dbe6d5`, clipped like the land, above land, pins and arrows, under the rim and chevron.
80 ms to full, swap the stop under it, 120 ms away. Not cream or white (a flash in a dark room), and never a fade of every pin on its own.

## Rules
1. **Letting go.** Measure from the press point to the lift, on the locked axis. 140 px or more goes on; less goes back. Where the finger ends counts, not how far it once went, so a child can change her mind. Speed is never read.
2. **Axis lock.** At 28 px the larger direction wins and is kept until the lift. One drag reaches the neighbouring stop at most; past it, the give.
3. **Arrows during a move.** They fade out when a drag passes 28 px or a slide starts, and come back at settle. So no pin ever runs under an arrow. Left arrow lives left, right arrow lives right; an arrow never travels across. On a middle stop (9 x 9) its picture swaps while hidden.
4. **Interrupted slide.** A finger down does not stop the land. Past 28 px it catches the land where it is (stop the tween, keep `landX`, no jump). The 140 px rule then counts from the stop the slide was heading for: a shorter drag still ends there. No queue of slides.
5. **Tap while it slides.** A tap on a pin is kept (the last one only) and its card opens at settle, if that pin is on the new stop. Any other tap on the land sends the guide nowhere: it gets the tap sound and a cream ring with a brown line, 72 px, scale 0.6 to 1 and fading, 200 ms (Calm: fade only). The chevron always works at once.
6. **After settle.** For 400 ms the spot where the pressed arrow was gives that same ring and sound, nothing else (A11y 11).
7. **Press on an arrow** never drags the land. Children will pull the arrow the way it points, which is the wrong way for the land. Lift inside it: go. Outside: nothing.
8. **Card open:** no slide, hint, arrows or sway; they return with the 160 ms fade when it goes. **One stop only:** none of this file runs, no give either.
9. **Hint.** Starts 600 ms after the sheet has settled, once per opening. Stops for good after the child's first finished drag, or after three openings (one small saved flag; if that is not wanted, once per visit). Not with a card open or with one stop. First touch: the land holds still where it is, the press is judged against the pins as drawn, and the land eases back (160 ms) after the lift.
10. **Landing for sure.** Every move ends through `glide()`'s clock backstop (`ms + 80`), or a frozen tablet stops between stops. Closing or a hidden app kills the tween; on return the land is at a stop.

## Loading
- No spinner, no shimmer. The pale land and the pins show from the first frame; a slide never waits for a picture.
- Load the shown stop first. Ask for the neighbour only after the sheet has settled, so decoding does not hit the 380 ms rise.
- A picture that arrives while the land moves is held and added at settle. Put it *under* the one already there, so the shared two columns do not blink. A failed one: the pale land stays, nothing moves, no retry on screen.

## Where a cheap tablet in Canvas mode will stutter (most likely first)
1. **Pins drawn as shapes.** Each has discs, ring, plate, text and chip, redrawn every frame; up to 16 on screen. Bake each pin into one texture at open.
2. **One clip per pin.** A mask on each pin means a clip per pin per frame. Use one mask on the one container.
3. **The paused place behind still draws** every frame under the dim. Measure it; if it costs, show one still picture of it while the map is open.
4. **Big pictures shrunk live.** Use one picture per stop near its shown size (1128 x 630, or 2x), not the full world tiles.
5. **Work mid-slide.** No new text, graphics, textures, page-state marks or saves between the first frame and settle. Set pin input once at each end.
6. **Hidden buttons** follow their controls after each frame (`a11yMirrors.ts`). Pins take no input while it slides, so theirs stay hidden.
7. Round `landX` to whole device px, or plate text shimmers. One tween for the land, none per pin. No blur, shadow filter or motion trail.
- **Test:** Canvas mode, slowed processor, 16 pins: most frames under 33 ms, none over 100 ms, and the land ends exactly on its stop. The tween runs on wall time, so a slow tablet shows fewer steps, not a longer slide. That is why it starts gently: at 30 fps a fast-start ease jumps 140 px at once.

## Where this differs from the accessibility notes, settled
| Rule | Settled as |
|---|---|
| A11y 10: a finger lifted outside goes to the nearest stop | Lifted outside is a real lift, often a swipe that ran off the edge: use the 140 px rule with its last known place. Nearest stop only when the touch is **taken away** (system gesture, app hidden) |
| A11y 11: a small squash on the guarded spot | Bare land has nothing to squash: the ring in rule 5 does that job, seen with the sound off |
| A11y 24, 34: presses held, kept or answered | Pin presses are kept, ground presses are answered. A kept ground press would close the map by surprise |
| A11y 33: a fade of about 120 ms | 80 + 120 ms, as the land must go and come. The 120 is the part that shows the new stop |
| A11y 35: the hint never moves a pin under a finger | Kept: the land freezes on touch. The land moves away from the arrow, so the gap to it only grows |
| A11y 23: focus goes to the arrow that leads back | Kept, at settle. Until then the pressed arrow's hidden button stays, or the general rescue takes the focus first |
| Brand: the lantern sways for ever | Here it rests after 4.8 s (WCAG 2.2.2: moving by itself for under 5 s). Only one lantern shows: on the pin if its stop is open, else on the arrow |
