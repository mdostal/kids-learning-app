# PANT-2833 · Music Box & Forest Band Jam Studio

A Chime Bridge Pavilion sign on the far bank of the Music Pond (lantern look) opens
the studio over the pond. The painted spots, the pond's own games and `places.ts` are
unchanged.

* Guided Light: hear high or low (a bell pin), fast or slow (a xylophone tune), and
  find the xylophone, bell, flute and drum. Finishing opens free play.
* Guided Deeper: echo three 4-note melodies shown as coloured pins, then lay a drum on
  each glowing beat under a melody. Finishing opens free play again and the band plays.
* Free play: an 8-step music box with a melody row (8 pentatonic pins, so every song is
  harmonious) and a rhythm row (drum, maracas), on xylophone, bell, kalimba or flute,
  slow or fast. The plushies bob in time while it plays. Saved per child (`jam`).
* A wrong answer only repeats the cue; tap or drag; every button is at least 88px;
  every instruction is spoken; calm mode is softer, slower and still. All sound is
  plain oscillators; no new assets (the village plush atlases are reused).
* Checks: `tests/unit/bandJam.test.ts` (rules, sound, save, reset) and
  `tests/e2e/band.spec.ts` (Light, Deeper, free play, target sizes, save after reload).
