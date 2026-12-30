# PANT-2836 · Lantern Craft & Paper-Cut Workshop

A painted paper-lantern sign in Firefly Glen (the woods at night) opens the workshop as a
dialog, like the train table and the tea picnic: the glen pauses and the HUD input is held
until the workshop closes. The Lantern Hollow home-map plaza has no studio spot yet, so
the glen's empty upper right holds the sign for now; moving it to the plaza later only
moves the sign.

* **Guided Light:** name the paper-cut shapes (circle, triangle, star, crescent) by
  finding each punch, then unfold four folded halves: the folded paper shows half a
  shape, and the child taps the shape it opens into (fold symmetry).
* **Guided Deeper:** build seasonal lanterns. Tint all four panels in warm colors
  (red, orange, yellow) for a harvest lantern, then in cool colors (blue, green, purple)
  for a winter lantern, then finish a repeating cut-out border (star, circle, star,
  circle, then the gaps). The clipboard button resumes these from free play.
* **Free play:** tint any panel any of the six colors, cut any shape in any panel, pick
  a tassel, stamp the border with any shape, and hang the lantern on one of five village
  posts, where it glows. Hanging starts a fresh lantern; the posts and the lantern on the
  table are kept for next time.
* A wrong pick only repeats the spoken cue. Every instruction is spoken
  (`content/lines/craft.json`); controls are at least 88 px; help wiggles the right
  control; Calm Mode and reduced motion skip the wiggles and the glow pulse.
* Saved per child in `Progress.lanternCraft`: the next guided lesson, the free-play
  lantern and the hung lanterns (validated, bounded, wiped by reset). Flat CSS and SVG
  shapes only: no new painted or 3D assets, nothing leaves the device.
