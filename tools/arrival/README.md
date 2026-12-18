# Arrival clip and Lite layers

The startup arrival over Ramble Hollow (PANT-2665, `docs/plan/arrival-clip-and-exit-moments.md` §3–§4).
Rich devices play `lantern-hollow.mp4`; Lite devices zoom in 4 WebP layers. Both end on the
**landing frame**, the map exactly as Phaser shows it at the cut, so the switch to the live map
only adds the characters. The app code is `src/core/lantern/arrival.ts` and
`src/scenes/lantern/villageFlyIn.ts`.

**Renders run on dragon** (Blender, ffmpeg). Only step 1 (the landing frame: dev server and Playwright) runs on the Mac lane.

| File | What |
| --- | --- |
| `render.py` | Blender source: builds the scene (camera-projected landing frame, backdrop ground, 3D pines, bokeh), keys the swoop, renders the clip frames and the Lite layers |
| `encode.sh` | ffmpeg two-pass: H.264 High@4.0, yuv420p, 24 fps, +faststart, keyframes on frame 0 and the first held frame |
| `lite-export.mjs` | Lite layer PNGs to WebP, 350 KB budget |
| `scripts/arrival-check.mjs` | Run by `npm run build`: codec, profile, level, ≤ 1.5 MB, 1.8–2.4 s, and the last frame against `landing.webp` (MAE ≤ 3/255, SSIM ≥ 0.97, 16 px border skipped) |

Output: `public/assets/lantern/arrival/` gets `lantern-hollow.mp4`, `landing.webp` and
`lite-1-sky.webp`, `lite-2-pines.webp`, `lite-3-village.webp`, `lite-4-bokeh.webp`.

## Re-render

1. **Landing frame.** `?arrival=landing` shows the Phaser home map alone (tiles and backdrop, no
   characters, signs, snow or UI) at view zoom 1, centred on painting point L = (765, 500)
   (`ARRIVAL.landing`, clamped like the arrival's camera). With the dev server running (`npm run dev`):

   ```sh
   node tools/arrival/landing-capture.mjs http://localhost:5173/
   ```

   It waits for the landing tiles, captures the 1180×820 canvas at 1x and writes
   `public/assets/lantern/arrival/landing.webp`: lossless when that fits the 90 KB poster budget, or
   the highest quality that does (the map came out at q86 lossy). Lossy WebP uses part of
   the 3/255 match budget. Re-capture whenever the home tiles change.
2. **Render** (about 50 frames at 64 samples):

   ```sh
   blender -b -P tools/arrival/render.py -- \
     --landing public/assets/lantern/arrival/landing.webp \
     --backdrop public/assets/lantern/worlds/backdrop.webp \
     --backdrop-rect X,Y,W,H \
     --out build/arrival --save build/arrival/arrival.blend
   ```

   `--backdrop-rect` is `PAINTED_BOUNDS` from `src/core/lantern/worldMap.ts`, in painting px.
   `PITCH` at the top of `render.py` sets the landing camera's tilt. Tune it until the swoop reads
   right; the landing frame matches at any pitch because it is projected from that camera.
3. **Encode:** `tools/arrival/encode.sh build/arrival/frames public/assets/lantern/arrival/lantern-hollow.mp4`
   (`RATE=4000k` if it comes out over 1.4 MB).
4. **Lite layers:** `node tools/arrival/lite-export.mjs build/arrival/lite public/assets/lantern/arrival`
5. **Check:** `npm run arrival-check`. It must print `ok`. The same check runs in `npm run build`.

Until the assets exist, the build check is skipped with a warning, Rich devices fall back to Lite,
and with no Lite layers the arrival goes straight to the pan from the landing spot.
