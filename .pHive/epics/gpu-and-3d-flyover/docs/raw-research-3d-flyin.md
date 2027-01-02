# Research: restoring real 3D for the fly-in / fly-over / fly-through

Read-only research, 2026-12-20. Checkout: `/pantheon/code/worktrees/kids-learning-app/gpu-and-3d-flyover` at `1bcef6f7` (origin/dev, merge of PR 265). Thumbnails: `/pantheon/scratch/kids-learning-app/gpu-3d-plan/thumbs/`.

## TL;DR

- **The fly-in shipped today is a planar warp of the flat painting.** `lantern-hollow.mp4` (2.08 s, 50 frames, 1180x820, H.264 High, 1.23 MB) was rendered by `tools/arrival/render_25d.py` (NumPy and Pillow, **not Blender**: Blender is not installed on dragon). It is a ray-to-plane homography of the stitched 3x3 painted tiles. The camera pitch goes 34° → 52°, yaw −13° → 0° and vertical FOV 38° → 18°, then it holds 6 frames on `landing.webp`. There is no geometry at all: cabins, pines and the arch are pixels on a tilted sheet, and they stretch and lean as the sheet rotates. **That is the "twist of a crappy 2D world".** See `thumbs/clip-contact.jpg`: frames at 0, 0.5, 1.0, 1.5 and 2.0 s, plus `landing.webp`.
- **There are no "TRUE 3D" model files anywhere.** I checked git history on all branches and remotes, `/pantheon/scratch` (depth 7), the stale checkout `/pantheon/code/kids-learning-app`, and the T3/antigravity provider dirs, for `.glb`, `.gltf`, `.obj`, `.fbx`, `.blend`, `.usdz`, `.ply`, `.splat`, `.spz` and depth maps. None belong to this app. (The only hits are old Java OBJs under `scratch/code-report`.) The "3D originals" the founder remembers are **2D images painted in a 3D-render style**: the original isometric village `winter-isometric-map.jpg`, the "3D plushie" sprite sheets and the painted cabin interiors. They read as 3D because they were generated that way, but each one is a single flat picture with no depth data.
- **The original village drawing still exists, and it is still the home tile.** It is `art/worlds/winter-isometric-map.jpg`, 1376x768, 827 KB, md5 `b6925577...`, in the stale checkout `/pantheon/code/kids-learning-app/art/worlds/` (untracked, dated 2026-12-02). A byte-identical copy is at `/pantheon/scratch/kids-learning-app/pillowfort/village.jpg`. The app ships it re-encoded (356 KB, commit `7c0399c2`, 12-12) as tile `c0r0`. The tile world around it, from `9761889e` (12-04), ring 1 `75ab3816` (12-04) and the launch-block restore `7c0399c2` (12-12), was outpainted by Gemini in the same oblique 3D-render style. So the world was never "flattened" by replacing art. It was always flat pictures. What flattened the *motion* was treating those pictures as a plane in the fly-in (12-15 Three.js version) and then in the clip (12-18).
- **Most promising route:** keep today's offline-clip pipeline (option d) but feed it a real 3D village. The geometry would be generated or fitted meshes for the core buildings, pines, arch and sled, on a sculpted snow heightfield, made at build time from the original isometric art. Re-project the painting onto that geometry from the landing camera, so the match-cut stays pixel-exact. Render it in Blender on dragon's Radeon RX 7900 (HIP). This costs nothing at run time and reuses the H.264, range-serving, Lite-fallback and budget-check work. The same GLBs later unlock a live Three.js fly-through (a) as a post-install pack.
  - A Gaussian splat of the original image (World Labs Marble, or Genie 4 frames) is the fastest *spike* to see the village in true 3D. Render it offline into the clip rather than shipping a splat renderer to tablets.

## 1. The current fly-in, exactly

### Files and what they do

| File | Role |
| --- | --- |
| `src/scenes/lantern/HomeScene.ts:698-712` | Startup trigger. `shouldAutoArrive()` (`src/core/lantern/exitMoments.ts:301`) runs it once per session (`sessionArrivalPlayed`), never on return from a place, and not under webdriver unless `?swoop=1`. It starts 120 ms after the map is built: `this.time.delayedCall(120, () => this.triggerFlyIn())`. |
| `HomeScene.ts:847-866` `triggerFlyIn` | Plays `Tones.sparkle`, then calls `startVillageFlyIn({tier, heroMapPt, mapScale})`. `onLand`: the hero cheers and friends wave. `onDone`: the camera follows the hero. |
| `src/scenes/lantern/villageFlyIn.ts` (247 lines) | **Rich (`3d`):** a muted `<video>` in a fixed DOM wrapper over the canvas (z 40), poster `landing.webp`. When the clip ends there is a 150 ms opacity fade, then a 0.4 s Catmull-Rom camera pan from the landing frame to the guide's saved spot. **Lite:** 4 WebP layers zoom with parallax over 0.9 s, then the same pan. **Reduced motion:** a 200 ms fade, then a cut. A stuck clip (no progress 300 ms after `play()`) falls back to Lite. The first tap plays 2.5x faster; a second tap jumps to the cut. |
| `src/scenes/lantern/arrivalClip.ts` | Clip playback, stall detection and release. |
| `src/core/lantern/arrival.ts` | Pure numbers. Landing point L = (765, 500) in painting px. `stallMs` 300, `clipMaxMs` 3500, `cutMs` 150, `panMs` 400, `liteMs` 900, `fastForward` 2.5, `holdS` 0.25. `LITE_LAYERS` k = 0.06, 0.10, 0.16, 0.34. |
| `src/core/lantern/quality.ts` | `rich` unless reduced motion, no WebGL, `deviceMemory < 4` or `hardwareConcurrency <= 2`. `?quality=lite\|rich\|auto`, saved under `kla.quality.v1`. |
| `src/scenes/lantern/previewBar.ts:89-135` | The dev/preview-only "▶ Replay Intro" button (`onSwoop`). `HomeScene.ts:556` keeps it off a child's screen. |
| `src/scenes/UiScene.ts` | No fly-in code (its only "flying" is the star-token animation). |
| `tools/arrival/README.md`, `render.py` (325 lines, Blender), `render_25d.py` (400 lines, NumPy), `encode.sh`, `landing-capture.mjs`, `lite-export.mjs`; `scripts/arrival-check.mjs` | The pipeline. `render.py` is the *designed* Blender source: camera-project the landing frame onto the terrain, with 3D cone pines. It was never run, because there is no Blender on dragon. **`render_25d.py` produced the shipped clip** (commit `2bbc32e1`, 2026-12-18): a ground-plane-only projection with no pines or houses in 3D. Its Lite pines are flat cut-outs in the layer PNGs. |
| `docs/plan/arrival-clip-and-exit-moments.md` (PANT-2664, last `8e6a3005` 12-16) | The locked plan. §3.1 says to "UV-project home-winter ... onto the terrain **and building meshes** ... Sculpted 3D pines, roofs and smoke are extra geometry". **That part was never built.** |
| `docs/plan/cloud-meadow-sky-archipelago.md` | Not about the fly-in. Its sky place uses layered 2.5D parallax (L0–L4). Only relevant as a pattern for option (c). |
| `docs/decisions.md:143` (PANT-1808) | Bake 3D to sprites; no live three.js layer. No decisions entry covers the arrival clip itself. |

### Assets

All in `public/assets/lantern/arrival/`:

| File | Size |
| --- | --- |
| `lantern-hollow.mp4` | 1,229,108 B |
| `landing.webp` | 90,960 B |
| `lite-1-sky.webp` | 146 B (a flat colour) |
| `lite-2-pines.webp` | 32,754 B |
| `lite-3-village.webp` | 66,612 B |
| `lite-4-bokeh.webp` | 20,854 B |

`npm run budget` on the current `dist/` reports the arrival assets at 1.37 MB.

### Timeline of fly-in versions

| Date | Commit(s) | Version |
| --- | --- | --- |
| 12-08 | `54137d75` (PANT-2046) | Unrelated: "drag-fly" of the guide. |
| 12-15 | `f594497e`, then `c649c199` (branch `origin/feat/hybrid-25d-preview`), merged as PR 180 `ea92b0c2` | **Live Three.js fly-in**: 477 lines, `import('three')` on demand. A `PlaneGeometry(17.92 x 10, 48x32)` bent into a snow bowl by `valleyHeight()`, textured with `winter-isometric-map.jpg`, with billboard pine planes and billboard plushies, a 3.5 s Bezier and a 42° camera. Screenshot: `docs/story/shots/2026-12-15-art-plush-cast/flyin-3d.jpg` → `thumbs/threejs-flyin-1215.jpg`. The plan doc's own verdict: "Billboards read as cardboard ... last frame does not match". |
| 12-15/16 | `0bed493b`, `9545d1e0`, `a156390e` "drop three", `419f9e67` (three back as a devDependency for `proof/`), `1f92cc50` (tools/arrival) | PANT-2665 replaced it with the clip and Lite architecture. |
| 12-18 | `2bbc32e1` | The actual clip and Lite layers, from `render_25d.py`. |
| 12-16/18 | `99d0c250`, `96d6e8eb` (PANT-2828) | Offline and arrival-recovery fixes. |

### Frames

`thumbs/clip-contact.jpg` holds frames at 0, 0.5, 1.0, 1.5 and 2.0 s, plus `landing.webp`, taken with ffmpeg straight from the mp4. That was cheaper than Playwright and needed no dev server. At t = 0 the far cabins are visibly stretched, and the striped awning from the next tile is smeared along the bottom edge. Every object rotates as part of the ground sheet.

## 2. "TRUE 3D" originals: candidate assets

None of these are 3D data. All are single 2D images except where noted.

| # | Path | Size | What it shows | Thumbnail |
| --- | --- | --- | --- | --- |
| 1 | `/pantheon/code/kids-learning-app/art/worlds/winter-isometric-map.jpg` (untracked in the stale spike checkout, 12-02) | 1376x768, 827,131 B | **The original 3D-render-style isometric village.** Three snow-roofed cabins around a round clearing, pines, a stone arch to the desert, a sled and pebble trails. Byte-identical copy: `/pantheon/scratch/kids-learning-app/pillowfort/village.jpg`. Same picture in history: `c232a995` (12-02, `public/assets/lantern/worlds/`), re-encoded to 356 KB in `7c0399c2` (12-12). | `thumbs/orig-winter-isometric-map.jpg` |
| 2 | `public/assets/lantern/worlds/winter-isometric-map.jpg` (shipped, home tile c0r0) | 1376x768, 356,612 B | The same picture, re-encoded. | `thumbs/public-winter-isometric-map.jpg` |
| 3 | `public/assets/lantern/worlds/tiles/*.webp` (143 files, 33 MB) and `tiles2x/` (9 files, 6.3 MB) | 1376x768 each | The outpainted world, in the same oblique render style. Working PNGs and all the takes are in `/pantheon/scratch/kids-learning-app/paint/` (3.3 GB). | `thumbs/current-3x3-core-tiles.jpg` (3x3 launch block) |
| 4 | `/pantheon/scratch/kids-learning-app/genie/session1_frames/`, `session2_frames/` (12-04) | 12 and 15 JPEGs, 1280x720, kept at 1 fps | **The closest thing to a real 3D fly-through of the original village:** Genie 4 world-model video seeded with #1. The camera walks along the pebble trail and the cabins hold their volume from new angles. Only 1 fps stills were kept (288 frames were streamed). Script: `probe_genie4.py`; about $1.21 a session; 720p; drifting camera. | `thumbs/genie-s1-contact.jpg` |
| 5 | `/pantheon/scratch/kids-learning-app/pillowfort/` | | Pillowfort trial inputs only: `village.jpg` (= #1), `lantern-parts.png` and `prompt-1.txt`. No export was saved. The founder's verdict (12-05): it built a fully 3D world but a tiny one, "a good demo". | `thumbs/pillowfort-lantern-parts.jpg` |
| 6 | `public/assets/lantern/places/big-letters-cabin.jpg` (`e43270da`, 12-03), `christmas-living-room.jpg` (`1d8cfa41`, 12-14), `reading-cabin.jpg` (`b45b7200`, 12-18) and 24 more places (12 MB total) | 2360x1640 | The "3d interior cabin" style: painted rooms that look rendered. | `thumbs/place-*.jpg` |
| 7 | `/pantheon/code/kids-learning-app/art/faces/shared-3d-faces-sheet.jpg` (12-02) | 1376x768, 494 KB | A sheet of 3D-style face parts for the old puppet. | `thumbs/shared-3d-faces-sheet.jpg` |
| 8 | `public/assets/lantern/plush/*.webp` (`b37fae5e` 12-14, `c649c199` 12-15) | 1024x640, about 150 KB each | "3D plushie" 8-pose sheets, generated as images (`tools/lantern/plush/build_plush_atlases.py` reads antigravity image outputs). | |
| 9 | `proof/model.ts`, `proof/turn.ts` (PANT-1808, `eed3750c` and `73827fe8`, 12-05) | | **The only real 3D geometry ever in the repo:** a stand-in guide and house built from three.js primitives in code. Images: `docs/media/turn-3d-*.jpg`. | |
| 10 | Website `assets/flyin-3d.webp`, `assets/hero-village.webp` (`5f17f421` / `a79c4f92`, 12-15, on the gh-pages/oss commits) | 80 KB, 106 KB | Marketing stills of the 12-15 Three.js fly-in and the village. | |

Branches checked: `git branch -a | grep -i 3d` returns only `feat/gpu-and-3d-flyover`. Also checked: `origin/feat/hybrid-25d-preview` (the 12-15 Three.js fly-in), `origin/feat/plush-lantern-village`, `origin/pant-2725-arrival-assets` and the local `spike/puppet-v2`. None has a mesh or depth asset.

## 3. Dependencies

- `three@^0.187.0` and `@types/three` are **devDependencies only** (`package.json:58,64`), used by `proof/` (dev pages). Nothing in `src/` imports three (checked with grep).
- History: added for the PANT-1808 proof (`eed3750c`, 12-05). Used at run time by the 12-15 fly-in. Removed from dependencies in `a156390e` (12-15). Kept as a devDependency in `419f9e67`.
- The PANT-1808 measurement for a three.js runtime layer was +573 KB minified, **+140 KB gzipped**, and 4–5x slower than sprites under SwiftShader (no tablet measured). Option (c) in `docs/lantern/turn-3d-decision.md` is the "Three.js character layer". It was rejected for layering (a 3D canvas covers all Phaser art), WebGL-only rendering and battery use. The marketing docs (`docs/LAUNCH_CAMPAIGN.md`, `docs/CONTENT_STORIES.md`) still advertise a "Three.js fly-in" that no longer ships.
- **Budget today** (`node scripts/budget.mjs` on the current `dist/`): **516 files, 54.19 MB of 55.00 MB, 0.81 MB of headroom.** The file cap is 550, so 34 files are left. Any route that adds more than about 0.8 MB needs one of these:
  - a cap raise;
  - moving the arrival into a separate precached "pack" that installs after first launch (still nothing fetched *during play*);
  - shrinking the voice packs or tiles.
- Tools on dragon: ffmpeg is present. **No Blender. No NVIDIA GPU or CUDA.** There is an AMD Radeon RX 7900 (Navi 31), so Blender Cycles can use HIP, but CUDA-only tools such as TRELLIS.2 and most gsplat trainers need ROCm ports or a hosted API.

## 4. Options for a real 3D fly-over and fly-through

All options can reuse today's hand-off:
- end on the **landing frame** (L = 765, 500 at view zoom 1);
- a 150 ms fade, then the 0.4 s pan to the saved spot;
- the stall → Lite fallback, `arrival-check` (MAE ≤ 3/255, SSIM ≥ 0.97) and `npm run budget`.

What changes is the source of the frames before the hold.

### (a) Three.js scene from glTF village models (live)

- **Have:** nothing usable. The 12-15 code was a bent plane plus billboards; it is still in git at `c649c199` and is a useful scaffold for loading, preloading and dispose.
- **Need:** meshes for about 3 cabins, the arch, sled, pines (instanced), fences and the market stalls in view, plus a snow heightfield.
  - Image-to-3D from crops of #1: Meshy about $0.6–0.8 a textured model, Tripo about $0.35–0.40 (research note `.pHive/planning/research/research_notes/World generation tools and engine CBA/ai_asset_pipeline.md`).
  - Or hand-fitted proxy boxes and roof prisms in Blender.
  - Textures by projecting the painting (front faces) plus generated side views.
- **Size:**
  - three.js about 140 KB gzipped.
  - Meshopt or Draco GLBs with KTX2 or WebP textures: roughly 150–400 KB per unique building, so **about 2–5 MB** for the core village (*est.*, unmeasured). Too big for today's 0.81 MB headroom, so it needs a pack or a cap raise.
- **GPU:** low-poly and unlit (baked lighting, `MeshBasicMaterial`) is light for a 1–3 s flight on a mid tablet, probably 60 fps. **Not measured on a real tablet**: PANT-1808 only had SwiftShader. A shader-compile hitch on first frame is a known risk on iPad; pre-warm it behind the poster.
- **Hand-off:** a DOM canvas over Phaser, as in the 12-15 version. To end pixel-exact, the meshes must carry the camera-projected painting so the last frame equals `landing.webp`. Otherwise it is a dissolve between two pictures, which was the 12-15 complaint.
- **Upside:** the only option that gives *interactive* fly-throughs (the child steering, any place, any angle) and per-save variation.
- **Unknowns:**
  - whether generated meshes match the painted look;
  - auto-rig is not needed (static props);
  - the iOS WebGL memory limit while Phaser also holds its textures;
  - Canvas-fallback devices get Lite.

### (b) Gaussian splat of the village

- **Have:** the single source image #1, and Genie 4 frames (#4, 1 fps only; re-running a session costs about $1.2 for 12 s at 720p).
- **Need:** a splat, either from World Labs Marble (image to a 3D world, exports `.spz`/`.ply`; terms for a children's app and commercial ownership **not checked**), or trained with gsplat on dragon from multi-view frames.
  - Multi-view sources: Genie/Veo video re-run at full frame rate, or novel views from a multi-view diffusion model.
  - Training on AMD needs a ROCm build (unknown effort).
- **Size:**
  - a raw `.ply` is 20–60 MB for 0.5–1 M splats;
  - `.spz` or SOG compression gets about 10x, so **about 3–10 MB** (*est.*);
  - plus a splat renderer (Spark or mkkellogg GaussianSplats3D on three.js): three.js plus about 50–100 KB.
- **GPU:** per-frame depth sort of every splat plus heavy overdraw. A mid tablet at 500 k splats is uncertain (anywhere from 20 to 60 fps). It is battery-heavy, WebGL2 only, and has the most memory pressure of any option.
- **Hand-off:** a splat cannot reproduce `landing.webp` exactly (view-dependent blur, floaters), so it is a dissolve at the end, or the last 0.5 s becomes a cross-fade into the poster.
- **Upside:** the fastest way to *see* the original drawing as a true 3D place: Marble takes minutes, with no modelling. It looks most like the source art.
- **Recommendation:** use it as a source for (d) (render the splat offline to the clip), not as a shipped runtime.

### (c) Depth-map parallax (2.5D) from the painted art

- **Have:** the paintings. No depth maps exist yet.
- **Need:** a monocular depth estimate per tile (Depth Anything V2 or Marigold). This runs on CPU on dragon in seconds to minutes per tile, or ROCm PyTorch. A hand touch-up on rooflines is likely. Optionally, layer splitting with inpainting behind the cabins (layered depth images) to fill what opens up behind them.
- **Size:** a grayscale WebP depth map is about 30–80 KB per tile, so **about 0.3–0.7 MB** for the 3x3 core. It fits today's headroom.
- **GPU:** cheap. Either a displaced grid mesh (Phaser 3.90 `Mesh`/`Plane` GameObject, or a custom WebGL pipeline) or a parallax-occlusion fragment shader. WebGL only; Canvas devices keep Lite.
- **Hand-off:** the best of all options. It runs *inside* the Phaser canvas on the real tiles and ends exactly on the live map with no cut at all.
- **Limit:**
  - Honest view range is about ±10–15° of tilt or orbit before the back sides of cabins (which were never drawn) stretch.
  - It cannot fly *between* or *behind* houses.
  - **The founder may read big moves as the same twist.** It is real depth, not real 3D.
- **Good for:** subtle "the world has depth" motion on the live map (idle sway, the guide's walk, place entrances), not the hero fly-through.

### (d) Pre-rendered video from 3D sources

- **Have:** the whole pipeline:
  - `tools/arrival/render.py` (Blender, with a camera-projection design that already plans "building meshes");
  - `encode.sh`, `arrival-check.mjs`, ranged serving in `public/sw-update.js` and the Lite fallback;
  - 1.37 MB of arrival assets inside the budget.
- **Need:**
  1. Blender on dragon (`pacman -S blender`; HIP on the RX 7900).
  2. Real 3D content: the (a) meshes, *or* a (b) splat rendered in Blender (splat add-on) or by a splat CLI, *or* both: splat for the far scenery, meshes for the cabins.
  3. Re-projection of `landing.webp` onto that geometry, so the last frames still match pixel-for-pixel (the design in `render.py` and plan §3.1).
  4. Optionally a fly-*through* clip per hub or place.
- **Size:** about 1.2–1.4 MB per clip at today's settings. One arrival clip replaces the current one, so no budget change. Extra fly-through clips (other villages, entrances) each need about 1.4 MB, so they need a pack or a cap raise. The founder already said multi-GB is fine with a small first download (memory note `kids-app-size-and-tool-trials`, 12-04).
- **GPU:** the lowest of all options (hardware H.264 decode). It works on every tier that plays video.
- **Hand-off:** proven today: a 150 ms match-cut fade and then the pan.
- **Limits:**
  - A fixed camera path.
  - Characters are not in the clip (by design; they appear at the cut).
  - Every art change means a re-render. The tool pipeline makes that a command, not a project.

### (e) Mesh layers in Phaser

- **Have:** Phaser 3.90 `Mesh` GameObject (`addVerticesFromObj`, `setPerspective`, `panX/Y/Z`, `modelRotation`).
- **Limits:**
  - **No depth buffer:** faces are painter-sorted per mesh, and there is no z-test between meshes.
  - No lighting (baked only).
  - WebGL only; the Canvas renderer ignores Mesh.
  - Big meshes cost CPU per frame for the transform and sort.
- **Need:** the same OBJ/GLB content as (a), converted to OBJ, and a hand-written sort between buildings.
- **Size:** no new library. The OBJ and textures are about the same as (a), maybe a little larger (OBJ text, no meshopt).
- **GPU:** fine for a few low-poly meshes. CPU-bound on large ones.
- **Hand-off:** native. It lives in the same canvas, so it can sit between Phaser layers and solves the PANT-1808 layering problem.
- **Upside:** good for **a few hero props in 3D on the live map** (cabins that turn as the camera eases, a sled ride, an "ice spin"). It cannot carry a whole fly-through: sort artifacts, and no terrain occlusion.

### Comparison

| | Have | Need | Added size (*est.*) | Tablet GPU | Hand-off to map | True 3D? |
| --- | --- | --- | --- | --- | --- | --- |
| (a) Three.js + glTF | old scaffold `c649c199` | meshes + projection | 2–5 MB + 140 KB JS | low–medium, unmeasured | dissolve, unless projected | yes, interactive |
| (b) Splat runtime | image #1, Genie frames | splat + renderer | 3–10 MB + ~0.2 MB JS | high, unknown | dissolve | yes, view-limited |
| (c) Depth parallax | paintings | depth maps (+ inpaint) | 0.3–0.7 MB | low | seamless, in-canvas | no (±15°) |
| (d) Video from 3D | full pipeline | Blender + 3D source | 0 for the arrival; +1.4 MB per extra clip | lowest | proven match-cut | looks it; not interactive |
| (e) Phaser Mesh | Phaser API | OBJ meshes | 1–3 MB | low (CPU sort) | native | partial (props only) |

## 5. Recommended path (for the epic)

1. **Spike, 1–2 days, about $10.** Run two things from the original isometric village (#1): World Labs Marble (image → splat) and Meshy/Tripo image-to-3D on crops of the three cabins. Install Blender on dragon. Make a 3-second test render from each and put both beside today's clip on one review page for the founder. This answers the real unknown (does real 3D of *his* drawing look right?) before any app code changes.
2. **Ship (d).** Build the village kit: the cabin meshes plus instanced pines on a sculpted snow heightfield. Splat or painted backdrop for the far distance. Project `landing.webp` and the tiles onto it from the landing camera, so the last 6 frames still pass `arrival-check`. Render the arrival in Blender and drop it into `public/assets/lantern/arrival/lantern-hollow.mp4`. No runtime change, no budget change. Delete `render_25d.py`, or keep it only as a fallback tool.
3. **Then fly-throughs.** Do one clip per entrance or hub, in a post-install media pack (ask the founder to lift the 55 MB / 550-file install cap or approve a second pack). Optionally add (c) depth parallax on the live map for small camera moves, and (e) Phaser meshes for a few hero props.
4. **Later, if he wants child-steered flying:** reuse the same GLBs in a lazy Three.js scene (a) for Rich devices, shipped in the pack.

## Open questions and unknowns

- **What "the original drawings had TRUE 3D" means to the founder.** The evidence says they were 3D-*looking* renders (Dec 2), plus the 12-15 Three.js scene, plus the Genie and Pillowfort trials, which showed the drawing *moving* in true 3D. If he remembers real models, I found no trace of them on disk or in git. Ask before spending.
- **No real-tablet numbers for any option.** PANT-1808 measured only SwiftShader.
- **Licensing:** World Labs Marble terms for a children's app are unknown. The research notes say Meshy and Tripo paid plans give private or commercial ownership (Meshy's wording, not its terms of service).
- **Blender HIP on this RX 7900 and kernel (Linux 7.3)** is not tested. Cycles on CPU works anyway; about 50 frames at 1180x820 is fine on CPU.
- **Budget:** only 0.81 MB and 34 files are left today. Any growth past the one arrival clip needs his call on the cap or a second pack.
