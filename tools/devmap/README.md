# Dev Map tools

The home map's **Dev Mode** (`?devEdit=1`, or the 🛠 Dev Mode button on a preview) edits the layout
in the browser and keeps the edits in `localStorage` (`ramble.devMapLayout.v1`). These tools turn
such an export into source, and draw the walk graph so a change can be checked by eye.

## Bake an export: `npm run devmap:apply -- <export.json>`

In Dev Mode: **Keep → 📦 Export → ⬇ Export for devmap:apply** downloads the export. Then:

```sh
npm run devmap:apply -- ~/Downloads/ramble-hollow-map-export-2026-12-19.json --dry-run   # what it would do
npm run devmap:apply -- ~/Downloads/ramble-hollow-map-export-2026-12-19.json             # do it
```

| In the export | Written to |
| --- | --- |
| trees (moved, resized, flipped, removed, added) | `DEFAULT_VILLAGE_TREES` in `src/core/lantern/devMapEditor.ts`. Added trees keep their Dev Mode id; a tree left standing on another of the same kind and height is dropped. |
| signs | `HOME_SPOTS` `sign` in `src/core/lantern/homeMap.ts` |
| games | `HOME_PLAYS` and `HOME_DOORS` `at` and `stand`. A game moved out of view of its place's junction gets its own junction (`node`): a near one, or a new stop joined to the trails. |
| critters, friends | `HOME_PLAYS` `critters`, `FRIEND_SPOTS` in `src/core/lantern/friends.ts` |
| props (with turn and size) | `src/core/lantern/devMapBaked.json` `props`. One-point props (kettle, sled toys, secret spots, treasures, ambient critters) are read by their data modules through `bakedProps.ts`, which also moves the guide's stop to the nearest junction when a prop moved far. Multi-part props (chime footbridge, acorn xylophone, bell) are posed by the scene as one group (`src/scenes/lantern/propGroup.ts`). A prop edit is `{ x, y, rotation?, scale?, ground? }`: `rotation` spins the picture on the screen (degrees clockwise), `ground` turns a flat thing on the ground (degrees clockwise seen from above, drawn squashed by `GROUND_RATIO` so it still lies flat; the footbridge takes it). Each is left out when it is 0 (or size 1), so exports from before `ground` existed bake unchanged. |
| trail points and edges | `TRAIL_NODES` / `TRAIL_EDGES` in `homeMap.ts` (moved, added, deleted points; connected and cut edges) |
| drawn paths (strokes) | walk points every ~50 px along each new stroke (`s<N>p<k>`, crossings `x<N>n<k>`), joined to the junctions it passes; old straight trails it follows are cut (`devMapOps.fitStrokes`) |
| strokes and comment pins | kept as notes in `content/devmap/notes.json` (Dev Mode's 🗒 Notes layer) |
| the export itself | archived as `content/devmap/exports/<date>[-<label>].json` (screencaps left out) |

After writing it reloads the layout, checks every junction can still be walked to from the plaza,
and warns about signs standing on a trail. Then run the unit tests: the spacing guards
(`home-map-spacing`, `lantern`, `cocoa`, `worldThings`...) say when something now overlaps.

**Idempotent.** A second run of the same export changes nothing: an export already listed in
`devMapBaked.json` `bakes` is skipped (`--force` bakes it again, over any later changes).

**Stale browser patches are safe.** Every value an export set is kept in `devMapBaked.json`
`history`. When the home map opens, the saved patch is rebased over the baked layout
(`devMapOps.rebaseDevMapPatch`): an added tree whose id is now baked is a move of that tree, values
equal to the baked layout or to an exported (already baked) value are dropped, and notes already
archived are dropped. So a browser still holding a baked export shows no changes and draws nothing
twice. (A thing dragged back by hand to exactly an older exported spot is dropped the same way.)

Builder proposals go through the same tool: write them as an export with a `label` (see
`content/devmap/exports/2026-12-19-proposals.json`) and bake it.

## Draw the walk graph: `npm run devmap:picture`

```sh
npm run devmap:picture -- --out map.png --scale 0.45                       # the whole open block
npm run devmap:picture -- --out letters.png --crop -1376,250,1900,1300 --scale 0.6 --export content/devmap/exports/2026-12-19.json
```

The painting tiles stitched, with the trails (cyan), named junctions (white, labelled), walk points,
signs (orange squares), game rings (blue), friends (purple) and, with `--export`, that export's
drawn paths (red) and pins. `--crop x,y,w,h` is in painting px (tile `c0r0` covers 0..1376 x 0..768).

## Files

- `apply.mjs`: the bake. `load.mjs`: loads the game's TypeScript layout modules through Vite.
- `picture.mjs`: the picture. `--ground` also outlines the painted ground no trail may cross.
- `src/core/lantern/paintedGround.ts`: those outlines (buildings, the pine stand west of the plaza, logs, rocks,
  water), traced from gridded crops of this picture. `tests/unit/paintedGround.test.ts` keeps every trail off
  them, keeps the plaza a ring, and checks that a drawn path is walked unless it runs across one.
- `src/core/lantern/devMapOps.ts`: the pure editor model (stroke fitting, path ops, poses, undo, rebase).
