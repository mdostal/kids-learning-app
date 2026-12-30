# Painted peek-a-boo critters (PANT-2051)

The lantern look still shows the flat SVG critters (`docs/art/critter-*.svg`) on the home map and in the painted rooms. To swap one for a painting:

1. `python3 tools/lantern/critters/gen_all.py <outdir> [critter...]` paints each critter in `critters.json` with `prompt.txt` (1K, 1:1, flat magenta background), using the home map and the Calm sign as style references. It calls `tools/lantern/places/gen.py`, so it needs `GEMINI_API_KEY`, or `PROVIDER=openrouter` with `OPENROUTER_API_KEY`.
2. Pick by eye, run `places/check.py` (originality), then remove the background with `dostal-tools art clean-sprite` (as for the signs) and resize to 256 px on the long side.
3. Save it as `public/assets/lantern/critters/<critter>.png`, run `python3 tools/lantern/to_webp.py <that file>` (it stores the WebP and removes the PNG), add its record to `public/assets/lantern/manifest.json` (prompt, model, reference, steps, `approved_by: null`), and add the critter to `PAINTED_CRITTERS` in `src/core/lantern/assets.ts`.
4. `npx vitest run tests/unit/lantern.test.ts` checks that the file is loaded, has a record, and is the texture the map and rooms use.

Tap and catch behaviour don't change: the scenes scale whichever texture they get to the same size, and the touch zone and fly-to-book code stay the same.
