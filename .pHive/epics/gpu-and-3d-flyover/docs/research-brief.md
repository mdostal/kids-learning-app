# Research brief: GPU, load and a true-3D fly-in

Epic `gpu-and-3d-flyover`. Date 2026-12-20. Code at origin/dev `1bcef6f7` (PR 265 merged).
Raw notes, with every file:line: [raw-research-rendering.md](raw-research-rendering.md) and [raw-research-3d-flyin.md](raw-research-3d-flyin.md).
Thumbnails: `/pantheon/scratch/kids-learning-app/gpu-3d-plan/thumbs/`.

## The ask (founder, 2026-12-20)

> "improve performance, get GPU, and other options fully enabled so that the load of the game decreases and
> utilizes resources better across devices and enables a much cleaner look.
> Once that is done -- we have to fix the fly in -- we've been over this before - the original drawings had TRUE 3D
> images and village and whatnot, and then we flattened it when drawing the world -- we want to restore the 3D and
> the fly over and fly through SHOULD USE THE 3D stuff not do this shitty twist of a crappy 2d world"

Order: part A (GPU, load, clean look) first, then part B (a fly-in built from real 3D).

## Part A: what the game does today

### The renderer
- `src/main.ts:113` sets `Phaser.AUTO`, so every real device already draws with WebGL. Nothing in production forces Canvas.
- The everyday tests draw on Canvas (`playwright.config.ts:51`, `--disable-gpu`). Software WebGL was too slow on a busy dragon.
- Because of that, `tests/unit/art.test.ts:35-71` bans every GPU-only feature: tint, blend modes, preFX/postFX, pipelines, lights, BitmapMask, gradients.
  - Real looks were lost to this rule: the ADD door light (9d6a2e2b) and the gradient sky (5ab54f45).
  - Dusk is two flat full-screen veils (`homeToys.ts:715-740`).
  - **The cleaner look is blocked by a test rule, not by hardware.**

### The tablet pipeline is never tested
- Phaser's `autoMobilePipeline` puts every iPad and Android device on MobilePipeline. It uses one texture unit, so each texture switch costs a draw call.
- Dragon and every test run the desktop MultiPipeline.
- About 316 SVG textures, plus signs, critters, treasures, outfits, trees and the HUD, are separate textures. None of them is in an atlas.

### Frame cost
- No frame cap (`fps.limit` unset), so 120 Hz tablets render 120 fps.
- Snow is a Graphics object redrawn every frame with up to 70 circles (`HomeScene.ts:3452-3474`).
- Scenes paused under the map, the sticker book or the DOM sheets keep rendering.
- Home draws 3–5 full-screen fills (blurred backdrop, tiles, dusk veil and haze) with MSAA on a canvas of up to 2360x1640.
- `markState` writes to the DOM about 591 times per frame path, in production as well.

### Load and memory
- Home preloads every LANTERN_ASSET, including all 24 plush sheets, though about 3 characters are on screen.
- Estimated GPU memory at home on rich: about 220 MiB before any place is opened.
- Place pictures (15–38 MiB each) are never released after a visit (`WorldScene.ts:397-405`).
- Tiles decode and upload on the main thread. A 2x tile is a 16 MiB upload, a likely cause of the 33 ms p95 frames.

### Sharpness
- The canvas draws at device pixels (`hiDpi.ts`), but SVG art is rasterised at 1x (`textures.ts:1045`), so it is soft on tablets.
- 1x map tiles show at about 2.5 screen pixels per painted pixel. Only the 9 launch tiles have 2x art.
- There are no mipmaps: Phaser 3 needs power-of-two textures and none of ours is. Shrunk plush and signs shimmer.

### Quality tiers
- `quality.ts:69-104` uses `deviceMemory`, which iOS does not report, so every iPad is rich.
- Reduced motion forces lite, which mixes accessibility with GPU power.
- The tiers only add or remove content. They never change resolution, antialiasing or the frame cap.

### Measured
- WebGL on dragon's RX 7900 under load: rich walk 49.7 fps and sled 48.5 (p95 33 ms), **failing the 55 floor**. Lite passed (55 and 60).
- A desktop GPU dropping frames points at the main thread, not the GPU.

### Budget
- Install precache is 54.19 of 55.00 MB (`scripts/budget.mjs`).
- Precached by mistake: `manifest.json` (0.27 MiB, used only by tests). The mp4 is precached even on lite devices.
- One 3.07 MB JS chunk (872 kB gzip).

### Other
- Capacitor: hardware acceleration is already on. iOS still lists `armv7` in Info.plist.
- Phaser 4.3: Canvas deprecated, masks become filters, camera matrix rewritten (breaks `hiDpi.ts`), +0.36 MB JS.
  - Not a drop-in. **Out of scope** for this epic; 3.90 already has every feature needed here.

## Part B: what the fly-in does today

- `villageFlyIn.ts`: rich plays `lantern-hollow.mp4` (2.08 s, 1.23 MB) once per session, then a 150 ms match-cut and a 0.4 s pan to the guide. Lite zooms 4 WebP layers. Reduced motion fades.
- **The shipped clip came from `tools/arrival/render_25d.py`, a NumPy ray-to-plane warp of the flat tiles** (2bbc32e1, 12-18).
  - Pitch 34°→52°, yaw −13°→0°.
  - Cabins and pines are pixels on a tilted sheet, so they stretch and lean.
  - **That is "the twist".**
- The locked plan (`docs/plan/arrival-clip-and-exit-moments.md` §3.1, PANT-2664) said to project the painting onto **terrain and building meshes** with sculpted 3D pines in Blender (`tools/arrival/render.py`).
  - **That was never built.** Blender is not installed on dragon, so a 2.5D shortcut shipped instead.
  - This is the "we've been over this before".
- The 12-15 live Three.js version (PR 180, `c649c199`) was the same painting on a bent plane with cardboard billboards.

### The "TRUE 3D" originals
- The original village is `art/worlds/winter-isometric-map.jpg` (1376x768, 12-02). It is a picture painted in a 3D-render style:
  - three snow-roofed cabins around a round clearing;
  - pines;
  - a stone arch to the desert;
  - a sled.
- It is still the home tile `c0r0`. The tile world was outpainted from it in the same style.
- The cabin interiors and the plush sheets are the same kind of 3D-looking pictures.
- No mesh, splat or depth file for this app exists in git (all branches) or under /pantheon.
- The Genie 4 trial (12-04, `/pantheon/scratch/kids-learning-app/genie/`) moved through his village in true 3D. Only 1 fps stills were kept.

### Tools and keys
- Dragon: ffmpeg yes; Blender no (no sudo; the official Linux tarball or `flatpak --user` needs no root); AMD RX 7900 (HIP, no CUDA).
- `three` is a devDependency only.
- No Meshy, Tripo or World Labs key in Portunus. Gemini keys work (`with-keys gemini`).

## inconsistency_risk_signals
- "TRUE 3D originals" (founder) vs no 3D files found (research). The 3D was a look plus a plan that never shipped. The plan must not claim to "restore" files that never existed.
- "fully enable GPU" vs the Canvas-parity rule and the Canvas everyday tests. Those two must change together, or the unit test keeps failing.
- "fly through" (more clips) vs 0.81 MB of install headroom and the "nothing fetched during play" rule.
- "decrease load" vs "cleaner look" (2x art, effects). Sharper art costs bytes and memory, so the tiers must pay for it.
- Quality "lite" doubles as the reduced-motion mode. Splitting them changes what reduced-motion children see.
- The fps floor test asserts only on a real-GPU WebGL run. Moving the everyday run to WebGL makes a known-flaky gate always on.
