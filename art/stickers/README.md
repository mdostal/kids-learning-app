# art/stickers

Source paintings for the sticker book's play pages: 3x3 sheets of free-play stickers
(`sheet-<n>-<ts>.jpg`) and the three page backdrops (`page-<id>-<ts>.jpg`). Each has a
`.meta.json` with its prompt, model and reference images. Made, cut and checked with
`tools/stickers/` (see its README). Which sticker sits in which cell is in `content/stickers.json`
(`sheet`, `cell`).

`cut/<id>.webp` are the die-cut stickers, one per file (256 px, made by `tools/stickers/cut.py`).
They are sources, not shipped: `tools/stickers/pack.py` packs them into one sheet per place,
`public/assets/lantern/sticker-play/sheets/<place>.webp`, so a new device downloads 11 files, not 130.
The page backdrops ship as they are in `public/assets/lantern/sticker-play/pages/`.

Sheets 16 (navy backdrop, for white and cream things) and 17 are redraws of stickers whose first
take was cut badly or got a detail wrong (the kinara's candle count, marks on the dreidel). The old
cells on the first sheets are unused.
