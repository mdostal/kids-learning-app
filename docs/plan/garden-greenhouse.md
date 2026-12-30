# PANT-2834 · Garden Greenhouse & Pollinator Patch

A Sunny South Greenhouse sign (🌻🦋) on the Sprout Patch potting shed's plank wall (lantern
look, between the felt flower and the snowy window) opens the studio over the shed. The
painted spots, the shed's own games and `places.ts` are unchanged.

* Guided Light: one terracotta pot. Drop in a seed, then give it 3 water drops, 2 sunbeams,
  2 drops and 4 sunbeams, counted out loud, as it grows from seed to sprout, stem, bud and bloom.
  The bloom brings a bumblebee. Then find the sprout, the bud and the seed by name. Finishing
  this opens free play.
* Guided Deeper: a pollinator asks for its flower: the bumblebee wants a sunflower (sun, dry
  soil), the blue butterfly a bluebell (shade, wet soil), the orange butterfly a lily (sun,
  wet soil). Choose sun or shade first, then wet or dry soil, and the flower blooms and its
  visitor comes. Finishing opens free play again.
* Free play: three pots. Plant a sunflower, bluebell, lily, rainbow giant sunflower or glowing
  moonflower (which brings a moth), water it, give it sun, and paint each pot in one of 5 colours
  and 4 patterns. Free play is kept apart from the lessons and saved per child (`greenhouse`); a
  reset clears it.
* A wrong answer only repeats the cue. Tap or drag; every button is at least 88px; every
  instruction is spoken; calm mode and reduced motion skip the grow and fly-in animations.
  There are no new assets: the art is emoji, CSS terracotta pots and one inline SVG bud.
* Checks: `tests/unit/greenhouse.test.ts` (rules, every lesson can be finished, free-play
  shelf, visitors, bounded save, reset) and `tests/e2e/greenhouse.spec.ts` (Light, Deeper,
  free play, target sizes, save after reload).
