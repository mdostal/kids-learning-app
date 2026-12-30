# PANT-2844 · Firework, Snowfall & Weather Conductor (Sky Deck)

A gentle sky show over the Cloud Meadow Sky Deck. Keep the other places, games and the
learning graph unchanged. The conductor opens from a painted rainbow sign at the top
middle of Cloud Meadow; it is one more studio in the Icebox suite (PANT-2830), with the
Snowman dual mode (guided lessons, then free play one tap away).

* **Guided Light:** sky words, then cause and effect. Find the cumulus cloud, drizzle,
  flurry, breeze, aurora and sun, each named and explained aloud. Then: rain is falling,
  add the sun, and a rainbow appears (sun + rain = rainbow); a breeze moves the sleepy
  cloud; a cold cloud makes a snow flurry instead of rain. Finishing it opens free play.
* **Guided Deeper:** the four seasons in order (spring drizzle, summer sun, autumn
  breeze, winter flurry), then warm and cool palette moods (sunset and peach are warm,
  sea and frost are cool).
* **Free play:** a sky-painting canvas. Toggle any weather, paint up to three aurora
  ribbons, shape the cloud (puff, heart, bunny), and tap the sky to hang up to twelve
  lantern sparks that chime higher the higher they hang. The Sky show button plays the
  sparks back one by one as a soft chime melody. The free sky is saved per child
  (bounded, validated, reset with progress).
* A wrong pick in a lesson repeats the cue: no failure screen. Every cue is spoken
  (content/lines/weather.json), `?` replays it and wiggles the right button, controls
  are at least 88 CSS pixels.
* Calm by design: pastel colours only, no flashes or strobes, sine chimes at low volume;
  Calm Mode or reduced motion stills the rain, snow, breeze and aurora.
* CSS shapes, inline SVG clouds and emoji only. No new art assets, no network, nothing
  leaves the device.
* Check the rules (lessons, rainbow, seasons, moods, saving), the dialog in jsdom, the
  tablet e2e flow, and the local typecheck, lint, unit tests and build.
