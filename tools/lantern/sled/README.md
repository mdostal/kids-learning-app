# tools/lantern/sled: the painted Sled Hill sled

The sled on Sled Hill is one painted picture, `public/assets/lantern/props/sled.webp`: a slatted
deck, a low backrest at the upper left and two runners that curl up at the lower right, in the
map's three-quarter view (founder 12-21: the ride's sled used to be a blown-up cut of the painted
map, "a placeholder" that "looks like trash over the others"). The same picture is the sled that
rests on the hill, the sled the guide rides and the cocoa delivery's tow sled.

`build.py` cuts it out of its take and writes three things:

- `public/assets/lantern/props/sled.webp`, the sled on transparency;
- `public/assets/lantern/props/sled-hill-snow.webp`, a patch of the home map with the small sled
  that was painted on the hill painted out (the game lays it over the map for good);
- `src/core/lantern/sledArt.json`, what the tool measured in the picture, in its own px:

| key | what it is | who uses it |
| --- | --- | --- |
| `nearEdge` | the deck's near edge: the crease where the top of the nearest slat meets its side, from the back of the deck to its front corner | `SLED_DECK` in `src/core/lantern/sledRig.ts` |
| `rail` | everything below this line is the near rail (slat edge, side board, near legs, near runner) | `sledTextures` in `src/scenes/lantern/sledProp.ts` cuts it out and draws it over the riders |
| `seat` | the riders' seats lie on this line, a little under `rail` | `deckSeat` in `sledRig.ts` |
| `ground` | the near runner's foot on the snow | `SLED_CONTACT_Y` (what the sled sorts at), the shadow |
| `across` | the step from the near side of the sled to its far side | `SLED_FOOTPRINT` (the shadow, and the map's crowding check) |
| `bare` | where the snow patch goes on the map (painting px) | `addHillSled` in `src/scenes/lantern/HomeScene.ts` |

How big the sled is on the map (`SLED_REST_WIDTH`, `SLED_RIDE_GROW`, `SLED_TOW_WIDTH`), where the
riders sit along the deck (`SLED_SEAT_T`), where they stand to climb on (`SLED_BOARD`) and where they
hop out at the bottom (`SLED_HOP_OFF`) are in `sledRig.ts`; where it rests and the run it rides are `SLED` and `SLED_RIDE` in
`src/core/lantern/worldThings.ts`.

## Repainting it

1. **References.** `UV_CACHE_DIR=/pantheon/scratch/uv-cache uv run --with numpy --with pillow --with scipy tools/lantern/sled/build.py --refs <scratch dir>`
   writes two crops of the home map: the hill round the painted sled and the sled close up.
2. **Paint.** On dragon, on a flat navy backdrop, with those two crops and
   `public/assets/lantern/props/home-props.webp` as references:
   `PATH=/pantheon/bin:$PATH dostal-tools-internal with-keys gemini -- dostal-tools art generate-image --provider gemini --prompt-file art/sled/sled.prompt.txt --ref <scratch dir>/sled-area-4x.png --ref <scratch dir>/sled-cut-8x.png --ref public/assets/lantern/props/home-props.webp --aspect 4:3 --size 2K --count 4 --out <scratch dir> --name sled`.
   Pick the take that matches the painted sled best: a flat, empty deck, the whole near side in
   view, navy showing between the legs, no shadow on the backdrop.
3. **Keep.** Copy the kept take and its `.meta.json` into `art/sled/` (`approved_by` stays `null`
   until a person approves it) and point `SOURCE` in `build.py` at it.
4. **Build.** `UV_CACHE_DIR=/pantheon/scratch/uv-cache uv run --with numpy --with pillow --with scipy tools/lantern/sled/build.py --review <scratch dir>`
   keys off the navy (the story props' cutter), sizes the picture to `WIDTH` px (about 2x what it
   shows at on the ride), measures it and makes the snow patch. Look at both review pictures:
   - `sled-review.png`: the sled on snow and on twilight navy (clean edges, no navy fringe), then
     the lines on it. Pink is the near edge and must lie on the crease of the near slat; blue is
     the rail line; green the seat line; orange the near runner's foot; dashed orange the far
     runner's foot. The last panel is the near rail alone: it must show only the sled's near side.
   - `sled-hill-review.png`: the hill as painted, the hill with the patch on it (no ghost of the
     sled or its shadow, no edge), and what was filled in.
   `RAIL_LIP` and `SEAT_DROP` set how much of a rider's lower edge the rail covers; `BARE_HALF` and
   `BARE_SHADOW` how far the patch reaches round the painted sled and over its shadow.
5. **Record.** Update `props/sled.webp` and `props/sled-hill-snow.webp` in
   `public/assets/lantern/manifest.json` (size, date, sources).
6. **Check.** `npx vitest run tests/unit/sledRig.test.ts tests/unit/worldThings.test.ts tests/unit/mapCrowd.test.ts tests/unit/lantern.test.ts`
   (wood under every seat, clean corners, the footprint clear of the trails), `npm run build`
   (install budget), then the sled tests in `tests/e2e/grounded-walk.spec.ts` and
   `tests/e2e/cocoa.spec.ts`. Ride it yourself in rich, lite and twilight: a rider must read as
   sitting in the sled, its bottom on the deck.
