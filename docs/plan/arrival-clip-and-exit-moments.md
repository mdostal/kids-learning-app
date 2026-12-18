# Startup arrival clip and building exit moments (plan)

Ticket: PANT-2664 (Hive Plan), epic PANT-2663 (P2; the founder ranks it below walking/physics, phonics, economy and stories), GitHub #184. Feeds PANT-2665 (Execute: the clip and Lite parallax), PANT-2666 (Execute: exit moments) and PANT-2667 (Verify).

This plan locks three things: how the pre-rendered clip's last frame matches the live 2.5D map (camera and FOV), how the clip is encoded and cached for offline play inside the 55 MB install, and the per-building exit moments. Every "today" claim below comes from `dev` at `abb0e76`. Sizes marked *est.* were added up from the source files. No build was run for this plan (this Mac is a light lane), so PANT-2667 must measure the real `dist/`.

## 1. What is on dev today

| Area | Where | What it does | Problem |
| --- | --- | --- | --- |
| Startup trigger | `HomeScene.ts:490-502` | Runs once per session (`sessionArrivalPlayed`), never when the child comes back from a place (`!arrivedFrom`), and is skipped under webdriver unless `?swoop=1`. | Keep as is. This is already the "startup only, never on exit" rule. |
| Rich arrival | `src/scenes/lantern/villageFlyIn.ts` | Loads `three` on demand, builds a live diorama (terrain textured with the painting, billboard pines and plushies, glows, snow) and flies a 3.5 s Bezier with a 42° perspective camera, then fades a DOM overlay out over 450 ms. | Billboards read as cardboard. 3.5 s is long. The last frame does not match the 2.5D view, so the cut is a soft dissolve between two different pictures. The `three` chunk ships in the precache (`globPatterns` includes `js`). A text badge ("Ramble Hollow · Tap to play") is chrome. |
| Lite arrival | `villageFlyIn.ts` `runLiteGlide` | Phaser camera zoom 0.72 → 1 over 1550 ms. | Flat zoom with no depth. |
| Tier | `src/core/lantern/quality.ts` | `rich` / `lite` from the preference, reduced motion, WebGL, `deviceMemory < 4` and `hardwareConcurrency <= 2`. | No Low Power Mode signal. iOS does not expose one. |
| Replay | `previewBar.ts:130` `onSwoop` → `triggerFlyIn(true)` | A preview-bar button replays the swoop. | Keep, and point it at the new clip. |
| Return from a place | `HomeScene.ts:446-450` | Guide stands at the spot, and 350 ms later it asks or says `lantern.home.back`. | There is no exit beat. Every building feels the same. |
| Range serving | `public/sw-update.js:95-130` | `byteRange()` already serves voice clips cut from packs with 206 responses. | Reuse it for the clip (§3.3). |
| `three` users | `grep` over `src`, `tools`, `scripts` | Only `villageFlyIn.ts`. | Once the clip lands, `three` can leave `dependencies`. |

### Install budget today (*est.*)

| Part | MB |
| --- | --- |
| `public/` precache-eligible files, minus world tiles and single voice clips | 25.8 |
| Launch-block tiles (`LAUNCH_BLOCK` 3×3, `c-1..1 r-1..1`) | 2.4 |
| Voice packs (built from 18.06 MB of `leda/*.ogg` by `pack-voice.mjs`) | ~18.1 |
| Vite JS/CSS (Phaser, app, the `three` chunk) and `docs/art` imports | ~3–4 |
| **Total** | **~49–50** |

**About 5 MB of headroom is left under the 55 MB cap.** Every number in §3 is sized against that.

## 2. Arrival flow (locked)

```
startup ─► tier?
   rich  ─► <video> clip 1.8–2.4 s ─► 150 ms match-cut fade ─► 0.4 s 2D spline pan to saved (x, y) ─► onLand / cheer
   lite  ─► 3–5 layer WebP parallax zoom, 0.9 s ─────────────► 0.4 s 2D spline pan to saved (x, y) ─► onLand / cheer
   rich, but the video cannot play in 300 ms (Low Power Mode, decode error, missing from cache) ─► the lite path, same frame
```

- **Total time:** Rich ≤ 2.4 + 0.15 + 0.4 ≈ **2.95 s**. Lite ≈ **1.3 s**. Both are shorter than today's 3.5 s.
- **Tap to fast-forward, with no chrome:** remove the text badge. The first `pointerdown` anywhere sets `video.playbackRate = 2.5` (Lite: tween `timeScale = 2.5`). A second tap jumps to the match-cut. Taps never pass through to the map while the arrival runs, so a fast-forward tap does not also start a walk.
- **Landing on the saved spot:** the clip always ends on one fixed framing, the *landing frame* (§3.1). The child's saved guide position (`guideMapPt()`) is reached by a deterministic 0.4 s Catmull-Rom pan of the Phaser main camera: from the landing frame's scroll, through the midpoint lifted 6% of the screen height toward the top, to the guide-centred scroll (clamped to world bounds exactly as normal follow is). Ease `Sine.easeInOut`. If the guide is already within 24 px of the landing centre, skip the pan. `onLand` fires at the end of the pan, not at the cut.
- **Characters are live, never in the clip.** The clip shows the village only (lit windows, chimney smoke, falling snow, pines). The guide, buddy and friends are drawn by Phaser underneath the whole time and show through as the video fades. One clip then serves every save, every outfit and Nubbin's mittens, which removes `nubbinVariant` from the arrival.
- **Audio:** the clip has no audio track. The existing `Tones.sparkle` plays at start, as today. A muted, silent `<video playsinline muted>` is also the friendliest case for autoplay rules.
- **Reduced motion** (`prefers-reduced-motion`): no clip and no parallax. A 200 ms fade-in on the landing frame, then the 0.4 s pan becomes a cut.

## 3. Rich: the pre-rendered tilt-shift clip

### 3.1 Camera and FOV match-cut (locked)

The painting is the ground truth. The clip has to *end on the painting*, and that only works if the painting is **camera-projected from the landing camera** onto the 3D miniature:

1. **Landing frame.** The Phaser view at `HOME_MAP.scale`, view-tools zoom 1, tilt 1, game size 1180×820, centred on painting point **L = (765, 500)** (today's default hero point, inside the home tile). Phaser renders this (tiles plus backdrop, no actors, no signs, no UI) to `arrival/landing.webp`, which is both the reference and the poster.
2. **Landing camera (Blender).** A perspective camera with a **vertical FOV of 18°** (sensor-fit vertical; about 25.2 mm on a 24 mm-high sensor) and a pitch that matches the painting's own oblique look. Place it so that the ground plane under L fills the frame exactly as the landing frame does. A long lens keeps perspective stretching under about 1.5% at the frame edges, so the painting's near-orthographic look holds.
3. **Projection.** UV-project `home-winter` (and the 8 launch tiles, so the swoop can see past the home tile) from the landing camera onto the terrain and building meshes. From the landing pose this reproduces the painting pixel for pixel. The swoop away from it reveals real parallax. Sculpted 3D pines, roofs and smoke are extra geometry that also carries the projection, so they line up at the end.
4. **Swoop.** Three keys over 1.8–2.4 s at 24 fps (43–58 frames): a high ridge vista with a **vertical FOV of 38°** → a low bank pass at **28°** → the landing camera at **18°**. Animate the focal length together with the dolly, so the change in FOV reads as a slow dolly-zoom and not a jump. Ease out over the last 0.5 s, and hold the last **6 frames** (0.25 s) perfectly still on the landing pose.
5. **Tilt-shift.** Depth of field with a focal band at the plaza, f/1.4-equivalent miniature blur at the start, and the aperture closing so that **the blur reaches zero by the first held frame**. The held frames are sharp, so they match the sharp Phaser map.
6. **Match-cut acceptance.** Compare the clip's last frame with `landing.webp`: mean absolute error ≤ 3/255 per channel and SSIM ≥ 0.97, with the comparison skipping a 16 px border. The cut is a 150 ms opacity fade of the `<video>` over the live canvas. With the pictures matched, the only visible change is the characters appearing.

The Blender scene, the projection setup and the render script live under `tools/arrival/` (the source, plus a README on how to re-render). Renders run on dragon. Nothing in this pipeline runs on the Mac lane.

### 3.2 Codec and encoding (locked: one codec)

- **H.264 High profile, level 4.0, `yuv420p`, MP4 with `+faststart`, no audio track, 24 fps, 1180×820.** H.264 is the one codec that hardware-decodes on every target: iPad Safari and WKWebView (Capacitor iOS), Android WebView and Chrome, and desktop browsers. VP9 and AV1 are not reliable on older iPads, and HEVC is not reliable in Chrome or Android WebView. One codec means one file, one cache entry and one test matrix.
- **Size target: ≤ 1.4 MB** (two-pass, about 4.6 Mbit/s average over 2.4 s; a tilt-shift blur compresses well). GOP: one keyframe at frame 0 and one on the first held frame, so a jump to the cut decodes at once.
- File `public/assets/lantern/arrival/lantern-hollow.mp4`, poster `arrival/landing.webp` (≤ 90 KB).
- `npm run build` fails if the clip is larger than 1.5 MB or is not H.264 High@4.0 (a `scripts/` check using `ffprobe` when it is present; skipped with a warning when it is not).

### 3.3 Offline caching inside the 55 MB cap (locked)

- **Precache for every device**, so the clip is there offline from the first install. A Workbox precache cannot vary by device. Downloading it only on Rich devices would mean a runtime fetch, and app code makes no requests (`decisions.md`, 2026-12-04 and 2026-12-12). Lite devices carry 1.4 MB they never play. We accept that.
- Add `mp4` to `globPatterns`. `maximumFileSizeToCacheInBytes` stays at 5 MB.
- **Range requests:** iOS Safari asks for `<video>` bytes with `Range:` and will not play a plain 200 from the service worker. Extend the `sw-update.js` fetch handler to send `audio/ogg`-style ranged responses (`byteRange()`, 206, `Accept-Ranges`, `Content-Range`) for `assets/lantern/arrival/*.mp4` when they are served from the precache, with `Content-Type: video/mp4`. Unit-test it the same way as the voice-pack cutting.
- **Drop `three`:** delete the live diorama code in `villageFlyIn.ts` and remove `three` from `dependencies`. That removes its lazy chunk from the precache (size *est.*, to be measured by PANT-2667) and costs 0 KB of Three.js at run time.
- **Arrival budget, per hub:** clip ≤ 1.4 MB + poster ≤ 0.09 MB + Lite layers ≤ 0.35 MB ≈ **≤ 1.85 MB**, less whatever the `three` chunk saves.
- **Hard cap check:** PANT-2667 adds `npm run budget`, which sums the generated `sw.js` precache manifest and fails above **55 MB** (57,671,680 bytes). It also fails if the arrival assets go over 2 MB per hub.

### 3.4 Playback and fallback (locked)

- `startVillageFlyIn` keeps its signature (`tier`, `heroMapPt`, `forceVillage`, `onLand`, `onDone`; `nubbinVariant` is dropped) and its `FlyInHandle.cancel()`. Callers do not change, apart from the dropped field.
- Mount `<video muted playsinline preload="auto" disablepictureinpicture poster=landing.webp>` over the canvas, using the same overlay rect code as today.
- **Low Power Mode and failure detection:** iOS Low Power Mode blocks autoplay even for muted video, and there is no API to ask about it. Treat any of these as "cannot play": `play()` rejects; `currentTime` has not moved 300 ms after `play()`; an `error` event; or `stalled` before the first frame. Then remove the video and run the Lite path from frame 0. The child sees the poster (which is the landing frame), so the switch is invisible. Use `markState('flyIn', '3d' | 'lite' | 'lite-fallback' | 'done')` so the tests can read which path ran.
- Release the `<video>` element (`removeAttribute('src')`, `load()`) on done and on cancel, so iOS frees the decoder.

## 4. Lite: layered WebP bokeh parallax zoom (locked)

- **4 layers** (the spec allows 3 to 5; 4 fits the budget) made at build time from the Blender scene's render layers at the landing camera, so the last Lite frame also equals `landing.webp`:
  1. sky and far ridge (no alpha, 1180×820, q70)
  2. back pines (alpha)
  3. the village (alpha). At rest this layer *is* the landing frame minus layers 1 and 2.
  4. foreground bokeh: soft snow discs and lantern-light circles (alpha, half resolution, scaled 2×)
  Total ≤ 350 KB.
- **Motion:** 0.9 s, `Cubic.easeOut`. Each layer scales from `1 + k` to 1 and translates by `k × 40 px` upward to 0, with `k` = 0.06 / 0.10 / 0.16 / 0.34 for layers 1–4. Layer 4 fades from alpha 1 to 0 over the last 0.3 s. Phaser `Image`s on a fixed-to-screen layer, nothing allocated per frame, destroyed on done. It works on Canvas and WebGL alike (no tint and no shaders; see `decisions.md` 2026-11-29).
- It is "instant" because every layer is precached, so there is no load wait. If a texture is missing, skip straight to the landing frame.

## 5. Exit moments (locked)

**Rule:** a building exit never replays the arrival. The guard `!arrivedFrom` (`HomeScene.ts:495`) stays and gets a unit test. An exit moment plays only when `arrivedFrom` is set.

- **Timing:** total **≤ 850 ms**, starting 0 ms after `create()` finishes, and it runs at the same time as the existing 350 ms `ask` / `lantern.home.back` line (that delay does not change). Input is never blocked. A tap on the map cancels the moment (tweens stopped and pooled objects hidden) and walks as normal.
- **Camera:** locked gameplay zoom and scroll. No zoom, no pan, no shake. Everything is drawn in world space at the building door.
- **Door point:** add an optional `door?: Pt` to `HomeSpot` (`homeMap.ts:229`), measured on the painting with the dev map editor. Without it, fall back to the spot's node.
- **Registry:** `src/core/lantern/exitMoments.ts` holds pure data plus a `momentFor(placeId)` lookup keyed by the place id the child left (`this.at`), with the default **light spill**. Rendering goes in `src/scenes/lantern/exitMoment.ts`. The particle and glow textures are baked once with `Graphics.generateTexture` (the same pattern as the footprint textures in `grounded-walk-footprints-occlusion-sled.md` §3) and pooled.

| Moment | Places | Beat (Rich) | Lite | Reduced motion |
| --- | --- | --- | --- | --- |
| **Warm doorway light spill** (default) | `christmas-living-room`, `hanukkah-dining-room`, `kwanzaa-family-room`, the letters, numbers and words rooms, and every place without its own entry | A warm trapezoid (`#ffd68a`, ADD blend on WebGL, NORMAL at alpha 0.6 on Canvas) opens from the door onto the snow: alpha 0 → 0.55 in 180 ms, hold 220 ms, → 0 in 400 ms (total 800 ms). The guide gets a 0.08 alpha warm rim the whole time. | the same | the same, without the rim |
| **Snow flump** | `snow-yard`, `window-street` | A clump of snow slides off the eave (60 ms delay) and lands beside the door in 280 ms with a 12-particle puff (pool 12, life 450 ms). The guide does a quick squash of 0.92 / 1.06 for 120 ms. Total 760 ms. | 6 particles | light spill |
| **Outfit shake** | `dress-up-house` | The guide does 3 side-to-side wiggles (±4°, 3 × 140 ms) plus 8 fabric-scrap particles in that outfit's palette, drawn as Graphics colours (no tint). Total 720 ms. | 4 particles | light spill |
| **Flour puff** | `gingerbread-lane` | A soft white puff of 14 particles rises from the guide's paws (life 600 ms) and a dusting disc on the snow fades over 700 ms. Total 780 ms. | 7 particles | light spill |

Places played on the map (`playedAtHome`) have no door and get no exit moment.

## 6. Acceptance for the Execute and Verify tickets

**PANT-2665 (clip and Lite):**
- `tools/arrival/` holds the Blender source and render script, and makes `lantern-hollow.mp4` (H.264 High@4.0, ≤ 1.4 MB, 1.8–2.4 s), `landing.webp` and the 4 Lite layers.
- The last-frame match passes §3.1 item 6, checked by a script under `scripts/`.
- `villageFlyIn.ts` is rewritten to §2–§4, `three` is removed, and `sw-update.js` serves the mp4 with byte ranges.
- Unit tests cover: path selection (rich, lite, reduced motion, fallback); the 300 ms stall falling back to Lite; the pan spline ending exactly on the saved guide point and clamping at world edges; tap ×1 setting `playbackRate = 2.5` and tap ×2 jumping to the cut; and ranged responses from `sw-update.js`.

**PANT-2666 (exit moments):**
- §5 as specified, with `door` points measured for every spot that has a building.
- Unit tests cover: `momentFor` mapping and its default; every moment's duration ≤ 850 ms; the arrival never firing when `arrivedFrom` is set; a tap cancelling the moment; and Lite and reduced-motion variants.
- A Playwright screenshot of each of the 4 moments, taken at about 50% of its duration, goes into `docs/media/`.

**PANT-2667 (Verify):**
- **Airplane mode:** install, go offline, cold-start, and see the Rich clip play (ranged from the precache). Repeat with the clip evicted and see the Lite fallback with no blank frame.
- **iOS Low Power Mode on a real iPad:** the arrival falls back to Lite within 300 ms, and `flyIn = lite-fallback`.
- **`npm run budget`:** the total precache is ≤ 55 MB, and the real number before and after this change is recorded in the PR.
- Report the exact total, because the headroom is thin (§1).

**Measured by PANT-2667 (2026-12-16, real `dist/`, `npm run budget`):**

| Build | Install (precache, unique files) | Headroom under 55 MB |
| --- | --- | --- |
| Before PANT-2665 (`dev` at `8441c8f`, with the `three` chunk) | 52,235,244 bytes (49.82 MB) | 5.18 MB |
| After PANT-2665/2666 (`dev` at `d5537e9`) | 51,599,254 bytes (49.21 MB), 524 files | 5.79 MB |

- Dropping `three` removed its 742,280-byte (0.71 MB) chunk. The net change is smaller (−0.61 MB) because other merged work between the two builds added files.
- No arrival assets are in the install yet: the clip, landing frame and Lite layers are rendered in PANT-2725. At the planned ≤ 1.85 MB, Lantern Hollow leaves about 3.9 MB of headroom; four hubs (about 7.4 MB) still do not fit.
- `tests/e2e/arrival-offline.spec.ts` covers airplane mode: with the clip evicted, a Rich cold start shows `3d → lite-fallback → done`, Lite takes over within the 300 ms stall window (76 ms measured, from the clip going up), the hand-over happens 0.3 ms after the clip's failure (inside one 16 ms frame), and the poster stays up until Lite has drawn. The ranged-clip-offline test skips until the clip is in the install. Low Power Mode on a real iPad needs a person with a device.

## 7. Decisions and open question

- **Locked here:** one H.264 clip; precached for all devices; the painting camera-projected from an 18° landing camera; live characters only; `three` removed; Lite uses 4 layers; exit moments run at locked zoom and stay ≤ 850 ms.
- **For the founder (from the epic): all 4 hubs, or Lantern Hollow first?** The measured headroom is about 5 MB. Four hubs at about 1.85 MB each (about 7.4 MB) would not fit under 55 MB without cutting something else, such as voice or outer art. **Recommendation:** build Lantern Hollow first (about 1.85 MB). Revisit the other three hubs once PANT-2667 has measured the real total and the `three` chunk saving.

### PANT-2828 · Offline start regression on dev

On cfcc8a9 the offline eviction check measured 511 ms and 405 ms against 348 ms.
Start the automatic arrival after the landing map render so the first map draw
does not block media events. Cancel the pending start on scene shutdown.
Retain the 300 ms stall window, error-event requirement, one-frame handoff and
poster overlap checks in arrival-offline.spec.ts.

### PANT-2827 · Separate offline recovery check

On dev ef3817e7, an evicted clip took 1,219 ms to hand over. The PANT-2828
experiment on that base took 708 ms. Avoid racing the media stall timer
with an earlier timer that restarts Phaser before fallback. Keep the
existing error, stall, poster and one-frame assertions intact. Verify the
offline path separately from the wearable changes.
