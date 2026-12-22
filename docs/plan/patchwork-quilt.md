# PANT-2837 · Patchwork Quilt & Blanket Designer

A painted quilt sign hangs on the Reading Cabin's upper wall, above the right window (the
warm cabin's loom corner), and opens the quilt studio as a dialog, like the lantern
workshop and the clay hut: the cabin pauses and the HUD input is held until the studio
closes.

The quilt is a 4 × 4 grid of patches. A patch is a square of one fabric, or a
half-square triangle: one colored triangle and, once it is tiled, a second triangle in
the other half. Fabrics come in two families: warm (red, orange, yellow) and cool (blue,
green, purple). Embroidered patches (heart, star, flower, moon) are sewn on top.

* **Guided Light:** *tiles*: find the square, find the triangle, then finish four
  half-square patches by laying a triangle in each empty half (two triangles make a
  square). *Families*: the quilt is warm on the left and cool on the right; the glowing
  patch takes any fabric of its family.
* **Guided Deeper:** *checkerboard*: fill the four middle gaps of a yellow and blue
  checkerboard. *Pinwheel*: tap each glowing triangle patch to turn it until the four
  blades spin the same way. *Mirror*: the top-left quarter is copied across and down;
  fill the bottom-right quarter as the bottom-left's mirror. The clipboard button
  resumes these from free play.
* **Free play:** lay squares or triangles of any fabric in any patch, tap a triangle
  with the triangle tool to turn it (or fill its empty half), sew on embroidered
  patches, and drape the quilt over the bed or a picnic glade. The quilt and where it is
  draped are kept for next time.
* A wrong pick only repeats the spoken cue. Every instruction is spoken
  (`content/lines/quilt.json`); controls are at least 88 px; help wiggles the right
  control; Calm Mode and reduced motion skip the wiggles. Each stitch plays a soft
  stitching tone (`Tones.stitch`).
* Saved per child in `Progress.quilt`: the next guided lesson, the free-play quilt and
  the drape (validated, bounded, wiped by reset). Flat CSS and SVG only: no new painted
  or 3D assets, nothing leaves the device.
