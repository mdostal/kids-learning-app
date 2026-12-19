# tools/stickers: free-play sticker art

Makes the stickers and page paintings for the sticker book's play pages (epic
`.pHive/epics/sticker-playscape`). The catalog of every sticker is `content/stickers.json`; the
spoken names are `content/lines/stickers.json` (`stickers.name.<id>`).

## Adding or redrawing stickers

1. **Catalog.** Add the sticker to `content/stickers.json`: `id`, `place`, either `game` (the game
   that earns it; one sticker per game) or `starter: true` (free from the start), `sheet` and
   `cell` (which 3x3 sheet it is painted on, cell 1 to 9 left to right, top to bottom), `bg`
   (`pale` or `navy`: navy for white or cream things, which a pale backdrop would eat), and `draw`
   (what to paint, plainly). Add its name line, `stickers.name.<id>`, at most a few words.
2. **Paint.** On dragon:
   `PATH=/pantheon/bin:$PATH dostal-tools-internal with-keys gemini,openrouter -- tools/stickers/gen.sh <sheet>`
   (about 30 s). It writes `art/stickers/sheet-<n>-<ts>.jpg` and its `.meta.json` (prompt, model,
   references). Fill all nine cells: in a part-full sheet the model invents frames and grid lines,
   so `prompt.py` asks for second takes in the empty cells.
3. **Look at it full size.** Reject anything wrong (counts of candles, letters, cultural details;
   see `docs/sources.md`). Move rejected sheets out of `art/stickers/`; redraw the sticker on
   another sheet by changing its `sheet`/`cell`.
4. **Cut.** `uv run --with numpy --with pillow tools/stickers/cut.py art/stickers/sheet-<n>-<ts>.jpg --review <scratch dir>`.
   It keys out the backdrop, adds a cream die-cut edge and shadow, and writes
   `art/stickers/cut/<id>.webp` (256 px, WebP q80) plus a review sheet of the cuts
   on light and dark. `--only id,id` cuts some; `--take id=cell` cuts from another cell.
   These single cut-outs are sources and are not shipped (see step 6).
5. **Contact sheet.** `uv run --with pillow tools/stickers/contact.py <out.png>`: every sticker by
   place, to check every label matches its picture.
6. **Pack.** `uv run --with pillow tools/stickers/pack.py` packs the cut-outs into one sprite
   sheet per place, `public/assets/lantern/sticker-play/sheets/<place>.webp` (WebP q80, lossless
   alpha). Every file the app precaches is a download on a new device, and the install budget
   (`scripts/budget.mjs`) counts files, so 130 single stickers would blow it; 11 sheets do not.
   - Cells are 256x256 in a plain grid: rows = ceil(n / 8), cols = ceil(n / rows), at most 8
     across (2048 px), so a place holds at most 64 stickers. Letters (28) is 7x4 = 1792x1024.
   - A place's stickers go in catalog order, so a sticker's frame is its index among its place's
     stickers. `stickerFrame(id)` in `src/core/stickerPlay.ts` derives it the same way; nothing
     keeps frame numbers by hand. Adding a sticker in the middle of a place moves the frames after
     it, which is fine: pages save sticker ids, not frames.
   - The app loads a sheet with `load.spritesheet(key, url, { frameWidth: 256, frameHeight: 256 })`,
     no frame JSON, and only the sheets of places the child has stickers from, when the book opens.
   - `pack.py --check` says whether every sheet's size matches its sticker count (the unit tests
     check the same).
7. **Manifest.** `python3 tools/stickers/manifest.py` writes the `sticker-play/` records in
   `public/assets/lantern/manifest.json`: one per sheet (its frames in order, each with its source
   sheet, cell and prompt) and one per page. `approved_by` stays null until the founder approves
   the look.
8. **Check.** `npx vitest run tests/unit/stickerPlay.test.ts tests/unit/lantern.test.ts`, then
   `npm run build` for the install budget (55 MB).

## Pages

`gen.sh page:<meadow|seashore|night>` paints a 21:9 backdrop. Then
`uv run --with pillow tools/stickers/cut-page.py art/stickers/page-<id>-<ts>.jpg` crops it to
the page's shape and writes `public/assets/lantern/sticker-play/pages/<id>.webp` (1518x675, q78).

## Renaming a sticker

Saved pages keep sticker ids. If an id changes, add `old: 'new'` to `RENAMES` in
`src/core/stickerPlay.ts`. Saved placements of an id that no longer exists are kept but not drawn,
so a sticker that comes back later reappears.
