# PANT-2841 · Shadow Puppet & Storybook Theater

A little painted puppet theater (velvet curtains on a wooden frame) hangs on the Reading
Cabin's upper wall above the left window, the other side from the quilt corner (PANT-2837),
and opens the theater studio as a dialog, like the greenhouse and the clay hut: the cabin
pauses and the HUD input is held until the studio closes.

The stage has a painted backdrop (a setting), three places for plushie actors (left,
middle, right), one prop per actor, velvet curtains and a colored spotlight. Everything is
flat CSS, emoji and SVG: no new painted or 3D assets.

* **Guided Light:**
  * *Story words:* the stage is set; find the **setting** (tap the backdrop), the
    **character** (tap the actor) and the **prop** (tap the prop).
  * *Beginning, middle, end:* three story cards lie out of order (seed, sprout, flower;
    egg, crack, chick); tap the beginning, then the middle, then the end.
  * *Shadows:* a lamp shines a shadow puppet onto a sheet. Slide the puppet closer to the
    lamp to make its shadow big, and back to the sheet to make it small (closer = bigger).
* **Guided Deeper:** a three-beat illustrated fable (beginning, middle, end). Each beat is
  spoken; the child picks the backdrop that matches the weather in the story (sunny,
  rainy, snowy, night) and the prop that matches how the actor feels (happy: balloon;
  sad: teddy; scared: lantern; sleepy: little bed). Two fables, original. The clipboard
  button resumes them from free play.
* **Free play:** pull the curtain, pick a backdrop, a curtain color and a spotlight color,
  put actors and props in the three places, tap an actor for one of its silly voice lines,
  tap sound effects (drum, whoosh, giggle, toot, bell) and the applause button. The record
  button keeps the show as a list of cues; play replays it from the start, one cue every
  0.8 s. The stage and the last recorded show are kept for next time.
* **No microphone.** The pitch says "record silly voice lines", but the app never uses the
  microphone (docs/store.md: "Nothing is recorded; the app never uses the microphone").
  So the silly lines are original spoken lines the child picks, and "recording" records the
  show's cues, not audio.
* A wrong pick only repeats the spoken cue. Every instruction is spoken
  (`content/lines/theater.json`); controls are at least 88 px; help wiggles the right
  control; Calm Mode and reduced motion skip the wiggles. Sounds reuse existing `Tones`.
* Saved per child in `Progress.theater`: the next guided lesson, the free-play stage and the
  recorded show (validated, bounded to 40 cues, wiped by reset). Nothing leaves the device.
