# The loading screen: design note (t-126)

Founder, 2026-12-28: regenerate the loading bar and its animation so they match the rest of the app, through Ariadne and the brand checks.

## What was wrong
A flat drawn lantern over a plain yellow bar on light blue: no plush, no wood, no snow. The native start picture before it is navy with the guide's face, so the app opened navy, jumped to light blue, then jumped to the painted village.

## Three ideas, judged
Working pages with real motion, watched by the 30 written personas of `ariadne-ui-overhaul`. **They are written judges (a model playing adults), not children.**

| | round 1 | round 2 |
|---|---|---|
| today's screen | 5.16 | |
| A: lamp path from the side | 6.74 | |
| B: the village wakes, then the guide walks past the lamps to the door | 7.12 | 7.22 |
| **C: frosty window** | **7.48** | **7.61** |

Built in the game: **7.72** (lowest single persona 5.33; the old screen's lowest was 2.67).

C won both rounds: the guide stays big enough for a phone, the steps can be counted, and the end is the best hand-over, because the view through the window IS the first picture of the game's opening clip.

## What the child sees
1. **First frame:** navy, exactly the native start picture's `#1a2f4e`, with the plush guide in the middle, his lanterns glowing.
2. He hops to his place beside a wooden window as the room lights up (0.8 s).
3. Frost covers four panes. As the game loads, one pane after another clears and shows the snow village. When a pane is clear, its little lantern on the sill lights: bigger, warm, glowing.
4. While a number stands still, the guide bobs, his light breathes and snow falls outside. Nothing pretends to be progress.
5. When the game is ready the window grows until its view fills the game's own rectangle, and the opening clip starts from that same picture.

## Rules it holds
- Inline in `index.html`, under 40 KB with its pictures, so it needs no other file. No outside request.
- Moves only by transform and opacity, so a busy main thread does not stop it.
- Progress is `src/core/boot.ts`, unchanged: real steps, never back. A pane clears over 23.5 % of it, so the last lantern lights at 0.94, when every file has arrived (0.95) and not before.
- Sized by its container (container units, with window units for iOS 15), in the rectangle the game will use, so a page turned a quarter turn, an upright window and a phone all work.
- Reduced motion: no glide, hop, snow or growing window. Panes and lanterns still fade.
- No words, no sound, nothing to tap (`pointer-events: none`, `aria-hidden`).
- Lit and unlit differ in size, glow and light, not in colour alone.

## Files
`tools/boot/make-boot.py` cuts the pictures from the game's own art and writes the block between the `boot:start` and `boot:end` marks of `index.html`. No new art was made.

## Not in this item
Other old-looking waits are listed with a recommendation in `docs/dev.md` ("The loading screen").
