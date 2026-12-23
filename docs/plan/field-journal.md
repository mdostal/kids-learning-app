# PANT-2850 · Nature Rubbing & Leaf-Press Field Journal

A little notebook sign hangs on the left pine at the Pine Woods trailhead (the woods
world's `leafy-trail`, above the leaf-sort and letter-leaves spots) and opens the field
journal as a dialog, like the quilt studio and the clay hut: the trail pauses and the HUD
input is held until the journal closes.

A journal page has 8 spots (4 × 2). The finds are oak, birch, pine and dogwood leaves, a
pinecone, a feather and a strip of bark. Tapping a find (or dragging it, in free play)
onto a spot crayon-rubs it onto the page.

* **Guided Light:** *words*: the card asks for a lobed, toothed, needle, smooth or rough
  find; the right one is rubbed onto the page (smooth and rough each take either of
  two finds). *Trees*: each glowing find goes to its tree (a pinecone to the pine, bark
  to the oak).
* **Guided Deeper:** *seasons*: the oak leaf changes through the year; pick spring's
  small yellow leaf, summer's big green one, autumn's big red one, winter's brown one.
  *Sizes*: lay out a specimen page from the smallest leaf to the biggest. The clipboard
  button resumes these from free play.
* **Free play:** rub any find in any of six crayons, stamp acorns, ladybugs, mushrooms
  and snails, wash the page in a watercolor, turn through four pages and clear a page.
  The journal is kept for next time.
* A wrong pick only repeats the spoken cue. Every instruction is spoken
  (`content/lines/journal.json`); controls are at least 88 px; help wiggles the right
  control; Calm Mode and reduced motion skip the wiggles. Each rubbing plays a soft
  crayon tone (`Tones.rub`). No network, no failure screens.
* Saved per child in `Progress.journal`: the next guided lesson, the free-play pages and
  the open page. Damaged saves are read safely (`readJournalSave`).

## Code

* Rules: `src/core/lantern/fieldJournal.ts` (pure, unit tested in
  `tests/unit/fieldJournal.test.ts`).
* Dialog: `src/ui/fieldJournal.ts` + `src/ui/fieldJournal.css`
  (`tests/unit/fieldJournalUi.test.ts`, jsdom).
* Sign: `src/scenes/lantern/journalSign.ts`, wired from `WorldScene` on `leafy-trail`.
* End to end: `tests/e2e/field-journal.spec.ts`.
* The new lines are not recorded yet, so the voice coverage floor in
  `tests/unit/voicePack.test.ts` drops to 0.69 until the next voice run.
