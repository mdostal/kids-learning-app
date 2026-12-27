# Train table: what real touches send

Measured 2026-12-26 for the train table redo (story tt-01), on the built game (`npm run build`, served by `vite preview`), with the table as it stands on `dev`.

**What was measured.** Touch events sent to the page through the browser's debugging port, in headless Chromium 159 (the browser the tests run in), at 1180 by 820 and 1024 by 768, on a free, empty table. The page got what a touch screen gives it: touch events, the pointer events made from them, and a click only when the browser itself decided the touch was a tap. The tool is `tests/e2e/train-fingers.measure.ts`; it writes every event of every touch, and what lay on the table afterwards:

```sh
E2E_MEASURE=1 E2E_MEASURE_OUT=<folder> npx playwright test train-fingers.measure.ts
```

**What was not measured.** No tablet and no child's finger. Headless Chromium on a desktop is not Android's or iOS's browser: section 5 lists what is known to differ. The emulator gate of story tt-08 runs real Android touches and has to ask these again.

## 1. The table's sizes

| | 1180 by 820 | 1024 by 768 |
|---|---|---|
| A square | 104.9 by 102.3 px | 94.7 by 92.1 px |
| The line between two squares | 2 px | 2 px |
| A rack item, a top button | 88 by 88 px | 88 by 88 px |
| The rack's top edge to the bottom row's bottom edge | 26 px | 26 px |

The squares and the rack items have `touch-action: none`, so the browser does not take a slide on them for scrolling: a slide of 300 px sent every move to the page and no `pointercancel`. The table's rim, the 2 px lines between squares and the dialog itself have `touch-action: auto`.

## 2. What each touch sends

The same at both sizes unless a row says otherwise. "Click" is the browser's own click, which is the only thing a square and a top button listen to today (`src/ui/train.ts`); a rack item listens to pointer events (`src/ui/studioRack.ts`).

| Touch | What the page is sent | What the table does today |
|---|---|---|
| A press and a lift in one frame (a test's tap) | pointerdown, pointerup, then a click about 10 ms later | lays the piece |
| A press held 30, 150, 800 or 1500 ms | the same; the click comes when the finger lifts, however long it stayed. No `contextmenu`. | lays the piece, the same as a tap. On a rack item and on Help too. |
| A press that slides 4 to 15 px | pointerdown, one or two pointermoves, pointerup, a click **at the place the finger went down** | lays the piece |
| A press that slides 16 px or more | pointerdown, pointermoves, pointerup and **no click** | **nothing**, on a square and on a top button (Back too) |
| A slide of 300 px across squares | 30 pointermoves (one for each move sent), all of them **sent to the square the finger went down on**, though it lifted three squares away. No click. | nothing |
| The same slide in 3 quick steps | 3 pointermoves, 100 px apart. Nothing fills in between them. | nothing |
| A finger that rests 2 s and trembles by 1 or 2 px | 20 pointermoves, then a click when it lifts | lays the piece when it lifts |
| A second finger taps while one rests | Each finger has its own pointer events and its own `pointerId`; the second is marked "not the first" (`isPrimary` false). **No click for either finger**, not even for the resting one when it lifts. | **nothing, for both**: the square under the second finger, the rack (it listens to the first finger only), and the resting finger's own square |
| A second finger slides 300 px while one rests | the second finger's pointermoves arrive all the way | nothing |
| Two fingers land together | two pointerdowns, two pointerups, no click | nothing |
| A wide contact, 80 px across, on the middle of a square | pointerdown says 80 by 80; pointerup says 1 by 1; the click is at the middle | lays the piece |
| A wide contact, or a plain tap, on the 2 px line between two squares | the press is given to one of the two squares, and the click is moved a few px into it | lays the piece on one of them (the left one at 1180 by 820, the right one at 1024 by 768) |
| A rack item slid 20 px | pointer events only | picks the piece up (under 32 px is a pick) |
| A rack item slid 40 px up | pointer events only | **at 1024 by 768 it lays the piece on the bottom row**; at 1180 by 820 it misses by a third of a px and does nothing. A dropped piece lands on a square up to 36 px outside it, and the bottom row is 26 px above the rack, so 40 px from a rack item's middle is the very edge of that reach. |
| A rack item dragged onto a square | pointer events only | lays the piece there |

## 3. What this means for the table as it stands

- **A press that slips is lost.** From 16 px of slide the browser stops calling the touch a tap, and the squares and the top buttons hear nothing. Rule 13 of the check asks that up to 40 px still be a press. The same slip on Back does not close the table.
- **A hand on the screen stops the table.** While any finger is down, anywhere on the dialog, no other finger gets a click, so no square and no top button answers, Back among them. The rack ignores every finger but the first. This is rule 14, and it fails in every state.
- **How long a press is held makes no difference here.** 30 ms and 1500 ms do the same thing on every button and square. Rule 12 passes in this browser. A tablet may differ (section 5).
- **Nothing was found that crashes or sticks.** No page error in any run, and one press of Back closed the table after every sitting of the blind child.

## 4. What story tt-05 can and cannot lean on

1. **Ask where the finger is; do not read the event's target.** The browser keeps sending a touch's events to the element it went down on. A drawn line has to find the square under the point itself.
2. **Walk the line between two moves.** The page gets only the moves the screen sampled. A quick finger covers a quarter of a square or more between two of them, so a square can be crossed with no move inside it. Test the segment, not only its ends.
3. **Use the middle of the contact, not its size.** The size is told on the way down, comes back as 1 by 1 at the lift, and differs from one device to the next.
4. **Every finger has its own pointer events.** A table that listens to pointer events, and does not turn away fingers that are "not the first", can serve a second finger. One that listens to clicks cannot.
5. **Give the whole table `touch-action: none`**, not only its squares. A finger that goes down on the rim or on a line between squares is on an element the browser may scroll with.
6. **The rack's reach is as wide as a slip.** A 40 px slip up from the middle of a rack item is enough to lay a piece on the bottom row (it did at the smaller size, and missed by a hair at the larger). The new rack should need the finger to be over the table.

## 5. What a tablet may do differently (not measured here)

- **A long press.** Android and iOS have a long-press gesture (after about half a second: a menu, a text selection, a magnifier). This browser sent no `contextmenu` and still sent the click. On a tablet a press held 800 ms on a button with a picture or an emoji in it may send `contextmenu` and no click. A table that acts on pointer events is not touched by this; one that waits for a click is.
- **How far a tap may slip.** 15 px is desktop Chromium's figure. Android's is set by the device and is usually smaller.
- **The contact.** A real finger's contact has a size and a moving middle; a palm may be turned away by the device before the page sees it, or may arrive as a finger.
- **How often moves come.** 60 to 120 a second, and several may be folded into one event.

## 6. The number for tt-05: how far into the next square counts

**A quarter of the square's side, measured from the edge the finger crossed: 0.25 of the side. That is 26 px across and 26 px down at 1180 by 820, and 24 px across and 23 px down at 1024 by 768. Keep it as a share of the square, not as px. Add one more test beside it: the finger has also travelled more than 40 px from where it went down.**

Why a quarter, from what was measured:

- **It is above what the browser still calls a tap.** A click arrives for a slide of up to 15 px, and a resting finger trembles by 1 or 2 px. 23 px is more than both, so a finger the browser would call a tap never counts as in the next square, even when it went down on the very edge.
- **From the middle of a square it leaves room for a slip.** She has to travel half a square and a quarter more before the next one counts: 69 px at the least (down, at 1024 by 768) and 79 px at the most. The check's press that slides 20 px, and the 40 px that rule 13 calls a press, both stay inside that when she presses within 29 px of the middle, which is the middle two thirds of the smallest square.
- **A half would be too much.** A turn drawn through the middle of the corner square goes exactly half way in before it bends, so at a half the corner would count on one try and not on the next, and the line would jump the corner. At a quarter a corner may be cut by a quarter of a square inside the middle line and still count. The last square of a line counts once the finger is a quarter in, not only once it has passed the middle.
- **Less would be too little.** At an eighth (12 px) the room for a slip from the middle falls to 17 px at the smaller size, and the number is under the browser's own 15 px.

Why the second test: a quarter alone does not make every slip a press. A press that goes down in the outer 17 px of a square (14 px at 1180 by 820) and slips 40 px straight at its neighbour ends more than a quarter inside it. Asking for both, a quarter in and more than 40 px travelled, makes rule 13 hold from every place she can press, and costs nothing when she draws: a line that reaches a second square from the middle of the first has travelled 69 px or more.

**Open cases tt-05 must test.** A quarter of the square and 40 px travelled fails on these two finger paths. Neither was sent to the table here; both follow from the sizes above.

1. **A long line that sags.** A line drawn along a row, begun 15 px above the row's bottom edge, that sags 40 px on its way ends 25 px into the row below. It has travelled far more than 40 px, and 25 px is a quarter of the square or more at 1024 by 768 (23 px down) and a hair under it at 1180 by 820 (26 px). So at the smaller size it lays a square in the row below, which she did not mean.
2. **A rounded corner, and a short last square.** A turn drawn round, which clips the corner square by less than a quarter, misses that square and leaves a gap in the line. And a finger lifted just inside the last square of a line, less than a quarter in, does not lay it: the line ends one square short of where she stopped.

**Both figures lean on one measurement.** The quarter and the 40 px were chosen to sit above the 15 px a tap may slip, and 15 px is desktop Chromium's figure (section 5). A tablet's is set by the device. If the emulator gate of tt-08 measures another, both figures have to be asked again.
