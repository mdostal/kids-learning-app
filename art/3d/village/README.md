# The 3D village kit

The founder's winter painting (`source/painting.jpg`, the original 1376x768 picture; the game ships a re-encoded copy as `public/assets/lantern/worlds/winter-isometric-map.jpg`) rebuilt as a real 3D model,
for fly-overs and fly-throughs that move through geometry (story gpu3d-10, design §B2). It is made
by `tools/village3d` (see that README for the pipeline).

It is waiting at the founder's gate: nothing in the game uses it yet.

| File | What it is |
| --- | --- |
| `village.glb` | the kit: glTF 2.0, meshopt-compressed (`EXT_meshopt_compression`, `KHR_mesh_quantization`), WebP textures (`EXT_texture_webp`), unlit materials (`KHR_materials_unlit`) |
| `village.json` | what the export holds, its size, the bake sizes |
| `source/painting.jpg` | the original painting (827 KB, md5 b6925577…), the source of everything here |
| `source/gemini/*.jpg` | the Gemini paintings the model uses, made from crops of the painting, each with its prompt and model in `.meta.json`: the ground clean plates and each cabin's side, back and front walls |

## What is in `village.glb`

The units are metres. The file is Y-up, as glTF always is. +X is east and -Z is north (the painting looks north).

| Node | What it is | How it is coloured |
| --- | --- | --- |
| `terrain` | the snow heightfield, 0.5 m mesh, about 115 x 118 m | the clean ground plate, projected from the painting's camera, fading to snow past the picture's edges |
| `cabin_center`, `cabin_right`, `cabin_left` | walls, gables, thick snow roofs with overhangs, chimney, steps, porch, dormer | one 2048² atlas each, baked from the render's materials (the painting where it saw the cabin, the Gemini walls and roof snow elsewhere) |
| `arch`, `sled` | stone arch and [bent-ash sled](../../../tools/village3d/sled/README.md) | a 512² bake each |
| `pine_*` (101 instances, 13 shared meshes) | 28 painted pines and the 73-tree fir stand | pine strip textures unrolled from the painted pines (not the painting's exact pixels) |
| `painting_camera` | the solved camera | at this camera the kit lines up with the painting |

Checked by `tools/village3d/check_glb.py`, which renders the file by itself from `painting_camera`:

- The mean difference from the painting is 16.71/255 with the new sled.
- In the original kit, the difference inside the pines (15% of the frame) was 44/255, because the pines carry strips rather than the
  painted pixels. Everywhere else it was 11.6/255.
- The render itself, with live projection, is 8.9/255.

## Load it (three.js)

The file needs `MeshoptDecoder` and WebP support:

```ts
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltf = await loader.loadAsync('village.glb');
```

## Known limits (honest read, 2026-12-20)

- Roof backs and far roof slabs are plain lit snow: smooth, hard-edged, card-like up close.
- The left cabin's porch is a projected box; its railing and steps smear when seen from the side.
- The pines are faceted tiered cones; fine at the painting's distance, poor up close.
- The right cabin doesn't fit one box: with the camera fixed, its far corners miss the painting by 8 to 14 px.
