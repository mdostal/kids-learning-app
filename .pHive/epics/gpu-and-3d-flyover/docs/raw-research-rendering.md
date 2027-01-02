# Ramble Hollow: rendering, GPU, load research (raw findings)

Checkout: /pantheon/code/worktrees/kids-learning-app/gpu-and-3d-flyover @ 1bcef6f7 (origin/dev, merge of PR #265). Phaser 3.90.0 (node_modules/phaser/package.json). Read-only except `npm ci` + `npm run build` (node_modules/ and dist/ now exist in the worktree, both gitignored). Date 2026-12-20.

---

## 1. Renderer choice

- `src/main.ts:113` `type: Phaser.AUTO`. This is the only renderer setting in src. `src/main.ts:137-139` writes `data-renderer=webgl|canvas` + `data-dpr` on READY.
- Phaser AUTO (`node_modules/phaser/src/core/CreateRenderer.js:34-36`): WebGL if `Features.webGL` (a test context, `src/device/Features.js:139`), otherwise Canvas. If WebGL then fails to create, Phaser throws (`WebGLRenderer.js` "WebGL unsupported"). There is no Canvas fallback after that, and the app has **no webglcontextlost/restored handling** (grep finds none in src).
- `window.FORCE_WEBGL` / `window.FORCE_CANVAS` (Phaser `Config.js:640-655`) are not used by the app.
- **Nothing in production forces Canvas.** No query param, quality tier or device sniffing chooses the renderer. Canvas is forced only by browser flags in the test and tool runs:
  - `playwright.config.ts:51` `--disable-gpu --disable-3d-apis`, so the everyday e2e run, the media/screenshots run (`playwright.media.config.ts` spreads base) and anything else that inherits it all draw with Canvas.
  - `tools/taps/harness.mjs:64` `CANVAS_ARGS` (tap sweep).
  - WebGL runs: `playwright.webgl.config.ts:80` (`--use-angle=vulkan --enable-gpu --ignore-gpu-blocklist`, or `WEBGL_SOFTWARE=1` for SwiftShader), `scripts/deploy-check.mjs:54` (GPU args), `tools/taps/harness.mjs:65`.
- **Production default = WebGL** on every real device. The Canvas e2e default exists only for test speed (`playwright.config.ts:42-49`): software WebGL (SwiftShader) gave about 7 fps and taps took about 1 s on loaded dragon, while Canvas gave about 50 fps. History: ca9c4c43 / b92a768a (PANT-1666/1667) "draw the e2e browser on Phaser's Canvas renderer, not software WebGL"; 1bace8a8 + 94e14cc8 (PR #57) added the WebGL run; 49530255/9fab2194 Voice Studio spec on the run's renderer.
- `tests/e2e/test.ts:64-78` fixture: every spec asserts `data-renderer` equals `metadata.renderer` (canvas by default), and on WebGL that the console shows no `WebGL|GL_INVALID|GL_OUT_OF|shader` warnings.
- **Biggest structural constraint: the Canvas-parity ban.** `tests/unit/art.test.ts:35-39` bans tints (`setTint`, `tint=`) because "the Canvas renderer skips tints". `tests/unit/art.test.ts:41-71` bans `setBlendMode`, `blendMode`, `preFX/postFX`, `setPipeline/setPostPipeline`, `BitmapMask`, `add.shader/mesh/plane/rope/pointlight/nineslice`, `Light2D`, `lights.*`, `GradientStyle`, 4-corner alpha. The reason given is that the everyday tests run on Canvas and the tablets on WebGL. Consequences in git history:
  - 9d6a2e2b (PANT-2666) removed the ADD blend on the exit-moment light spill and the rim. Canvas got NORMAL at 0.6 alpha, and now both renderers draw NORMAL.
  - 5ab54f45 (PANT-2656) replaced a gradient sky with flat bands.
  - `src/scenes/lantern/layeredPlace.ts:44` "a gradient fill is WebGL-only".
  - Dusk (`src/scenes/lantern/homeToys.ts:715-740`) is two full-screen alpha overlays (`veil`, `haze`) plus light pools re-depthed above them. A MULTIPLY/ADD or ColorMatrix pass would look cleaner, but all of those are banned.
  => "GPU fully enabled / cleaner look" cannot happen while this rule and the Canvas everyday run stand. Today the game draws on the GPU but is limited to Canvas-equivalent features.
- Context-leak fix b45b7200 (PANT-3000, 2026-12-18): `src/core/lantern/quality.ts:106-125`. `detectDeviceFacts()` created a new WebGL context on every call (HomeScene, WorldScene, PuppetView all call it). The result is now cached and the probe context is released with `WEBGL_lose_context`. Phaser's own `Features.webGL` probe (Features.js) still creates one throwaway context at boot and does not release it. This is minor.
- `git log -S "Phaser.CANVAS"` only hits 75d710df (a puppet/three.js proof page, wip). WebGL has never been switched off in production.

### Quality tiers: `src/core/lantern/quality.ts`
- Preference: `?quality=lite|rich|auto` (`:48-58`), otherwise localStorage `kla.quality.v1`, otherwise `auto`. A grown-up/dev toggle is in `src/scenes/lantern/previewBar.ts:136` (Rich/Lite button) via `saveQualityPreference`.
- `resolveQualityTier` (`:69-76`) picks **lite** when any of these hold: reduced motion, no WebGL, `navigator.deviceMemory < 4`, or `hardwareConcurrency <= 2`. Otherwise **rich**. Notes:
  - iOS Safari/WKWebView does not expose `deviceMemory`, so every iPad is rich.
  - Reduced motion forces lite. This mixes an accessibility setting with GPU capability, so a reduced-motion child on a strong iPad loses the sharp tiles too.
  - The Canvas e2e run has no WebGL, so the tier is **lite by default** there. Specs pass `?quality=rich` explicitly.
- Profiles (`:83-104`):
  - lite: `largeTiles=false`, `foregroundTrees=false`, `warmLightPools=false`, `cinematic3d=false` (no mp4 arrival; 4 WebP parallax layers instead), `snowScale=0.35`, `twilightFx='flat'` (no flicker windows/fireflies/stars).
  - rich: all of those on, `snowScale=1`, `twilightFx='full'`.
- Consumers: `HomeScene.ts:384` (tier), `:763-773` computeLargeOn (`wantLargeTiles` AND tier), `:776-800` applyQualityTier (trees, glow, snow count `max(12, 70*snowScale)`), `:1383`, `:2050`; `homeToys.ts:155,717`; `WorldScene.ts:87` + `layeredPlace.ts:24-31` (rich loads parallax layers instead of the flat place picture); `PuppetView.ts:127` (`richWalk`).
- `wantLargeTiles` (`src/core/lantern/worldMap.ts:122-129`): `?tiles=small|large`, off when `deviceMemory<4` or the max texture size is below 2752, on when `HOME_MAP.scale*DPR > 1.1`.
- The tiers do **not** touch DPR, antialias, the fps cap or the renderer. They only add or remove content.

## 2. Game config: options set and missing

`src/main.ts:111-131`:
- `installHiDpi()` (`:111`); `width/height = 1180*DPR x 820*DPR` (`:116-117`); `scale: FIT + CENTER_BOTH` (`:118`); `input.activePointers 3`; `audio.noAudio` (app drives audio itself); `render: { antialias: true }` (`:122`); `fps: { panicMax: 0 }` (`:127`; comment: a slow tablet ran at 1/6 speed for the first 12 s).
- **DPR handling is custom.** `src/core/screen.ts:11` `MAX_DPR = 2`; `:18-23` `pickDpr` floors to 0.25 steps; `?dpr=1` overrides. `src/scenes/hiDpi.ts` monkeypatches `CameraManager.add` + camera `preRender/getScroll/centerOn*/cull/clamp*/setDeadzone/startFollow/setZoom` (`:34-79`) so scenes stay in 1180x820 design px while the matrix is scaled by DPR. It also forces `Text` resolution to DPR (`:97-101`). The canvas therefore **is** rendered at device pixels (up to 2x), and on a DPR-2 iPad it is roughly 1:1 with physical pixels. PANT-2076. Risk: this patches Phaser camera internals (`matrix`, `_width`, `_zoomX`), and Phaser 4 rewrote the camera matrices (see 7).
- **SVG art is not DPR-aware.** `src/scenes/textures.ts:1045-1047` `loadArt` rasterises all ~316 docs/art SVGs at their *design* size (`artSize` doc: "A texture's size in design pixels", `:1049`), for example 128x128 and 160x160. The only exception is FirTree, which is "Loaded at 2x" (`:744`). On a DPR-2 canvas every flat picture (activities, stickers, signs in classic, critters with no painting) is **upscaled 2x, so it looks soft**. This is a clear "cleaner look" win: rasterise at `width*DPR` and display at design size.
- Defaults left in place (Phaser `src/core/Config.js`):
  - `antialiasGL` true (`:381`). The context gets MSAA on a canvas of up to 2360x1640 (3.9 Mpx), which costs a lot on mobile fill-rate and memory. It only helps polygon/quad edges (Graphics).
  - `pixelArt` false, `roundPixels` false (`:396`). Fine for painted art. Sub-pixel camera scroll can shimmer thin lines.
  - `powerPreference 'default'` (`:438`), `failIfMajorPerformanceCaveat` false, `desynchronized` false (`:391`), `transparent` false, `clearBeforeRender` true, `preserveDrawingBuffer` false (no code needs it: no `renderer.snapshot`/`toDataURL` of the game canvas; grep confirms), `premultipliedAlpha` true.
  - `batchSize 4096`, `maxTextures -1` (= GPU `MAX_TEXTURE_IMAGE_UNITS`, usually 16).
  - **`mipmapFilter ''`, so no mipmaps on any texture.** Phaser 3 only mipmaps POT textures (`WebGLRenderer.js:2171-2188`). No asset is POT (tiles 1376x768, places 2360x1640, plush 1024x640), and `src/scenes/canvasTexture.ts:12-19` deliberately makes canvas textures NPOT to avoid REPEAT-wrap bleed. Minified art (plush at `HOME_GUIDE_SCALE 0.63`, places at DPR<2, zoom-out view tool `HomeScene.ts:740-749`, dev zoom) is sampled with plain LINEAR, so you get aliasing and shimmer on fur and outline edges.
  - **`autoMobilePipeline` true** (`Config.js:366`, `PipelineManager.js:495-497`). On iOS/iPadOS/Android, Phaser's default pipeline is **MobilePipeline: one texture unit, so every texture switch flushes a draw call**. iPadOS 13+ counts as iOS via `maxTouchPoints>2` (`src/device/OS.js:74-85`), so every tablet gets it. Dragon and desktop tests use MultiPipeline (16 units), so **no test exercises the pipeline the tablets actually use.**
  - **`fps.limit` 0 (unlimited, `TimeStep.js:138`), `fps.target` 60.** On 120 Hz iPad Pro or Android panels the game renders 120 fps, doubling GPU/CPU/battery/heat. `fps: { limit: 60 }` exists in 3.90.
  - `loader.imageLoadType 'XHR'`, `maxParallelDownloads` 32 (6 on Android).
- Scale manager: FIT plus `#game {width:100%;height:100%}` (`src/style.css:14-17`); viewport `user-scalable=no, viewport-fit=cover` (`index.html:5`).

## 3. Load

### Boot vs per scene
- `src/scenes/BootScene.ts:13-17`: `loadArt` (**~316 separate SVG textures**, rasterised on the main thread, one GL texture each; 0.30 MiB of SVG) plus 6 HUD PNGs (`src/scenes/hudArt.ts:23-35`, 2x).
- `src/scenes/lantern/HomeScene.ts:317-328` preload loads **all of `LANTERN_ASSETS`** (`src/core/lantern/assets.ts:120-146`) plus the 3x3 tile plan round the start node:
  - all 24 plush sheets (1024x640 each, 4x2 cells of 256x320; `plushSprites.ts:38`) plus walk strips, even though about 3 characters are on screen;
  - home props, door thresholds, toyland, story props;
  - 11 spot signs plus 8 game signs, 8 critters, 3 treasures, 3 outfits, 2 trees;
  - backdrop, and `worlds/winter-isometric-map.jpg` (home tile).
- `src/scenes/lantern/WorldScene.ts:98-110` (painted places) loads LANTERN_ASSETS (cached) plus `placeFiles(place, tier)` (`layeredPlace.ts:24-31`; rich = parallax layers).
- Tile streaming: `HomeScene.ts:1084-1127` `syncTiles` uses `tilePlan` (`worldMap.ts:229`, reach 1, so a 3x3 window, keep 2) and removes dropped tile textures (`:1119-1122`). Large 2x tiles: `syncLarge` `:1036-1065`, checked every 250 ms, `LARGE_MAX=4`, `LARGE_FAR=120` (`:93-97`), released via `dropLarge`. This is the only real texture lifecycle in the app.
- **Leak: painted place textures are never released.** No `textures.remove` in `src/scenes/lantern/WorldScene.ts` or `layeredPlace.ts`; the SHUTDOWN handler at `:397-405` only clears references. Each 2360x1640 place is 14.8 MiB RGBA (cloud-meadow layers 37.7 MiB). 26 places would be about 385+ MiB if a child visits them all in one session. Only 12 `textures.remove` calls exist in src (HomeScene tiles, HubScene, JigsawView, guidePortrait).
- Estimated GPU-resident set at home on rich (decoded RGBA, computed from file pixel sizes): LANTERN_ASSETS about 97 MiB (plush 61, props 12, story 4.8, map 4, backdrop 2.3, signs ~5, critters 1.6 ...) + 9 tiles x 4.0 MiB = 36 + up to 4 large x 16.1 MiB = 64 + ~316 SVGs (~20-25 MiB) + MSAA backbuffer. That is **about 220 MiB before any place**, and Phaser also keeps the decoded `Image` source. All 284 raster images in public decode to 1.28 GiB RGBA in total.

### Sizes (measured)
- `public/` 86 MiB, 2215 files: 1924 ogg, 211 webp, 45 png, 28 jpg, 1 mp4. `assets/lantern` 61 MiB (worlds/tiles 33 MiB/143 files, tiles2x 6.3 MiB/9, places 12 MiB/33, plush 3.5 MiB/24, signs 2.0 MiB); `audio/voice` 23 MiB/1921; `audio/music` 1.5 MiB (3 ogg).
- Pixel sizes:
  - tiles 1376x768 (all 143)
  - tiles2x 2752x1536 (9, launch 3x3 block only; 273-887 KiB each)
  - places 2360x1640 (26 JPG, 330-518 KiB each; exactly 2x design)
  - plush 1024x640 (23) + 1024x320
  - sticker-play sheets 11 files = 33 MiB RGBA
  - arrival lite layers ~1376x? at 3.7 MiB RGBA each
  - HUD 224/144/128 PNG
- Map scale: `HOME_MAP.scale = 820/768*1.45*0.8 = 1.2385` design px per painting px (`src/core/lantern/homeMap.ts:42`). At DPR 2 that is **2.48 canvas px per 1x tile px**, so 1x tiles are visibly soft on tablets and only the 9 launch tiles have 2x art (1.24x). Lite/low-memory devices always get the 2.48x-upscaled 1x tiles.
- Formats: tiles, plush, props, sticker are WebP; places JPG; signs, critters, treasures, HUD PNG; no AVIF. **No texture atlases** beyond uniform-grid spritesheets (plush, props 6x3 at 192, story props 8x3 at 224, door thresholds 320, toyland). Signs, critters, treasures, outfits, trees and HUD are each their own texture. **No compressed GPU textures** (KTX/PVR/Basis) anywhere.
- Audio: Ogg Opus only (`src/core/voicePack.ts:74-76` `canPlayClips` checks `audio/ogg; codecs=opus`, else device TTS); music ogg (`src/core/music.ts:19-21`). Voice is packed (`scripts/pack-voice.mjs`; `dist` has 45 `.pack`).
- PWA (`vite.config.ts:82-132`): globPatterns `**/*.{js,css,html,ico,svg,png,jpg,webp,json,webmanifest,ogg,pack,mp4}`; ignores outer world tiles (`:35-42`, everything outside `LAUNCH_BLOCK`), non-default voice packs, Voice Studio chunks; `maximumFileSizeToCacheInBytes 5 MiB`; `cacheId 'kla-v2'`. `public/assets/lantern/manifest.json` (0.27 MiB provenance, used only by unit tests) **is precached and should not be**. The mp4 arrival clip (1.17 MiB) is precached on lite devices that never play it.
- `scripts/budget.mjs:17-20`: install ≤ 55 MiB, arrival ≤ 2 MiB per hub. **There is no 550-file limit in budget.mjs** (grep of scripts/tests/docs found no "550").

### Build measurement (`npm run build`, 27 s wall at load ~30)
- `npm ci` 6 s, 567 packages.
- vite 8.4.0 (rolldown), 896 modules. **One main chunk `dist/assets/index-D2hT4XCp.js` = 3,069,245 B min / 871.76 kB gzip** (it contains the Phaser prebuilt ESM `dist/phaser.esm.js`, which is ~1.2 MB min and not tree-shaken because `phaser/package.json` "module" points at the prebuilt bundle, plus all scenes and activities). Lazy chunks: voiceStudioPage 64 kB, soundAuditStudio 47 kB, zip 27 kB, voiceStudioStore 14 kB, notes 11 kB, web 1.7 kB, voiceStudioGame 0.5 kB. CSS 41.8 kB.
- `dist/` 108 MiB, 2592 files (1924 ogg, 317 svg, 211 webp, 45 png, 45 pack, 28 jpg, 11 js).
- Workbox precache: 526 entries, 55,487 KiB. **budget: 516 files, 56,819,143 B = 54.19 MB of 55.00 MB, headroom 0.81 MB**. Arrival 1.37 MB.
- Precache by group: voice packs 18.21 MiB/34; places 11.06/33; worlds 9.04/19 (tiles2x 6.24, tiles 2.40, map, backdrop); plush 3.39/24; JS 3.01/5; signs 1.89/19; sticker-play 1.53/14; music 1.49/3; arrival 1.37/6; critters 0.71; icons 0.58; svg 0.30/316; manifest.json 0.27.
- **Any new art (2x tiles for more of the world, atlases at 2x, extra layers) does not fit the 55 MB install budget without recompressing existing art or changing format.**

## 4. Per-frame cost

- `HomeScene.update` (`src/scenes/lantern/HomeScene.ts:870-933`):
  - routeToCameras (only with the zoom tool);
  - hero/friends/buddy `tick`;
  - cocoa tick;
  - `tickTreeOcclusion` (`:1504-1531`, alloc-free loop);
  - `toys.update` (`homeToys.ts:174-187`);
  - errands.update, secrets.update;
  - `syncTiles` (early-out unless half a tile walked);
  - `syncLarge` (every 250 ms);
  - `tickStory`;
  - **`tickSnow` (`:3452-3474`): a Graphics object cleared and redrawn every frame** with up to 70 `fillStyle+fillCircle` (each circle tessellated on the CPU every frame in WebGL) and a `snowfallAt` lookup per flake. Created at `:3438-3446` (depth 40000, scrollFactor 0). Easy GPU/CPU win: a pooled Image/particle emitter with one flake texture. Particles are allowed and identical on both renderers.
  - The fps sample is written to `data-fps` once a second (`:926-930`).
  - Many `markState` DOM writes per frame while walking (guideAt, camX, camY, guideYaw). `src/services.ts:62-66` does `getElementById` plus a `dataset` write on every call; 591 call sites; these run in production too.
- Other per-frame hooks: `lantern/WorldScene.ts:584`, `entranceMoment.ts:140`, `exitMoment.ts:114`, `stickerPlay.ts:119`, `WalkScene.ts:159/299`, `ActivityScene.ts:589`.
- PuppetView (`src/puppet/phaser/PuppetView.ts`): each character is a container (glow, cast shadow, shadow, rig layer, hat). `setDepth(this.y)` while moving (`:575,598,618,635,643`) re-flags the display-list sort each frame (StableSort of the scene list; small CPU cost).
- Object counts by API across src: add.graphics 422, add.image 276, add.container 126, add.circle 90, add.rectangle 25, add.ellipse 12, add.text 52, add.sprite 0, add.particles 0, setDepth 504. Graphics are mostly in activities (TutorialOverlay 28, MapScene 20, WalksViews 20, StickerBook 11, cocoaDelivery 10). Phaser 3 Graphics replay their command buffer each frame, so static Graphics should be baked to textures. Masks: GeometryMask only (`MapScene.ts:251,261,582`, `stickerPlay.ts:333`, `FreeDrawView.ts:44`). These are stencil-based in WebGL and **cannot be used on WebGL in Phaser 4**. No blend modes, FX, pipelines, particles or shaders (they are banned).
- Infinite tweens: 69 `repeat: -1` (HomeScene 13, lantern WorldScene 5, tumbledStar 5, cocoaDelivery 4 ...). They belong to their scene and die on shutdown, so there is no leak, but they also run on hidden or off-screen objects.
- Overdraw at home: clear + full-screen blurred **backdrop always under the tiles** (`HomeScene.ts:386-387`) + 1-4 tiles + characters + snow + dusk `veil`+`haze` full-screen overlays. That is about 3-5 full-screen fills of 3.9 Mpx with MSAA on.
- **Covered scenes keep rendering.** `src/core/domCover.ts:1-6`: DOM sheets (today's path, grown-ups' area) do not pause the scene. `scene.pause` (MapScene `:127`, StickerBook `:151`, HomeScene `:460,2490`) stops update but **still renders** every frame under an opaque overlay. `scene.sleep`/`setVisible(false)`, or `game.loop.sleep()` while a full DOM sheet is open, is a free win.
- Probable hitch source (hypothesis, not proven): tiles and 2x tiles go XHR → blob → Image → `texImage2D` on the main thread. A 2752x1536 upload is 16 MiB and decodes synchronously at first draw, which would match the p95 33 ms frames below. Pre-decode (`img.decode()`/`createImageBitmap`) or smaller sub-tiles would smooth it.

### fps tests
- `tests/e2e/grounded-walk.spec.ts:207-239` "frame rate (plan §6.5)": rich and lite. A 3 s rAF sample while walking from pineGate to the christmas sign, then 2.5 s riding the sled. Floor `FPS_MIN` default 55. **It only asserts on WebGL with a real GPU** (`metadata.renderer==='webgl' && !software`); on Canvas or software it only logs.
- `tests/e2e/twilight-verify.spec.ts:182-215`: rich and lite, dial-bell to full dusk; drift 2.5 s and dusk 2.5 s rAF samples plus `data-fps` (Phaser `loop.actualFps`). Same floor and WebGL-only assertion. Lite also asserts `data-dusk-objects ≤ 22`.
- These measure browser rAF cadence, which is capped by vsync, on a desktop Radeon with MultiPipeline. They say nothing about headroom, MobilePipeline, 120 Hz, or tablet fill-rate.
- **Measured now** (WebGL, dragon Radeon RX 7900 via Vulkan ANGLE, load 22-35 on 32 cores; `npx playwright test -c playwright.webgl.config.ts tests/e2e/grounded-walk.spec.ts -g "frame rate"`, 1.2 min):
  - rich: walk **49.7 fps** (p50 16.7 ms, p95 33.3 ms), sled 48.5 fps (p95 33.4). **Failed** the 55 floor.
  - lite: walk 55.0 (p95 16.8), sled 60.0. Passed.
  - Because a desktop GPU still drops frames on rich, the losses look CPU/main-thread bound (load-sensitive): 2x tile decode/upload, snow Graphics, update loop. Log: /pantheon/scratch/kids-learning-app/gpu-3d-plan/fps-webgl.log

## 5. Capacitor

- `capacitor.config.ts:10-26`: `webDir dist`, android `allowMixedContent false`, ios `contentInset never`, `allowsLinkPreview false`, no plugins config. Capacitor 8.6.3.
- Android: `android/app/src/main/AndroidManifest.xml` sets no `android:hardwareAccelerated` (the default is true for targetSdk ≥ 14, so the GPU is on) and no `largeHeap`. `minSdk 24`, `targetSdk 36`, androidx.webkit 1.14.0 (`android/variables.gradle`). `MainActivity.java` only hides the system bars. No WebView settings tweaks (no `setOffscreenPreRaster`, no renderer priority).
- iOS: `ios/App/App/Info.plist:50-53` `UIRequiredDeviceCapabilities = armv7` (a template leftover; `arm64`/`metal` would be the honest floor), landscape only, `UIRequiresFullScreen`. WKWebView WebGL is GPU (Metal-backed ANGLE) by default; nothing to enable.
- Service worker is off in native (`src/main.ts:511`), so the 55 MB budget applies to the PWA only. Native bundles all of `dist` (108 MiB including outer tiles and all voices).

## 6. (measurements are folded into 3 and 4)

## 7. What Phaser 3.90 offers and Phaser 4 status

- 3.90.0 (2025-05-23) is the **last 3.x** (npm versions: 3.88.2, 3.90.0, then 4.0.0 on 2026-04-10, 4.1, 4.2.0, 4.2.1, 4.3.0 on 2026-12-10, `latest` = 4.3.0).
- Phaser 3.90 GPU features available but unused:
  - MultiPipeline multi-texture batching (desktop) / MobilePipeline (tablets);
  - `render.mipmapFilter` (POT textures only);
  - preFX/postFX (Glow, Shadow, Bloom, ColorMatrix, Vignette, Blur, Bokeh, Displacement, Shine, Wipe, Gradient, Circle, Barrel, Pixelate; `node_modules/phaser/src/fx`);
  - Light2D/PointLight pipelines; blend modes ADD/MULTIPLY/SCREEN;
  - BitmapMask;
  - Particles (`add.particles`, GPU-batched quads, works on Canvas too);
  - `CompressedTextureFile` loader (`src/loader/filetypes/CompressedTextureFile.js`) with **KTX (v1) and PVR containers only, no KTX2/Basis transcoder**. Formats are detected in `WebGLRenderer.getCompressedTextures` (ETC, ETC1, ATC, ASTC, BPTC, RGTC, PVRTC, S3TC, S3TCSRGB);
  - `fps.limit`; `autoMobilePipeline:false` to force MultiPipeline;
  - Texture atlases (`load.atlas`/`multiatlas`).
  - WebGL1 context only (`WebGLRenderer.js:770` `getContext('webgl')`).
- Phaser 4.3.0 (inspected from `npm pack phaser@4.3.0`, `changelog/v4/4.0/MIGRATION-GUIDE.md`):
  - Pipelines are replaced by RenderNodes. **Canvas renderer deprecated** ("still available but should be considered deprecated", §2).
  - preFX/postFX and masks become **Filters** that apply to any object or camera. BitmapMask is removed. **GeometryMask is Canvas-only**, so the 5 GeometryMask uses need the Mask filter.
  - Tint overhauled (`setTintMode`).
  - **Camera matrix rewritten** (§5: `matrix` now includes scroll, adds `matrixExternal`/`matrixCombined`). `src/scenes/hiDpi.ts` patches exactly these internals and would need a rewrite.
  - Texture Y-flip (compressed textures must be re-made flipped).
  - `Mesh`/`Plane`/`Create.GenerateTexture` removed; `Geom.Point` → Vector2; `roundPixels` semantics changed.
  - New: `SpriteGPULayer` (one draw call for huge quad counts, good for snow/fireflies/stars), `TilemapGPULayer`, lighting on most objects, `smoothPixelArt`, `pathDetailThreshold` for Graphics, ~16 MB less RAM/VRAM (generic vertex buffer removed). The context is still WebGL1 with WebGL2 extensions polyfilled (`WebGLRenderer.js:899-905`).
  - `dist/phaser.min.js` 1.56 MB vs 3.90's 1.20 MB (+0.36 MB JS, which eats about half the remaining install headroom).
- Is upgrading sane? It is not a drop-in change. The hiDpi camera patch, GeometryMasks, Canvas e2e strategy and art.test bans all collide with it. It is feasible as its own epic, after (a) moving the everyday tests to WebGL and (b) replacing hiDpi.ts. Phaser 3.90 already supports everything needed for the near-term wins (fps cap, mipmaps via POT atlases, particles, atlases, FX/blend once unbanned, compressed textures via KTX1/PVR).
- **Unsure / not verified:**
  - whether iOS WKWebView honours `antialias` MSAA cost as assumed;
  - whether `desynchronized` helps or tears on iPadOS;
  - actual draw calls per frame on MobilePipeline (needs an on-device or `autoMobilePipeline` forced probe; estimate 40-80 at home, from about 30+ distinct textures on screen);
  - whether Phaser 3's KTX1 path handles ASTC on all iPads;
  - exact Phaser share of the 3.07 MB chunk (no bundle analyzer run).

## Biggest wins (ranked by effort vs payoff)

1. `fps: { limit: 60 }` (main.ts:127). Halves work on 120 Hz tablets. 1 line.
2. Sleep or hide scenes under opaque overlays (Map, StickerBook, DOM sheets via domCover).
3. Snow: Graphics → particles or a pooled Image (HomeScene.ts:3438-3474).
4. Release place textures on WorldScene shutdown (leak of 15-38 MiB per place).
5. SVG raster at DPR (textures.ts:1045). Sharper flat art on tablets.
6. Load plush and other LANTERN_ASSETS per character or place, not all 24 at Home preload.
7. Pack signs, critters, treasures, outfits, trees and HUD into one or two POT atlases. That cuts draw calls on MobilePipeline and allows mipmaps (`mipmapFilter: 'LINEAR_MIPMAP_LINEAR'`) for clean downscaled plush and signs.
8. Turn the everyday e2e run to WebGL (dragon has a GPU and SwiftShader is only for CI), then lift the art.test Canvas-parity bans. That unlocks ADD/MULTIPLY light, ColorMatrix dusk, Glow/Shadow FX, and tint. This is the precondition for the "cleaner look".
9. Add a MobilePipeline test mode (`autoMobilePipeline` forced or `defaultPipeline: 'MobilePipeline'`) plus an fps probe that reports `loop.actualFps` and the draw-call count, not rAF only.
10. Compressed textures (ASTC/ETC2 in KTX1 via the 3.90 loader). Big VRAM cut, but it adds files to the install budget (it needs fallbacks), so do it later.
11. Make `antialiasGL` a tier switch (off on lite and at DPR 2).

## Risks

- 54.19 / 55 MB install: any art upgrade needs a format or budget decision first.
- Context loss is unhandled (iOS backgrounding under memory pressure).
- The tier relies on `deviceMemory`, which iOS lacks.
- hiDpi.ts monkeypatches block the Phaser 4 move.
- The fps gate can fail on dragon under load.
- Canvas-parity unit test.
- MobilePipeline is never tested.
