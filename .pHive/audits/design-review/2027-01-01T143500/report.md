## Work Report: Design Review — 2027-01-01 14:09

Target: design. Rendition 2, "the round window", two stops side by side. Merged from step 1 (accessibility), step 2 (motion) and step 3 (design critique). "A11y n" and "Motion n" are finding numbers in those two critiques; "new" comes from step 3.

## Findings

### Blocking
- `brief.md`:States and motion, `map.js`:guideAt — (new) **The child disappears from the map on the other stop.** Standing at Painting and looking east, or at Word Beach and looking west, no guide medallion is drawn and nothing says which way he is. 7 of the 16 west places (Cloud Meadow, Doodle Path, Painting, Reading Cabin, Letter Garden, Word Tree, Paper Porch) stand on stop west only, so this is an everyday case. It breaks "always find themself". Fix: when the guide is not on the shown stop, the arrow towards him wears his face in a 48 px cream disc with a 3 px brown line, at the upper inner corner of the arrow (middle 24,24 in the right arrow's box, 112,24 in the left); the lantern stays at the lower inner corner, so both can show. Add "you are there" to that arrow's name. Also write the opening rule into the brief: the map opens on the stop whose middle is nearest the child (it is only in `context.md`). Tried on the page at 1024 x 768: both discs read, and lighthouse, mill and chevron stay clear. [severity: blocking] [domain: design]
- `map.js`:lift, `brief.md`:Checked — **A resting palm counts as a tap** (A11y 1). Lifting a palm from a pin during or after another finger's drag opens a place card, even between stops; on bare land in the game the guide would leave and the map close. Fix: once one finger owns a drag, every other finger already down can no longer tap, and any pin squash under it is released; refuse a card during a drag. [severity: blocking] [domain: accessibility]

### Significant
- `brief.md`:Exact boxes — **The arrow's lantern disc sticks out of the touch box** (A11y 2, 3). About 10 px at the side and 11 px below are dead to touch, and on stop east it comes within 7.5 px of Whisper Woods. Fix: move the disc inside the box, middle 24,92 (right arrow) and 112,92 (left arrow). That also keeps the 16 px gap without changing the box given to `settle()`. [severity: significant] [domain: accessibility]
- `map.js`:draw order, `brief.md`:Pins — (new) **The guide is half tucked under a name plate in the village.** His medallion is the smallest round thing there (64 px against 96 px pins) and is drawn below the pins; at the brief's own spot on stop west (719,469) Hanukkah's plate covers 17 px of his top, antennae included. Fix: draw him above pins and plates, and make `guideMarkerAt` refuse any spot where his 64 px disc touches a plate or chip, rather than only costing it; if none is free, let him cover the plate's edge. [severity: significant] [domain: design]
- `map.js`:cover and arrowsCome, `brief.md`:States, Calm — **In Calm, focus is lost during the change and the new arrow is dead at first** (A11y 5, Motion 5). Focus drops to the page for about 120 ms, and a tap before about 220 ms gets no answer. Fix: build the new arrow once, when the cover is full; move focus to it in that step; keep a press on it until settle; do not rebuild it at settle. [severity: significant] [domain: accessibility, motion]
- `brief.md`:What the build must know — **Focus order is jumbled and not specified** (A11y 4). On stop west the lantern arrow is 17th of 18. Fix: lantern pin or lantern arrow first, then pins left to right, other arrows, "Back to play". [severity: significant] [domain: accessibility]
- `map.js`:openCard, closeCard — **No focus ring after a place card is opened or closed by keyboard** (A11y 6). Fix: show the ring whenever the last input was the keyboard. [severity: significant] [domain: accessibility]
- `brief.md`:What the build must know — **Status line and focus during a slide are missing** (A11y 7). Fix: add one polite status line after settle ("The beach side"), and "no pin takes focus while the land moves". [severity: significant] [domain: accessibility]
- `brief.md`:What the build must know (last line) — **Paper Porch covers Christmas's name, then pops out at settle** (Motion 1). Fix: fade pins that belong to one stop only with the slide's progress: gone over the last 30%, in over the first 30%. [severity: significant] [domain: motion]
- `brief.md`:Pins, `settle.js` — **Shared pins crawl over the land during a slide** (Motion 2): Whisper Woods 93 px, Christmas 43, Counting Cove and Maker Barn 38. Fix: start stop east's settling from stop west's settled spots moved 564 px; redo the measured table after the lantern disc has moved. Whisper Woods stays near 93, as the arrow forces it. [severity: significant] [domain: motion]
- `map.js`:startHint, stopHint — **An interrupted hint leaves the land 17 to 22 px off its stop** (Motion 3). Fix: every way out of the hint eases the land home in 160 ms (a cut under a card) and counts as a move, so no second tween runs against it. [severity: significant] [domain: motion]
- `brief.md`:States and motion — **No state for a late land picture** (Motion 4). Fix: load the neighbour after the sheet settles; hold a picture that arrives mid-move until settle; lay it under the one already there; fade it in over 180 ms, Calm too; never delay the slide. Load the small window pictures with the map's own art. [severity: significant] [domain: motion]
- `brief.md`:States and motion — **Opening has too much moving at once** (Motion 6). Fix: one at a time: sheet, hint, then the lantern's two swings; lantern still while the land moves or a card is open. [severity: significant] [domain: motion]
- `brief.md`:States and motion, Hint — **The hint's stopping rule is missing** (Motion 7). Fix: stop for good after the first finished drag or three openings, kept in one saved flag. [severity: significant] [domain: motion]

### Cosmetic
- `art/win-west.webp` — (new) **The mill reads much weaker than the lighthouse.** Brown wood on dark teal and brown, cut by the cream tab, is a small dark blob at 1024 x 768, and it is the picture for the way home. Fix: recut it with the wheel whole and centred in the part the tab leaves free, on light snow or pale meadow, and lighten the wood a little. [severity: cosmetic] [domain: design]
- `brief.md`:Pins — The pin's lantern can look like a neighbour's, worst on Maker Barn (A11y 9). Fix: overlap its own pin more, or give that pin a brown outline too. [severity: cosmetic] [domain: accessibility]
- `brief.md`:Pins — The pin's lantern is 34 px high, under the 36 asked for (A11y 10). Accept it, but go no smaller. [severity: cosmetic] [domain: accessibility]
- `art/ring.webp` — Knit against its cream line drops to 2.74 at worst (A11y 11). No change needed: the brown line and chevron carry the shape. [severity: cosmetic] [domain: accessibility]
- `r2.html`:behind — The cord arrives before the window (Motion 8). Fix: fade it in over the same 160 ms; it still does not shrink on a press. [severity: cosmetic] [domain: motion]
- `map.css`:#here.bob — The guide bobs while the land slides (Motion 9). Fix: hold the bob during a move and resume from rest. [severity: cosmetic] [domain: motion]
- `map.js`:pointerdown — Pins give no sign on press, though the arrow does (Motion 10). Fix: squash to 0.95 in 70 ms, released at 28 px of drag; in Calm darken the disc slightly instead. [severity: cosmetic] [domain: motion]

## Changes Made
(empty)

## Remaining Issues
- More stops (left, up, down) are out of scope here. On the trial stops, pins touch or overlap, the left one included (A11y 8); they need their own plan.
- The new disc positions were only tried as a picture. Re-run the touch, gap and grey-screenshot checks after the change.
- Not tested: a real tablet, Canvas speed, a screen reader, children. Whether a child of 3 reads the window as "more land" is still a judgement.

## Summary
The concept is right and should be kept. The window shows a place, not a game; the same lighthouse then stands on the land; the chevron matches the close button; and knit, cream and brown belong to the brand. It beats rendition 1, whose sign looks like another pin. Two things must change before the build: the guide must leave a mark on the arrow when he is on the other stop, and a resting palm must not tap. Both are small additions, not a new design. The other findings are missing rules in the brief and faults of the working page that the build must not copy.

## Verdict
needs_revision

## After the review (added by the builder; not part of the verdict)
Built in story ow-16. All 2 blocking and 12 significant findings are answered in the code:
- The child: a stop that cannot show the guide wears his face on the arrow towards him (`childSide`); tests in `mapSlide.test.ts` and `map-slide.spec.ts`.
- The palm: once a finger drags the land, every other finger is spent; browser test.
- The guide and name plates: done another way than proposed. He stays under the plates (a name must stay readable), but where the map slides
  his marker goes further until at most 8 px of its rim lies under a name, or the arrow shows him instead.
- Lantern and face discs are inside the touch box; focus order, status line, fading pins, seeded settling, late picture, one motion at a time,
  the hint's rule and the Calm arrow are as proposed.
- Cosmetic: the mill is recut on pale ground and lighter; pins squash on a press; the guide stops bobbing in a slide. The cord, the
  lantern's outline on a pin and its 34 px height are left as they are.
Still not tried: a real tablet, a screen reader, children.
