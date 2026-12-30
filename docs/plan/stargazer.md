# PANT-2849 · Stargazer Constellation & Sky-Quilt Studio

Twilight Observatory Hill is Music Pond's dusk sky: a little star chart (a kite of joined
stars and a moon) hangs up and right of the band jam sign, left of the far shore's trees,
and opens the studio as a dialog, like the quilt corner and the kite workshop: the pond
pauses and the HUD input is held until the studio closes.

The sky is 160 × 100 units; every star is a 72 px round touch target, and lesson stars are
at least 18 units apart (tested), so they never crowd at the smallest studio size.

* **Guided Light:** count stars one to ten to join simple shapes: a kite (4), a crown (5),
  a dipper (7) and a walking bear (10). Only the glowing next star joins the line; each new
  star is counted aloud, and the finished shape stays on show while it is named
  ("4 stars! It's a kite!"). Finishing Light opens free play.
* **Guided Deeper:** trace letter and shape constellations (the letter M, a triangle, the
  letter Z, a square), then the moon lesson: the moon grows night by night, crescent, half,
  full; the child picks each moon in turn. The clipboard button resumes these from free play.
* **Free play:** drag to draw connected stars or paint a trail of clouds. Tap a star, then another, to join them; tap the dark sky to place a new
  star (a held star joins it); pick a cloud paint and tap the sky to paint a nebula; pick a
  creature picture (bear, fish, dragon, bunny, owl) to name the sky creature, which
  shimmers in the sky. The sky is kept for next time.
* A wrong pick only repeats the spoken cue. Every instruction is spoken
  (`content/lines/stargazer.json`); controls are at least 88 px; help wiggles the right
  star or moon; Calm Mode and reduced motion skip the wiggles, the twinkle and the shimmer.
  Each join plays the existing `Tones.sparkle`.
* Saved per child in `Progress.stargazer`: the next guided lesson and the free-play sky
  (validated, bounded to 12 placed stars, 40 lines and 8 nebulae, wiped by reset). Flat CSS
  and SVG only: no new painted or 3D assets, nothing leaves the device.
* The repo has no place named "Twilight Observatory Hill"; Music Pond is the existing dusk
  place with open sky, so the studio lives there until a dedicated hill is painted.

## Offline install budget

Keep the entire child studio in the offline install under the existing 55 MiB cap.
Exclude only the lazy Sound Audit entry chunk, gated by isDevMapAllowed in
src/main.ts, alongside Voice Studio. Its first use on a preview host needs a
connection. Verify the chunk still builds, the worker omits it, and the
precached game still includes Star Hill.
