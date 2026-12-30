# tools/lantern/footbridge: the painted Frosted Chime Footbridge

The chime footbridge on the trail between Sled Hill and the plaza ring is one painted picture,
`public/assets/lantern/props/footbridge.webp`: six planks side by side as one flat deck, one unbroken
log rail along each side and a beam along the front (founder 12-20: the separate or slanted plank
boards before it read as a fence, then as a staircase). `src/core/lantern/footbridge.ts` lays it
along the trail the guide walks across it, puts the six plank notes on the six painted planks and
hangs the four icicles under the beam; `src/scenes/lantern/homeToys.ts` draws it (with a soft shadow,
and a shade over each plank that flashes when the plank is stepped on or tapped). Where it lies on the
map, how big and which way it is turned on the ground is its baked pose (`props.chime-bridge` in
`src/core/lantern/devMapBaked.json`, written by `npm run devmap:apply`): since 12-22 on the Christmas
cabin's lawn, along the trail from the west of the plaza ring to Sled Hill.

## Repainting it

1. **Paint.** On dragon, square-on on a flat navy backdrop, with a crop of the map round the cabin's
   porch steps and `public/assets/lantern/props/home-props.webp` as references:
   `PATH=/pantheon/bin:$PATH dostal-tools-internal with-keys gemini -- dostal-tools art generate-image --provider gemini --prompt-file art/footbridge/parent.prompt.txt --ref <map crop> --ref public/assets/lantern/props/home-props.webp --aspect 16:9 --size 2K --count 4 --out <scratch dir> --name bridge`.
   The model likes seven or eight planks and corner posts; `art/footbridge/footbridge.prompt.txt` is
   the edit that took the posts off and closed the plank gaps on the kept take (pass the take as the
   only `--ref`). Count the planks: there must be six, one per note.
2. **Keep.** Copy the kept take and its `.meta.json` into `art/footbridge/` and point `SOURCE` in
   `build.py` at it.
3. **Build.** `UV_CACHE_DIR=/pantheon/scratch/uv-cache uv run --with numpy --with pillow --with scipy tools/lantern/footbridge/build.py --review <scratch dir>`
   keys off the navy (the story props' cutter), sizes the picture to `WIDTH` px (about 2x what it
   shows at on the map), and writes `src/core/lantern/footbridgeArt.json`: the deck, the six planks
   (found from the dark seams between them) and the row the icicles hang from. Look at
   `footbridge-review.png`: the pink box is the deck, the blue lines the plank seams, the green line
   the icicle row.
4. **Record.** Update `props/footbridge.webp` in `public/assets/lantern/manifest.json`.
5. **Check.** `npx vitest run tests/unit/footbridge.test.ts tests/unit/groundTurn.test.ts tests/unit/worldThings.test.ts tests/unit/lantern.test.ts`,
   `npm run build` (install budget), then `tests/e2e/twilight-toys.spec.ts` (walking across plays the planks in order,
   and every plank and icicle takes a tap where it is drawn).
