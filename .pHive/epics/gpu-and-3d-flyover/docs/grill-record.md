---
round_number: 1
unresolved_count: 33
---

# Grill record: design-discussion.md, round 1

Reviewer: grill (TPM). Read-only. Checked against origin/dev `1bcef6f7`, `node_modules/phaser` 3.90.0 source, the research files and the painting thumbnail. Each finding says what the draft claims, why it may be wrong, and one question. Nothing is rewritten here.

## 1. Vocabulary mismatches

**G1. "MB" and "MiB" are mixed (A2, B3, B5, §9).**
Why: `scripts/budget.mjs:18,54` counts in MiB and prints "MB". The clip is 1,229,108 B = 1.17 MiB (research calls it both 1.23 MB and 1.17 MiB). B3 says "≤ 1.4 MB"; `scripts/arrival-check.mjs:19` allows 1.5 MiB. With 0.81 of headroom, a 5% unit slip matters.
Q: Which one unit does the byte ledger use, and what is each number in that unit?

**G2. "Antialias (MSAA) becomes a tier knob" (A5).**
Why: Phaser has two settings. `antialiasGL` is MSAA on the context (`Config.js:381`, `WebGLRenderer.js:79`). `antialias` picks LINEAR or NEAREST for every texture (`Config.js:374-376`, `WebGLRenderer.js:2178`). The game sets `antialias: true` (`src/main.ts:122`). Turning the wrong one off makes all art blocky.
Q: Which setting does A5 change?

**G3. "Reduced motion" (A6, P2) vs the app's Calm.**
Why: The app has two triggers, the device setting and a grown-up's Calm switch (`src/core/motion.ts:11-19`). Today Calm means no snow at all (`HomeScene.ts:3443`); the draft says "snow still". Only the device setting forces lite (`quality.ts:71`).
Q: Does P2 cover Calm too, and is "snow still" frozen flakes or no flakes?

**G4. "draw calls per frame (count `flush` on the pipeline)" (A1, §9).**
Why: A flush is not a draw call. On MobilePipeline (`forceZero`) a texture change starts a new batch entry (`WebGLPipeline.js:861-867`), and one flush then issues one `gl.drawArrays` per entry (`:1425-1437`). A frame can be 1 flush and 60 draws. The count would barely move when atlases land.
Q: What exactly is counted?

**G5. "Sleep scenes under opaque covers: the map, the sticker book" (A2).**
Why: Neither is opaque. Both lay a 45% ink shade over the live world (`MapScene.ts:147`, `StickerBookScene.ts:163`) and pause the walk scenes, which keep drawing under it. A slept scene stops drawing, so the dimmed world behind the sheet goes blank.
Q: What does the child see behind the map and the book once the scene sleeps?

**G6. "pixel-exact on the live map (no pop)", "the hold passes `arrival-check`" (§1, B3, §9).**
Why: The check compares one frame, 0.1 s from the end, with a stored `landing.webp`, skipping a 16 px border (`arrival-check.mjs:26,118,138-139`). It does not look at the hold, the live map, DPR 2, dusk, or A7's new shadows and grade on that same map.
Q: What proves "no pop" on a tablet after part A changes how the map looks?

## 2. Hidden assumptions

**G7. `fps: { limit: 60 }` is a clean cap (A2).**
Why: The limiter steps only when the summed delta reaches 16.667 ms, then throws the remainder away (`TimeStep.js:162,680-693`). On a 60 Hz screen a 16.6 ms frame is skipped and the next step comes at 33 ms. A 90 Hz panel gives 45 fps. A 120 Hz panel sits on the edge (2 x 8.33) and can mix 60 and 40. That works against "58 or more".
Q: What frame rate does this give on 60, 90 and 120 Hz screens, measured?

**G8. `loop.actualFps` p50 is a sound measure (A1, A3, §9).**
Why: It is a once-a-second moving average seeded at 60 (`TimeStep.js:197,645`). A 3 s sample holds three values; a true 45 fps reads about 56, 53, 51 after a 1 s warm-up. With the limiter on it counts rAF ticks before the limit check (`:686-688`), so skipped steps never show.
Q: Why this over per-frame times from the game step?

**G9. Tiles go "fetch → `createImageBitmap` → texture" and that cures the p95 (A4).**
Why: Phaser 3.90 source never names ImageBitmap (grep: 0 hits; `TextureSource.js:27,143-161`). The generic upload branch would likely take one (`WebGLTextureWrapper.js:348-356`), but the flip and premultiply flags it sets (`:312-313`) are ignored for bitmaps, and Phaser's loader makes `<img>`, so tiles would leave `this.load`. The 16 MiB upload still happens on the main thread in one frame. Research calls the tile hitch a "hypothesis, not proven" (raw-research-rendering.md:116).
Q: What measurement shows decode, not upload or something else, causes the 33 ms frames?

**G10. Context loss: "pause… resume; if no restore within 3 s, reload into the same spot" (A2).**
Why: Phaser 3.90 already handles loss and restore by default (`WebGLRenderer.js:1022-1111`). Dynamic textures come back empty: the guide portrait and badges (`guidePortrait.ts:39,76`), hub windows (`HubScene.ts:310,335`), the jigsaw (`JigsawView.ts:123`). `sessionArrivalPlayed` is a module variable (`HomeScene.ts:175`), so a reload replays the fly-in, and a game round is lost. The e2e plan (`WEBGL_lose_context`) only restores when the test says so, which is not what iOS does. A timer started while the app is in the background may fire the moment the child returns.
Q: What is redrawn after a restore, what stops a reload loop, and how is the real iOS case tested?

**G11. "`markState` becomes a no-op unless `?perf=1`, webdriver or Dev Mode" (A2).**
Why: It is not only a test hook. It also calls the state watchers (`src/services.ts:62-66`). Those drive the music (`main.ts:445-452`), the update bar that must stay hidden in games (`pwa.ts:72-81`), captions (`main.ts:496`) and the trail lock (`main.ts:423`).
Q: Which half is switched off, the DOM write or the whole call?

**G12. Tier by measurement, with a "quiet" step-down that also sets DPR and MSAA (A6).**
Why: A1 calls the probe dev-only with "no cost otherwise"; A6 needs it on every device. The first 3 s on the home map is the fly-in clip plus tile uploads (`HomeScene.ts:698-712`). Canvas size comes from DPR when the game is built (`main.ts:116-117`) and MSAA is fixed when the context is made (`WebGLRenderer.js:79`), so neither can change mid-session. The in-place tier switch hides trees and glows at once (`HomeScene.ts:775-803`). The step-down is one-way and remembered, so one hot or busy session leaves a device on lite for good.
Q: When is the tier decided on a first launch, and what undoes a wrong step-down without a grown-up?

**G13. Atlases cut draw calls 40% and give clean mipmaps (A5, §9).**
Why: The signs, critters and treasures folders hold 23 PNGs, about 5.3 MiB RGBA (measured). One 4096 atlas is 64 MiB, 85 with mipmaps. Home objects are sorted by y (raw-research-rendering.md:111), so on a one-texture pipeline a batch still breaks each time draw order goes atlas → plush sheet → SVG; the 316 SVG textures and 24 plush sheets are not in the atlas list. Power-of-two textures get REPEAT wrap (`WebGLRenderer.js:2171-2176`), the bleed `canvasTexture.ts:12-19` avoids today. "At 2x" has no named 2x source. The 40% has no baseline.
Q: Where does the 40% come from, and where does the 2x art come from?

**G14. A real 3D village can be fitted to one painting (B2).**
Why: The painting is AI-made in a render style; nothing says one perspective camera explains it. render_25d's pitch and FOV were picked for a plane warp, not solved (raw-research-3d-flyin.md:7). Depth Anything gives relative depth with the cabins and trees in it. The draft paints "hidden sides and backs" of buildings but not the ground behind cabins and pines, and the painted pines and shadows stay in the ground texture under the 3D ones. The painting has a dense fir forest and separate snow-covered pines (thumbs/orig-winter-isometric-map.jpg); the draft has "one modelled snowy pine, 2–3 variants".
Q: What is the smallest test that shows this works before B2 is built in full?

**G15. The B3 path can be flown with this kit.**
Why: In the painting the arch is at the top-right edge with the desert behind it. A start "past the stone arch" looks back at the village from the far side. Every cabin front faces away, so the opening shows only Gemini-painted backs, never-painted ground and, as the horizon, outer tiles "on the terrain": oblique paintings laid flat and seen at a low angle. Research gives ±10–15° as the honest range for that (raw-research-3d-flyin.md:142-144). The low glide blows 220–250 px cabins up to frame size.
Q: Which frames of the path show only real geometry with painted detail at full sharpness?

**G16. A2 is "no visual change".**
Why: Snow moves to a "soft flake texture" (today: crisp circles). Each flake's strength follows the snow on the ground under it (`HomeScene.ts:3465-3467`), which one plain emitter does not do. The flake, shadow and glow pictures are new art files, since code-drawn looks are banned (`tests/unit/art.test.ts:32`). The frame cap and the "tap to wake" picture are also visible.
Q: Which A2 items change what a child sees, and who signs those off?

**G17. "Each slice leaves the game working"; S2 is "disjoint files" (§11).**
Why: A2 and A4 both edit `HomeScene.ts` (3475 lines: snow `:3438-3474`, preload `:317-328`, tiles `:1036-1127`) and `WorldScene.ts` (`:397-405`, `:98-110`). A2's "keys no other live scene uses" depends on A4's split. A5 (S3) makes MSAA a tier knob before A6 (S4) defines the tiers. S3 moves every test to a new renderer and re-keys textures in one slice, so a red suite has two suspects.
Q: What is the merge order inside S2 and S3, and what is checked after each?

## 3. Unresolved tensions

**G18. The founder's words vs the scope of part B.**
Why: He said "we flattened it when drawing the world -- we want to restore the 3D **and** the fly over and fly through SHOULD USE THE 3D stuff". That reads as two asks: the world, and the fly-in. The draft answers the second and defers the first (B6 "out of scope", P4 "nothing 3D runs on the tablet"), so a true-3D clip lands on the same flat map. It also keeps PANT-1808 as fixed, though his new words may reopen it. Research said "Ask before spending" (raw-research-3d-flyin.md:199).
Q: Has he been asked whether the live map must look 3D too, and if not, why is that not a blocker?

**G19. Pixel-exact landing vs lighting, modelled pines and Gemini sides (B2, B3).**
Why: The last frame can equal the painting only where surfaces carry the painting by projection and are unlit. B3 adds a baked sun, bounce and window glow. Instanced pines will not match each painted pine. A whole-frame SSIM of 0.97 can pass while every pine pops at the cut.
Q: What is visible in the last second, and how does it reach an unlit, projected frame without a pop?

**G20. "About 3 s" and "`arrival-check` stays the gate" and "no budget change" (B3).**
Why: The check fails any clip outside 1.8–2.4 s (`arrival-check.mjs:21-22`). The clip may grow from 1.17 to 1.4 MiB, which is 0.23 of the 0.81 headroom. Bitrate falls from about 4.7 to 3.9 Mbit/s while each frame changes far more than a plane warp. Four camera moves in 2.75 s is a fast ride for a small child.
Q: What are the clip's length, bytes and check limits, stated together?

**G21. "Home GPU memory under 140 MiB" (A4) vs A5.**
Why: 220 = 97 lantern + 36 tiles + 64 large tiles + 20–25 SVG (raw-research-rendering.md:69). Dropping 21 plush sheets saves about 53, leaving about 167. A5 rasterises all 316 SVGs at DPR, 4x the pixels, at boot (`BootScene.ts:15`, `textures.ts:1045-1047`): about 60–75 MiB more, and 4x the main-thread raster work before the first screen. Mipmaps add a third. The estimate (w*h*4) sees neither mipmaps nor the MSAA buffer.
Q: What is the memory sum after A4 and A5 together?

**G22. The byte ledger does not add up (risks, B5).**
Why: Free today: 0.81 + 0.27 (manifest) = 1.08 MiB. Asked for: clip growth, a fifth lite layer with real content (today's four total 0.12), 2x atlases, flake/shadow/glow/wake pictures. B5 says clips ship "in the bytes part A frees (manifest, atlas re-encode, places re-encode)". No slice re-encodes places, 2x atlases grow, and one clip is 1.2–1.4.
Q: Where is the line-by-line ledger, and which slice owns "places re-encode"?

**G23. §9 "Now" numbers were not taken the way §9 says.**
Why: The header says A1 probe, MobilePipeline forced. The 49.7 / 33 ms / 48.5 came from the old spec: MultiPipeline, rAF cadence, load 22–35 (raw-research-rendering.md:122-125). Research calls the losses load-sensitive. The 220 MiB is a sum of file sizes. Draw calls have no "now" at all.
Q: Will every "Now" be re-taken with the probe before any target is fixed, and how is dragon's load held steady?

**G24. Targets are for tablets; all measuring is on a desktop GPU at 1180x820.**
Why: The test viewport is 1180x820 (`playwright.config.ts:37-38`), a quarter of an iPad's 2360x1640 canvas, on an RX 7900. The MSAA knob, the DPR cap, fill-rate and A7's full-screen camera grade cannot show there, good or bad. He asked that "the load of the game decreases" "across devices"; §9 has no start-up time row and no real device.
Q: Which real tablet is measured, by whom, and what is the time-to-play target?

**G25. Everyday tests on WebGL make a failing gate permanent (A3, P1).**
Why: The fps floors assert only on real-GPU WebGL, and rich fails today (49.7 < 55). After S3 that is every run. The default is 6 workers on one GPU (`playwright.config.ts:33`); the risk row says "keep `E2E_WORKERS=2`". The fixture fails on any `WebGL` console warning (`tests/e2e/test.ts:64-78`), and Phaser warns "WebGL Context lost" itself (`WebGLRenderer.js:1026`), so the A2 context test trips it.
Q: What is the suite's state the day S3 merges if S2 has not fixed the frame rate?

**G26. P2 vs "reduced motion always has a still path".**
Why: Much motion is switched off today only because reduced motion means lite: window flicker, firefly drift and stars are "Rich only" (`homeToys.ts:766-767`), plus the clip and the tree fades. The draft lists three removals and the risk row says "removes most motion". A7 adds a particle layer and B5 adds clips with no still path named. "The load drops anyway" is not measured.
Q: Where is the full list of rich-only motion with a still path for each?

## 4. Convention violations

**G27. "Nothing fetched during play" and the 55 MB cap (A2, A4, P5).**
Why: Today Home preloads everything (`HomeScene.ts:317-328`). A4 requests plush sheets mid-walk and A2 re-requests released places. Those are cache hits only once the install has finished. P5 puts a second pack "before play"; the cap is defined as "what a new device downloads to play offline" (`budget.mjs:4-5`), and the north star says it "downloads little at first".
Q: What does a child see while a sheet is missing, and is P5 inside or outside the cap?

**G28. "Deviation recorded in `epic.yaml`" (§10).**
Why: The epic folder has only `docs/` and an empty `stories/`. There is no `epic.yaml`.
Q: Where is the deviation recorded?

**G29. "Rule added… a stand-in render path must fail `arrival-check` unless it uses meshes" (§2).**
Why: It is written as done. The check reads codec, length, size and one frame (`arrival-check.mjs:19-27`); it cannot know what made the frames. The designed Blender source `tools/arrival/render.py` (README:13,38) is never mentioned, while a new `tools/village3d/` is added.
Q: How does a machine tell a mesh render from a warp, and what happens to `render.py`?

**G30. Founder rule: nothing agent-made outside `/pantheon`; and big binaries in git (B1, B2).**
Why: Blender writes its config and cache to `~/.config/blender`, and model weights go to `~/.cache/huggingface` by default. Both are `/home`. `.blend` and `.glb` with packed textures go in `art/3d/village/` in a public repo that has no `.gitattributes` or LFS.
Q: Which settings pin every cache under `/pantheon`, and how large may the kit be in git?

## 5. Posture mismatches

**G31. "No blocker; defaults chosen" and "we proceed on these" (§7, §8).**
Why: This is the third try at the fly-in, and he said "we've been over this before". Research's first step was a 1–2 day, $10 spike (splat and image-to-3D beside today's clip) shown to him (raw-research-3d-flyin.md:192). The draft drops it without a reason. The B2 gate ("reads as his village") is judged by the same party that passed the warp, and "never fall back… raise the detail" has no limit.
Q: Who judges the B2 gate, and at what point does the plan stop and go back to him?

**G32. "Fully enabled" vs what is deferred (A7, A8).**
Why: He asked for "GPU, and other options fully enabled". Lite "keeps today's look". Compressed textures, the one item said to cut VRAM "a lot", are "not now". `powerPreference` is left at its default and never discussed (raw-research-rendering.md:49).
Q: Which GPU options stay off after this epic, and is he told that list?

**G33. Scale "Large" with no dates.**
Why: Seven slices, a new test strategy and a new art pipeline. His 12-12 play-test note (from session memory, not in these docs) puts the public launch near Christmas, five days away. The draft does not say whether this epic lands before or after it. Verification is one pass at the very end.
Q: Does any slice ship before launch, and which ones?
