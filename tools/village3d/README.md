# village3d: the painted village as a real 3D model

Story gpu3d-10 (epic gpu-and-3d-flyover, design §B2). The founder's winter painting
(`art/3d/village/source/painting.jpg`, 1376x768; the game ships a re-encoded copy as the home tile) is a picture of a 3D scene. These tools rebuild it as
one, so that a fly-over or fly-through moves through real geometry instead of tilting a flat picture.

- The painting's camera is solved from the cabins' corners and the round clearing.
- The snow terrain comes from monocular depth.
- The three cabins are low-poly models fitted to their painted silhouettes. Their fronts carry the
  painting by camera projection. Their sides and backs are Gemini paintings made from crops of the
  same picture.
- Every painted pine is a 3D tree. The stone arch is a simple model. The [sled](sled/README.md) has bent runners, a slatted deck and rider anchors.

Output:

- a test render (Blender Eevee);
- a review page;
- the game kit `art/3d/village/village.glb` (see its README).

## Rules this follows

- **Nothing under `$HOME`.** `env.sh` pins every cache and config dir that Blender, Python, pip, uv,
  Hugging Face, torch, Mesa and npm would use under `/pantheon/scratch` (founder rule 11/13).
  - Source it before every step.
  - Check `ls -la ~/.config ~/.cache` before and after a run (the review run of 2026-12-20 left
    nothing new; see the PR).
- **The machine is shared.** Heavy steps run `nice -n 10` through `v3d_blender` and `v3d_python`.
- **Pictures come only from Gemini**, and only made from crops of the founder's own painting:
  - command: `dostal-tools-internal with-keys gemini -- dostal-tools art generate-image --provider gemini ...`;
  - run one job at a time (parallel runs hit the key-store lock).
  - The pictures used are committed under `art/3d/village/source/gemini/`, each with its `.meta.json`, so a rebuild does not have to pay for them again.
  - The prompts are in `data/prompts/`.

## Setup (once)

```sh
. tools/village3d/env.sh
# Blender 5.2.6 LTS from the official tarball (no root):
mkdir -p /pantheon/tools/blender && cd /pantheon/tools/blender
curl -LO https://download.blender.org/release/Blender5.2/blender-5.2.6-linux-x64.tar.xz   # check its sha256
tar xf blender-5.2.6-linux-x64.tar.xz && mv blender-5.2.6-linux-x64 5.2.6 && rm blender-5.2.6-linux-x64.tar.xz
cd -
# the Python venv (see requirements.txt for the install line)
```

Two notes on the GPU:

- HIP (Cycles on the RX 7900) needs ROCm, which isn't installed and needs root.
- Eevee runs headless on the GPU through OpenGL, so the renders use Eevee.

The kit bake uses Cycles on the CPU.

## The pipeline

Every command runs from the repo root after `. tools/village3d/env.sh`. `W=$VILLAGE3D_SCRATCH` is the
work area; nothing big is written to the repo.

| Step | Command | Writes (under `$W`) |
| --- | --- | --- |
| 1. depth | `v3d_python tools/village3d/depth.py art/3d/village/source/painting.jpg $W/depth` | `depth/disparity.npy` (Depth Anything V2 small, CPU) |
| 2. camera | `v3d_python tools/village3d/solve_camera.py --painting art/3d/village/source/painting.jpg --out $W/solve` | `solve/camera.json`, `overlay.png`; exits 1 if a corner is off by 4 px or more |
| 3. terrain and pines | `v3d_python tools/village3d/terrain.py --painting art/3d/village/source/painting.jpg --solve $W/solve --depth $W/depth --out $W/terrain` | `terrain/terrain.npz`, `pines.json`, overlays |
| 4. cabins | `v3d_python tools/village3d/fit_cabins.py --painting art/3d/village/source/painting.jpg --solve $W/solve --terrain $W/terrain --out $W/cabins` | `cabins/cabins.json`, `fit.png` (IoU per cabin) |
| 5. textures | `v3d_python tools/village3d/textures.py --painting art/3d/village/source/painting.jpg --solve $W/solve --terrain $W/terrain --cabins $W/cabins --gemini art/3d/village/source/gemini --out $W/tex` | ground plate, pine strips, wall paintings, roof snow |
| 6. scene and render | `v3d_blender -b -P tools/village3d/build_scene.py -- --work $W --frames --closeups --samples 32 --start az=30,pitch=46,dist=104,fov=15,target_dx=-1,target_dy=5 --save $W/village.blend` | `render/frames/*.png` (75 frames), `render/closeups/*.png` |
| 7. encode | `tools/village3d/encode.sh $W/render/frames $W/review/village3d-test.mp4` | the clip (H.264 High@4.0, 25 fps) |
| 8. review page | `v3d_python tools/village3d/review.py --work $W --today public/assets/lantern/arrival/lantern-hollow.mp4 --painting art/3d/village/source/painting.jpg` | `review/index.html`, contact sheets, close-ups, last frame vs painting; text from `review/notes-in.json` |
| 9. kit | `v3d_blender -b -P tools/village3d/build_scene.py -- --work $W --no-stretch-guard --save $W/village-bake.blend`, then `v3d_blender -b $W/village-bake.blend -P tools/village3d/export_kit.py -- --work $W --out art/3d/village/village.glb` | `art/3d/village/village.glb` and `village.json` |
| 10. kit check | `v3d_blender -b -P tools/village3d/check_glb.py -- --glb art/3d/village/village.glb --painting art/3d/village/source/painting.jpg --out $W/export/check` | renders the `.glb` alone from its camera and 35° off; exits 1 past `--max-mae` |

The hand-picked pixels (cabin corners, the clearing, every pine's tip and foot, the original sled, the arch,
the ground holes) are in `data/annotations.json`. The solved results of record are committed
in `data/`: `camera.json`, `cabins.json` and `pines.json`. `tests/unit/village3dKit.test.ts` checks
them, the env pins and the kit.

## How it colours the model

Everything is emission (the painting is already lit). Each surface shows the painting through the
painting's own camera where the painting saw that surface. Elsewhere it shows its own texture
(a Gemini wall painting, the painted roof snow, a pine strip), lit by a fixed sun to match.

The painting counts as having seen a surface when all of these hold:

- the surface faces the camera;
- it is inside the picture;
- it passes a depth test against a depth map rendered from the painting's camera;
- in the render only, the current view isn't so much more square-on than the painting's that the
  painted pixels would stretch (the stretch guard).

The ground under every modelled thing is a Gemini clean plate. Past the picture's edges it is
mirrored and fades to snow.

## Files

| File | What it does |
| --- | --- |
| `env.sh` | the pins, `v3d_blender`, `v3d_python` |
| `depth.py` | Depth Anything V2 small → disparity |
| `solve_camera.py` | the camera and cabin boxes by least squares |
| `terrain.py` | object mask, depth calibration, heightfield, pine placements, fir stand |
| `fit_cabins.py` | roof overhangs, snow thickness and gable height fitted to each painted silhouette |
| `kit/cabin_geom.py` | cabin parts (walls, gables, roof slabs, ridge, chimney, porch, dormer) in plain Python |
| `textures.py` | ground plate, masks, pine strips, wall paintings, roof snow |
| `build_scene.py` | Blender scene, projection materials, the camera move, renders |
| `encode.sh` | frames → H.264 like `tools/arrival/encode.sh` |
| `review.py` | the founder's review page |
| `export_kit.py` | bakes each cabin's look (Cycles), projects the ground, instances the pines, exports the `.glb`, packs it with gltfpack (meshopt) |
| `check_glb.py` | renders the exported `.glb` by itself and compares it with the painting |
