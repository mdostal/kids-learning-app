# Sculpted HUD icons (PANT-2661, #177)

The top bar (sticker book, map, star counter, grown-ups padlock, sound on and off) is moving from the flat `docs/art` SVGs to one set of wool-felt buttons that match the plushies and the brand icon. The look, sizes and layout are fixed in `docs/plan/plushie-parity-and-sculpted-hud.md` section 5.

The code side is already in place. `src/core/layout.ts` `HUD_SIZE` sets each button's display size and hit area (kid buttons 112 px, padlock 64 px, star 72 px). `UiScene` gives every button an explicit square hit area, so new art can't change how big the target is. The `hud-*` textures (`HudTex`, `HUD_ART` in `src/scenes/hudArt.ts`) load the felt PNGs from `public/assets/ui/hud/` at twice the display size. They live outside `src/scenes/textures.ts`, which holds only the flat look (`tests/unit/lantern.test.ts` keeps image files out of it).

## Making the set

1. `tools/ui/hud/gen.sh` paints the six buttons as one 3x2 sheet with `prompt.txt`, using `docs/brand/icon-4.jpg` and `wordmark-1.jpg` as references. It calls `tools/lantern/places/gen.py`, so it needs `GEMINI_API_KEY`, or `PROVIDER=openrouter` with `OPENROUTER_API_KEY`. It writes `art/ui/hud/hud-sheet-<ts>.png` (`.jpg` if the model sent JPEG) and its `.meta.json`. Fill in `cost_usd` there, and `approved_by` once the founder picks a sheet.
2. `uv run --with numpy --with pillow tools/ui/hud/cut.py art/ui/hud/hud-sheet-<ts>.jpg` cuts the sheet into `public/assets/ui/hud/{book,map,star,grownup,speaker,speaker-off}.png` at 2x (224, 224, 144, 128, 224, 224 px), with a soft warm drop shadow baked in. Nothing is drawn at runtime, so WebGL and Canvas look the same. It also writes `hud-sheet-<ts>-review.png`, the set on bright snow and on twilight navy, for review.
3. `src/scenes/hudArt.ts` `HUD_ART` already names the six files and their sizes; if a new cut changes a size, update it there (`tests/unit/hud.test.ts` reads each PNG's size and checks it).
4. Run `npx vitest run tests/unit/hud.test.ts`, then check the top bar on the snow village and a twilight scene (PANT-2662).

Keep the old SVGs in `docs/art`: other scenes still use `Tex.Book`, `Tex.Star`, `Tex.Map` and the rest at their own sizes.
