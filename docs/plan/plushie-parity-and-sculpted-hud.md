# Plan: plushie parity for Puff, Sprout, Plum and Pip + sculpted HUD icons

Ticket: PANT-2659 (Epic 7, PANT-2658). Feeds PANT-2660 (#178, cast atlases), PANT-2661 (#177, HUD icons) and PANT-2662 (visual QA). GitHub: #178, #177.

This plan fixes what "matches Lantern/Nubbin" means for the four remaining Dress-Up House residents and for the top-bar chrome, so the execute tickets generate against a fixed spec instead of guessing.

## 1. Where things stand (checked on `dev` at `abb0e76`, 2026-12-15)

- **The four atlases already exist.** `public/assets/lantern/plush/{puff,sprout,plum,pip}.webp` landed in PR #180 (`ea92b0c`). They are registered in `PLUSH_SKINS` (`src/core/lantern/plushSprites.ts`), and `PuppetView.redrawPlush` already renders any skin that has an atlas. So #178 is not "generate from zero". It is "bring the existing four up to parity, make them traceable, and make dress-up work on them".
- **The source sheets are not in the repo.** `tools/lantern/plush/build_plush_atlases.py` reads `*_plush_sheet_<ts>.jpg` from an Antigravity scratch dir on dragon (`PLUSH_SOURCE_DIR`). No prompt, model or `meta.json` exists for any plush atlas, which breaks the "Traceable" bar in `docs/art-pipeline.md`. If that scratch dir goes, the atlases cannot be rebuilt.
- **Gaps I saw in the current atlases (contact-sheet read of all 8 frames each):**

| Char | Gap | Frame(s) |
|------|-----|----------|
| Sprout | Back view loses the leaf ears; the head reads as a plain cat | 5 `walkBack` |
| Sprout | Hanging-string remnant above the head; the berry tail dangles below the feet and breaks the foot baseline | 4 `dangle` |
| Sprout | Leaf ears look like flat card, not stitched felt; the scarf knit reads metallic | all |
| Pip | The "smallest friend in the hollow" (cast.ts) is built at `target_h=262`, about the same height as the others | all |
| Puff, Plum | Close to parity. Minor: the cream swirl tuft changes size between frames 0, 3 and 5 | 0, 3, 5 |
| all four | The scarf is baked in, so the Dress-up "scarf off" state does nothing on a plush skin | dress-up |
| all four | The Dress-up hat is one overlay placed at a fixed `-186` px for every character. It does not follow each head (Puff's tuft, Plum's pom-poms, Sprout's leaves) | dress-up |
| all four | No mittens or winter-gear variant atlases. Nubbin and Bramble have them | dress-up |

- **The hex values disagree.** `docs/lantern/style-bible.md` says Friend 1–4 are `#79B8EC / #84BD78 / #A975B4 / #EE8A6A`. `cast.ts` `mainColor` and #178 say `#89CFF0 / #7ED6A7 / #B388EB / #F4978E`. The shipped atlases match the `cast.ts` values more closely (Sprout reads mint, not sage). **This plan locks the `cast.ts` values** because they are what ships and what the code reads, and it asks PANT-2660 to update the style bible to match (open question F2).
- **The HUD icons today** come from flat SVGs in `docs/art/` (`book.svg`, `map.svg`, `star.svg`, `grownup.svg`, `speaker.svg`, `speaker-off.svg`), registered in `src/scenes/textures.ts`, placed by `HUD` in `src/core/layout.ts` (stage 1180×820) and wired in `src/scenes/UiScene.ts`. Current display sizes: book 96×88, map 96×88, speaker 88×88, grown-up lock 72×72, star 128×124 at scale 0.5. Every kid button is below the 112 px target.

## 2. The shared plushie spec (the parity contract)

Every sheet for Puff, Sprout, Plum and Pip, and every gear variant, uses this block word for word, with the per-character block from section 3 appended.

**Reference images attached to every generation (required, per art-pipeline Stage 3):**
1. `public/assets/lantern/plush/nubbin.webp` (pose grid and body plan anchor)
2. `public/assets/lantern/plush/lantern.webp` (material and light anchor)
3. The character's own current atlas (`<id>.webp`), so the redo stays on-model with what kids have already seen.

Text-only regeneration of these four is not allowed.

**Shared prompt block:**

> A single 4-column by 2-row character sprite sheet of ONE small handmade plush toy, shown 8 times at exactly the same scale on a flat, even, pale warm-grey studio background (#E9E6E1), with no floor, no props, no text and no grid lines. Feature-film 3D animated storybook look, like a real weighted beanbag plush: soft velvety micro-fur, visible fine seam stitching, a slightly heavy bottom so it sits and stands grounded, chunky rounded limbs with no fingers (paw pads only), and a cream felt tummy patch. Head-to-body about 1 : 1.5, full body about 1.4 heads wide. Warm key light from the upper left, a subtle golden rim light, soft cool sky-blue bounce in the shadows, no hard cast shadow, and a very soft contact shadow only. Same proportions, colors, ear and tail shape, and scarf in every cell; the character must be recognizable from the back.
> Cells, left to right, top row: (1) front idle standing, arms relaxed; (2) three-quarter right walk, left foot forward; (3) three-quarter right walk, right foot forward, scarf tail fluttering back; (4) joyful cheer hop, both arms up, eyes squeezed happy, feet off the ground.
> Bottom row: (5) picked up and dangling, legs loose, body slightly tilted, nothing holding it (no string, no hand); (6) three-quarter back-right walking, showing the back of the head, the scarf knot and the tail clearly; (7) front, waving with the right paw, mouth open in a friendly talk; (8) front, cozy giggle with eyes closed in happy arcs.
> Each figure is centered in its cell with its feet on the same baseline at about 96% of the cell height (except cells 4 and 5, which float slightly). At least 6% empty margin on every side; nothing touches or crosses a cell edge.
> Do not: add outlines, a flat 2D look, paper or cardboard edges, text, logos, extra limbs, fingers, teeth, claws, frowns, a scary face, a background scene, a ground plane, a string or hanger, or a second character.

**Build parameters (`build_plush_atlases.py`):** source 4×2 sheet, at least 2048×1280 (generate larger and downscale, never upscale), cells cut to 256×320, foot baseline `footY=308`, `strip_inner_holes=False`, `clean_dangle_string=True`. `target_h` per character comes from section 3.

## 3. Per-character model sheet blocks

Append exactly one block to the shared prompt. **Must survive the back view** lists what frame 5 has to show; PANT-2662 checks it.

### Puff ("Mallow", species Cloud Puff), `puff`
- **Body color:** sky blue `#89CFF0`. Tummy, inner ears and tuft are cream `#F6EBD2`.
- **Silhouette:** a round bear-like body, two big round ears set wide, a whipped-cream swirl tuft on top of the head (one soft spiral, the same size in every cell, about 0.35 of the head width), and a cotton-cloud pom tail.
- **Eyes:** large, glossy, expressive "look-around" eyes like Lantern's (`eyeStyle: 'large'`), dark brown with two catchlights, and a small cream muzzle with a tiny stitched smile.
- **Scarf:** a chunky cable-knit scarf, cream `#F3E6C4` with mustard-gold `#D9A93F` flecks, knotted at the right side of the front.
- **Must survive the back view:** both round ears, the swirl tuft, the scarf knot and the cloud tail.
- **Build:** `target_h=264`. **Personality:** peppy (no change).

### Sprout ("Fern", species Leaf Sprout), `sprout`
- **Body color:** mint `#7ED6A7`. Tummy is pale cream-green `#E8F4E0`.
- **Silhouette:** two upright leaf ears made of **stitched green felt** (`#4E9E5E`, with a visible center-vein stitch and a slight cup, thick like felt, not flat card), a slim curly tail ending in one round berry pom (`#C2345A`).
- **Eyes:** small black glossy bead eyes (`eyeStyle: 'bead'`), rosy cheeks, a tiny "w" stitched mouth.
- **Scarf:** a matte wool knit scarf, sage-gold `#B8B26A`. **Not metallic, no shine on the yarn.**
- **Must survive the back view:** **both leaf ears, upright and clearly leaves** (the current frame 5 fails this), the curly tail and berry, and the scarf knot.
- **Dangle frame:** the tail curls up beside the body and does not hang below the feet; no string.
- **Build:** `target_h=268`.

### Plum (species Pom-Pom Sprite), `plum`
- **Body color:** lavender-plum `#B388EB`. Tummy and muzzle are butter cream `#F2E3B5`.
- **Silhouette:** a crown of **exactly three** fluffy pom-poms across the top of the head (the middle one slightly bigger), no separate ears, and a fluffy spiral swirl tail.
- **Eyes:** large, expressive eyes like Lantern's (`eyeStyle: 'large'`).
- **Scarf:** a berry-rose knit scarf `#B5476B`.
- **Must survive the back view:** all three pom-poms, the swirl tail and the scarf knot.
- **Build:** `target_h=266`.

### Pip (species Coral Critter), `pip`
- **Body color:** coral `#F4978E`. Tummy is cream `#F7E6CF` with 6 to 9 soft tan speckles `#D9B48A` (the same count and layout in every front cell).
- **Silhouette:** two **stubby, rounded** horn-nubs on top (soft felt, never pointy), two small round side ears below them, a short round bobble tail. Pip is the smallest friend: a chubbier, shorter body, with the head a bit bigger relative to the body (about 1 : 1.3).
- **Eyes:** small black bead eyes (`eyeStyle: 'bead'`) and a "w" stitched mouth.
- **Scarf:** a mustard-gold knit scarf `#D1A23C`.
- **Must survive the back view:** the horn-nubs, the side ears, the scarf knot and the bobble tail.
- **Build:** **`target_h=236`** (about 10% shorter than the others, so "smallest friend" reads in the room). Check that the hit area stays at or above the cast minimum (`docs/lantern/cast.md`: at least 64 px plus padding).

## 4. Wardrobe stitch anchors (making Dress-up work on plush skins)

A hat or mittens that float at a fixed offset are the "sticker" look the founder rejected on Nubbin in #180. The rule is the same as for Nubbin and Bramble: **worn gear is part of the plush model, never a floating sticker.**

1. **Gear variant atlases.** For each of the four characters, generate `<id>-mittens.webp` and `<id>-winter.webp` (bobble hat, scarf and mittens, all knitted and worn) with the same shared block and cell layout, attaching the character's **new** base atlas as the first reference. Add the prompt line: "the same character wearing <gear>, the gear knitted in the same yarn weight as the scarf and sitting on the body naturally". Register them under `variants: { mittens, winter }` in `PLUSH_SKINS`, as Nubbin does. That is 8 new sheets.
2. **The hat stays as a fallback only.** For a hat-only state (no variant atlas), replace the shared `-186` px with a per-character, per-frame head-top anchor: add `hatAnchor: readonly {x:number;y:number;rot:number}[]` (8 entries, cell px relative to the foot origin) to `PlushSkinSpec`, measure it from each atlas in the build script (top of the head mask, excluding the tuft, pom-poms and leaves, which the hat sits *between* or *behind*), and emit it into a generated `plushAnchors.ts`. Plum's hat sits behind the pom-pom crown (draw order); Sprout's hat sits between the leaves.
3. **Mapping the Dress-up cycle** (`outfits.ts` `CYCLE`) to plush:
   - hat + scarf + mittens: the `winter` variant
   - scarf + mittens: the `mittens` variant
   - hat on its own, or hat + scarf: base atlas + anchored hat
   - scarf off: still shows the base (the scarf is part of the model). Either drop "scarf off" from the cycle for plush skins or accept it and document it. **Recommendation: skip the no-scarf states for plush skins.**
4. **Provenance.** Every new sheet goes in `art/characters/<id>/model-sheet/` (Git LFS, per art-pipeline "File layout") with `<file>.meta.json` (model, full prompt, reference files, seed, date, cost, `approved_by`). `build_plush_atlases.py` reads from there by default; `PLUSH_SOURCE_DIR` stays an override only.

## 5. Sculpted HUD icon set (#177)

**Look (from `docs/brand/icon-4.jpg` and `wordmark-1.jpg`):** soft felt and wool-felt shapes with rounded, puffy edges; golden-honey felt (`#F0B23C` to `#E8A53A`) for the main shapes; teal cable-knit (`#3E8F95`) as the trim accent; warm lantern glow as the only "light" effect. The same warm upper-left key light and golden rim light as the plushies. No outlines, no glossy plastic, no text.

**Every icon sits on a shared base: a round "button cushion"**, a deep navy wool-felt puck (`#1F2F66`, the brand navy) with a soft teal knit rim. That base is what keeps contrast on both bright snow (`#FBFDFE`) and twilight scenes: navy against snow, golden felt against navy. Add a baked soft warm drop shadow inside the PNG (no runtime shadow and no blend mode, so WebGL and Canvas look the same).

| Icon | Texture key(s) | Motif | Display size (design px, stage 1180×820) | Hit area | Who it's for |
|------|---------------|-------|-----------------------------|----------|-----|
| Sticker Book | `book` | a chunky felt storybook, cover stitched with a small star sticker | 112×112 | ≥112×112 | kid |
| Map | `map` | a folded felt picture map with a stitched dotted path and a tiny lantern pin | 112×112 | ≥112×112 | kid |
| Star counter | `star` | a plump golden felt star with a soft inner glow (no cushion; the number sits to its right) | 72×72 | not tappable | kid (display) |
| Grown-Up Lock | `grownup` | a small, plain, muted felt padlock (deliberately quiet, so it does not invite play) | 64×64 | ≥64×64 | grown-up |
| Audio on / off | `speaker`, `speaker-off` | a felt speaker with two knit sound arcs; off = the same speaker with the arcs replaced by a soft felt "x"-stitch | 112×112 | ≥112×112 | kid |
| Breathe (hub only) | (existing cloud button) | out of scope; keep, but check it does not overlap the 112 map | — | — | kid |

*Assumption, flagged:* Audio is treated as a kid target (112) because kids tap mute today. If the founder wants it treated as a grown-up control, it drops to 64 (question F4).

**Layout (fits at 112, checked against `HUD` in `layout.ts`):**
- book (72, 70): spans x 16–128
- star (168, 70) at 72 px: spans x 132–204, and the count text starts at x≈206; this needs `HUD.stars.x` moved to 176 to keep a 12 px gap from the book's hit area
- map (350, 70): spans x 294–406; breathe (470): spans x 414+, OK
- grown-up (1010, 64) at 64 px: spans x 978–1042
- mute (1116, 64) at 112 px: spans x 1060–1172; there is an 18 px gap from the lock, and the right edge stays 8 px inside the 1180 stage
- y: all fit inside 8–126.

The icons are bigger, so check every scene's top-left and top-right corners for game UI the bigger HUD might now cover. This goes in PANT-2662.

**Production:**
- Generate the set as **one 3×2 sheet** (book, map, star, lock, speaker, speaker-off) so all of it shares one light and one material, with `icon-4.jpg` and `wordmark-1.jpg` attached as references. Shared prompt: "A set of six chunky handmade wool-felt game buttons for a toddler storybook app, matching the attached icon and wordmark: golden-honey felt shapes on round deep-navy felt cushions with a teal cable-knit rim, warm upper-left light, golden rim light, soft baked drop shadow, flat pale grey background, evenly spaced, nothing touching, no text, no outlines, no glossy plastic." Then list the six motifs in order.
- Cut, defringe and export with the same `extract_sprite_rgba` path, at **2× display size** (book, map and speaker 224×224; lock 128×128; star 144×144) as PNG to `public/assets/ui/hud/<key>.png`. Store the source sheet and `meta.json` under `art/ui/hud/`.
- Wire it in `textures.ts` by pointing the six keys at the new PNGs with the new display sizes. `UiScene.ts` then needs an explicit hit area for each button, so hit size doesn't depend on the art's alpha bounds. Keep the existing press bounce (`scale 1.12` yoyo) on map and book and add it to mute.
- Keep the old SVGs in `docs/art/` (other scenes may import them); just stop using them for the HUD.

## 6. Acceptance criteria for the execute and verify tickets

**PANT-2660 (cast):**
1. Four new base sheets plus 8 gear variant sheets are generated with the section 2 and 3 prompts and references, and committed under `art/characters/<id>/model-sheet/` with `meta.json`.
2. `build_plush_atlases.py` rebuilds all four base atlases and 8 variant atlases from in-repo sources (it does not need `PLUSH_SOURCE_DIR`).
3. Every frame-5 "must survive the back view" item is visible, Sprout's dangle has no string and the tail stays above the baseline, and Pip is about 10% shorter.
4. Dress-up on all four shows real worn gear (variants) and a correctly anchored hat (no fixed `-186`).
5. `tests/unit/plushSprites.test.ts` is extended: every plush skin has 8 `hatAnchor` entries; Puff, Sprout, Plum and Pip have `mittens` and `winter` variants.
6. The style bible's Friend 1–4 hex values are updated to the locked `cast.ts` values (or the decision from F2).

**PANT-2661 (HUD):**
1. Six PNGs in `public/assets/ui/hud/` plus the source and meta in `art/ui/hud/`.
2. Kid buttons have hit areas of at least 112×112 and the grown-up lock at least 64×64. A unit test asserts this from the `HUD` and texture size tables, and that no two HUD hit areas overlap and all of them stay inside 1180×820.
3. No new tint or blend mode; `npm run test:webgl` and `tests/e2e/renderer.spec.ts` stay green (WebGL/Canvas parity).
4. The area-lock behavior (`tests/e2e/area-lock.spec.ts`) and mute state (`markState('muted')`) are unchanged.

**PANT-2662 (verify):**
1. Side-by-side contact sheet: Lantern, Nubbin, Puff, Sprout, Plum and Pip, all 8 frames, on both the twilight navy and snow-white backgrounds (the QA sheet in the build script, extended to every frame).
2. A silhouette test (all-black fill) of the four idle and walkBack frames: each one can be told apart.
3. HUD screenshots on the bright snow village and a twilight scene, with the touch-size audit table (measured hit areas) and a check of each scene's corners for anything the bigger HUD covers.
4. Local `npm run lint`, `npm run typecheck`, `npm run test:unit` and `npm run test:e2e` all pass. Per the Mac note, the full gate runs on dragon.

## 7. Open questions for the founder

- **F1 (from PANT-2658):** should Puff, Sprout, Plum and Pip keep the expressive "look-around" eyes like Lantern and Nubbin, or mix bead eyes on 1–2 of them for toybox variety? **This plan locks what `cast.ts` already says:** Puff and Plum get large eyes, Sprout and Pip get bead eyes, which is the mix option. Swapping is a one-line change to each character block before generation.
- **F2:** the friend hex values: lock `cast.ts` (`#89CFF0 / #7ED6A7 / #B388EB / #F4978E`, as shipped) or the style bible's values? Recommended: `cast.ts`.
- **F3:** should Pip be visibly smaller (`target_h=236`, as recommended), or kept the same size as the others?
- **F4:** is the Audio button a kid target (112, as assumed here) or a grown-up control (64)?
