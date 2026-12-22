# PANT-2845 · Sandcastle & Driftwood Beach Architect

Shell Shore is a home-map play, not a lantern world place, so the studio hangs on the
nearest walkable beach: the **Tide Pools hut** in Counting Cove (`tide-pools-hut`). A
painted 🏰🐚 sign on the hut's right-hand window (design point 830, 240, clear of the
net and turtle spots below and of the jeweler sign planned for the middle window) opens
the studio as a dialog, like the quilt corner and the garden kitchen: the hut pauses and
the HUD input is held until the studio closes (`src/scenes/lantern/sandcastleSign.ts`).

The beach has six tower spots, each up to four blocks of packed sand. A block is packed
with a wide, middle or narrow bucket. Shells (scallop, conch), kelp and crab doors are
pressed into blocks; driftwood plants a flag on top.

* **Guided Light:** *compare*: two cards; tap the tall or short tower, the wide or narrow
  bucket, the heavy (wet sand) or light (kelp) load. The right answer swaps sides.
  *Treasures*: find the scallop, conch, kelp and driftwood in the rack; each one is then
  described in a short spoken line. Finishing Light opens free play.
* **Guided Deeper:** *stepped tower*: pack wide, then middle, then narrow on the glowing
  spot; only the right size goes on, so the tower always stands (wide base, narrow
  spire). *Shell arch*: two gate towers joined by a shell-mosaic span; press shells into
  the right gate so it matches the left one, glowing block by glowing block. The
  clipboard button resumes these from free play.
* **Free play:** pick a bucket, treasure, crab door or the scoop, then tap (or slide onto)
  any tower. Dig a moat with a driftwood bridge, and the gentle tide button smooths the
  sand flat for a new kingdom. The kingdom and the moat are kept for next time.
* A wrong pick only repeats the spoken cue. Every instruction is spoken
  (`content/lines/sandcastle.json`); controls are at least 88 px; help wiggles the right
  control; Calm Mode and reduced motion skip the wiggles and the tide fade. Each block
  and shell plays a soft sand pat (`Tones.pat`).
* Saved per child in `Progress.sandcastle`: the next guided lesson, the free-play beach
  and the moat (validated, bounded, wiped by reset). Flat CSS, emoji and SVG only: no new
  painted or 3D assets, nothing leaves the device.
