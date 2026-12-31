# PANT-2843 · Flower Crown & Botanical Bouquet Bar (Montessori Conservatory)

A 👑💐 sign hangs by twine in the upper-left window of the Little Letters
glass garden room (the conservatory), between the lantern and the framed
hills. It opens the Bouquet Bar. The scene pauses while the dialog is open, the
same way the other studios do.

* **Guided Light:** a big plant with five parts, each a tap target where it
  grows: stem, leaf, petal, bud and berry. Each part is spoken in turn. Then
  five blooms come one at a time (red, blue, yellow, purple, orange), and the
  child puts each in the warm ☀️ basket or the cool ❄️ basket. Every sorted
  bloom joins a bouquet, and the child gives the bouquet to a friend. The
  answer only glows after a miss, because choosing is the lesson.
* **Guided Deeper:** two flower crowns, each handed over with one round of its
  pattern already woven in.
  * daisy-leaf
  * daisy-leaf-rose-leaf

  The child continues the pattern around the 8 crown places ("What comes
  next?"). Then they fill a vase from a bench of three stems, which is never
  offered tallest-first: tall at the back, then middle, then short in front.
  Each crown and the vase go to a friend, who wears or holds it.
* **Free play:** pick any of five colours, then add daisies, roses, tulips,
  leaves and berry sprigs to a crown (8 places) or a vase (7 stems; pick the
  next stem's size). Tap a piece to take it out, or Empty to start fresh. Tap a
  friend (Nubbin, Pip, Mallow or Plum) to give it. Each friend wears their last
  crown on their head or holds their last bouquet, and the bar keeps the last
  12 gifts.
* **Kid safety:** there is no failure screen and nothing needs reading. A wrong
  tap just repeats the cue, and every cue's picture shows on the Repeat card.
  Buttons are 80–96px, and vase stems at least 64px. Calm mode and reduced
  motion turn off the glow and the bounces. Flowers, leaves, berries, the plant
  and the crown ring are plain CSS shapes, and friends are the existing plush
  sprites, so there is no new art.
* **Saving:** each child's save holds the lessons done (0–2) and the gifts. It
  is parsed defensively: unknown kinds, colours and friends are dropped, and
  crowns, vases and the gift list are capped. It is cleared on reset. Lines
  live in `content/lines/bouquet.json` and are not yet in a voice pack. The
  voicePack coverage floor note moves to 0.69.
* **Checks:** unit tests for the rules and the jsdom dialog, plus lines,
  voicePack, progress, privacy, tsc and lint. The full suite, build and e2e run
  on the dragon gate.
