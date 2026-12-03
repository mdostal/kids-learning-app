# The lantern look

The painted, soft-3D storybook look the game is moving to, place by place. The flat look in `docs/art` is still what ships and what opens by default.

## Seeing it

Add `?look=lantern` to the address. The device remembers it until you open `?look=classic`. The choice is stored under its own key (`src/core/look.ts`) and never touches a child's stars, stickers or levels.

## What is built

- **Home base** (`src/scenes/lantern/HomeScene.ts`): one painted map, larger than the screen. It takes the hub's scene key, so the top bar, sticker book, map button and "who is playing?" work unchanged.
  - Tap a sign: the guide walks the trail there, then a card asks before going in. Stay keeps you home. Nothing is on a timer.
  - Tap the snow, or hold a finger down and drag: the guide follows along the trails and the map scrolls with it.
  - Signs show a symbol only. The word appears on the card after a tap.
  - Every sign sways and takes a small hop in turn, so a child can see it is something to tap. The "fewer animations" setting turns this off.
  - The map button still jumps anywhere. That is the quick way for a grown-up.
- **The guide** is the Lantern Sprite (a working name). **Bramble** the fox stands by the trail to the woods. Both are skins on one shared rig (`src/lantern/rig.ts`) drawn by the puppet engine (`src/puppet`, Phaser-free, tested in `tests/unit/puppet.test.ts`).
- Places keep the ids from `src/core/places.ts`, so progress is shared between the two looks. Inside a place the classic look still shows.

## Rules for painted art

Painted files are not palette-locked like `docs/art`. Their rules are:

1. Every file lives under `public/assets/lantern/` and is listed in `src/core/lantern/assets.ts`. Nothing else may be in that folder.
2. Every file has a record in `public/assets/lantern/manifest.json`: the model, the prompt, the steps after generation and who approved it (`null` until someone has).
3. Everything is cached at install. Nothing is fetched from a server while a child plays.
4. Painted art stays out of `src/scenes/textures.ts`, and flat SVGs stay out of the lantern scenes.

`tests/unit/lantern.test.ts` enforces 1, 2 and 4.

## Making art

```
dostal-tools-internal with-keys gemini -- dostal-tools art generate-image \
  --provider gemini --prompt-file <prompt.txt> --ref public/assets/lantern/worlds/winter-isometric-map.jpg \
  --aspect 1:1 --out <dir> --name <id>
dostal-tools art clean-sprite <dir>/<id>-01.jpg <id>.png --bg '#FF00FF' --tolerance 150 --feather 2 --trim --pad 6
```

Signs are generated on flat magenta, cut out, and resized to 320 px high. Keys come from Portunus at run time and are stored nowhere.

## Other documents here

- `world-lore.md`, `cast.md`: the world and who lives in it (working names).
- `style-bible.md`, `art-pipeline.md`: how the look is described to an image model and how parts are cut.
- `sheets/`: character model sheets used as references.

## Checking it like a person would

`tests/simman/lantern-home-map.yaml` is a SimMan walk of the home map. SimMan looks at the screen and taps what it sees, so it works inside the game canvas, where page-structure tools cannot. Its verdicts come from a vision model: read a failure before acting on it. How to run it is at the top of the file.
