# Toy Land cut-outs

Makes painted things on the home map answer a tap without repainting a tile: each is cut out of the
2x world tiles and drawn back over the painting exactly where it is painted, so at rest nothing
changes, and on a tap the cut-out moves (src/scenes/lantern/homeToyland.ts).

```sh
UV_CACHE_DIR=/pantheon/scratch/uv-cache uv run --with numpy --with pillow --with scipy \
  tools/lantern/toyland/build.py --review /pantheon/scratch/kids-learning-app/toyland
```

- `toys.json` lists the cut-outs: `box` in painting px (the home painting's own pixels; tile c0r0
  is 0..1376 x 0..768), and how the thing is told from the ground: `"mask": "key"` (by colour, for a
  toy alone on plain grass or snow) or `"mask": "poly"` with a polygon (busy ground: an awning over
  snow and grass, a block on two others). `"patch": true` also paints the toy out of the ground
  (`<id>.patch`), for things that hop or can be moved in Dev Mode, so the painted one never shows twice.
- It writes `public/assets/lantern/props/toyland.webp` (one sheet, 256 px cells) and
  `src/core/lantern/toylandSheet.json` (each frame's index, box and sheet px per painting px).
- What a tap does, the touch area and the guide's stop are in `src/core/lantern/toyland.ts`
  (`MAP_TOYS`); tests/unit/toyland.test.ts checks every toy is in view, big enough for a finger and
  clear of signs, games, critters, things, treasures, friends and each other.
- To add a toy: find its box with a grid crop of the 2x tile, add it to `toys.json`, rebuild, look
  at the review picture, then add its line to `SPECS` in toyland.ts.
- Each toy is a Dev Mode prop `toy-<id>` (move, turn, resize); `npm run devmap:apply` bakes it into
  `src/core/lantern/devMapBaked.json` like the other props.
