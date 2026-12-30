# PANT-2846 · Kite & Wind-Spinner Workshop (Breeze Ridge)

A kite workbench on Cloud Meadow's Breeze Ridge. The other places, games and the learning
graph stay unchanged. The workshop opens from a painted sign near the top of Cloud
Meadow (design 900, 175), and it is one more studio in the Icebox suite.

* **Guided Light:** name the diamond, box and dragon kites, each with a short spoken fact.
  Then count bows onto a bare tail (2, then 4, then 3). Then choose between two wind-word
  cards: breeze, gust, lift and tail. The right answer moves between the left and right
  cards. Finishing these opens free play.
* **Guided Deeper:** balance the wings. The left wing panel is painted and the right one
  glows. Only the matching colour goes on, and it goes straight onto the glowing wing, so
  the child never has to aim twice. Then launch the kite. Next, a dragon kite with a bare
  tail spins. The child ties bows on until the tail weight (bows × ribbons) reaches 3 and
  the kite flies steady, then launches it.
* **Free play:** any shape, any tissue colour on each wing, up to 6 bows and up to 3
  ribbon tails (a wild multi-tail dragon). Fly the kite and it swoops across a 5 by 3 sky:
  tap a cell to swoop there and catch the floating bells. Ringing all three brings the
  next round. Any kite flies. A spinning or tilting kite gets a gentle spoken hint and
  never fails. The free kite and the bell round are saved per child. The save is bounded
  and validated, and it is cleared when progress is reset.
* How a kite flies is `flight()` in `src/core/lantern/kites.ts`. Wings that don't match
  make it tilt, a tail that is too light makes it spin, and otherwise it flies steady. A
  wrong tap in a lesson repeats the cue: there is no failure screen.
* Every cue is spoken (`content/lines/kites.json`). Controls are at least 88 CSS pixels,
  and the `?` button replays the cue and wiggles the answer. Calm Mode turns off the spin,
  tilt, sway and bob animations, and a tilting kite is drawn leaning instead.
* Kites are drawn in CSS: clip-path tissue panels, a bamboo spine and emoji bows and
  bells. There are no new art assets, no network use, and nothing leaves the device.
* Checks: rules (`tests/unit/kites.test.ts`), the dialog (`tests/unit/kitesUi.test.ts`),
  the tablet flow (`tests/e2e/kites.spec.ts`), and the local typecheck, lint, unit tests
  and build.
* Install size: the workshop landed when the install budget (`scripts/budget.mjs`, 55 MB)
  was nearly full, so it is kept small. Its CSS mirrors one clip-path per shape, the rack
  uses emoji instead of inline SVG, and to make room the eight Lantern studio signs now
  share `src/scenes/lantern/studioSign.ts` (pinned by `tests/unit/studioSigns.test.ts`).
  Seven studios also share `add`, `control` and `studioVoice` in `src/ui/studioRack.ts`.
  The install is 57,669,475 bytes, 2,205 under the cap; the cap was not raised.
