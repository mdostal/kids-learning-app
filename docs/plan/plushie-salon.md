# PANT-2832 · Plushie Hair, Bow & Nail Salon

A painted salon chair sign on the Dress-up House wall opens the studio as a dialog,
like the picnic and train tables: the room pauses and the HUD input is held until
the salon closes. There is no separate loft zone yet; the salon sits on the room's
empty wall between the lantern and the window.

* **Guided Light:** learn the grooming words (comb, braid, curl, polish, clip) by
  finding each tool, then finish two AB nail patterns (pink-blue-pink-blue, then
  yellow-purple with two gaps). Free play opens after these.
* **Guided Deeper:** village friends ask for a look. Paint the right paw to match
  the left, clip a bow that matches the friend's scarf, and paint and count five
  nails on each paw. The clipboard button resumes these from free play.
* **Free play:** comb, braid, curl and fluff the tufts, paint any nail in five
  colors with solid, dots, stars or stripes, clip a bow in any color, puff glitter,
  add cheek stickers and take a mirror photo, which keeps the look for next time.
* A wrong pick only repeats the spoken cue. Every instruction is spoken
  (`content/lines/salon.json`); controls are at least 88 px; help wiggles the
  right control; Calm Mode and reduced motion skip the wiggles.
* Saved per child in `Progress.salon`: the next guided request and the free-play
  look (validated, bounded, wiped by reset). Reuse the village plush sheets and
  flat emoji; no new 3D or painted assets, nothing leaves the device.
