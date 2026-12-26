# PANT-2840 · Beaded Bracelet & Charm Jeweler

A string of beads hangs in the middle window of the Tide Pools beach hut (Counting Cove's
first zone, the Shell Shore end of the cove). It opens the bead shop as a dialog, like the
lantern workshop: the hut pauses and the HUD input is held until the shop closes. The sign
lives in `src/scenes/lantern/studioSigns.ts` (`jeweler`; its place is in `src/core/lantern/studioList.ts`), so moving it to a Silk Bazaar place later only
moves the sign.

* **Guided Light:** name the materials (pearl, cube, star, bell, clasp) by finding each on the
  rack, then copy an AB card (pearl, cube, pearl, cube) and an ABB card (star, bell, bell, star,
  bell, bell) onto the cord, the next place glowing, and close each with the clasp.
* **Guided Deeper:** a mirror necklace: three beads, a shell charm, and the child strings the
  other side so both sides match (the partner across the shell shines). Then fit a wrist: string
  five beads, counted aloud, then the clasp; the clasp waits until there are five, and a sixth
  bead does not go on. The clipboard button resumes these from free play.
* **Free play:** string up to twelve of any bead or charm (pearl, cube, star, bell, shell,
  heart) on any of six cords, take the last one off, close the clasp, and wrap the piece as a
  gift for a friend (Wick, Glim, Pipkin, Bramble, Ember in turn). Five gifts sit on the shelf.
* Every bead clinks (glass, metal, shell: `Tones.clink`) or clicks (wood, clay: the new
  `Tones.bead`); a finished piece chimes. A wrong pick only repeats the spoken cue. Every
  instruction is spoken (`content/lines/jeweler.json`); controls are at least 88 px; help
  wiggles the right part; Calm Mode and reduced motion skip the wiggles.
* Saved per child in `Progress.jeweler`: the next guided lesson, the free-play cord and the
  gifts (validated, bounded, wiped by reset). Flat CSS and SVG beads only: no new painted or 3D
  assets, nothing leaves the device.
