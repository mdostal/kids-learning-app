# Road to a play-test build

The founder looked at dev on 2026-12-05 (Lantern by default, the 3 x 3 launch block). His bar: "I DO NOT want to check this game out again until you've run your backlog dry and think you have a product worth play testing". Also: "verify the app on deploy, don't just claim it is done". And: turn every finding into a scripted check, so quality is kept as we go and good work is never "reduced to trash later".

This file is the backlog for that build and the list of checks that guard it. Each finding the founder made is listed with the check that would have caught it. A finding is done when it is fixed, its check exists, the check fails on the old build and passes on the new one, and the deployed site has been looked at.

## When checks run

| Tier | When | What runs |
| --- | --- | --- |
| **PR** | every PR merged to `dev` | lint, types, all unit tests (they include the art and data checks below), the browser specs for the areas the change touches and the areas next to them (`npm run verify:pr`, which picks specs from the changed files), then the deploy check on the PR's Vercel preview |
| **Epic** | every release, `dev` to `main` | the whole Canvas suite, the whole WebGL suite, the deploy check on the dev deploy, then again on production after the merge (`npm run verify:epic`) |
| **Weekly** | once a week, and before asking the founder to play | everything in Epic, plus the whole-world art audit (all painted tiles, not only the launch block), the SimMan tester walks, every game's opening screen photographed and checked, and a timing run (`npm run verify:weekly`) |

The deploy check (`scripts/deploy-check.mjs`) opens the deployed site in a real browser on the GPU at tablet size (1180 x 820, at 2x), with the Vercel bypass header for protected previews. It walks a fixed route, takes screenshots, and runs the frame checks on them. Its report and screenshots go to `/pantheon/scratch/kids-learning-app/deploy-check/<date>-<target>/`.

## Checks (each one is from a real finding)

| # | Founder finding (2026-12-05) | Check | Where |
| --- | --- | --- | --- |
| C1 | "weird line break / tearing ... between what we count as the top bar and the rest" | Frame check: no thin full-width line in a screenshot. A single row brighter or darker than both its neighbours across most of the width is a fault. Unit rule: a canvas texture made in code must not be a power of two in both sides unless it is clamped (WebGL repeats power-of-two textures, so the bottom of a gradient picked up its top). | deploy check; `tests/unit/art.test.ts` |
| C2 | "some areas have blocky texturing like they were compressed" | Tile audit: every shipped tile is within a set closeness (PSNR) of its source painting, and its 8 x 8 block edges are not stronger than the rest of the picture (JPEG/WebP blockiness). Tiles are encoded at high quality. | `tests/unit/tiles.test.ts` (shipped tiles) and `tools/lantern/world/audit.py` (with sources) |
| C3 | "the trees all the way across, what the fuck is that weird lining" (smeared streaks where a tree crosses a tile join, e.g. the top of `c0r1`) | Tile audit: near each join, no run of columns that keep the same colour down many rows while changing sharply side to side (a smear). Checked on the shipped tiles. | `tools/lantern/world/audit.py`, unit test on the launch block |
| C4 | "the lantern guy has SOLID renderings in the test beds ... a toned down, shit version in the app"; "the eyes are kinda buggy and broken from the originals" | Guide check: the guide is drawn at or below 1 source pixel per screen pixel at 2x (never blown up), each part's art is at least the size it is shown at, and a crop of the guide in the app matches the test-bed render within a set difference. Eyes are compared on their own. | deploy check; unit test on part sizes |
| C5 | "the map also gets a bit rough at the zoom level ... move it back by about .3" | Map scale check: painted tiles are never shown larger than a set factor of their pixels. | unit test on `HOME_MAP.scale` |
| C6 | "loading bar and whatnot is needed" | Boot check: something moving is on screen within 300 ms of opening, and a loading bar shows progress until the world is in. | browser test + deploy check |
| C7 | "we still don't have games with icons that match and make sense" | Data check: every game has a kind (trace, count, sort, match, build, ...), every kind has its own icon family, every sign uses its kind's family, and no two different kinds share an icon. Every place shows a big skill label ("Learning to write"). | `tests/unit/gameIcons.test.ts` |
| C8 | "the entire common environment has to be interactive, fun" | Data check: every interactive thing listed in the world plan (sled, garden, ice, ornaments, ...) has a tap reaction and a browser test that taps it. | `tests/unit/worldThings.test.ts` + browser tests |
| C9 | "verify the app on deploy, don't just claim it is done" | The deploy check runs on the preview of every PR and on dev and production at every release; its result goes in the PR. | process (`docs/dev.md`) |
| C10 | (general) no errors | Deploy check fails on any page error or console error. | deploy check |

## Backlog

### Epic 1: it looks right (art and rendering)

1. Remove the white band behind the top bar (it made the line and washed out the top of the map); keep only its invisible tap guard under the buttons. Check C1.
2. Re-encode every tile from the source paintings at high quality. Check C2.
3. Repair smeared joins in the launch block (start with the top of `c0r1`), by repainting the strip across the join. Check C3 over the launch block, then all painted tiles.
4. Zoom the map out by about 0.3 (`HOME_MAP.scale` 1.45 to about 1.15 of the screen height), so the painting is shown nearer its own size and the guide reads smaller. Check C5.
5. The guide as good as the test beds, eyes included. Find where the app's guide loses quality (part sizes, scale, filtering, the eye parts) and fix it. Check C4.
6. A loading screen with a bar. Check C6.
7. The deploy check script, the frame checks, the tile audit, and the `verify:*` commands. Checks C1 to C6, C9, C10.

### Epic 2: games that say what they are

1. Give every game a kind, and every kind an icon family: counting is a pile of number blocks, letters are letter blocks, writing is a notepad with a traced line, and so on. Similar games look alike everywhere. Check C7.
2. A big skill label over each place and its games ("Learning to write", "Counting").
3. Audit each place's games. The cabin had a kite and other pictures on what are all tracing games: the pictures must say what the game is.

### Epic 3: a world to play in

1. Drag the guide and he flies across the map, then lands on the nearest trail.
2. The sled: tap it and ride down the hill.
3. The garden: pick the vegetables.
4. The ice: a pirouette on the pond.
5. Things that react when tapped: trees drop snow, lanterns swing, smoke puffs, doors open. Ornaments that feel round (3D-feeling art).
6. Replace the flat 2D critters (the mouse) with ones painted in the world's style.

Check C8 for all of them. The founder's polish list from Pillowfort (`docs/decisions.md`, 2026-12-05) feeds this epic.

### Then

A release from `dev` to `main`, the weekly full run, and only then a message to the founder that the build is ready to play.
