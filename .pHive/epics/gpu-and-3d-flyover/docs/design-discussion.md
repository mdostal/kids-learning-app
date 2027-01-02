# Design discussion (revision 2): v2 engine work. GPU, live area, packs, and the road to a real 3D world

Epic `gpu-and-3d-flyover`. 2026-12-20. Revision 2, after grill round 1 ([grill-record.md](grill-record.md), 33 findings, answered in §12) and the founder's answers the same day. Revision 1 is kept at `/pantheon/scratch/kids-learning-app/gpu-3d-plan/design-discussion-r1.md`. Research: [research-brief.md](research-brief.md).

## 0. Prelude

### The founder's decisions (2026-12-20, his words in quotes)

**D1. Release split.**
- The **Christmas version** goes to main and the main site this week. It carries his map fixes:
  - paths and walking lines;
  - the instruments' rotation ("rotated and moved the image as a whole");
  - seated sprites;
  - clean walking.
- Everything in this epic is **v2**: built on dev, released "after the new year", with "the rest of the world ideally shortly after".

**D2. 3D roadmap, in order:**
1. "FIRST THE FLY IN", from a real 3D village. He sees a ~3 s test render beside today's clip first.
2. "add depth to the map itself": "us going up and down the terrain".
3. "start replacing all of the cabins and stuff with actual 3d models and we do a solid live 3d map across everything and that fixes us walking on the fucking walls". It must be tiered: "auto-set for a device capabilities … and do the easier … versions", because "older hardware may have trouble". Interactions stay the same on every tier.
4. "once we have full 3d cabins … unique entrances and exits for them … little points on the map to ice skate, jump, somersault".

**D3. Packs.** "split the game and packs as much as possible with the core being the light version loaded in and then we pull down and layer in and enable it to rebuild so that the kids can quickly play … the entire HIGH end version to be gigs … as small as possible for the core learning section and enable higher end systems to just look nicer".

**D4. Speed.** "the game should run on this card at over 120 FPS easily". The test may pause everything else on dragon "for up to a 15 minute test ONLY". But: "do be careful running top level FPS, my card can go over 200 and it has been known to have issues if you completely uncap framerate".

**D5. Live area.** "load in just an area around the character and progressively load as we move to decrease overall reqs and comp reqs".

### Prior decisions
- **PANT-1808 ("no live 3D layer") is reopened by D2.3** for capable devices. It stays true for the lite tier.
- PANT-2664 (an arrival clip with a match-cut, built from meshes) is honoured at last.
- Kid rules: no analytics; nothing about a child leaves the device; reduced motion and Calm always have a still path; everything is spoken; no losing screens.
- **"Nothing fetched during play" is clarified by D3.** The app may download its **own packs** from its own host in the background, with no identifiers, no ads and no third parties. Play never waits on one: a child plays whatever is installed, and packs layer in when they land.

### Scope of this epic
- **Part A:** GPU, live area, packs.
- **Part B:** roadmap step 1, the 3D fly-in.
- Steps 2–4 are named here so A and B build toward them, and each gets its own epic (§10).

## 1. Goal

- **Part A.**
  - The game draws only what is near the guide, decodes ahead of the walk, frees what is behind, and does no work for far things.
  - It is built from a light core plus layered packs.
  - It uses each device's GPU well, with tiers set from what the device can do.
  - It is sharp at device pixels, and cleaner on rich devices with real light and colour.
  - All of it is proven on a quiet dragon bench (over 120 fps of headroom) and by memory that stays flat.
- **Part B.** The arrival flies over and through a real 3D model of his village and lands on the live map with no visible pop. It is built with tools and a kit that steps 2–3 reuse.

## 2. What went wrong before (kept from revision 1)

- The 12-16 plan said "building meshes". The 12-18 clip shipped as a 2D warp, because Blender was missing and nobody called the shortcut a downgrade.
- No 3D files ever existed: the "3D originals" are his 3D-render-style paintings.
- So part B **builds** the 3D from those paintings, and we tell him that plainly.
- **Guard:** the arrival renderer writes a `render-manifest.json` (source kit hash, renderer, Blender version). `arrival-check` fails without `source: village3d`. `render_25d.py` is deleted. The designed `tools/arrival/render.py` becomes the base of `tools/village3d/`.

## 3. Part A: measurement first

### A1. The probe and the quiet bench
**The probe** (`src/core/perf/probe.ts`) is on only with `?perf=1`, under webdriver, or in Dev Mode. It records **per frame**, from wrapping `game.loop.step`:
- CPU time for update plus render submit;
- in bench mode only, GPU time, measured as the upper bound from a `gl.finish()` after render;
- draw calls, counted by wrapping `gl.drawArrays` and `gl.drawElements`, so a flush is never mistaken for a draw (G4);
- texture uploads, and their MiB;
- resident texture MiB (with mipmaps and the backbuffer counted);
- live objects and long tasks.

From the frame times it reports p50, p95, p99 and a 1% low (G8). **Headroom fps** = 1000 / max(CPU, GPU ms).

**Test modes:** `?pipeline=mobile` forces MobilePipeline, and `?dpr=` sets the canvas resolution. On the 1180x820 viewport, `?dpr=2` gives the 2360x1640 iPad canvas, so fill-rate and MSAA show (G24).

**The quiet bench** (`tools/perf/quiet-bench.mjs`, D4) works in this order:
1. Plan the run (at most 12 minutes of scenarios, refused otherwise).
2. SIGSTOP the heavy processes not ours (listed and saved).
3. Start a **detached watchdog** that SIGCONTs them all at 14 minutes no matter what. The main script also resumes on any exit or signal.
4. Run.
5. Verify nothing is left in state `T`.
6. Write `docs/perf/quiet-bench-<date>.md`.

Bench settings:
- **Vsync stays on and nothing runs uncapped** (D4); the bench never passes `--disable-gpu-vsync` or `--disable-frame-rate-limit`.
- Headroom comes from frame work time. A 120+ fps claim means p50 work ≤ 8.3 ms and p99 ≤ 12 ms.
- If a display-rate run is ever needed, the cap is at most 144.

Scenarios: home walk, sled, dusk, a place, 10 places in a row, the fly-in hand-off, and a long walk across the map. Each runs on rich and lite, Multi and Mobile pipelines, at DPR 1 and 2.

**Baseline first.** Every "now" number in §9 is re-taken with the probe on the first quiet bench before any target is fixed (G23). Research numbers were taken under load and are not baselines.

### A2. Stop wasting work
Each item lists what a child sees (G16). The review page shows any visible change.
- **Frame pacing (G7).** No Phaser `fps.limit`: it drops the time left over, so it stutters on 60, 90 and 120 Hz screens. Rich runs at the display rate (60 or 120). Lite on a 120 Hz screen steps every second rAF (a small pacer of our own, unit-tested on simulated 60, 90, 120 and 144 Hz intervals). Visible: none on 60 Hz screens; steadier on 90 and 120.
- **Covered scenes (G5).** Fully opaque DOM sheets (today's path, the grown-ups' area) call `game.loop.sleep()` and wake on close. For the map and sticker book, which dim a live world at 45%, the world behind is captured once into a snapshot texture under the dim, then that scene sleeps. Visible: the world behind stops moving (it was paused already).
- **Snow (G16, G3).**
  - Snow becomes one particle emitter, using a flake picture painted to match today's crisp circles (new art file, ~2 KB).
  - The strength of the snow on the ground is kept by per-cell emit zones.
  - Calm and reduced motion: no flakes, as Calm is today.
- **Place memory.** On leaving a place, its textures are released through the A4 reference counts (G17: lands after A4 step 1).
- **`markState` (G11).** Only the DOM `dataset` write is gated (it stays on under `?perf=1`, webdriver and Dev Mode). The state watchers that drive music, the update bar, captions and the trail lock always run.
- **WebGL context loss (G10).**
  - We rely on Phaser 3.90's built-in restore.
  - A redraw registry re-renders dynamic textures after `contextrestored`: guide portrait, badges, hub windows, jigsaw.
  - `sessionArrivalPlayed` moves to `sessionStorage`, so a reload never replays the fly-in.
  - If restore fails, one reload per session at most, then a calm still picture with a tap to continue.
  - The test forces loss, waits, restores, and checks each redrawn texture. Phaser's own "WebGL Context lost" warning is allow-listed in that test only (G25).
  - A background-timer guard skips the 3 s fallback while `document.hidden`.
- **Precache.** `manifest.json` leaves the precache (0.27 MiB).

### A3. Tests on the real renderer, then lift the ban
- The everyday e2e run moves to hardware WebGL on dragon (`E2E_WORKERS=2`). A Canvas smoke run (`@canvas`) stays, because AUTO still falls back to Canvas.
- **Order (G25).** A3 merges only after:
  - the fps specs are rewritten as **regression guards**: p50 frame work no worse than 1.3x the last quiet-bench value for the scenario (busy dragon);
  - a full WebGL suite passes twice in a row.

  Absolute targets live only on the quiet bench.
- `art.test` changes from "never" to "only through `src/core/gfx.ts`". Every gfx effect has a Canvas/lite branch and a unit test. Direct calls elsewhere stay banned.

### A4. The live area around the guide (D5)
`src/core/lantern/worldStream.ts` is pure, with a thin scene adapter.
- **Cells:** one per tile. Every map thing registers art keys plus build, destroy and tick functions. That covers tiles, 2x tiles, props, signs, games, critters, friends, trees, treasures, toys, secrets, ambient sounds and light pools.
- **Rings:**
  - **live** = the 3x3 around the guide;
  - **warm** = ring 2 on the side the guide is heading (walk direction plus next path nodes): read and decoded, not uploaded;
  - **cold** = the rest: freed, no ticks, no tweens.
- **Uploads** go through a distance-ordered queue, at most one large upload per frame. The prefetch distance is derived from the top walk and sled speeds, and a test proves things are built before they enter the view.
- **Decode (G9).**
  - The loader keeps `<img>`; `img.decode()` runs before a texture is first drawn.
  - The upload stays on the main thread (WebGL needs it there), which is why the one-per-frame queue matters.
  - The probe's upload timing decides whether 2x tiles must also be split into halves. We measure before cutting them.
- **Shared things** are reference-counted: the hero, followers, the HUD, art used by several cells.
- **A missing pack asset (G27).** If a cell's art is not installed yet, the cell builds with the core version (1x tile, lite plush). When the pack lands, it is swapped in the next time the cell turns live. A child never waits.
- **Dev Mode:** edits apply when a cell turns live. The zoom-out view turns more rings live within the texture budget.
- **Merge steps (G17):**
  1. tiles and 2x tiles move onto the streamer (no behaviour change);
  2. plush and characters;
  3. props, signs and games;
  4. the rest.
- Budgets by tier:

  | | Rich | Lite |
  | --- | --- | --- |
  | Live radius | 1 | 1 |
  | Warm ring | 2 | none |
  | Texture budget | 140 MiB | 80 MiB |
  | Uploads per frame | 1 | 1 |

### A5. Packs (D3)
- **Core pack** (the install, in the precache):
  - the code;
  - lite art: 1x tiles of the launch block, plush at 1x, signs, HUD;
  - the default voice pack;
  - the learning games.

  `scripts/budget.mjs` keeps its 55 MiB cap for the core and reports in **MiB only** (G1). The goal is to shrink the core over time.
- **Layered packs**, each with its own manifest, size and version:
  - `hd` (2x tiles and 2x atlases);
  - `world-ring-N` (outer tiles);
  - `arrival3d` (the new clip and lite layers);
  - `flythrough` (later);
  - `voices`;
  - later `village3d` (steps 2–3).

  The service worker downloads them in the background, from our own origin only, after the first launch. Order: hd and arrival3d on rich; world rings as the guide nears them.
- **Rebuild.** When a pack lands, the app picks it up at the next safe moment: the next scene change, or the next time a cell turns live (A4). The child is never interrupted. The grown-ups' area shows the installed packs and a "keep the download small" switch.
- **Tools.** `tools/packs/` builds the packs and their manifests and is documented. Every PR keeps a **byte ledger** in MiB: core before and after, and each pack before and after (G22).
- **Rule check.** No identifiers in pack requests; same origin; no third party. Play never blocks on a pack.

### A6. Sharp and fewer draws
- **SVG raster at DPR (G21)** happens lazily, per cell, through the streamer: only the art a live cell shows, never all 316 at boot. Bytes do not change.
- **Atlases (G13).** The atlas tool (`tools/atlas/pack.mjs`) packs by **what is drawn together**: per-cell sets (signs, critters, treasures, props of a cell) and a character set (plush cells) where draw order interleaves them.
  - Power-of-two pages with 4 px extrude padding, CLAMP wrap set per atlas (overriding Phaser's REPEAT for POT), and mipmaps (`LINEAR_MIPMAP_LINEAR`).
  - 2x versions go in the `hd` pack, made from the SVG sources or the original paintings where those exist. Where no 2x source exists the atlas stays 1x (the tool reports which).
- **"Antialias" (G2).** Phaser `antialias` (texture filtering) stays **on**. `antialiasGL` (MSAA) becomes a tier setting: on for rich at DPR < 2, off at DPR 2 and on lite. It takes effect at the next launch, since the context is made once (G12).
- **`powerPreference: 'high-performance'`** on rich (G32).
- The draw-call target comes from the A1 baseline, not a guessed 40%.

### A7. Tiers set from the device (D2.3)
- **First launch:** the tier comes from static facts: `MAX_TEXTURE_SIZE`, the renderer string where the browser allows it, and DPR (not `deviceMemory`, which iOS hides).
- **After the fly-in hand-off**, the probe's frame work is watched for 10 s of normal play.
  - If p95 is over the budget for the display rate, the tier steps down **for the next launch** (DPR and MSAA cannot change mid-run).
  - Content knobs (trees, glows, snow) change at the next scene change, never in view.
- **Not stuck forever (G12).** A step-down is re-tested after 5 sessions. A grown-up can set Rich, Lite or Auto as today.
- **Reduced motion and Calm (G3, G26)** no longer force lite. They keep the visual tier and remove motion. A3 delivers the full list of rich-only motion with a still path for each item: window flicker, fireflies, stars, tree fades, snow, the arrival clip, light flicker, camera swoops and so on.

### A8. A cleaner look (rich; lite keeps today's look)
Each change is shown as a before/after pair on the review page:
- dusk through a camera colour grade plus ADD warm window and lantern pools, replacing the two flat veils;
- soft ADD glow on lanterns, the kettle and lit windows;
- one particle layer for fireflies and stars;
- one shared soft contact-shadow picture under characters and props.

### A9. Still off after this epic (told to him; G32)
- Compressed GPU textures (KTX1 ASTC/ETC2) come with the `hd` and `village3d` packs in step 3.
- Phaser 4 and WebGL2.
- 2x art for places, which need 2x paintings.
- Lighting on the lite tier.

## 4. Part B: the 3D fly-in (roadmap step 1)

### B1. Tools on dragon
- Blender is installed from the official Linux tarball into `/pantheon/tools/blender/<version>`.
- Every cache is pinned under `/pantheon` (G30): `BLENDER_USER_CONFIG`, `BLENDER_USER_SCRIPTS`, `BLENDER_USER_DATAFILES`, `HF_HOME`, `TORCH_HOME`, `XDG_CACHE_HOME`, all set in a wrapper `tools/village3d/env.sh`.
- HIP on the RX 7900 if it works; CPU Cycles otherwise.
- Depth Anything V2 small runs on CPU.
- Gemini (`with-keys gemini`) paints hidden faces.

### B2. The test render (his gate; D2.1, G31, G14)
Smallest useful proof, in 1–2 days:
- The camera is solved from the painting: cabin corners and the clearing ellipse, with the projection error reported.
- The terrain comes from depth, with the cabins and pines masked out and filled in.
- The **three core cabins** are real low-poly models fitted to their painted silhouettes. Fronts are projected from the painting; sides and backs are Gemini paintings made from crops of the same picture.
- Pines are real tiered cones: every pine in the painting gets its own instance sized to its painted silhouette, and the dense fir forest is a modelled stand (G14).
- Ground hidden behind cabins and pines is painted.
- One 3 s camera move, shown beside today's clip on a review page, with a frame contact sheet and close-ups.
- **He judges it.** Nothing else in part B is built until he says go (D2.1).
- **Stop rule (G31):** if his answer is "not right" twice, we stop and plan with him. No silent third try.

### B3. The arrival flight (after his go; G15, G19, G20)
- **The path sees what was painted.** It starts high and **in front** of the village, from the painting's camera side (south-west), so the opening shows painted fronts and modelled pines. It then:
  1. glides forward over the pine stand;
  2. passes **between** the cabins at roof height (the fly-through);
  3. rises and settles on the landing camera.

  The far edge (desert, arch) stays in the distance at a steep enough angle that the outer tiles never show the low-angle stretch.
  A frame-by-frame review checks that every frame shows only modelled or front-projected surfaces at full sharpness.
- **Landing with no pop (G19, G6).**
  - The clip is rendered in two passes: lit and baked, and unlit camera-projected.
  - Over the last 0.5 s it blends to the unlit projected pass, whose last frame **is** the painting by construction.
  - Pines in view at the end carry the painting by projection too.
  - `arrival-check` is extended to compare **the hold frames** (not one frame) with the landing image. It also compares a DPR 2 live-map screenshot taken at the moment of the cut, with the A8 dusk and shadows off at arrival time, and the 150 ms fade covers what remains.
- **Length and bytes (G20, G1).**
  - Clip 2.6 s (the gentle pace is kept for small children: no more than three camera moves, all easing).
  - `arrival-check` limits change in the same PR to 2.2–2.8 s and ≤ 1.5 MiB, and the H.264 bitrate is chosen to fit.
  - It ships in the `arrival3d` pack. The core keeps the current lite layers until that pack lands, so the core size does not change.
- **Lite and Calm.**
  - Lite layers are re-rendered from the kit with true depth separation (5 layers, ≤ 0.3 MiB total) and live in the `arrival3d` pack.
  - Reduced motion and Calm keep the fade.

### B4. Kit in git (G30)
- `art/3d/village/` holds the `.glb` files (textures as WebP inside, meshopt), the scripts and a README, with a cap of 25 MiB checked by a test. A `.gitattributes` marks binaries.
- `.blend` work files and full-resolution bakes stay in `/pantheon/scratch/kids-learning-app/village3d/`.
- The kit is the start of step 3's models.

## 5. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Pausing dragon leaves something frozen | Detached watchdog at 14 min, resume on any exit, a post-check for stopped processes, the list saved |
| His GPU acting up with no frame cap | Never run uncapped (vsync on, at most 144); headroom from frame work time |
| WebGL everyday run slower or flakier | Merge order (A3); fps as relative guards; Canvas smoke run stays |
| Packs grow complexity (service worker states, partial installs) | Per-pack versioned manifests; core is always playable; e2e for "no pack", "pack landed mid-play" and "pack update" |
| Streaming pop-in | Prefetch from top speed; e2e check that things are built before they come into view |
| Atlas bleed with POT and mipmaps | Extrude padding plus CLAMP set per texture; a visual test on shrunk plush |
| 3D test render doesn't read as his village | His gate; two tries, then plan with him |
| Gemini side textures drift in style | Made from crops of his painting; colour-matched; close-ups on the review page |
| The kid rule on downloads | Own origin only, no identifiers, play never waits; written into CONTRIBUTING.md |

## 6. Dependencies and order (G17)

- A1 → everything.
- A2 lands in this order: frame pacing, markState, precache, context loss, snow, covers; then place release after A4 step 1.
- A4 steps 1→4.
- A5 packs need A4 (missing-asset fallback).
- A3 needs A1, plus a WebGL suite passing twice.
- A6 needs A4 and A5.
- A7 needs A1.
- A8 needs A3.
- B1 → B2 → his go → B3. B3 needs A5 (`arrival3d` pack).
- After every merge the targeted specs plus the vitest suite run; after every slice, both full suites.

## 7. Proposals (recorded)

- **P1.** Everyday tests on hardware WebGL; a Canvas smoke run stays.
- **P2.** Reduced motion and Calm keep the visual tier and drop motion.
- **P3.** Tier from device facts, confirmed by measured frame work, changed only between launches, re-tested after 5 sessions.
- **P4.** The village kit is modelled from his paintings, and the arrival is a pre-rendered clip from it (live 3D comes in step 3).
- **P5.** Packs: own origin, background, never blocking play.
- **P6.** Compressed textures with step 3; Phaser 4 is a later epic.
- **P7.** No Phaser `fps.limit`; display rate on rich; our own even pacer on lite at 120 Hz.
- **P8.** The quiet bench rule (D4).
- **P9.** One world streamer for everything on the map (D5).

## 8. Open questions (no blockers)

1. Which real tablets does he have for the release check (time-to-play and smoothness)? Default: his device at the v2 verify pass.
2. Should packs download on mobile data, or only on Wi-Fi? Default: Wi-Fi only, with a grown-up switch.

## 9. How we know it worked (quiet bench: vsync on, never uncapped)

| Measure | Now | Target |
| --- | --- | --- |
| Home walk on rich, DPR 2, Multi: frame work p50 / p99 | re-take at A1 | ≤ 8.3 ms / ≤ 12 ms (over 120 fps of headroom) |
| The same on MobilePipeline | re-take | ≤ 8.3 ms / ≤ 12 ms |
| Sled, dusk, place, fly-in hand-off | re-take | the same |
| Draw calls at home on MobilePipeline | re-take | set from the baseline after A6 |
| Resident texture MiB at home, rich / lite | re-take (estimated ~220) | ≤ 140 / ≤ 80 |
| Long walk across the map; 10 places | grows (estimate) | flat within 10% |
| Pop-ins during the long walk | — | 0 |
| Time to first play on a fresh install (core only, throttled to slow 4G) | re-take | to be set from the baseline; the core must never wait for a pack |
| Core install | 54.19 "MB" (51.68 MiB) | ≤ 55 MiB and shrinking |
| Arrival | — | his yes on the test render; the hold and the live-map cut pass `arrival-check` |

## 10. Roadmap after this epic (own epics, planned when we get there)

- **E-depth** (step 2): a terrain heightfield for the live map. The guide walks up and down slopes: height offset, scale and foot contact. Slope-aware paths, and depth parallax for small camera eases. Uses the B2 terrain.
- **E-live3d** (step 3): real 3D cabins, props and trees on the live map for capable tiers.
  - A three.js or Phaser 4 render layer, decided by a spike, with the depth integration problem from PANT-1808 solved first.
  - Collision and occlusion from the 3D footprints ("walking on the walls").
  - Lite keeps the painted 2.5D look with the same interactions.
  - Ships in the `village3d` pack, with compressed textures.
- **E-moves** (step 4): unique cabin entrances and exits, and map spots to ice skate, jump and somersault.
- **Friendly play** (t-042 sled turn-taking, t-043 the deep dive across the game): its own v2 epic, with research under way.

## 11. Slices

| Slice | Stories | Leaves the game |
| --- | --- | --- |
| S1 | A1 probe, bench tool, first quiet bench | unchanged |
| S2 | A2 waste fixes (in order); A4 steps 1–2 | lighter, same look |
| S3 | A4 steps 3–4; A5 packs | streamed and packed |
| S4 | A3 tests on WebGL and gfx.ts; A7 tiers | the same, tested on the real renderer |
| S5 | A6 sharp and atlases; A8 the cleaner look | sharper and cleaner on rich |
| S6 | B1 tools, B2 test render | unchanged (art and tools only); **his gate** |
| S7 | B3 arrival, after his go | new arrival in the `arrival3d` pack |
| V | v2 verify pass on the deployed git-dev URL, his tablet check, then the v2 release | |

S6 may run alongside S2–S5 (tools and art only).

## 12. Answers to grill round 1

| Finding | Answer |
| --- | --- |
| G1 | MiB everywhere (§A5, §9) |
| G2 | §A6: `antialias` stays on; only `antialiasGL` is tiered |
| G3 | §A2 snow and §A7: Calm counts as reduced motion; Calm means no flakes |
| G4 | §A1: gl draw calls counted directly |
| G5 | §A2: snapshot under the dim, then sleep |
| G6, G19 | §B3: two-pass blend, hold frames and a live-map screenshot in the check |
| G7 | §A2, P7: no `fps.limit` |
| G8 | §A1: per-frame work times |
| G9 | §A4: `img.decode()` plus the upload queue; measure before splitting tiles |
| G10 | §A2: built-in restore, redraw registry, sessionStorage, one reload |
| G11 | §A2: only the DOM write is gated |
| G12 | §A7: first-launch facts, changed between launches, re-test |
| G13 | §A6: atlases by draw grouping, CLAMP and extrude, 2x only where a source exists, target from the baseline |
| G14, G31 | §B2: test render; pines per painted silhouette; painted ground behind; his gate; stop rule |
| G15 | §B3: path from the camera side |
| G16 | §A2: visible changes listed per item |
| G17 | §6 order |
| G18 | D2: he answered. The live map's 3D is roadmap steps 2–3, after the fly-in |
| G20 | §B3: 2.6 s, check limits changed in the same PR, in the `arrival3d` pack |
| G21 | §A6: lazy per-cell raster |
| G22 | §A5: byte ledger, core vs packs; no "places re-encode" assumed |
| G23 | §A1: baselines re-taken with the probe |
| G24 | §A1 `?dpr=2`; §8 his tablet; §9 time to first play |
| G25 | §A3 merge order; allow-list in the context test only |
| G26 | §A7: full list with still paths, delivered in A3 |
| G27 | D3 and §A4 missing-asset fallback; §A5 core cap |
| G28 | `epic.yaml` written with this revision |
| G29 | §2 render manifest; `render.py` becomes the base of village3d |
| G30 | §B1 env pins; §B4 kit size cap and `.gitattributes` |
| G32 | §A6 `powerPreference`; §A9 the still-off list |
| G33 | D1: v2 after New Year; the Christmas release is separate |
