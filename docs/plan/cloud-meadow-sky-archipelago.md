# Cloud Meadow sky archipelago: art direction, bounce physics, Lite fallback and the Tumbled Star (plan)

Ticket: PANT-2655 (Hive Plan), epic PANT-2654, GitHub #185. Feeds PANT-2656 (Execute) and PANT-2657 (Verify).

This replaces Cloud Meadow's first zone (`calm/main`, "Crayon Hill"), which today is a third cosy wooden room (`crayon-hill-art-room`), with an open sky of layered cumulus cloud decks the guide bounces across. Every "current" claim below was read from `dev` at `abb0e76`.

## 1. What is on dev today

| Area | Where | What it does | Problem for this epic |
| --- | --- | --- | --- |
| The zone | `src/core/lantern/places.ts`, entry `crayon-hill-art-room` (`worldId: 'calm'`, `zoneId: 'main'`) | One 2360x1640 JPG painting, a 70..1110 x 585..800 floor, 6 game hotspots (coloring, free-draw, mazes, dot-to-dot, memory, jigsaw), door left, archway right to Music Pond. | An indoor room like Doodle Path's cabin and the beach hut. The founder wants a distinct open sky biome. |
| Rendering | `src/scenes/lantern/WorldScene.ts` `drawBackground` | One `add.image` of the painting at depth −10. Games get a breathing halo; the guide is a `PuppetView`. | No layers, no parallax, no per-place effects. |
| Quality tiers | `src/core/lantern/quality.ts` | `lite` / `rich`, resolved from `?quality=`, `kla.quality.v1`, reduced motion, WebGL, memory, cores. | Only `HomeScene` reads it (`HomeScene.ts:302`). Painted places ignore it. |
| Calm | `WalkScene.calm` = `progress.child.calm` (grown-up setting) | Turns off breathing halos, the star pin hop and the critter peek. | Nothing bounces yet, so nothing to throttle. |
| Poses | `src/core/lantern/plushSprites.ts` `selectPlushPose` | `land` squash (0.36 s), `cheer` hop, `flying` / `falling` dangle. | No take-off crouch, no airborne stretch, no arc. `PuppetView.flyTo` is a glide, not a jump. |
| Footprints | `HomeScene.stampFootprint`; PANT-2631 plan §3 | Snow and sand prints on the home map only. | No cloud surface, and painted places have no prints at all. |
| Touch size | `MIN_TOUCH_TARGET = 64` (`src/core/layout.ts`), checked in `tests/unit/lantern-places.test.ts` | Every hotspot is at least 64 design px. | #185 asks for at least 112 px in this biome. |
| Stories | `src/core/lantern/stories.ts` | Stories are bound to a home-map `tile` and `TrailNode`s and `WORLD_THINGS`. | A story cannot be played inside a painted place yet. |

Not verified yet: what `GitHub #185`'s "112 px" is measured in. This plan reads it as **112 design px** (the 1180x820 stage, about 224 px on the Pixel Tablet), the stricter reading.

## 2. Art direction (locked)

### 2.1 The picture

An open sky at sunrise, seen straight on and slightly from above like the other places, with **no walls, no roof, no door frame**. Three cumulus decks step down into the distance:

| Layer | What it is | Depth | Rich | Lite |
| --- | --- | --- | --- | --- |
| L0 sky | Gradient sky, peach at the horizon to soft blue at the top, a low warm sun, two or three far wisps. | −40 | own image, still | baked into the single painting |
| L1 far deck | A low lavender cloud sea far below, the distant drifting islands. | −30 | own image, drifts 6 px/s left, wraps | baked |
| L2 mid deck | The middle islands that carry the landmarks (balloon basket, pinwheels, hammock, kite anchors). Casts a soft sky-blue shadow onto L1. | −20 | own image, still (hotspots sit on it) | baked |
| L3 walk deck | The big quilted-cotton cloud deck across the bottom third: the floor the guide walks and bounces on. Casts a sky-blue shadow onto L2's lower edge. | −10 | own image, still | baked |
| L4 front puffs | Two or three soft out-of-focus cloud puffs at the bottom corners, in front of the guide. | 900 (over actors) | own image, drifts ±8 px, alpha 0.85 | not drawn |

Only L1 and L4 move, so every hotspot sits on a still layer and its box never drifts. The shadow from a deck onto the one below is painted into the art (cool `#A9C9EE`, soft edge), not computed.

### 2.2 Cloud Meadow sub-palette

Extends the style bible's winter sub-palette; same warm upper-left key light and golden rim light.

| Use | Name | Hex |
| --- | --- | --- |
| Horizon and sunlit cloud tops | Sunrise peach | `#F9C9A8` |
| Cloud body | Spun-sugar cream | `#FFF4E2` |
| Far decks, distance | Lavender drift | `#C9B8E8` |
| Cloud shadows, bounce light | Sky-blue shadow | `#A9C9EE` |
| Upper sky | Soft sky (style bible) | `#9CC8EC` |
| Wicker, kite sticks | Warm timber | `#C98E57` |

Cloud Puff's fur is sky blue (`#89CFF0`, friend 1), close to the sky. Whenever Puff stands in this place it stands on the cream deck (L3), never against open sky, and keeps its golden rim light.

### 2.3 Materials

Quilted cotton: clouds are soft stuffed cushions with faint stitched seams and a little pucker at each seam, like a duvet. Wicker for the basket, felt for the kites and pinwheels, stitched satin ribbon for kite tails. Same plush-toy 3D look as every other place (style bible v2). No hard edges anywhere a child could tap.

### 2.4 Layout (3:2, left to right)

The way back is on the left and the way on is on the right, as in every place. The bottom third is the empty walk deck.

| # | Thing (painted landmark) | What it holds |
| --- | --- | --- |
| 1 | Far left: a wicker hot-air balloon basket moored to a cloud post | the way back (home) |
| 2 | A felt kite with a long ribbon tail dipping to the deck | medallion: `coloring` |
| 3 | A big pinwheel perch on a timber stem | medallion: `free-draw` |
| 4 | A floating star-lantern buoy bobbing at the deck's edge | medallion: `mazes` |
| 5 | A second kite, higher, its tail hanging down to mid height | medallion: `dot-to-dot` |
| 6 | A cloud hammock strung between two cloud posts | medallion: `memory`; Puff's seat in the story |
| 7 | A small pinwheel on a cloud tuft | medallion: `jigsaw` |
| 8 | Far right: a rainbow kite tether arching off to the right | the way on (Music Pond); the story's last beat |
| — | Three round trampoline tufts on the walk deck, left, middle and right | bounce pads (§3), not games |

### 2.5 Diegetic medallions (and the PANT-2044 rule)

The painted landmarks carry **no game identity**. Each game is a round felt medallion, a separate image hung on its landmark (on the kite's tail ribbon, the pinwheel stem, the buoy's rope, the hammock's edge), showing the game's own picture sign (`signLook` / `signTexture`, the same art as a flat screen's sign). This satisfies PANT-2044 ("a game's sign must show the task") without a plaque, and the painting never needs repainting when a game changes.

- Medallion art: 1 template, `places/sky-medallion.webp`, a cream felt disc with a stitched peach rim, 256x256, transparent. The sign is drawn on top at runtime.
- Display size: 120x120 design px. The hotspot box is the medallion plus its ribbon knot, at least **112x112**.
- Motion: Rich, not calm: bob `y ±8 px`, 2.4 s `Sine.easeInOut`, a different phase per medallion, kite tails also sway ±3°. Lite, not calm: bob `±5 px`, 3.2 s, no sway. Calm (either tier): still. **The tap box never moves** (it stays at the rest position), so a moving medallion is never missed.
- The star pin goes in the medallion's top right as today (`pinAt`); `plaque` is not used in this place.

## 3. Bounce physics (locked)

### 3.1 Model

Pure maths in a new `src/core/lantern/bounce.ts` (no Phaser), so Vitest can check it. A bounce is a ballistic arc with low, floaty gravity, defined by its apex height `h` and air time `T`:

- gravity `g = 8h / T²`, launch speed `v0 = 4h / T`;
- height at time `t`: `y(t) = v0·t − ½·g·t²` for `0 ≤ t ≤ T`;
- a hop from tuft A to tuft B moves x and the ground y linearly over `T` and adds `y(t)` on top.

| Profile | Apex `h` (design px) | Air time `T` | Bounces per tuft tap | Tuft squash | Guide stretch |
| --- | --- | --- | --- | --- | --- |
| Playful (default) | 1st 70, 2nd 110, 3rd 150 | 0.80 / 0.95 / 1.10 s | 3, rising | scaleY 0.70, scaleX 1.20 | up to scaleY 1.12 |
| Calm (`progress.child.calm`) | 45, one bounce | 1.20 s | 1 | scaleY 0.85, scaleX 1.08 | up to scaleY 1.05 |

Calm is slower and lower, never faster, so the gentle bounce reads as floating, not as a smaller jump. The apex is capped so the guide's head stays under the top bar (`HUD`) from any tuft: `tuftY − guideHeight − h ≥ HUD.bottom + 16`. `bounce.test.ts` checks the cap for all three tufts at the guide's largest `guideScale`.

### 3.2 Squash and stretch, per bounce

1. **Crouch** (anticipation, 90 ms): tuft and guide squash together, guide `offsetY +4`, `scaleY 0.92`.
2. **Launch**: the tuft springs back with `Back.easeOut` (overshoot to scaleY 1.06, 280 ms). The guide stretches with its upward speed: `scaleY = 1 + k·(v/v0)`, `scaleX = 1 − 0.6·k·(v/v0)`, with `k` from the table.
3. **Apex**: back to scale 1, a tiny hang (the curve already slows), the guide's arms up (`cheer` frame) on the last, highest bounce only.
4. **Fall and land**: stretch again on the way down, then the existing `land` squash (`selectPlushPose` step 5) and the tuft squashes.

New pose input: `PlushPoseInput.mode` gets `'bouncing'` and the input gets `bounceV: number` (−1..1, upward positive). `selectPlushPose` maps it to the stretch above. This is the only change to the pose code.

### 3.3 Shadow under the guide

A soft ellipse on the deck under the guide, `#A9C9EE` at α 0.30, shrinks to scale 0.55 and α 0.12 at the apex (`1 − 0.45·y/h`). It stays at the ground point, so the arc reads as height, not as moving up the screen.

### 3.4 Cotton-puff footprints

Extends PANT-2631's surface model with a fourth surface, `'cloud'`: in this place the whole walk deck is cloud.

- A print is a small cream puff (`fx.print.cloud`, 28x16, baked with `Graphics.generateTexture`) that **swells to 1.3x and fades** instead of sinking: `Sine.easeOut`, Rich 1.6 s, Lite 0.9 s.
- Pool (same rule as PANT-2631, `pool ≥ fade × prints/s`): Rich 20, Lite 10. One print per step while walking, and one bigger landing puff (1.8x) per touchdown.
- Foley: none on walking; a soft low "fwump" (sine 160 → 120 Hz, 120 ms, vol 0.10) on each landing, hero only, never in calm mode, never before audio unlock.
- Painted places have no footprint code today. Execute adds a small `PlaceFx` helper owned by `LanternWorldScene` and used only by places that opt in (`fx: { prints: 'cloud' }` on the place).

### 3.5 How a child bounces

- Tapping a tuft: the guide walks to it, then bounces (3 rising in playful, 1 in calm). Tapping during a bounce sequence is ignored until the guide lands.
- Tapping a medallion or a way out while bouncing: the guide finishes the current arc, then walks. The guide never walks in mid-air.
- Tapping another tuft while standing on a tuft: one hop across (§3.1), apex 90 px (calm 40), `T` 1.0 s (calm 1.3 s). Only between neighbouring tufts.
- Stories may also start a bounce (§5).

## 4. Lite fallback (locked)

Lite (and Canvas-only) keeps the whole biome playable with less work per frame.

| Thing | Rich | Lite |
| --- | --- | --- |
| Background | 4 layers (L0..L3) + front puffs (L4) | one flattened 2360x1640 JPG (`places/cloud-meadow-sky.jpg`), no L4 |
| Drift | L1 6 px/s, L4 ±8 px | none |
| Bounce | per-frame arc from `bounce.ts` with stretch | one tween per bounce (`y` up with `Sine.easeOut` for T/2, down with `Sine.easeIn`), same `h` and `T`; guide squash only on landing (existing `land`) |
| Tuft squash | crouch, spring with overshoot | one 160 ms yoyo `scaleY 0.85` |
| Shadow | shrinks with height | shrinks with height (cheap, kept) |
| Prints | 20, 1.6 s | 10, 0.9 s |
| Medallions | bob + sway | bob only |
| Texture memory | about 4 layer images, see §6 | one JPG, the same as today's places |

The painted place reads the tier the same way `HomeScene` does: `resolveQualityTier(readQualityPreference(location.search), detectDeviceFacts())`. Execute moves that call into one shared helper so both scenes agree, and calls `markState('quality', tier)` in the place too, for the Verify screenshots.

Reduced motion already resolves to Lite. It also forces the **calm bounce profile** whatever the child's calm setting is.

## 5. Story: The Tumbled Star's Cloud Trampoline

Follows every rule in `docs/lantern/stories.md`. 5 beats, about 2 minutes, no fail state, no timer, guide lines of 8 words or fewer, one learning moment.

**Where:** the sky archipelago (`calm/main`). **Who:** Cloud Puff and the guide. **Prop:** a little glowing star, faceless (a prop, not a new character). **Learning moment:** counting to three ("One, two, three bounces!"). **Keepsake sticker:** a little star riding a rainbow kite.

| Beat | What the child sees | What the child does | What happens | Guide line |
|---|---|---|---|---|
| 1. A tumbled star | Puff in the cloud hammock, a picture bubble with a star. A small star is half sunk in the right-hand tuft, dimly twinkling. | Taps Puff. | The guide walks over. Puff points at the tuft with a little wiggle. | "Oh! A little star fell down." |
| 2. Bounce it loose | The right-hand tuft gets the breathing ring after 8 s. | Taps the tuft (one bounce per tap, 3 taps; calm: 3 single gentle bounces). | Each landing lifts the star a little. On the third it pops out in a puff and lands on the deck. | "Bounce, bounce! Up it pops!" |
| 3. Pick it up | The star lies on the deck, twinkling brightly. | Taps the star. | The guide carries it (`hold`). Puff's bubble bounces. | "Let's take it up home!" |
| 4. The rainbow kite | The rainbow kite tether at the right gets the ring after 8 s. | Taps the rainbow kite. | The guide ties the star to the kite's tail; the kite climbs and the star slides up the rainbow into the sky. | "Up you go, little star!" |
| 5. Twinkle thank-you | A twinkle comes back down from the sky; Puff hops out of the hammock. | Taps Puff. | Puff cheers, celebration, the star-on-a-kite sticker flies into the sticker book. | "One, two, three bounces. Thank you!" |

After the first play the story can replay from Puff; the keepsake is kept.

### 5.1 What the story needs in code

`stories.ts` is built for the home map (`tile`, `TrailNode`, `WORLD_THINGS`). Execute widens it without breaking Story 1:

- `Story.stage: { kind: 'map'; tile } | { kind: 'place'; placeId }`. Story 1 becomes `{ kind: 'map', tile: { col: 0, row: 0 } }`.
- `StoryBeat.node` becomes `at: TrailNode | { spot: string }` (a place hotspot, tuft or seat id). The existing check in `stories.test.ts` grows a branch: every `spot` a place story names exists in that place's `spots`, `props`, `seats` or `tufts`.
- New trigger `tapTuft` (counts landings like `tapThing` counts taps) and new beat effect `bounce: true`.
- Puff is not normally in this place (`friends.ts` seats Puff on the Dress-up House bench). Add `storyGuest: { friend: 'puff', seat: 'hammock' }` on the story, shown in the place only while the story is unfinished or being replayed. Puff stays in the Dress-up House otherwise.
- Lines: `lantern.story.star.1` .. `.5` in the guide's voice, in `content/lines/`.
- Art: the star prop, the star-on-a-kite sticker, the rainbow kite climb (a short tween on a cut-out kite image, not a sprite sheet). Each goes through `tools/lantern/places/check.py`.

## 6. Assets to generate (for PANT-2656)

All through the existing places pipeline (`tools/lantern/places/gen.py`, `fit.py`, `check.py`), with the manifest record and `approved_by` per file. References: `worlds/winter-isometric-map.jpg` and `places/music-pond.jpg` (the next zone, so the two match).

| File (under `public/assets/lantern/`) | Size | Format | Notes |
| --- | --- | --- | --- |
| `places/cloud-meadow-sky.jpg` | 2360x1640 | JPG | the flattened Lite picture and the composition master; generated first, from the §2.4 layout |
| `places/cloud-meadow/l0-sky.jpg` | 2360x1640 | JPG | sky only |
| `places/cloud-meadow/l1-far.webp` | 2360x700, tiles horizontally | WebP α | far deck band |
| `places/cloud-meadow/l2-mid.webp` | 2360x1640 | WebP α | mid islands and landmarks |
| `places/cloud-meadow/l3-walk.webp` | 2360x720 | WebP α | walk deck, the three tufts painted flat (the squashing tufts are separate) |
| `places/cloud-meadow/l4-front.webp` | 2 to 3 puffs, about 600x400 each, one atlas | WebP α | Rich only |
| `places/cloud-meadow/tuft.webp` | 360x200 | WebP α | one bounce pad, drawn over L3 at the three spots so it can squash |
| `places/sky-medallion.webp` | 256x256 | WebP α | medallion template |
| `lantern/story/star.webp`, `lantern/sticker/star-kite.webp`, `places/cloud-meadow/rainbow-kite.webp` | about 256 | WebP α | story |

How the layers are made: generate the flattened picture first and get it approved, then split it into layers with image edits using that picture as the reference (remove everything in front of a layer, extend what is behind). Never text-only, so the layers line up. Each layer passes `dostal-tools art clean --trim --pad 2 --extrude --check`.

Prompt (start from the cabin template in `docs/lantern/places-plan.md`, change the place and keep the rules):

> A game background for a young children's learning game: **an open sky at sunrise above the clouds, a soft cloud meadow of big quilted-cotton cumulus cushions with faint stitched seams, stepping down in three layers to a lavender cloud sea far below**, seen straight on like a stage set, slightly from above. Same look as the reference image: soft 3D rendered plush-toy world, rounded chunky shapes, felt, wool and cotton textures, warm golden sunrise light from the upper left with soft sky-blue shadows where one cloud layer shades the one below. Sunrise peach, cream and lavender. No walls, no roof, no room.
>
> Layout, left to right, with clear space between the things: (the eight things of §2.4, with medallion spots left empty: "the end of each kite's ribbon tail hangs free at about the middle height, nothing tied to it").
>
> The bottom third is a wide, flat, empty cloud deck with three low round cushion tufts, left, middle and right, where a character can walk and bounce. No characters, no people, no animals. No letters, no numbers, no words. No borders or frames. Original design.

Texture budget (Rich): L0 + L2 at 2360x1640 and L1 + L3 bands, about 40 MB of GPU memory as RGBA, against about 15 MB for one painting. Execute measures the real figure and, if the Pixel Tablet drops under 60 fps, loads L0 at half size (it is soft sky, it scales well). Not measured yet.

## 7. Data changes (for PANT-2656)

- `places.ts`: replace `crayon-hill-art-room` with `cloud-meadow-sky` (`worldId: 'calm'`, `zoneId: 'main'`). New optional fields on `PaintedPlace`:
  - `layers?: { rich: LayerDef[]; lite: string }` (texture, file, depth, drift);
  - `tufts?: Record<string, Hotspot>` (bounce pads; `standAt` is the tuft's top centre);
  - `medallions?: true` (games drawn as medallions on the hotspots);
  - `fx?: { prints: 'cloud' }`;
  - `minTouch?: number` (112 here; the test uses `place.minTouch ?? MIN_TOUCH_TARGET`).
- Keep `crayon-hill-art-room.jpg` in the repo until the new place is approved, then remove the file and its manifest record in the same PR that swaps the entry (no dead asset left behind).
- The six games keep their ids, `kind`s and stickers (`src/core/worlds.ts` is unchanged), so progress and stars carry over.
- `content/lines/calm.json`: the zone's arrive line changes from a room to the sky ("Up in the clouds! Shall we bounce?").

## 8. Execute order (small PRs, each resumable)

1. `bounce.ts` with Vitest (arc, apex cap, calm profile, hop), and the `'bouncing'` pose with `bounceV`. No art.
2. Shared tier helper; `LanternWorldScene` reads the tier; `layers` / `tufts` / `medallions` / `minTouch` fields with tests, drawn with placeholder art (coloured rectangles) behind `?place=cloud-meadow-sky`.
3. Bounce interaction, tuft squash, shadow, Lite tween path, `PlaceFx` cloud prints.
4. Art: the flattened picture (founder pick), then the layers, tuft, medallion. Measure hotspots on the 1180x820 design copy.
5. Swap the place entry, remove the room, update the arrive line.
6. Story: `stories.ts` stage/at widening, `tapTuft`, story guest, lines, star and sticker art.

## 9. Acceptance for Execute (PANT-2656) and Verify (PANT-2657)

1. Cloud Meadow's first zone shows the sky archipelago on both tiers; no wooden room anywhere in `calm/main`. `markState('place')` is `cloud-meadow-sky`.
2. `bounce.test.ts`: `y(0) = y(T) = 0`, `max y = h` (±0.5 px), apex cap holds for every tuft, calm `h` ≤ 45 and `T` ≥ 1.2 s, playful bounces rise.
3. `lantern-places.test.ts` passes with `minTouch: 112` on every medallion, tuft and way out in this place; no overlaps; stars not under the top bar.
4. Rich Playwright webgl frames at 0, 0.4·T, T/2 and T of the third bounce: guide off the deck by `h ± 4 px` at T/2, shadow smaller at the apex, tuft squashed at 0 and T. Lite frames: same apex, no L4 layer drawn, no drift between two frames 1 s apart.
5. Calm mode (and reduced motion): one bounce per tuft tap, apex ≤ 45 px, medallions and kites still (two frames 1 s apart match within 1 px), no landing foley.
6. The Tumbled Star plays start to finish on both tiers and in calm mode; the keepsake appears on the Stories page; a replay keeps it. Story 1 (mitten) still passes its tests unchanged.
7. 60 fps on Rich and Lite on the gate machine (dragon); no allocation in the bounce or print loop after warm-up (spy test, as in PANT-2631).
8. `npx tsc --noEmit`, `npm run lint`, `npx vitest run` and `npm run build` are green.

## 10. Questions for the founder

1. **Calm sanctuary vs high bounces** (the epic's open question). Proposed default: the playful three rising bounces for everyone, and the **calm setting (and reduced motion) turns them into one slow, low float**. Cloud Meadow stays the calm world through its games (breathing, coloring) and its slow drift, not by forbidding bouncing. If you would rather Cloud Meadow always use the gentle bounce, it is one line (`profile = 'calm'` for this place).
2. **The friend in the story.** Proposed: Cloud Puff, a guest in the hammock only during the story (Puff otherwise stays in the Dress-up House). Story 3 in `docs/lantern/stories.md` ("Puff Counts Snowflakes") also uses Puff; that is fine, or the Tumbled Star could go to another friend.
3. **What does "112 px" mean** in #185: design px (this plan, about 224 tablet pixels) or tablet pixels (56 design px, below today's 64 minimum)?
