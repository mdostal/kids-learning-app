# Grounded walk, footprints, canopy occlusion and sled seat (plan)

Ticket: PANT-2631 (Hive Plan), epic PANT-2630, GitHub #182 / #183. Feeds PANT-2632 (Execute) and PANT-2633 (Verify).

This locks four specs on top of what PR #180 already landed on `dev`: footstep cadence, the footprint pool, tree canopy translucency zones and seated sled anchors for every plushie atlas. Every "current" claim below was read from `dev` at `9bf9546`.

## 1. What is on dev today

| Area | Where | What it does | Problem |
| --- | --- | --- | --- |
| Walk pose | `src/core/lantern/plushSprites.ts` `selectPlushPose` step 7 | Stride phase = `time * walkRate * 2π`; `lift = |sin|^1.65`; plant squash; 1.35° forward lean. Seesaw rock is gone. | The phase runs on the clock, not on distance walked, so the feet slide whenever speed or rate differ. |
| Step events | `src/puppet/phaser/PuppetView.ts:449` | `onStep` fires every 46 px walked (`WALK_SPEED = 245` gives 5.33 steps/s). | The pose plants `2 × walkRate` = 5.6 to 6.3 times a second, so prints and visible foot contacts drift apart. |
| Footprints | `HomeScene.stampFootprint` (`HomeScene.ts:1097`) | A ring pool of `Ellipse` shapes (Rich 32, Lite 16), ±9 px lateral offset, 5.2 s snow / 3.8 s sand fade, triangle "crunch" foley. | Anything that is not snow prints as sand (meadow, cobbles, the ice pond, decks). Shapes are not batched like images. Prints are not rotated to the walking direction or scaled with perspective. The pool is too small for the fade time (hero + buddy put down about 10.7 prints/s, so 32 slots last 3 s, and prints get recycled while still visible). |
| Canopy fade | `HomeScene.tickTreeOcclusion` (`HomeScene.ts:1134`) | Fades to 0.42 when an actor's feet are behind a pine and inside `halfW = 0.44 × width`, with a −2.2° rustle on entry. | The epic asks for about 35%. There is no hysteresis, so the fade flickers at the edge, and no rustle cooldown. Only the 8 home-tile pines (`DEFAULT_VILLAGE_TREES`) take part. |
| Sled | `HomeScene.ride` (`HomeScene.ts:2471`) | Hero, buddy and sled run three separate tween chains. Riders draw at `RIDE_DEPTH` (above every world object). | `seat` uses the **talk** frame (a standing wave; see `plush/nubbin.webp` cell 6) pushed down 10 px, so the plushie reads as standing on the sled. The hero tilts `0.55 × tilt` while the sled tilts the full amount, so they come apart. `RIDE_DEPTH` draws riders in front of `tree-sled-fir` (painting 218,545), even though the ride line passes behind it at about y 530. The ride back is a tween slide, not a walk. |

## 2. Footstep cadence (locked)

**Distance drives one stride phase.** The clock no longer drives walking.

- `PuppetView` keeps `strideDist` (px walked since the walk began), and the step distance comes from each skin's spec:
  `stepPx = WALK_SPEED / (2 × walkRate)`. This keeps today's feel for each skin: Lantern 43.8 px, Pip 38.9 px, everyone else between those two.
- The pose gets `stridePhase = π × strideDist / stepPx` through a new `PlushPoseInput.stridePhase`, and `time` is no longer used for walking. `lift = |sin(stridePhase)|^1.65`, the same curve as today.
- `onStep` fires when `floor(strideDist / stepPx)` goes up, which is exactly where `lift = 0`. The foot is `sign(sin)` just before the crossing. The `walkA` / `walkB` frames swap at that same point, so **the frame swap, the plant squash, the print and the foley all happen on the same frame**.
- Start and stop: the lean ramps 0 → 1.35° over 120 ms when a walk starts, and back to 0 over 160 ms when it ends. On arrival, if the last plant was more than `0.4 × stepPx` ago, stamp one closing print for the trailing foot.
- North walk (`walkBack`): the same phase, prints and foley, no lean.
- Squash amplitudes stay as on dev (plant `+0.042 / −0.036`, lift `−0.018 / +0.022`). Bounce stays at `walkBouncePx`.
- Riding, held, flying and falling reset `strideDist` and never emit steps.

Tests (Vitest, pure, in `plushSprites.test.ts` plus a small `stride.ts` helper): over `N` px, `onStep` fires exactly `floor(N / stepPx)` times; at every step `lift < 0.02`; the frame at `phase = kπ ± ε` swaps between walkA and walkB; feet alternate.

## 3. Footprint pool (locked)

- **Object type.** Pooled `Phaser.GameObjects.Image`, not `Ellipse`. The textures are baked once in `create()` with `Graphics.generateTexture`: `fx.print.<surface>.<shape>`, 24×14 px, a soft radial dimple with a lighter rim.
- **Pool size equals the fade time.** `lifetime = poolSize / 10.7 prints/s`, so the oldest slot has finished fading before it is reused.

  | Tier | Pool | Snow fade | Sand fade |
  | --- | --- | --- | --- |
  | Rich | 48 | 4.4 s | 3.4 s |
  | Lite | 20 | 1.8 s | 1.4 s |

  Allocation happens only on first use of each slot, and `scene.shutdown` resets the pool (as today). Nothing is allocated per frame.
- **Placement.** Lateral offset `foot × 7 × actor.scaleY` px. Rotation `atan2(vy, vx)`. `scaleY 0.55` for the 2.5D ground plane, times the actor's perspective scale. Depth stays `TILE_DEPTH + 1`, under every actor and prop.
- **Surface model.** A new `surfaceAt(p): 'snow' | 'sand' | 'none'`:
  - `snow`: `snowfallAt(p) ≥ 0.25` (as today).
  - `sand`: from a sand grid. `tools/lantern/world/snow.py` gets a `--surface` pass that writes `worldSurface.json` (one digit per cell: 0 none, 1 sand, 2 ice, 3 stone/wood). Until that grid lands, sand is only the Shell Shore place rect.
  - `none` covers ice, stone, wood, meadow and water: no print, no crunch. Ice gets a separate soft "tick" sound (Rich only).
- **Colour.** Snow `0x6f8db8` at α 0.34, sand `0x8b6e4e` at α 0.30, both fading to 0 with `Sine.easeIn` and a 0.85 shrink.
- **Shape families** (the epic's open founder question 1, so ship the default and make swapping one line):
  `PlushSkinSpec.print: 'dimple' | 'paw' | 'boot'`, default `'dimple'` for everyone. The proposed mapping if the founder says yes: paw for Nubbin, Bramble, Panda, Puff and Pip; boot for the Lantern Kin (lantern, wick, glim, pipkin, ember) and every `boots` / `winter` gear variant; dimple for Sprout and Plum.
- **Foley.** Hero only, at most one sound every 150 ms, never in calm mode or before audio unlock (all three as today). Snow keeps today's triangle at 185 Hz ± foot. Sand drops to 145 Hz at vol 0.10.
- **Sled runner tracks** (Rich only): on the ride, stamp twin runner prints from the same pool every 30 px.

## 4. Canopy translucency zones (locked)

**One depth rule.** Every sortable world object sets `depth = groundContactY`, the screen y where it touches the ground. Actors use `y` (as today), trees their foot, and signs and medallions their foot (as today). The **sled and its riders join the same rule** (see §5), and `RIDE_DEPTH` is removed. Labels stay at `SKILL_LABEL_DEPTH`, so a rider can never cover a label, and a sign is only drawn over a rider when the rider really is behind it.

**Zones per tree kind**, in the tree's display box (origin at the foot, `w` = display width, `h` = display height):

| Zone | Spruce | Fir | Effect |
| --- | --- | --- | --- |
| Trunk | `|dx| ≤ 0.10w`, `0 ≤ up ≤ 0.18h` | `|dx| ≤ 0.10w`, `0 ≤ up ≤ 0.20h` | No fade. Depth alone decides in front of or behind. |
| Canopy | `|dx| ≤ 0.42w`, `0.12h ≤ up ≤ 0.95h` | `|dx| ≤ 0.40w`, `0.14h ≤ up ≤ 0.94h` | Fade when an actor's body box overlaps it **and** the actor is behind the tree (`actor.y < footY − 4`). |

The actor's body box is `[x ± 0.3 × bodyW, y − bodyH … y]`, from `PLUSH_CELL` × `artScale` × the actor's scale. Today's check uses the feet only, so a plushie just above a short fir loses its head behind the boughs without any fade.

- **Alpha:** 0.35 on both tiers (dev has 0.42). Fade in with τ 90 ms, fade out with τ 160 ms.
- **Hysteresis:** the fade starts at the zone edge and only clears once the body box is 12 px outside it, which stops edge flicker.
- **Rustle:** once on each entry, −2.2° → 0 over 320 ms around the foot origin, with a 1.2 s cooldown per tree. Rich adds one small snow puff from the top third of the tree. A soft rustle plays for the hero only, never in calm mode. Calm mode keeps the fade and drops the rustle (as today).
- **Data:** zones live in `devMapEditor.ts` next to `DEFAULT_VILLAGE_TREES` as `TREE_ZONES[kind]`, so the Dev Map Editor can draw them as an overlay for review.
- **Launch tiles:** only the home tile (0,0) has sprite pines today. The other 8 `LAUNCH_BLOCK` tiles (cols −1…1, rows −1…1) have trees painted into the tile art, which cannot hide anyone. Execute adds `TILE_TREES: Record<tileId, VillageTreeDef[]>`, cut-out pines placed **only where a walkable path runs behind a painted tree**. Execute must first list those spots for each tile. Not verified yet: whether walking currently reaches the 8 non-home tiles at all.

## 5. Seated sled anchors (locked)

**Seat art.** The 4×2 atlases are full, and the `talk` frame cannot read as sitting. Add **one seat cell per sheet** as a separate atlas, `plush/seat-atlas.webp`: 4×4 cells of 256×320 (1024×1280), 15 cells used, one per sheet (12 skins plus `nubbin-mittens`, `nubbin-winter` and `bramble-boots`). The pose is 3/4 right-facing, sitting with legs forward, paws on the rope, and the bottom of the seat on the same `footY = 308` baseline, so the anchor maths stays `originY = 308/320`.
- Memory: about 5.2 MB of GPU memory more. Making every atlas 4×3 instead would add about 19.7 MB.
- Builder: `tools/lantern/plush/build_plush_atlases.py` gets `--seat` with `SEAT_ORDER` = `PLUSH_SKINS` order, then variants.
- `PlushSkinSpec.seatCell: number` indexes into the seat atlas. `selectPlushPose` returns `{ texture: 'seat', frame: seatCell }`, and `PlushPoseResult` gets an optional `texture` field.
- Until the art lands, the fallback is: idle frame, `offsetY +18`, crop the bottom 22% of the cell (`setCrop`), and draw the sled's front lip over the rider. That reads as "tucked in", not standing.
- **Landed 12-20 (Nubbin first, founder: "not with legs cut off"):** one seat atlas per skin instead of one shared sheet, `plush/nubbin-seat.webp` (cells: base, mittens, winter), built by `build_plush_atlases.py --seat` from `art/characters/nubbin/seat/`. `PlushSkinSpec.seat`, `PlushPoseResult.texture: 'seat'`. The other skins keep the fallback until their seat art is painted.
- **Landed 12-20, round 2 (founder review: riders floated over the sled, and every other rider still had the hip cut):** seat art for all 12 skins (`plush/<id>-seat.webp`, 23 cells: every look a skin can ride in). The deck anchors are now worked out from the sled art (`SLED_DECK` in `src/core/lantern/sledRig.ts`): a seat sits on the line of the deck's near edge, 3 art px inside it, at `SLED_SEAT_T` along the deck (back 0.2, front 0.78, alone 0.55). The sled's near rail (the art below `railTopY`) is a picture of its own drawn over the riders, so it covers their lower edge. The painted sled is smaller than a seated rider, so for the ride it grows to `SLED_RIDE_SCALE` (2.3) while the riders hop on, and the cocoa tow sled is drawn at 1.6 with its rider on the same deck seat. Riding, a plush drops its own cast shadow and lantern pool and keeps a small contact shadow on the deck.
- **Landed 12-21 (founder: the sled "is a placeholder atm that overlays and looks like trash over the others... also bumps up in size a bit too much", and nobody should walk it back up the hill):** the sled is now one painted prop, `props/sled.webp`, made by `tools/lantern/sled/build.py` (see its README), which also measures the deck, the rail and the runners' ground line into `src/core/lantern/sledArt.json`. `SLED_DECK`, the seats, `SLED_CONTACT_Y` and the footprint in `sledRig.ts` are read from that file, so they move with the art. The prop rests at the crest all the time at 176 painting px wide (`SLED_REST_WIDTH`) and grows 1.1x (`SLED_RIDE_GROW`) while the riders hop on, so the ride sled is 194 px wide, smaller than the old 216. The small sled painted on the map is painted out by `props/sled-hill-snow.webp`, a patch of the map's own snow. Seats are at `SLED_SEAT_T` back 0.3, front 0.93, alone 0.62, a little under the deck's near edge. Draw order: the sled's soft shadow, the sled, the riders, then only the pixels of the picture below the rail line. The cocoa tow sled is the same picture at 150 px wide (the size it had), with its rider on the middle seat. This replaces the cut from the map, the 2.3x jump and the snow block drawn over the painted sled.

**One rig.** The ride becomes a single `Container` with children `[buddy, hero, sledFrontLip]`, drawn on top of the sled base image, and the container moves along `SLED_RIDE`. Riders have rotation 0 inside the container, so all three always tilt together. The jolt stays in the pose (`±1.6` px).

**Deck anchors**, in sled-local art px (the sled image centre is 0,0) and scaled by `HOME_MAP.scale`. Both replace today's `seatDx / seatDy / riderDx / riderDy` constants:

| Seat | Anchor | Who |
| --- | --- | --- |
| Front | `(+10, −6)` | Hero (the walker) |
| Back | `(−22, −9)` | Buddy, or Nubbin in Story 1 beat 5 |

Each skin adds `seatNudge: {dx, dy}` (default 0,0) for round versus tall bodies. Execute fills these in from the seat art and checks them in the Playwright frames (§6), not by eye in code.

- **Slope tilt:** `tilt = clamp(0.5 × segmentAngle, 6°, 18°)` from the screen-space angle of each `SLED_RIDE` segment (crest → mid is about 33°, so about 16°). Calm mode halves it. The run-out eases to 0.
- **Depth:** `container.depth = sled.groundContactY`; buddy before hero before front lip inside the container.
- **Dismount:** on landing, play a `land` squash, then `stopRide()` puts each rider at its ground point and calls the normal `walkTo(start)`. They walk back with footprints instead of sliding.
- **Dismount, from 12-21:** the riders hop out past the sled's nose (`SLED_HOP_OFF`), the empty sled fades out in a puff of snow and pops back in at the crest with a small sparkle (a plain fade when motion is reduced), and only then is it free to tap again (`data-sled-ride` goes `mount`, `riding`, `dismount`, `back`). The guide walks from the bottom along the trails (`walkToSpot`) to where it stood when the sled was tapped. It never climbs the slope first. The buddy follows it again, and a story friend walks back to its own spot the same way.
- `walkToken++` and `stopWalk()` before mounting (as today). Facing is +1 (downhill) for the whole ride.

## 6. Acceptance for Execute (PANT-2632) and Verify (PANT-2633)

1. Cadence: the Vitest cases in §2 pass. Over a recorded 3 s walk, every footprint's timestamp is within one frame of a walkA↔walkB swap.
2. Pool: no `add.*` call inside `stampFootprint` after warm-up (spy test). On Lite, `poolSize / rate` is at least the fade time. Meadow, ice and cobble points produce no print (a unit test on `surfaceAt`).
3. Occlusion: Playwright webgl screenshots with the hero parked behind `tree-north-fir` and `tree-sw-spruce` show canopy alpha 0.35 ± 0.02 (read through `markState`) and the plushie visible through it. Standing in front does not fade. Walking along the edge does not flicker (alpha samples change monotonically).
4. Sled: Playwright frames at 0.3 / 0.9 / 1.5 s into the ride show the seat frame (or the fallback crop), riders inside the sled outline, rider tilt equal to sled tilt, and the riders hidden by `tree-sled-fir` while they pass behind it. Run this for all 12 skins as hero, plus Story 1 with Nubbin as buddy.
5. Performance: 60 fps on Rich and Lite on the gate machine (dragon). The `tickTreeOcclusion` loop is O(trees × 2 actors) with no allocations.
6. `npx tsc --noEmit`, `npm run lint`, `npx vitest run` and `npm run build` are green.

## 7. Execute order (small PRs, each resumable)

1. Stride phase in `PuppetView` and `plushSprites`, with tests (no art).
2. Footprint images, pool sizing, `surfaceAt` with the Shell Shore fallback, and shape families behind a default.
3. Canopy zones, hysteresis, cooldown and the 0.35 alpha. Remove `RIDE_DEPTH`.
4. Sled container rig, deck anchors, slope tilt and walk-back dismount, using the fallback seat.
5. The seat atlas art plus the builder `--seat` pass, then switch from the fallback.
6. `worldSurface.json` sand grid, and `TILE_TREES` for the 8 other launch tiles.

## 8. Questions for Grill or the founder

- Founder: one shared dimple, or footprint shapes per species (paw / boot / dimple)? The code ships `dimple` and the mapping is ready.
- Grill: dropping `RIDE_DEPTH` means a sign that is really in front of the sled path can now cover a rider for a moment. Is that acceptable for true 2.5D, or should the signs near Sled Hill move?
- Grill: do kids walk on the 8 non-home launch tiles yet? If not, step 6's `TILE_TREES` waits for that.
