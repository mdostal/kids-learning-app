# Plush atlases

4×2 sprite atlases (256×320 cells, feet at y=308) for every plush skin in `src/core/lantern/plushSprites.ts`. The spec is `docs/plan/plushie-parity-and-sculpted-hud.md`.

1. Paint the Dress-Up House sheets (Puff, Sprout, Plum, Pip, then their `mittens` and `winter` gear): `python3 tools/lantern/plush/gen_sheets.py [id[-variant]...]`. It needs `GEMINI_API_KEY`, or `PROVIDER=openrouter` with `OPENROUTER_API_KEY`. Each sheet is `prompts/shared.txt` + `prompts/<id>.txt` with the reference atlases attached, and lands in `art/characters/<id>/model-sheet/` with a `.meta.json` (set `approved_by` once the founder signs it off).
2. Build: `python3 tools/lantern/plush/build_plush_atlases.py` (Pillow and NumPy). The four Dress-Up House skins come from `art/characters/` when their sheet is there; the rest still read `PLUSH_SOURCE_DIR`. A gear atlas is built only when its sheet exists; register a new one under `variants` in `PLUSH_SKINS`.
3. Every build re-measures the Dress-up hat anchors into `src/core/lantern/plushAnchors.ts`. To re-measure without rebuilding: `build_plush_atlases.py --anchors-only`.
