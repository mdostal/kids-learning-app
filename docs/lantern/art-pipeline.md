# Art pipeline: characters, actions, animation, worlds

Founder 2026-12-02: art is "full generated, well done, high quality ... do HIGH quality ui and then do motion and sprites and everything with it" and "we need to do a full detailed dive of it as we generate characters, actions, animations, etc and make it CLEAN."

This is how every image in the app gets made, from the logo to Ember's walk cycle to a snowflake. The logo is the first run of this pipeline, not a separate process. Nothing goes into the game without passing the gates below.

## What "clean" means (acceptance bar for every asset)

- **On-model:** a character looks like the same character in every pose, expression and season. It matches the approved model sheet on proportions, colors, eye shape, and the count of fingers, buttons and stripes.
- **One style:** everything follows the style bible (same line treatment, light direction, shading and palette family). Nothing looks like it came from a different app.
- **Technically clean:** true transparency, no halo or fringe on the edges, no stray pixels, no baked-in background, no text in the image, no AI artifacts (extra fingers, melted parts, broken symmetry, garbled patterns).
- **Readable to a 3-year-old:** clear silhouette, important things are big and high-contrast, and interactive things look touchable and stand out from the background.
- **Fast:** packed into atlases and inside the texture-memory budget, holding 60 fps on the Pixel Tablet.
- **Traceable:** every asset has a provenance file (prompt, model, reference images, cost, who approved it).

## Stages and review gates

Each stage ends in a contact sheet that the founder reviews, using the same mechanics as `/logo-exploration`: an HTML grid and a `selected.yaml`. Gates marked **(F)** need the founder's pick; the others need a reviewer agent plus the checklist.

| # | Stage | Output | Gate |
|---|-------|--------|------|
| 0 | Gather references | Ember's source art pulled from flayr, plus mood references | (F) confirm the Ember references are canonical |
| 1 | Style bible | `art/style-bible.md` + a 1-page visual (palette, line, light, shading, proportion rules) | (F) |
| 2 | Brand system + logo | `.pHive/brand/brand-system.yaml`, name shortlist, `/logo-exploration` contact sheet | (F) name, then logo |
| 3 | Character model sheet | Turnaround (front, 3/4, side, back), expression sheet, color callouts | (F) becomes canonical |
| 4 | Rig-ready parts | Character split into layered parts in a neutral rig pose | checklist |
| 5 | Rig + animation library | Skeletal animations (list below) | (F) per animation batch |
| 6 | Environments + props | Layered parallax scenes per season, interactive props with states | (F) per area |
| 7 | UI kit | Buttons, star, sticker, mute, grown-up gate, frames | (F) |
| 8 | Effects | Snow puff, sparkles, confetti, candle flame, snowfall | checklist |
| 9 | Cleanup + export | Trimmed, defringed, color-matched sprites packed into atlases | checklist + automated checks |
| 10 | In-engine QA | Preview scene of every asset and animation on the Pixel Tablet | (F) screen recording |

### Stage 0: references

- Pull Ember's existing art from flayr into `art/characters/ember/reference/` (raw, untouched), with a `SOURCE.md` saying where each file came from.
- If the flayr art is incomplete (one angle only, say), Stage 3 fills in the turnaround *from* it, using image edits with the reference attached, never text-only prompts.

### Stage 1: style bible (lock this before mass generation)

Decide once, write it down, then attach it to every prompt:

- **Shape language:** round and soft, chunky limbs, big heads (about 1:1.5 head-to-body for Ember; confirm against the flayr art), no sharp points near anything kids touch.
- **Line:** one choice, either clean colored outlines at a fixed weight per size class or no outlines with shape-only edges. Mixed line treatment is the most common way generated art looks "off".
- **Light:** key light from the upper left on everything, soft cel shading (one shadow tone, one highlight), no photoreal texture.
- **Palette:** a master palette plus per-season sub-palettes (winter: snow whites with blue shadows, warm accents for the indoor houses). Characters keep their own colors in every season.
- **Resolution:** design at 2× of a 1280×800 logical stage (2560×1600, the Pixel Tablet's native size). Generate at least 2× larger than the final display size, then downscale.
- **Do-nots:** no text in images, no brand look-alikes, no scary faces, and no holiday stereotypes (holiday objects are drawn accurately from the sources in `docs/sources.md`).

### Stage 3: model sheet (the anchor for everything after)

- A turnaround (front, 3/4, side, back) on a flat neutral background, in the same pose, at the same scale.
- An expression sheet: happy (default), excited, thinking, surprised, encouraging, sleepy. There is no sad or angry face, because nothing in the app fails.
- Mouth shapes for talking (visemes): rest, A/I, E, O/U, M/B/P, F/V.
- Hands: open, point, wave, thumbs-up, holding.
- Color callouts with hex values.
- **Consistency rule:** after approval, every later generation of that character passes the approved model-sheet images as reference inputs (an image edit or multi-reference generation). Text-only re-generation of an approved character is not allowed.

### Stage 4–5: animation approach (decision)

**Recommendation: skeletal (cut-out) rigs for characters; frame-by-frame only for effects and small props.**

Why:

- Frame-by-frame generation drifts. Each frame is a new image, so details shimmer between frames (eyes, scarf pattern, finger count). Cleaning 8–12 frames for every action of every character is the slowest and least clean path.
- A rig reuses one set of clean parts for every action. Actions are smooth at 60 fps, the files are small, and adding a new action costs animation time, not new art.
- Lip-sync for spoken lines needs swappable mouth parts, which a rig gives us for free.

**Tool:** Spine, with the official Phaser runtime (`@esotericsoftware/spine-phaser`). Spine Professional (mesh deform and IK make squash-and-stretch and walk cycles look good) costs a few hundred dollars one time per editor seat. Spine Essential is cheaper but has no meshes. The free alternative is a Phaser-native cut-out rig (part images in a Container animated with tweens): $0, but the animations are authored in code, which is slower and stiffer. **Founder decision needed** (see below).

**Parts for Ember (Stage 4):** generate Ember in a neutral rig pose (arms slightly out, legs apart, facing 3/4), then separate the layers: head, eyes (open, half, closed for blinks), brows, mouth set (visemes plus smile), torso, upper and lower arms, hands (the 5 poses above), legs, feet, and any tail or accessories (and a winter scarf and hat as separate parts). Hidden overlaps at the joints get painted in so nothing tears when the rig bends. Each part is generated or edited with the model sheet attached, then cut out and cleaned.

**Animation library v1 for Ember:**

| Animation | Used for |
|-----------|----------|
| idle (breathing + random blink) | always |
| walk cycle, turn | moving around the core spot |
| talk (visemes driven by line timing) | every spoken instruction |
| wave / greet | arriving, opening |
| point left/right/down | "tap here" without words |
| think | hint before retry |
| encourage (nod + thumbs-up) | after a wrong answer, never sad |
| cheer / celebrate jump | right answer, star earned |
| dance | the surprise when an area is finished |
| tap-react (giggle) | the child taps Ember |
| winter: shiver-giggle, roll snowball, sled ride, catch snowflake | winter play |

Mouth timing comes from the voice files (Stage audio): each line in `content/lines/*.json` gets a viseme track exported next to its audio, so lip-sync is data, not hand-keyed.

### Stage 6: environments and props

- **Core spot = one layout, many seasons.** The base layout (paths, house positions, hill, pond) is drawn once and approved. Each season is an image edit of that same layout ("same composition, winter: snow on roofs, frozen pond"), so the geometry, door positions and tap targets stay identical. Hotspot coordinates live in JSON shared by all seasons.
- **Parallax layers:** sky, far, mid, play layer (where Ember walks), foreground. Each is a separate transparent image so the camera can scroll with depth.
- **Interactive props** are separate sprites with states, never painted into the background. For example: the snowball in three sizes, carrot, scarf, hat and buttons for the snowman; ornaments, star and lights for the tree; candles unlit and lit plus a flame effect for the menorah and kinara; the dreidel's four faces; mazao items and muhindi.
- **Holiday accuracy:** each holiday object is generated from a reference that matches `docs/sources.md` (for example: kinara candle order three red, one black, three green, with black in the center; menorah with the shamash set apart in height or position). The test group checks these before release.

### Stage 9: cleanup and export (the "clean" pass)

Automated where possible (`tools/art/` scripts), with a manual check after:

1. **Background removal:** generate with a transparent background when the model supports it; otherwise generate on a flat chroma color and key it out. Never trust a "white background" cutout.
2. **Edges:** remove halos (defringe), export with premultiplied alpha, no semi-transparent junk outside the silhouette.
3. **Color match:** snap to the style-bible palette within tolerance, and flag outliers.
4. **Scale normalization:** each character has a fixed height in pixels per display size, with the pivot at the feet (characters) or the center (props).
5. **Trim + pad:** trim the transparent border, then pad 2 px and extrude the edges for atlas bleed.
6. **Pack:** into texture atlases (TexturePacker or free-tex-packer, Phaser JSON hash format), 4096×4096 maximum per page, PNG source with WebP for the shipped build, one atlas set per area so only what's on screen is loaded.
7. **Budget:** keep total texture memory for one area under a set cap (to measure on the Pixel Tablet in Stage 10, starting target 256 MB).

Automated checks fail the build if a sprite has opaque pixels touching its edge (a bad cutout), is outside its size class, is missing its provenance file, or uses an atlas page over the limit.

### Stage 10: in-engine QA

- An `ArtPreview` scene (dev build only) shows every character animation, prop state and scene layer, with a 60 fps counter.
- It runs on the Pixel Tablet, and the screen recording goes on the review page (the README's "Done means").

## File layout

```
art/
  style-bible.md
  characters/<name>/
    reference/          # untouched source art (from flayr etc.) + SOURCE.md
    model-sheet/        # approved turnaround, expressions, visemes, hands
    parts/              # cleaned rig parts
    rig/                # Spine project (or Phaser rig JSON)
    explorations/<TS>/  # contact sheets + candidates (same contract as logo-exploration)
  environments/<area>/<season>/layers/
  props/<area>/<prop>/<state>.png
  ui/
  fx/
public/assets/atlases/  # exported atlases the game loads (generated, do not hand-edit)
```

- Every approved asset has a `<file>.meta.json` next to it with the generator/model, prompt, reference images, seed if any, date, cost, and `approved_by`.
- Raw generations and Spine source files are big. They go in Git LFS (`art/**` source formats); only the exported atlases are plain git.
- No agent scratch in the repo: discarded candidates live under `/pantheon/scratch/kids-learning-app/art/` and are cleaned up.

## Generators and budget

- **OpenAI image (gpt-image), through the openai-image MCP:** logo exploration, model sheets, reference-attached edits for parts, environment season edits. It needs `OPENAI_API_KEY` and an OpenAI organization verified for gpt-image. The MCP currently fails to connect.
- **flayr:** Ember and the founder's other characters (source of truth), character crafting, and voice lines. Spends Embers.
- **Budget:** the founder set "a few hundred dollars" for generation. At high quality, roughly $0.15–0.30 per image (confirm current pricing), so that covers about 1,000+ images. That is enough for exploration plus clean finals if Stage 1 and Stage 3 are locked before mass generation. Spine is a separate one-time tool cost.
- Every generation run logs its cost into `art/ledger.csv` so spend stays visible against the budget.

## Order of work

1. Stage 0 (Ember from flayr) and Stage 1 (style bible), in parallel with the name shortlist.
2. Stage 2: brand system, then name pick **(F)**, then `/logo-exploration`, then logo pick **(F)**.
3. Stage 3: Ember model sheet **(F)**.
4. Stage 6: base core-spot layout, then its winter version **(F)**; the props for snow play first.
5. Stage 4–5: Ember rig and animations, while the code for the core spot and snow play is built against placeholder rectangles with the same sizes and pivots.
6. Stages 7–10, then each holiday house in turn (props, sources check, test group).

## Open decisions for the founder

1. **Animation tool:** Spine Professional (recommended, a few hundred dollars once), Spine Essential (cheaper, no mesh deform), or a free Phaser-native rig.
2. **Line style:** outlined or outline-free (decided at Stage 1, informed by Ember's flayr art).
3. **flayr access:** which flayr brand/library holds Ember, and how agents read from it (API key via Portunus).
4. **OpenAI access:** the key and a verified org for gpt-image, so the openai-image MCP can run.
