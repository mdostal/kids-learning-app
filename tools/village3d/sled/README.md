# Ramble Hollow sled

The standalone model in `art/3d/sled/` and the village prop use the same bent-ash mesh.
The rig, model builder and proofs live here. The candidate sprite and movie stay in scratch.

## Model and coordinates

`sled.glb` has one indexed mesh, 9,412 triangles, one material with an embedded grain texture
and 356,508 bytes. Its bounding box measures 3.435 × 1.575 × 1.408 m. The standalone export
keeps Blender coordinates in metres, **+X forward, +Y left, +Z up**. When loading into a
Y-up world, rotate the root −90° around X. The village export already converts to Y-up.

| Node | Local meaning |
| --- | --- |
| `sled` | Mesh and root, origin on the runner plane under the deck |
| `seat_back` | Taller rider's seat, 0.521 m behind the origin, 0.848 m high |
| `seat_front` | Smaller rider's seat, 0.396 m forward, same height |
| `rope` | Tow attachment near the front crosspiece |
| `ground_back`, `ground_front` | Centreline below the rear and front legs at Z = 0 |

The five markers are children of the root. `sled.json` records their translations, dimensions,
budgets and the drawing parameters used by `build_sled.py`. The neutral figures are proof-only.
Their rounded hips and feet touch the seat plane. Each pose follows its seat marker.

## Rebuild

Run from the repo root in Bash. Use Blender 5.2.6, the [village Python environment](../README.md),
ffmpeg with libx264, and the project's installed npm dependencies. The shell functions below use
nice level 10. The standalone model and turntable need only the environment block and Blender.

```bash
export S=/pantheon/scratch/kids-learning-app/sled3d V=/pantheon/scratch/kids-learning-app/village3d
export VILLAGE3D_SCRATCH=$S VILLAGE3D_VENV=$V/venv
. tools/village3d/env.sh
export TMPDIR=/pantheon/scratch/tmp npm_config_cache=/pantheon/scratch/npm-cache HOME=$S/home OPENBLAS_NUM_THREADS=1
D=tools/village3d/sled
W=$S/work
mkdir -p "$W" "$S/ref" "$S/proof"
v3d_blender -b -t 6 --python-exit-code 1 -P "$D/build_sled.py"
```

The map proofs reuse steps 1–5 of the [village pipeline](../README.md), prepared with its
default scratch directory `$V`. The comparison and sprite use the original 480 × 393 cutout
and its measurements. The two files in `$S/ref` came from the sibling sled-prop checkout.
To populate empty scratch inputs from those sources, run the following.

```bash
cp -R "$V/solve" "$V/terrain" "$V/cabins" "$V/tex" "$W/"
REF=/pantheon/code/worktrees/kids-learning-app/sled-prop
cp "$REF/public/assets/lantern/props/sled.webp" "$REF/src/core/lantern/sledArt.json" "$S/ref/"
```

Build the studio comparison, eight views, hill stills, seats, transparent sprite and movie in
three passes. Each mode can also run separately. Blender writes to `$S/passes`. The second
step composites and measures those passes with the village venv.

```bash
v3d_blender -b -t 6 --python-exit-code 1 -P "$D/render_sprite.py" -- match turntable
v3d_python "$D/sheets.py" match turntable

v3d_blender -b -t 6 --python-exit-code 1 -P "$D/render_sprite.py" -- sprite hill seats
v3d_python "$D/sheets.py" candidate hill seats

v3d_blender -b -t 6 --python-exit-code 1 -P "$D/render_sprite.py" -- ride
v3d_python "$D/sheets.py" ride
nice -n 10 tools/village3d/encode.sh "$S/frames" "$S/proof/ride.mp4"
nice -n 10 ffprobe -v error -count_frames -select_streams v:0 \
  -show_entries stream=codec_name,width,height,avg_frame_rate,duration,nb_read_frames "$S/proof/ride.mp4"
```

Rebuild and check the village kit with the new sled at the crest.

```bash
v3d_blender -b -t 7 --python-exit-code 1 -P tools/village3d/build_scene.py -- \
  --work "$W" --no-stretch-guard --save "$W/village-bake.blend"
v3d_blender -b -t 8 "$W/village-bake.blend" --python-exit-code 1 -P tools/village3d/export_kit.py -- \
  --work "$W" --out art/3d/village/village.glb
v3d_blender -b -t 6 --python-exit-code 1 -P tools/village3d/check_glb.py -- \
  --glb art/3d/village/village.glb --painting art/3d/village/source/painting.jpg --out "$W/check"
nice -n 10 npx vitest run tests/unit/sled3d.test.ts tests/unit/village3dKit.test.ts
nice -n 10 npx tsc --noEmit
```

## Reading the proofs

| Under `$S/proof` | What to check | Cycles time on this machine |
| --- | --- | --- |
| `match.png`, `turntable.png` | Painting, model and difference overlay, then eight angles | 40.61 s together |
| `hill-{crest,middle,bottom}.png`, corresponding `-3x.png` crops, `seats.png`, `candidate-vs-ref.png` | Runner contact, deck seating and projected lines | 15.00 s including sprite |
| `ride.mp4`, `ride-contact.png` | 1376 × 768, H.264 High 4.0, 75 frames at 25 fps, ten sampled crops | 68.28 s for 75 frames |

Times cover the Blender scripts on six CPU threads, excluding compositing and encoding.
The studio silhouette has **0.90617 IoU**. Both alpha masks use a threshold of 128 on the
same 480 × 393 canvas, with no shadow or riders. Coral marks painting-only pixels and teal
marks model-only pixels. The largest differences are the backrest and the runner curls.
The wood is more regular and less worn than the painting.

The map camera stays fixed. `hill.py` casts rays through a quadratic path passing through
(98, 452), (245, 548) and (375, 638), then fits one plane to 14 samples under both runners.
The ride eases in and out. The painting's old sled is covered with the village snow plate
and a feathered sample of adjacent snow. Each frame casts the model and rider triangles
onto the fitted plane along the key light. Two blur radii keep the runner contact darker
and sharper than the blue-grey shadow from the deck. The approximation ignores smaller
snow undulations. The unlit village GLB retains the original ground texture, including a
faint old shadow at the crest. The moving shadow is composited in the proofs and sprite.

`$S/candidate/sled.webp` is 480 × 303, 22,158 bytes, with a transparent shadow.
Its crest view and shadow margin leave less canvas for the wood than in the studio view.
Check placement before substituting it in a game. `$S/candidate/sledArt.json` projects
the deck edge, rail, seat, ground and runner spacing through that same crest camera and
crop. Only the separate snow patch metadata (`bare`) comes from the reference.
