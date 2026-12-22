# PANT-2848 · Postcard & Wax-Seal Mailroom (Village Post Office)

A rope-hung 💌📮 sign hangs from the Paper Porch beam, above the right window
and the existing mailbox. It opens the Post Office. The scene pauses while the
dialog is open, the same way the clay hut and the kitchen do.

* **Guided Light:** each postcard shows a village place: the pond, the bridge,
  then the garden. Three landmark stamps are offered and the child picks the
  matching one. It glows only after a miss, because choosing is the lesson. Then
  the mail words come one at a time:
  * an **envelope** goes into the blue mail bag (sorting by colour)
  * a **parcel** goes onto the big shelf (sorting by size)
  * a warm brass **seal** is pressed three times, one squish per tap

  The mail slot then sends the card.
* **Guided Deeper:** each card is already stamped and addressed to a friend.
  The cue gives the first sound in plain words ("Pipkin starts with P, like pig
  and pear"), and the child finds the cubby with that letter. The friends are
  Pipkin, Luma, Fern, Nubbin, Mallow and Wick, so each letter is different. A
  parcel needs exact postage: three stars, then five, made from 1-star and
  2-star stamps. A stamp that would go over is refused with "too many stars,
  try a one-star stamp", and no stars are lost.
* **Free play:** pick any of four watercolour washes, up to six stickers (tap
  one to peel it), any landmark stamp (tap it again to take it off), and a
  brass, red or blue wax seal. Tap any friend's cubby to deliver the card with
  a giggle. A blank card can't be sent; you get a spoken nudge instead. Cubbies
  show how many cards each friend has, and the post keeps the last 12.
* **Kid safety:** there is no failure screen and nothing needs reading. Every
  step is spoken, and its picture shows on the Repeat card. Buttons are at
  least 80px. Calm mode and reduced motion turn off the glow. Cards, stamps and
  seals are emoji and CSS, so there is no new art.
* **Saving:** each child's save holds the lessons done (0–2) and the delivered
  mail. It is parsed defensively and cleared on reset. Lines live in
  `content/lines/mailroom.json` and are not yet in a voice pack. The voicePack
  coverage floor note moves to 0.69.
* **Checks:** unit tests for the rules and the jsdom dialog, plus lines,
  voicePack, progress, privacy, tsc and lint. The full suite, build and e2e run
  on the dragon gate.
