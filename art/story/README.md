# art/story

Source paintings for the story props spritesheet (`public/assets/lantern/story/props.webp`): 3x3
sheets painted by Gemini 3 Pro Image at build time (`sheet-<id>-<ts>-<take>.jpg`), each with a
`.meta.json` (prompt, model, reference images). `common.txt` and `sheet-<id>.prompt.txt` are the
prompts `tools/lantern/story/gen.sh` sends; `picks.json` says which cell of which sheet each frame
comes from. Made, cut and packed with `tools/lantern/story/` (see its README). Sheets are sources,
not shipped. Unused cells (second takes, things the model added) are simply not picked.
