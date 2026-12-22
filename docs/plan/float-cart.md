# PANT-2842 · Ice Cream & Hot Cocoa Float Cart (Snowman dual-mode)

The map has no village square yet, so the treats cart hangs on the Shape Shop
wall above the round window: a painted 🍦☕ sign that opens the cart. The scene
pauses while the dialog is open, the same way the clay hut does.

* **Guided Light:** eight short cards. First match a colour to its flavour
  (pink is strawberry, green is mint). Then count scoops out loud, one to three
  and one to five. Then sort a sorbet, a cocoa, shaved ice and a pie onto the
  freezer (❄️ cold) or the stove (☀️ warm). The right button glows, and a wrong
  tap is not added and just repeats the cue. Each built treat is served by
  ringing the 🛎️ bell.
* **Guided Deeper:** three exact 3-layer orders, bottom to top: a lemon,
  strawberry and blueberry cone; a mug of cocoa, cream and a marshmallow; and a
  mint, grape and cream sundae. The order card is spoken and shown only until
  the first layer goes in, then it turns into ❓. Remembering the order is the
  lesson, so nothing glows. Tapping the card peeks for 2.5 s and repeats the
  order, and Help points at the next layer.
* **Free play:** any holder (cone, cup or mug), 8 sorbet flavours, hot cocoa
  (poured only into an empty mug), whipped cream swirls, marshmallow faces
  (smile, tongue, one-eyed monster) and a cinnamon stick. Towers go up to 10
  scoops and wobble more the taller they get (no wobble in calm mode). Tap the treat
  to slurp it away. Served treats fill a happy-customer counter that keeps the
  last 8.
* **Saving:** each child's save holds the lessons done (0–2) and the counter.
  It is parsed defensively and cleared on reset. Lines live in
  `content/lines/cart.json` and are not yet in a voice pack.
* **Checks:** unit tests for the rules and the jsdom dialog, plus lines,
  voicePack, progress, tsc and lint. The full suite, build and e2e run on the
  dragon gate.
