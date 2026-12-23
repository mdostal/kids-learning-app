# PANT-2838 · Cozy Soup & Bento Lunchbox Kitchen (Montessori Garden Kitchen)

A painted 🍱🍲 sign hangs on the Sprout Patch shed wall, above the right window
and next to the greenhouse sign. It opens the kitchen. The scene pauses while
the dialog is open, the same way the clay hut does.

* **Guided Light:** each step speaks one food group: root veggie, leafy green,
  grain, fruit, then herb. Three foods are offered, and only one is from the
  asked group. It glows only after a miss, because choosing is the lesson. The
  child washes the food, then does a counted, safe prep rhythm on the cutting
  board, shown by dots:
  * slice with a claw hand and a crinkle cutter
  * tear soft leaves
  * roll the rice with wet hands
  * pinch the herb leaves off the stem

  The finished food is packed into the lunchbox, with rice in the big rice
  corner. When all five groups are in, the bell serves the box.
* **Guided Deeper:** the box starts with a rice ball. It fills a balanced
  rainbow lunch in order: 1 crunchy, 1 warm, 1 leafy and 1 sweet. After that
  served box, the child makes animal-face food art on the rice ball: a bear
  (round ears, eyes, nose, cheeks), then a bunny (long ears, eyes, nose,
  whiskers). The asked part glows, and a wrong food or part just repeats the cue.
* **Free play:** fill any box place and tap one to take its food out. Any rice
  ball takes any face, including a cat, and only one kind of ears at a time.
  Switch to the soup bowl to pick a golden, miso or tomato broth, drop in up to
  six toppings, and stir it to make it bubble. The bell serves the dish with a
  tasting giggle. Served dishes fill a lunch table that keeps the last 12.
* **Kid safety:** there is no failure screen and nothing needs reading. Every
  step is spoken, and its picture shows on the Repeat card. Buttons are at
  least 80px. Calm mode and reduced motion turn off the glow and the bounces.
  The faces are plain CSS shapes and the foods are emoji, so there is no new
  art.
* **Saving:** each child's save holds the lessons done (0–2) and the table. It
  is parsed defensively and cleared on reset. Lines live in
  `content/lines/kitchen.json` and are not yet in a voice pack. The voicePack
  coverage floor note moves to 0.70.
* **Checks:** unit tests for the rules and the jsdom dialog, plus lines,
  voicePack, progress, privacy, tsc and lint. The full suite, build and e2e run
  on the dragon gate.
