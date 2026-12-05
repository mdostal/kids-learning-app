# Turning round and shadows: 2D puppet, baked 3D, or live 3D (PANT-1808)

The founder's notes: the guide turning round would read better in 3D than as a flat puppet; the fox looks cut apart; houses may need to be 3D so they shadow properly. This compares three ways, each with a small working proof, and proposes one.

- **(a) Baked 3D:** keep Phaser; render each character from a 3D model into 8-direction sprites (idle plus a walk cycle per direction). Phaser draws them like any sprite.
- **(b) Flat puppet:** keep the cut-out rig; generate the parts with overlap and fake the turn (PR 39 did the face slide, arm crossing and tail swing).
- **(c) Live 3D:** a three.js layer for characters and houses, drawn every frame over the painted ground.

## Recommendation

1. **Characters: (a), baked at build time, guide first.** A 3D model is the art source; a script renders it into sprite sheets offline, and the app ships only the sheets. No three.js in the app, nothing fetched in play, the Canvas fallback keeps working, and the frame rate stays where the puppet is. This is the same as the research report's default ("3D as source art via Meshy or Tripo").
2. **Keep (b) as what ships until (a) has a clean guide.** Its leftover work (belly and cheek parts cut out, the fox's nose cut out and the fox added to `turn.skins`) is small, so do it only if the bake-off slips. (b) can't give a true side or back view without new side and back art for every character.
3. **Don't build (c) now.** It costs the most on every axis measured (below) and has a layering problem a sprite does not have. Revisit only if the game later needs something sprites can't do (free camera rotation, a character the child poses).
4. **Houses: bake them too, from the same light.** A house is a sprite rendered from a model (or painted) with its shadow baked in, all from one key light (upper left, a little in front: `addLights` in `proof/model.ts`). Characters carry their own soft shadow in their frames. Walking behind a house is depth by foot y, which Phaser already does for every sprite. No live shadows are needed for that.

**Founder decision needed:** approve (a) for a guide bake-off, the one open step before any art spend. The step: generate the guide from the approved model sheet (Meshy or Tripo), clean and rig it, bake it, and set it beside today's puppet on the home map.

## What the proof shows

`proof/turn.html` (dev only, not in the app build) puts the three side by side on the painted home map, each walking the same square (front, side, back, side). The models are stand-ins built from primitives in code (`proof/model.ts`), not art: they show what a 3D source buys, not how good a generated model will look.

![compare](../media/turn-3d-compare.jpg)

*Left to right: (b) today's puppet, (a) the model baked into 8 directions, (c) the model live in three.js. Left house: a baked sprite with its shadow. Right house: the live model with a real shadow that also falls on the live guide.*

| | (b) flat puppet | (a) baked 3D | (c) live 3D |
| --- | --- | --- | --- |
| Side and back views | No: a 36° fake turn of the front art | Yes, 8 directions (45° steps) | Yes, any angle |
| Light and shadow stay put while turning | No (the light is painted on the parts) | Yes | Yes |
| Frame rate, 8 guides walking (software WebGL, relative only) | 12–23 fps | 15–23 fps | 4.1–4.3 fps |
| Added JS (gzipped) | 0 | 0 if baked at build time (the proof bakes at load) | +140 KB (+23% on today's 604 KB) |
| Added images | 0 | ~400 KB WebP per character for idle + walk at the proof's size; see sizes below | the model files (not measured) |
| Canvas fallback renderer | works | works | no (three.js needs WebGL) |
| Painted things in front of a character | depth by foot y | depth by foot y | no: the 3D canvas is on top of everything Phaser draws |
| Art to remake | cut-outs with overlap, plus side and back parts for a real turn | a 3D model per character (generate, clean, rig, animate) | the same model as (a) |
| Lip-sync and blinks | part swaps, already working | the face has to be its own layer or more frames (see below) | morph targets on the model |

### Numbers and how they were measured

- **Frame rate.** Measured in headless Chromium with no GPU (WebGL in SwiftShader), 1180x820, on a shared machine under load (load average 43–76; this container's quota is 14 cores). Each figure is the mean of 8 one-second samples (the first two dropped) from `proof/capture.mjs`, in three runs of the same code. Frames counted are frames Phaser rendered, on the wall clock. Software rendering exaggerates the cost of drawing 3D, so read the columns against each other, not as tablet numbers: baked sprites cost about what the puppet costs, and the live layer is 4–5 times slower here. With 3 guides (compare mode, one of them live) it ran at 4.5–8.1 fps.
- **Pixel Tablet frame rate: not measured.** No tablet or GPU here. On a real GPU a few low-poly models will likely draw at 60 fps, but that is not verified; the bake-off should measure it on the tablet (`?mode=live&n=8`, `?mode=baked&n=8`).
- **three.js size.** three 0.187, a bundle of only what the live layer uses (renderer, shadows, standard materials, the stand-in models): 573 KB minified (terser), 140 KB gzipped. three.js does not tree-shake much: the renderer pulls in most of the library. Today's app JS (`npm run build`) is 2.2 MB, 604 KB gzipped.
- **Baked atlas size.** 8 directions x 9 frames (1 idle + 8 walk) of 240x240 at 1x is a 2160x1920 sheet: 1.55 MB PNG, 405 KB WebP (quality 0.9). The house sprite (480x340) is 17 KB PNG, 7 KB WebP. These are at the proof's size (the guide about 130 px tall); a sharp sheet for the tablet is about 2x, which is 4x the pixels. Ways to keep it down:
  - **Mirroring:** draw 5 directions and flip the 3 left-facing ones (5/8 of the size).
  - **Fewer frames for the quieter actions.**
  - **Split sheets:** one sheet per action, so no texture is over 4096 px and only the current place's actions are in memory.

  A first estimate for the guide's whole v1 animation library (10 actions) is several MB of WebP. Measure it in the bake-off, not from this proof.
- **Bake time.** Rendering the 72 frames in the browser took 2.4–5 s in software. At build time this cost is paid once per art change, not on the tablet.

### What each one looks like

- **Baked 3D (a), 8 walking:** back views show the antennae and tail, and the soft shadows stay inside each frame.
  ![baked](../media/turn-3d-baked8.jpg)
- **Live 3D (c):** the house occludes the guide correctly and shadows fall across models. But the whole 3D canvas sits over Phaser, so the snowy tree at the bottom right, painted in front of the house, is covered by it.
  ![live](../media/turn-3d-live8.jpg)
- **Turning on the spot** (`?mode=compare&spin=1`): the turn itself, for a recording.
  ![spin](../media/turn-3d-spin.jpg)

## Why not (c), in more detail

- **Layering.** A second canvas over Phaser draws every 3D thing over every 2D thing: foreground trees, signs, the activity panel's edge, speech bubbles. The ways round it all cost:
  - render three.js into a Phaser texture every frame (a copy per frame);
  - split Phaser into a back canvas and a front canvas;
  - or move everything to 3D.
- **Two renderers.** The app keeps a Canvas fallback and a unit test (`tests/unit/art.test.ts`) keeps WebGL-only features out of `src`. A live 3D layer is WebGL-only by nature.
- **Size and battery.** +140 KB gzipped JS. Shadow maps and lighting are worked out every frame on a child's tablet, for a view that never changes angle.
- **It needs the same model as (a).** Whatever art work (a) needs, (c) needs too, plus runtime work on top.

## Faces, talking and blinking with baked sprites

The puppet swaps mouth and eye parts (visemes, blinks). A baked body can keep that by baking the face as its own layer per direction (eyes and mouth shapes for the 5 directions where the face shows) and placing it on the body frame from a per-frame anchor, as the puppet places parts today. Baking every mouth shape into every body frame instead would multiply the sheet. The bake-off should try the layered face first.

## Open questions for the bake-off

- **Automatic rigging on a round body with antennae** (from the research report). Rigging tools expect arms and legs of a humanoid. A round body with short limbs and two antennae may need a hand-placed skeleton. Not tested here: the proof's model is hand-built with its pivots already in place.
- **Plush fur in a generated model.** The current art is pre-rendered fuzzy plush. A generated mesh plus a baked texture may look smoother than the painted parts. Check in the first render, before rigging.
- **Cost per character** (generation plus cleanup time). Not measured.

## Running the proof

```sh
npm run dev
# open http://localhost:5173/proof/turn.html (add ?mode=puppet|baked|live&n=8 or ?spin=1)
npx vite --port 5288 --strictPort &   # then, for screenshots and numbers:
node proof/capture.mjs http://localhost:5288 ../proof-out 10
```

three.js is a devDependency used only by `proof/`; nothing in `src/` imports it, so the app build does not include it.
