# Pentatonic foley toys, twilight dusk (Rich and Lite) and secret trails (plan)

Ticket: PANT-2650 (Hive Plan), epic PANT-2649 (Epic 5, P1). Feeds PANT-2651 (Execute: footbridge, xylophone, twilight dial), PANT-2652 (Execute: tea picnic, lantern-post shortcut) and PANT-2653 (Verify).

This plan locks three things: the pentatonic note and foley model for the musical toys, a twilight look that draws the same on Canvas and WebGL and holds 60 fps on Lite, and the data model for hidden trail discoveries. Every "current" claim below was read from `dev` at `abb0e76`.

## 1. What is on dev today

| Area | Where | What it does | What this plan needs from it |
| --- | --- | --- | --- |
| Sound | `src/core/sound.ts` `SoundGate.play` | Schedules a list of `Tone`s one after another on plain oscillators, from `ctx.currentTime`. Nothing plays before the first tap or while muted. `PEAK_GAIN = 0.25`. | Each `play()` call starts at "now", so two calls in the same frame **overlap**. That is how we get chords and rapid taps without changing the engine. There is no voice limit, so 8 fast taps stack to 8 × 0.25 = 2.0 gain and clip. |
| Notes | `src/core/tune.ts` | `noteFreq`, a C-major `SCALE` (C5 to C6) for the Music Pond xylophone, `drumHit`. | We add a pentatonic scale next to it. The pond keeps its major scale. |
| Music | `src/core/music.ts` | The `home` track (celesta and felt piano) loops at 0.22 on the home map and drops to 0.09 in games. | The toys play over this track. **Not verified yet:** what key `home.ogg` is in. See §2.1. |
| Tap things | `src/core/lantern/worldThings.ts` | `WorldThing` = id, `tap` reaction, junction, touch area, parts. `HomeScene.addThings` reaches the nearest part. `tests/unit/worldThings.test.ts` checks that each thing is on a walkable tile, can be seen from its junction and is big enough for a finger. | The footbridge, xylophone and dial bell become new `WorldThing`s, so they get those checks for free. |
| Quality | `src/core/lantern/quality.ts` | Rich or Lite. Lite turns off `foregroundTrees`, `warmLightPools` and `cinematic3d`, and sets `snowScale 0.35`. Switching tiers needs no reload (`HomeScene.applyQualityTier`). | Twilight adds `twilightFx: 'full' \| 'flat'` to the profile. |
| Warm light | `HomeScene.addHouses` | One `FX_GLOW` doorstep pool per house (4 houses in `HOME_HOUSES`), Rich only (`richGlowObjs`). | No window lights exist yet. |
| Renderer rule | `tests/unit/art.test.ts` | Fails the build on `setTint`, `tint:`, blend modes, pre/post FX, pipelines, shaders, lights, gradients, bitmap masks and four-corner alpha anywhere in `src` (decision 2026-12-04, PANT-1806). | **The epic's "shader/tint" cannot be a shader or a tint.** Twilight has to be built from plain alpha shapes and pre-baked textures (§3). |
| Calm mode | `Child.calm`, `HomeScene.calm` | Fewer and slower animations, no rustle, smaller bursts. | Every toy and dusk effect below has a calm variant. |
| Stories | `src/core/lantern/stories.ts`, `Progress.stories` | Beats triggered by `tapFriend`, `tapThing`, `tapProp` or `reachFriend`. The host is always a `FriendId`. A keepsake sticker goes on the Stories page. | The owl, hedgehog and lantern posts are not friends, so the secrets get their own small errand model (§4.1) that **reuses** the keepsake and Stories-page plumbing. |
| Trails | `src/core/lantern/homeMap.ts` | `TRAIL_NODES`, `TRAIL_EDGES`, `trailBetween` (Dijkstra). `sledHill` (248,540) links only to `plazaW`, `plazaSW` and `westGate`. | The shortcut needs edges that exist only once a child has found them. |
| Critter art | `PAINTED_CRITTERS` in `assets.ts` | mouse, beetle, chick, mole, caterpillar, **owlet**, lizard, bat. | There is no beaver and no hedgehog art. Fallbacks in §6. |

## 2. Pentatonic foley toys (locked)

### 2.1 The scale

`tune.ts` gets:

```ts
/** C major pentatonic C5 D5 E5 G5 A5 C6 D6 E6, as semitones from A4 (toys on the home map, PANT-2650). */
const PENTA_FROM_C5 = [3, 5, 7, 10, 12, 15, 17, 19] as const;
export const TOY_ROOT_SHIFT = 0; // semitones; see "key of home.ogg" below
export const PENTA: readonly number[] = PENTA_FROM_C5.map((s) => noteFreq(s + TOY_ROOT_SHIFT));
```

Why pentatonic: it has no semitone steps and no tritone, so **any** set of notes a child hits at once (two fingers, a crossing plank and a tap together) sounds consonant. The Music Pond keeps its major `SCALE`, because it teaches tunes.

**Key of `home.ogg`, not verified yet.** Execute checks the track's tonal centre once (a chromagram with any audio tool, or by ear against C5 at 523 Hz) and sets `TOY_ROOT_SHIFT` to match (for example −3 if it is in A). If the track has no clear key, keep 0. Execute writes the result in `docs/decisions.md`.

### 2.2 Timbres (oscillators only, README originality rule)

Each note is **two overlapping `play()` calls** started in the same frame: a body and a partial. No sampled audio.

| Voice | Body | Partial | Use |
| --- | --- | --- | --- |
| `marimba(deg)` | sine at `PENTA[deg]`, 260 ms, vol 0.50 | sine at `4 × f`, 70 ms, vol 0.12 (the wooden "tock") | Acorn Xylophone, birch-log chute |
| `celesta(deg)` | sine at `PENTA[deg]`, 520 ms, vol 0.45 | sine at `2 × f`, 360 ms, vol 0.15 (the bell shimmer) | Frosted Chime Footbridge, icicles, the dial bell |

### 2.3 Foley under the note

The foley plays first, and the note starts in the same `play()` list after a 0 ms rest, so they land together.

| Surface | Tone | Notes |
| --- | --- | --- |
| `snow` | triangle 185 → 130 Hz, 40 ms, vol 0.12 | The same crunch family as the footprints (PANT-2631) |
| `wood` | triangle 240 → 180 Hz, 45 ms, vol 0.16 | A plank or log knock |
| `ice` | sine 2400 → 2200 Hz, 30 ms, vol 0.10 | An icicle tick, **Rich only** |

The new module `src/core/lantern/foleyToys.ts` is pure (no Phaser, no audio) and exports `toyNote(toy, partIndex): { body: Tone[]; partial: Tone[] }`. It is unit-tested.

### 2.4 Voice budget (rapid taps never clip and never lag)

`VoiceBudget` is a pure class in `foleyToys.ts`, and the clock is injected so it can be tested:

- **At most 6 voices at once on Rich and 4 on Lite.** A voice is one note, body plus partial, and it is held for its body's length.
- **One part retriggers no faster than every 70 ms.** A child drumming one plank plays at most about 14 notes a second.
- **When the budget is full, the new note is dropped, never queued.** A queued note would play late and sound wrong. The newest tap's **foley** still plays, because it is short and quiet, so every tap still answers.
- Worst-case peak: 6 × 0.25 × 0.5 ≈ 0.75 for the bodies, plus the partials. That stays under 1.0, so no clipping.
- **Calm mode:** volume × 0.6, celesta only (the marimba "tock" partial is dropped), and the budget is 3 voices.

### 2.5 The toys

Every toy is a `WorldThing` with a new tap, `'note'`. `ThingPart` gets `note?: number` (scale degree 0–7) and `foley?: 'snow' | 'wood' | 'ice'`. A tap plays only the nearest part, as today. The **placements are candidates**: Execute confirms each one in the Dev Map Editor against the painting before it commits coordinates. Not verified yet: whether either spot has painted water or a painted log to sit on.

**Frosted Chime Footbridge** (PANT-2651)
- Candidate: the `sledHill ↔ westGate` trail, where it crosses from the village tile to the West tile (about x 0–60, y 540). It is a cut-out sprite prop, `lantern.prop.chime-bridge`.
- **6 planks** with degrees 0, 1, 2, 3, 4, 5 from west to east, so crossing east plays a rising scale and crossing west a falling one. Planks are `wood` with a `snow` crunch. **4 icicles** under the rail (degrees 5, 6, 7, 6) are `ice` on Rich, and on Lite they play the celesta note without the tick.
- **Walking over plays the planks.** In `PuppetView.onStep`, when the hero's foot point is inside a plank's rect (a pure `plankAt(p)` lookup), that plank plays, held to one note per step. This reuses the PANT-2631 stride events. If that PR has not landed when Execute starts, a 46 px distance fallback is acceptable.
- **The clapping beaver:** after a full crossing (every plank stepped in one direction within 6 s), a beaver on the bank pops up, claps twice (`Tones.clap` at vol 0.5) and ducks down again. Cooldown 20 s. In calm mode it pops up and nods, with no clap sound.

**Acorn Xylophone and birch-log chute** (PANT-2651)
- Candidate: the Whisper Woods clearing by `woods` (680, −415), clear of `woods-owlet` (365, −515).
- **8 birch logs, degrees 0–7, short to long from left to right** (`marimba`, `wood`). Each log is a part with a touch area of at least 64 px (the existing worldThings test enforces this).
- **The chute:** a tap on the acorn basket at the top drops one acorn. It rolls down the logs and plays 5 logs in a row (degrees 7, 5, 4, 2, 0, 140 ms apart), a falling pentatonic run that always resolves home. While one acorn rolls, the basket stays ready, and a second tap drops another acorn that starts its own run. That is safe because of the voice budget. At most 3 acorns roll at once on Rich and 1 on Lite.

## 3. Twilight dusk without shaders or tints (locked)

### 3.1 What draws it

Two `Rectangle`s fixed to the screen, plus pre-baked glow textures. Both renderers draw these the same way, so `art.test.ts` passes untouched.

| Layer | Object | Depth | Twilight 0 → 1 |
| --- | --- | --- | --- |
| Dusk veil | `Rectangle` the size of the screen, `0x2b2a5c` (indigo), `scrollFactor 0` | `DUSK_DEPTH = 29_000` (above every world object, whose depth is its ground y; below `SKILL_LABEL_DEPTH = 30_000`, the top band at 45 000 and cards at 50 000) | alpha 0 → **0.38** |
| Amber haze | the same, `0xffb35c`, drawn after the veil | `DUSK_DEPTH + 1` | alpha 0 → **0.08**, which warms the purple toward lantern amber |
| Window lights | `Image` of a new pre-baked `lantern.fx.glow-amber` (made once with `canvasTexture`, no tint), one per window | `DUSK_DEPTH + 2` | alpha 0 → 0.85 |
| Lamp pools | the existing `FX_GLOW` doorstep pools, moved to `DUSK_DEPTH + 2` at dusk | | alpha 0.32 → 0.55 |
| Fireflies, bell, lit posts | `Image`s | `DUSK_DEPTH + 3` | only exist at dusk |

Labels must stay readable, so they draw above the veil. Glows sit above the veil, so they "light up" the darkened world without any blend mode. A plushie in front of a window gets a little light spill, which reads as lamplight.

**Window data.** `HOME_HOUSES` gets `windows: readonly Pt[]` (painting px, the centre of each painted window pane). Execute measures them in the Dev Map Editor. That is about 2–4 windows for each of the 4 houses, 16 at most.

### 3.2 Rich and Lite

`QualityProfile` gets `twilightFx: 'full' | 'flat'` (Rich `full`, Lite `flat`).

| | Rich (`full`) | Lite (`flat`) |
| --- | --- | --- |
| Veil and haze | yes | yes (2 rects, no measurable cost) |
| Window lights | yes, each with a slow flicker tween (alpha ±0.06, 2.4–3.6 s, random phase) | yes, static (no tweens) |
| Doorstep pools | brighten | hidden as today (`warmLightPools: false`) |
| Ambient fireflies | 12, each with one drift tween, pooled | none (the 3 story fireflies only, §3.4) |
| Stars | 24 small dots in the top 18% of the screen, fixed | none |
| Snow | × 0.7 at full dusk | unchanged (already 0.35) |

**Budget:** at full dusk, Lite adds at most 2 + 16 + 3 + 1 = **22 static display objects and 0 tweens**, and Rich at most 2 + 16 + 12 + 24 + 1 = 55 objects and 28 tweens. Nothing is allocated per frame. Every object is made once when the dial is first rung and then hidden or shown (`setVisible`).

### 3.3 The Bedtime Twilight Dial

- **A sun-and-moon bell** on a short post on the plaza ring. Candidate: beside `plazaNE` (895, 400), clear of the hanukkah sign; Execute confirms the spot. It is a `WorldThing` with tap `'dusk'`.
- A tap rings `celesta` degrees 4 → 2 → 0 (going to dusk) or 0 → 2 → 4 (going back to day), and the bell's face turns over (scaleX tween, sun ↔ moon).
- **The transition is a drift, never a cut.** A pure `twilightAt(t)` in a new `src/core/lantern/twilight.ts` eases with `Sine.easeInOut` over **4 s** (calm: **6 s**). Any value in 0..1 is valid, and a tap mid-drift reverses from wherever it is.
- `twilightLook(level, fx): { veil, haze, windows, pools, fireflies, stars, snow }` is pure and unit-tested. HomeScene only applies the numbers it returns.
- **Music:** the `home` track drops from 0.22 to **0.15** at dusk.
- **State:** dusk is a per-session state only. It starts at day on every launch and is **not saved**. See founder question 1 for the parent "Auto-Dusk" option.
- **Scope:** only the home map dims. Places, games and the hub stay as they are. Entering a place keeps the home state for the walk back.

### 3.4 Firefly Lantern Walk and tuck-in (zero tears)

Available only at twilight ≥ 0.8. This is errand `firefly-lantern` (§4.1).

1. A hedgehog with an unlit paper lantern waits on the plaza (fallback art in §6). Its picture bubble shows a firefly.
2. **3 fireflies** hover at fixed, unhurried spots within about 200 px of the hedgehog. They bob slowly and never flee. A tap on one makes it drift (1.2 s) into the hedgehog's lantern, which steps brighter (0.3 → 0.6 → 1.0), and plays `celesta` degrees 0, 2, 4.
3. **The lantern is full.** The hedgehog and the guide walk (normal `walkTo`) past 3 critters that already perch nearby (`village-chick`, plus the hero's buddy and the hedgehog itself). Each one gets one gentle "settle": a yawn squash (scaleY 0.92 for 600 ms), its eyes stay as painted (no new frames), and a small moon icon floats up and fades.
4. **Goodnight:** the guide says `lantern.dusk.goodnight` ("Everyone is cozy. Goodnight!", 4 words). Hearts burst (calm: 3), the keepsake sticker `lantern.sticker.firefly-lantern` flies to the book, and the music fades to 0.10 for 8 s, then back to 0.15.
- **Nothing ends the session, locks the app or forces a screen change.** The child can keep playing at dusk. That is the "zero-tears handoff": a natural, calm stopping point for a grown-up to use, and not a gate.
- No timer and no fail state. The fireflies wait forever. If the child turns the dial back to day mid-errand, the fireflies fade out, the reached step is kept, and they come back at the next dusk.

## 4. Secret trail discoveries (locked)

### 4.1 Errand model

The new module `src/core/lantern/errands.ts` is pure and modelled on `stories.ts`, so it shares its rules (no fail, no timer, saved progress, keepsake, replayable):

```ts
export type ErrandTrigger = 'tapSpot' | 'tapCritter' | 'reachNode';
export interface ErrandStep {
  trigger: ErrandTrigger;
  spot?: string;          // an id in the errand's own spots
  node?: TrailNode;       // reachNode
  line?: string;          // guide line, 8 words or fewer
  needsDusk?: boolean;    // the firefly walk
}
export interface Errand {
  id: 'tea-picnic' | 'lantern-shortcut' | 'firefly-lantern';
  tile: { col: number; row: number };
  spots: readonly { id: string; at: Pt; touch: number; art: string; hiddenUntilStep?: number }[];
  steps: readonly ErrandStep[];
  keepsake: string;       // sticker key, shown on the Stories page
  unlocksEdges?: readonly (readonly [TrailNode, TrailNode])[];
}
```

- **Progress:** `Child.errands?: Record<string, { step: number; done: boolean }>`, parsed like `parseStories`, keeping only known ids and steps that still exist, and copied in the same place `stories` is.
- **Hints:** after 8 s idle, the next spot gets the existing breathing ring. That matches the story rule.
- **Rewards:** first completion gives the keepsake sticker plus a heart burst. Execute moves the mitten payoff's hearts (`HomeScene` around line 1363) into one `heartBurst(at, count)` helper and reuses it. Replays play the full errand and the hearts, and no second sticker is given.
- **Tests:** an `errands.test.ts` like `stories.test.ts`: every node, critter and edge an errand names exists, spot touch areas are at least 64 px, and spots stand on walkable tiles.

### 4.2 Pine-Needle Tea Picnic (PANT-2652)

Tiles (0,0) and (0,−1). It runs from behind the village pines up to the north trail. The candidates use the existing pines; Execute confirms them.

| Step | What the child sees | Does | Happens | Line |
| --- | --- | --- | --- | --- |
| 1 | A glinting tuft of pine needles peeks out **behind** `tree-north-fir` (520, 256), at about (540, 236) | taps it | the guide walks there; on Rich the PANT-2631 canopy fade shows the guide behind the tree; the tuft sparkles away and the next tuft glints | "Pine needles! Where do they go?" |
| 2 | Tuft 2 by `pineGate` (545, 120), behind the painted pines | taps it | the same | — |
| 3 | Tuft 3 near `northTrail` (560, −155) | taps it | a hollow stump nearby wiggles | — |
| 4 | A shy owl's eyes in the stump (`owlet` art, peeking up 40%) | taps the stump | the owl hops out with 2 soft hoots (`SOUND_THINGS.owl`, vol 0.5), and a blanket, teapot and 2 cups appear on the snow beside it | "Hello, little owl!" |
| 5 | The teapot | taps it | it tips and pours; the cups clink `celesta` 0, 4; the owl and the guide "sip" (a nod); hearts; keepsake `lantern.sticker.tea-set` | "Tea for two! Thank you, owl." |

- The tufts **must be visible on Lite**, where `foregroundTrees` is off and only painted trees show. A tuft is its own sprite, drawn at `depth = footY` like everything else, and its position is chosen so that at least 50% of it shows on both tiers. Verify checks this in screenshots.
- The learning moment, spoken once and not tested: "two cups, two friends."

### 4.3 Winding Lantern-Post Shortcut to Sled Hill (PANT-2652)

- **New trail nodes** (candidates; Execute confirms with the Dev Map Editor's trail overlay): `postsLow` about (250, 800) and `postsHigh` about (205, 650). They wind north from `southWestBend` (240, 865) to `sledHill` (248, 540), around `tree-sw-spruce` (318, 805) and the west firs, and clear of `MITTEN_DROP` (250, 745) by at least 60 px.
- **Hidden edges:** `HIDDEN_EDGES = [['southWestBend','postsLow'], ['postsLow','postsHigh'], ['postsHigh','sledHill']]`. They are **not** in `TRAIL_EDGES`.
- `trailBetween(from, to, open: ReadonlySet<string> = NO_EXTRA)` and `walkTo(from, to, open?)` take the found edges. `HomeScene` passes the set built from `Child.errands['lantern-shortcut'].done`. Every other caller is unchanged. Before the shortcut is found, `nearestNode` and `restNode` must never return `postsLow` or `postsHigh`, so a tap near them walks to the closest **open** node.
- **Discovery:** 3 unlit lantern posts stand along the hidden path, and the first one is right next to `southWestBend`. A tap lights it (`celesta` degree 0) and the next post glints. The guide walks to each post along the hidden path, which opens step by step as the posts light up. Post 2 plays degree 2, and post 3 (by Sled Hill) plays degree 4 plus a sparkle. After that, the shortcut is open for good, and keepsake `lantern.sticker.lantern-post` is given.
- **At dusk** the lit posts get window-style amber glows (§3.1). That is the one tie between the two features, and it costs 3 images.
- **Tests:** without the shortcut, `trailBetween('letters','sledHill')` goes through `southWestBend → plazaSW → sledHill`. With it, the path goes through `postsLow → postsHigh`. Neither node ever comes from `nearestNode` while the shortcut is closed. Unlocking does not change any path that does not get shorter through it.

## 5. Test hooks (for Execute to add; Verify uses them)

`markState` keys on `#game`, following the existing pattern:

- `twilight`: the level, two decimals. `duskFx`: `full` or `flat`. `duskObjects`: the count of objects shown.
- `toyNotes`: the last 16 notes played as `toy/part:deg`. `voices`: the count playing now. `voicesDropped`: a running total.
- `errands`: `id:step[:done]`, separated by spaces. `errandSpots`: the visible spots as `id:x,y` in world screen px.
- `trailOpen`: the hidden edges that are open.

## 6. Art and fallbacks (Execute never waits on art)

| Need | New art | Fallback until it lands |
| --- | --- | --- |
| Footbridge | `lantern.prop.chime-bridge` (planks, rail, icicles; 3/4 view, snowy) | 6 rounded rect planks and 4 white triangles drawn with `Graphics` |
| Xylophone | `lantern.prop.birch-xylophone`, `lantern.prop.acorn` | 8 cream rects with dark rings; a brown circle with a cap |
| Beaver | `lantern.critter.beaver` | `mole` art, scaled 1.1 |
| Hedgehog | `lantern.critter.hedgehog` (holding a paper lantern) | `mouse` art plus a separate glowing circle lantern |
| Owl in stump | `owlet` already exists; new `lantern.prop.hollow-stump` | a brown ellipse stump |
| Tea set | `lantern.prop.tea-blanket` | a red check rect plus circles |
| Pine tuft, lantern post (unlit and lit), dial bell (sun and moon), firefly | one small sheet `lantern.prop.trail-bits` | `Graphics` shapes baked with `generateTexture` once |
| Keepsakes | `lantern.sticker.tea-set`, `.firefly-lantern`, `.lantern-post` | the tuft, lantern and post fallbacks at sticker size |
| Amber glow | made in code (`canvasTexture`, a radial ramp of `0xffb35c`) | — |

Art goes through `tools/lantern` and the style bible (`docs/lantern/style-bible.md`), as every other prop has.

## 7. Acceptance for Execute (PANT-2651, PANT-2652) and Verify (PANT-2653)

1. **Harmony:** unit tests show that every `PENTA` frequency is a C-major-pentatonic pitch (shifted by `TOY_ROOT_SHIFT`), and that no two toy notes are a semitone or a tritone apart.
2. **Rapid taps:** `VoiceBudget` tests with a fake clock. 20 taps in 1 s on one plank play at most 15 notes. 20 taps across 8 logs never have more than 6 voices (Rich) or 4 (Lite) playing. A dropped note's foley still plays. Nothing is ever scheduled later than "now". A Playwright test fires 30 taps in 2 s on the xylophone and reads `voices ≤ budget` and `voicesDropped` going up, with no console errors.
3. **Sound rules:** with the device muted, or before the first tap, every toy plays nothing (a `SoundGate` spy). In calm mode the volume is × 0.6, there is no marimba partial and the beaver does not clap.
4. **Footbridge:** a recorded walk east across the bridge plays degrees 0→5 in order (`toyNotes`), and the beaver appears once. Walking west plays 5→0.
5. **Twilight:** `twilightLook` tests check the endpoints and that the level only goes up while drifting to dusk. Playwright on **both** `npm run test:e2e` (Canvas) and `npm run test:webgl`: ring the bell, wait 4.2 s, and `twilight` reads 1.00. Ring again and it goes back to 0.00. `art.test.ts` stays green, with no tint, blend or FX added. Lite shows `duskFx=flat` and `duskObjects ≤ 22`.
6. **Firefly walk:** at dusk, tapping the 3 fireflies, then the hedgehog flow, gives `errands` `firefly-lantern:done`, and the sticker is in the book. Turning the dial back to day mid-errand keeps the step reached.
7. **Tea picnic:** the 5 steps complete, and the tufts are at least 50% visible on Lite and Rich (a screenshot check by a person in Verify; no pixel test, per the renderer decision).
8. **Shortcut:** the `trailBetween` tests in §4.3. In the browser, after discovery, a tap on Sled Hill from Letter Garden walks through the posts.
9. **Performance (PANT-2653):** 60 fps at full dusk with fireflies on Rich and Lite, on the gate machine (dragon) **and** on the oldest iPad in the test set (Lite forced with `?quality=lite`), measured with a new frame-time probe (`markState('fps', …)` from `game.loop.actualFps`, sampled once a second; no probe exists on dev today) while walking across the bridge, playing 30 rapid notes and drifting the dial. No new allocation in `update()` after warm-up.
10. `npx tsc --noEmit`, `npm run lint`, `npx vitest run` and `npm run build` are green.

## 8. Execute order (small PRs, each resumable)

PANT-2651:
1. `tune.ts` `PENTA`, `foleyToys.ts` (voices, foley, `VoiceBudget`) and tests. No scene changes.
2. `twilight.ts` (`twilightAt`, `twilightLook`), the `twilightFx` profile field and tests.
3. HomeScene dusk layers, the glow-amber texture, `HOME_HOUSES.windows` (measured), the dial bell, and the music duck.
4. The `'note'` ThingTap: the Acorn Xylophone and chute.
5. The Frosted Chime Footbridge, step-triggered planks and the beaver.
6. `errands.ts` plus `Child.errands`, `heartBurst` extracted, and the Firefly Lantern Walk.

PANT-2652 (after step 6 above, because it needs the errand model; or it can land `errands.ts` itself if it starts first, with whoever goes second merging `dev`):
1. `HIDDEN_EDGES`, `trailBetween(…, open)`, and node guarding in `nearestNode` / `restNode`, with tests.
2. The Lantern-Post Shortcut errand.
3. The Pine-Needle Tea Picnic errand.

## 9. Questions for Grill or the founder

- **Founder (epic question 1):** should the dial be kid-only on the plaza, or also have a grown-up "Auto-Dusk at bedtime" option? **The default in this plan:** the kid bell ships, and dusk is per session and never saved. The model is ready for the grown-up option: a device value `kla.autodusk` = `off | HH:MM`, a row in the parent area's Sound or Settings section, and dusk drifting in on its own (8 s) when the home map opens after that time. That is about one small PR if the founder says yes.
- **Grill:** the veil at depth 29 000 sits under labels (30 000) and cards (50 000), so those stay bright. `RIDE_DEPTH` (30 010) puts sled riders above the veil today, so riders would not dim at dusk; PANT-2631 removes `RIDE_DEPTH`, which fixes this. Execute must also list anything else with a depth between 29 000 and 30 000 and confirm it is fine there.
- **Grill:** the toys' key is pinned to `home.ogg`'s key, which has not been verified yet (§2.1). If the track drifts between keys, should the toys be quieter instead (vol 0.35)?
- **Grill:** are 6 voices on Rich enough for two children tapping on one tablet? The voice cap trades fullness for no clipping.
- **Art:** do we want beaver and hedgehog as real painted critters (they would join `PAINTED_CRITTERS` and be reusable as ambient creatures), or only as one-off props?
