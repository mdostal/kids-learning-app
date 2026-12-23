# PANT-2839 · Wooden Toymaker & Sled-Carver Bench (Pine Woods Carpenter Shed)

There is no carpenter shed place on the map yet, so a painted 🪵🛷 sign hangs in
the sky gap between the pines on Leafy Trail, the Whisper Woods pine forest.
Tapping it opens the bench. The scene pauses while the dialog is open, the same
way the clay hut does, and `data-studio` reads `toymaker`.

* **Parts:** plank (a cart; more planks make a train), runners (a sled), a
  spinning top, axles, wheels in pairs, pegs, fin, sail and wings. Six stripe
  places across the toy (three each side of the middle) take 7 paints or
  rainbow. Up to 3 plushies sit on each side of the seat. Only parts that fit
  the toy show in free play.
* **Guided Light:** part names, then counting. The first two toys are a cart
  (plank, axle, wheel, peg) and a rocket sled (runners, peg, fin). Each step
  speaks one part name and shows three parts; the asked one glows only after a
  miss or a Help tap. Then a cart and a two-plank train count pairs of wheels
  out loud ("one pair, that is two wheels"), until there are 2 and 3 pairs.
* **Guided Deeper:** gentle engineering goals. Balance a sled with two
  plushies on one side (it tips until it is level). Make a cart long enough for
  two plushies (one more plank and a second pair of wheels). Then paint the
  other half of a spinning top and of a train to match, like a mirror. The next
  stripe and its paint glow, and tapping the glowing stripe alone paints it.
* **Ramp:** every toy is test-rolled down the little wooden ramp onto the toy
  shelf, which keeps the last 12. A cart with no wheels cannot roll, and it
  says so kindly. A wrong tap never fails: it changes the toy or does nothing,
  and the lesson cue is said again.
* **Free play:** absurd rainbow mega-trains (up to 6 planks), rocket sleds
  with wings, sail carts. Tap the toy to take it apart. A lesson never loses
  work, so take-apart is free play only.
* **Saving:** each child's save holds the lessons done (0–2) and the shelf.
  It is parsed defensively and cleared on reset. Lines live in
  `content/lines/toymaker.json` and are not yet in a voice pack (the Leda
  coverage floor drops to 0.70 until the next voice run).
* **Checks:** unit tests for the rules and the jsdom dialog, plus lines,
  voicePack, progress, tsc and lint. The full suite, build and e2e run on the
  dragon gate.
