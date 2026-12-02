# Developing

Build and test on dragon through Pantheon only, never on the founder's Mac (see README).

Needs Node 22+ and npm. Playwright's Chromium is used for the smoke tests (`npx playwright install chromium` if it isn't cached).

## Commands

| What | Command |
| --- | --- |
| Install | `npm ci` |
| Dev server (hot reload, LAN visible for a tablet) | `npm run dev` |
| Production build (`dist/`) | `npm run build` |
| Serve the build (service worker active) | `npm run preview` |
| All tests: unit + smoke | `npm test` |
| Unit tests only (Vitest) | `npm run test:unit` |
| Smoke tests only (Playwright, builds first) | `npm run test:e2e` |
| Lint | `npm run lint` |
| Type check | `npm run typecheck` |
| Lint + types + all tests | `npm run check` |
| Re-capture PR screenshots and recording (1180x820) | `npm run screenshots` |
| Re-render PWA icons from `public/icons/icon.svg` | `node scripts/make-icons.mjs` |
| Re-render Android and iOS icons and launch screens | `node scripts/make-native-icons.mjs` |
| Android debug APK (`build/android/`) | `bash scripts/android-build.sh` |
| Android signed release AAB + APK | `bash scripts/android-build.sh release` (docs/android.md) |

The e2e run uses 6 workers at a time (set `E2E_WORKERS=<n>` to change it). Each worker is a Chrome drawing in software, so on a busy machine more of them slow every test until walks and fades time out; 6 finish the suite as fast as 16.

The smoke tests build the app, serve it with `vite preview` on port 4173 (set `E2E_PORT=4391` or any free port if 4173 is taken, e.g. `E2E_PORT=4391 npm run test:e2e`) and check, at tablet landscape size (1180x820) with touch input:

- the hub loads with no errors and no audio created before the first tap;
- the first tap unlocks sound; the mute button toggles and is remembered;
- tapping the door walks the guide there and enters the Letter Garden; the house door goes home;
- the web manifest is landscape/fullscreen and its icons exist;
- after one visit the app reloads and plays with the network off, including earning and saving a star;
- a star earned in a world is saved and still there after a reload; the sticker book opens, shows it, and blocks taps to the world;
- the grown-up gate (hold 3 seconds, then a sum), the Easy/Hard switch, the sound setting and reset progress (`tests/e2e/progress.spec.ts`);
- the Christmas world: all five activities played to the end in Easy (one star and sticker each), a wrong answer giving a spoken hint then a glow, switching to Hard at the activity, and closing early without a star (`tests/e2e/christmas.spec.ts`);
- the Hanukkah door, and each Hanukkah activity played to its star in Easy (menorah also in Hard), with hints on wrong taps and no star when closed early (`tests/e2e/hanukkah.spec.ts`);
- the Kwanzaa world: all four activities played to the end in Easy, a candle out of turn giving a spoken hint then the black candle glowing, the bead pattern switched to Hard and closed early without a star (`tests/e2e/kwanzaa.spec.ts`);
- the Letter Garden: all six activities played to the end in Easy (one star and sticker each); a spin block turning and locking on its letter, a finished word giving the check and a point per letter; a block left on a wrong letter giving its sound, then the letter glowing on the sign; Hard blocks carrying all 26 letters and Easy only a few; a wrong letter on the wheel giving a hint and filling nothing; and closing early without a star (`tests/e2e/letters.spec.ts`).
- Counting Cove: all six activities played to their star in Easy across both zones (one sticker each, the spoken done lines heard); a crab counting once; the hop-in story counting its hops, a wrong number giving the hint and a right one a point; and each activity closed early without a star (`tests/e2e/numbers.spec.ts`).
- Cloud Meadow: all five activities played to their star in Easy (one sticker each, the spoken done lines and "saved" heard); tapping a page before picking a crayon asks for one, and a finished page lands in My pictures (IndexedDB); free draw's clear asks first and only clears on yes; and each activity closed early without a star (`tests/e2e/calm.spec.ts`).
- K4 foundation: Dec 10 starts on Winter Lane with snow and June on Learning Lane (Jan 6 still winter, Jan 7 not); the map opens and closes, walks to a near place, jumps to a far one and from inside a world, and a closed place keeps you in the hub; one child gets no picker, two children get the picker and the tapped badge becomes the player; the Progress page per child; a grown-up adds a named child (`tests/e2e/foundation.spec.ts`).
- the holiday finds: each world's second zone through its arrow sign and back, all six finds played to their star in Easy, today's gelt layout matching the seeded rules, a dreidel tapped as gelt giving its hint, and Hard for the harvest sort, the hidden corn family, the counted ornaments and the pinecone pairs, and the "My finds" shelf (a collected coin is on it after a reload, a dreidel never is, an empty shelf says so) (`tests/e2e/finds.spec.ts`).

## Layout

- `src/core/`: plain TypeScript game logic with no Phaser import, so it is unit tested directly: `layout.ts` (1180x820 design size, 64 px touch minimum), `navigation.ts` (hub/world scene manager), `sound.ts` (no sound before first tap, mute), `walk.ts`, `worlds.ts` (world registry: add a world and its 3 to 6 activity spots here), `progress.ts` (stars, stickers and mode, saved in `localStorage` under `kla.progress`), `gate.ts` (the grown-up gate: hold 3 seconds, then a sum).
- Letter Garden (spelling, PANT-1548): rules in `src/core/activities/letters/` (no Phaser, unit tested), views in `src/scenes/activities/letters/`. Words are JSON in `content/words/` (`cvc.json`, `four.json`, `holiday.json`; each word names its picture) and each activity's levels are in `content/letters/levels.json` (Easy starts at level 1, Hard at the last level). Letters are drawn from stroke data in `content/letters/print.json` (`src/core/letters/strokes.ts`), not a font. To add a word, add it to a word list with a picture key: an SVG in `docs/art/` imported in `src/scenes/textures.ts` and listed in `docs/art/README.md`. Then add the spoken word to `content/lines/words.json` (`words.<word>`), plus `words.meaning.<word>` and a docs/sources.md row for a holiday word.
- Counting Cove (numbers, PANT-1549): rules in `src/core/activities/numbers/` (`games.ts` the six games, `hop.ts` the hop-counting engine: a story of start, change and answer for add or take, `levels.ts` reading `content/numbers/levels.json`; Easy starts at level 1, Hard at the last). Unit tests `tests/unit/numbers.test.ts` check every level's problems stay in range, right / wrong / hint, and points. Views in `src/scenes/activities/numbers/` (`CountTapView`, `MatchAmountView`, `TenFrameView`, `MoreOrLessView`, `HopView` for both hop in and fly away), with shared drawing in `kit.ts` (numerals with dots, the answer button row) and every tap target in `layout.ts` (Phaser-free). Spoken lines are `content/lines/cove.json` plus the counting words in `numbers.json`. The views set `data-count`, `data-story` (`op:start:change`), `data-critters`, `data-seated` and `data-nets` on `#game`. PR screenshots: `npx playwright test --config playwright.media.config.ts tests/media/numbers.spec.ts` writes `docs/media/numbers-*.png` and `numbers.webm`.
- Cloud Meadow (calm, PANT-1550): the paint engine `src/core/activities/paint.ts` (one region format and fill page for every coloring page in the app, plus the free-draw canvas model); rules in `src/core/activities/calm/` (`coloring.ts` and the 20 pages in `pages.ts`, `draw.ts` free draw, `trace.ts` mazes, `dots.ts` dot to dot and its pictures, `memory.ts`, `levels.ts` reading `content/calm/levels.json`; Easy starts at level 1, Hard at the last). Unit tests `tests/unit/calm.test.ts`: every part and dot is at least its level's touch size, mazes have exactly one path, memory layouts are solvable, and right / wrong / hint / points for each. Views in `src/scenes/activities/calm/` (`CalmColoringView`, `FreeDrawView`, `MazeTraceView`, `DotToDotView`, `MemoryView`), shared drawing and `savePicture` in `kit.ts`, every tap target in `layout.ts` (Phaser-free). Spoken lines are `content/lines/calm.json`, plus `maker.saved` / `maker.full` and the counting and letter words. Pictures are saved with `pictures.save('calm/<activity>', ..., paint)` (a `Painting`: page and fills, or marks) and shown by name in the grown-ups' area. The views set `data-page`, `data-crayon`, `data-picture`, `data-brush`, `data-size`, `data-overlay`, `data-marks`, `data-maze`, `data-line`, `data-dots`, `data-picture-done`, `data-cards`, `data-open` and `data-matched` on `#game`. PR screenshots: `npx playwright test --config playwright.media.config.ts tests/media/calm.spec.ts` writes `docs/media/calm-*.png` and `calm.webm`.
- `src/core/lines.ts`: the spoken-line system (catalog, `LinePlayer`, placeholder TTS voice, recorded-clip voice). `src/content.ts` bundles `content/lines/*.json` and has the `line('id')` / `lineGroup('prefix.')` helpers scenes use. `src/core/palette.ts`: the default look's colors from `docs/art/palette.json`.
- `src/scenes/`: Phaser scenes. `BootScene` loads the default-look SVGs from `docs/art/` (`textures.ts`), `HubScene` and `WorldScene` share `WalkScene` (tap or drag to walk, tappable spots with at least 64 px hit areas), `UiScene` is the always-on-top HUD (sticker book, star counter, grown-ups padlock, mute), `StickerBookScene` is the sticker book that opens over the walk scenes.
- `src/scenes/activities/`: the activity panel (`ActivityScene`: spoken instructions and replay, Easy/Hard, hint then glow, the end star) and one view per activity kind. Their rules live Phaser-free in `src/core/activities/` (`rules.ts` shared, plus `decorate`, `count`, `presents`, `maze`, `coloring`, and for Kwanzaa `kinara`, `harvest`, `pattern`) and are unit tested in `tests/unit/christmas.test.ts` and `tests/unit/kwanzaa.test.ts`. The coloring view picks its page, crayons and lines by world (`COLORING_PAGES` in `coloring.ts`). Lines every activity shares (Easy, Hard, "Yes!") are in `content/lines/activity.json`. To add an activity kind: a rule class, a view, and an entry in `VIEWS` and `ActivityKind`.
- Zones and finds: a world can have more zones (`zones` in `worlds.ts`, scene `world:<world>:<zone>`, arrow signs bottom right and bottom left). The walk-and-collect finds share one engine: rules `src/core/activities/finds/` (`collect.ts` the game, `daily.ts` the field and the seed from the local date plus a fixed child id, `holiday.ts` the six finds' levels; unit tests `tests/unit/finds.test.ts`) and view `CollectView` with one small spec per find in `FindsViews.ts`. Each basketed find is recorded for the "My finds" shelf (`src/core/finds.ts`: `SHELF`, `shelfItem`; `Progress.addFind`), which the sticker book shows behind its basket tab. PR screenshots: `npx playwright test --config playwright.media.config.ts tests/media/finds.spec.ts` writes `docs/media/finds-*.png`.
- Decorating (K2): the decorate engine and its six activities. Rules `src/core/activities/maker/` (`board.ts` the board, undo, goals and the 5-piece done rule; `steps.ts` the guided steps: house shapes, snow stack, Kwanzaa symbol order; `levels.ts` each activity's levels and trays; unit tests `tests/unit/maker.test.ts` and `tests/unit/decorate-layout.test.ts`). Views `src/scenes/activities/maker/`: `DecorateEngine` (tray, toolbar, camera, My pictures, done), one view per activity (`TrimTreeView`, `GingerbreadView`, `HanukkahWindowView`, `KwanzaaTableView`, `StickerSceneView`, `SnowFriendView`), `pieces.ts` (drawing every sticker in palette colors), `stages.ts` (the backgrounds) and `layout.ts` (every tap target, Phaser-free). Saved pictures: `src/core/pictures.ts` (IndexedDB `kla-pictures`, at most 30). The engine sets `data-pieces` and `data-picture` on `#game`. E2e: `tests/e2e/decorate.spec.ts`; PR screenshots: `npx playwright test --config playwright.media.config.ts tests/media/decorate.spec.ts` writes `docs/media/decorate-*.png`.
- `src/core/hanukkah/`: the rules of the Hanukkah activities (`menorah.ts`, `dreidel.ts`, `latkes.ts`, `coloring.ts`), plain TypeScript, unit tested in `tests/unit/hanukkah.test.ts`. They return a `Feedback` (`src/core/activity.ts`: right / wrong-with-a-hint / done / ignored); the panel's `react()` turns it into sound, hint and wiggle. Their views (`MenorahView`, `DreidelView`, `LatkesView`, `HanukkahColoringView`) run in the same panel: they speak in steps through `start()`, `instruct()` (the guide button repeats it) and `sayThen()` (a step that always runs after its line), and `layout.ts` holds their tap targets so the e2e tests use the same numbers. They set `data-menorah`, `data-dreidel`, `data-latkes` or `data-coloring` on `#game`.
- `src/parent/parentArea.ts`: the grown-ups' area, plain DOM and CSS (`#parent` in `src/style.css`), behind the gate. Settings: the children (up to 4; add, pick, remove) and the chosen child's badge, name, age band, print or cursive, Easy/Hard, hand and fewer animations; sound on/off; reset progress (current child only); saved pictures. The Progress page (`data-parent="progress"`) lays out `childReport()` from `src/core/report.ts`: per place, stars, activities at their top level and the last day played; per skill, the level in words and what was practiced recently.
- Foundation (K4): `src/core/places.ts` (the hub's ten places in two lanes, which are open, the winter season Dec 1 to Jan 6, where Nubbin starts, the picture map's layout), `src/core/skills.ts` (each activity kind's skill and level count, the band start level, the adapting rule, levels in words). Scenes: `MapScene` (the map button in the top bar; tapping a place walks Nubbin there in the hub, jumps there when it is more than a screen away or from anywhere else), `WhoScene` (the badge picker at launch when more than one child plays). E2e: `tests/e2e/foundation.spec.ts`; PR screenshots: `npx playwright test --config playwright.media.config.ts tests/media/foundation.spec.ts` writes `docs/media/k4-*.png`.
- `src/pwa.ts`, `vite.config.ts`: vite-plugin-pwa (Workbox `generateSW`) precaches the whole build so it runs offline.
- `tests/unit/` (Vitest, jsdom), `tests/e2e/` (Playwright smoke), `tests/media/` (PR media capture).
- `docs/art/`: the one default look (Nubbin the guide, world props, palette, style sheet). The game loads these files directly; see `docs/art/README.md`.
- `docs/media/`: screenshots and a short recording of the current build.

## Progress and the parent area

Everything the app remembers lives in this browser's `localStorage`: `kla.progress` and `kla.muted`. `kla.progress` is version 2: `{ v: 2, current: "c1", children: [{ id, badge, name?, band, style, mode, hand, calm, done: ["<world>/<activity>"], skills: { "<world>/<activity>": { level, best, rounds, since, day } }, finds }] }`. A version 1 save (`{ v: 1, mode, done, finds }`) loads as the first child, keeping its stars, finds and mode. Scenes only see the current child (`progress.totalStars`, `progress.level(...)`, `progress.recordRound(...)`). Nothing goes over the network. Bad or old data loads as a fresh start, never a crash. To start over while developing, open the padlock (top right), pass the gate and tap Reset progress twice, or clear site data.

Finishing an activity in a scene is one call: `this.svc.progress.complete(worldId, activityId)` (it returns false if the star was already earned). The HUD counter, the door stars and the sticker book read from `Progress`. The `#game` element carries `data-stars`, `data-stickers`, `data-book`, `data-book-page`, `data-finds`, `data-parent`, `data-map`, `data-who`, `data-season` and `data-scroll` for the e2e tests.

## Spoken lines

Every word the app says is in `content/lines/*.json`:

```json
{ "lines": { "welcome": { "text": "Hi! I'm Nubbin..." } } }
```

A line's id is `<file>.<key>` (`guide.welcome`). In a scene, speak it with `this.say(line('guide.welcome'))`, or pick one of a group of variants with `this.svc.lines.sayOneOf(lineGroup('guide.hello.'))`. Lines can also be named as data (a world's `arriveLine`). Keep lines short (20 words max) and never show the text on screen.

The unit tests fail if a line id used in `src/` is missing, if a line in `content/lines` is never spoken, or if a file is malformed. To re-voice a line later, add `"audio": "voice/<name>.mp3"` next to its text and put the clip in `public/voice/`; it plays instead of the placeholder text to speech.

## Installing on a tablet

- **Android app:** `bash scripts/android-build.sh` on dragon builds `build/android/kids-learning-app-debug.apk`; install it with `adb install -r` or by opening the file on the tablet. Release builds, signing and Play: docs/android.md.
- **iPad app:** needs a Mac with Xcode and the founder's Apple account; the two paths (his Mac, or CI with an App Store Connect API key) are in docs/ios.md.
- **PWA:** serve the build over HTTPS (service workers need a secure origin, except on `localhost`), open it in Safari or Chrome, then "Add to Home Screen". It opens fullscreen in landscape and works offline from then on.

Store listings, the kids-category checklist and the privacy policy: docs/store.md. PR screenshots: `npx playwright test --config playwright.media.config.ts tests/media/store.spec.ts` writes `docs/media/store-*.png`. The native projects are `android/` and `ios/` (Capacitor 8, `capacitor.config.ts`); `npx cap sync` copies `dist/` into them. `src/native.ts` is the only code that knows it runs in the app (native speech; no service worker there).
