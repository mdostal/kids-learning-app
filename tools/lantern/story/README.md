# tools/lantern/story: painted story props

Paints the props the stories and errands use and packs them into one spritesheet,
`public/assets/lantern/story/props.webp` (8x3 frames of 224x224, about 200 KB). The app loads it
with the other lantern art (`STORY_PROPS_KEY` in `src/core/lantern/assets.ts`); `storyPicture`
(`src/scenes/lantern/storyPictures.ts`) draws a frame when it is loaded, and the old drawing in
code when it is not. Baskets of turnips are built at run time from the basket and turnip frames.

## Redrawing or adding a prop

1. **Prompt.** `art/story/common.txt` is the shared part; `art/story/sheet-<id>.prompt.txt` lists
   the nine cells of one 3x3 sheet (fill all nine: second takes are fine). Its `BACKDROP` line
   becomes the backdrop. Navy is the default, because on a pale backdrop the model drew flat
   illustrations, not the rendered toy look. A thing close to navy (the slate-blue pot) goes on
   another sheet with `BACKDROP='A flat, even, mid leaf-green background (#4E9A4C)...'`.
2. **Paint.** On dragon:
   `PATH=/pantheon/bin:$PATH dostal-tools-internal with-keys gemini -- tools/lantern/story/gen.sh <id> <scratch dir> [count]`.
   `EXTRA_REFS="art/story/<kept sheet>.jpg"` adds a kept sheet as a reference so new props match it.
   Generated takes stay in scratch until picked.
3. **Pick.** Look at every take full size. Copy the kept sheet and its `.meta.json` into
   `art/story/`, and point the frame's entry in `art/story/picks.json` at its sheet and cell
   (1 to 9, left to right, top to bottom). A new frame also needs its key added to
   `STORY_PROP_FRAME`, in the same order (`tests/unit/storyProps.test.ts` checks it).
4. **Build.** `uv run --with numpy --with pillow --with scipy tools/lantern/story/build.py --review <scratch dir>`
   keys each cell off its backdrop (the sticker cutter's `key_mask`, `tools/stickers/cut.py`),
   unmixes the outline from the backdrop so no navy or green fringe shows, cuts green seen
   through gaps on the green sheet, fits each thing into its cell and writes the sheet (WebP
   q80, lossless alpha), plus a review sheet on snow and on navy. Look at the review sheet.
   `"key_out": "strict"` on a frame keys by colour distance only.
5. **Record.** Update `story/props.webp` in `public/assets/lantern/manifest.json` (frames, sources);
   `approved_by` stays null until the founder approves.
6. **Check.** `npx vitest run tests/unit/storyProps.test.ts tests/unit/lantern.test.ts`, then
   `npm run build` for the install budget (`scripts/budget.mjs`).
