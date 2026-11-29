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

The smoke tests build the app, serve it with `vite preview` on port 4173 and check, at tablet landscape size (1180x820) with touch input:

- the hub loads with no errors and no audio created before the first tap;
- the first tap unlocks sound; the mute button toggles and is remembered;
- tapping the door walks the guide there and enters the stub world; the house door goes home;
- the web manifest is landscape/fullscreen and its icons exist;
- after one visit the app reloads and plays with the network off, including earning and saving a star;
- a star earned in a world is saved and still there after a reload; the sticker book opens, shows it, and blocks taps to the world;
- the grown-up gate (hold 3 seconds, then a sum), the Easy/Hard switch, the sound setting and reset progress (`tests/e2e/progress.spec.ts`);
- the Hanukkah door, and each Hanukkah activity played to its star in Easy (menorah also in Hard), with hints on wrong taps and no star when closed early (`tests/e2e/hanukkah.spec.ts`).

## Layout

- `src/core/`: plain TypeScript game logic with no Phaser import, so it is unit tested directly: `layout.ts` (1180x820 design size, 64 px touch minimum), `navigation.ts` (hub/world scene manager), `sound.ts` (no sound before first tap, mute), `walk.ts`, `worlds.ts` (world registry: add a world and its 3 to 6 activity spots here), `progress.ts` (stars, stickers and mode, saved in `localStorage` under `kla.progress`), `gate.ts` (the grown-up gate: hold 3 seconds, then a sum).
- `src/core/lines.ts`: the spoken-line system (catalog, `LinePlayer`, placeholder TTS voice, recorded-clip voice). `src/content.ts` bundles `content/lines/*.json` and has the `line('id')` / `lineGroup('prefix.')` helpers scenes use. `src/core/palette.ts`: the default look's colors from `docs/art/palette.json`.
- `src/scenes/`: Phaser scenes. `BootScene` loads the default-look SVGs from `docs/art/` (`textures.ts`), `HubScene` and `WorldScene` share `WalkScene` (tap or drag to walk, tappable spots with at least 64 px hit areas), `UiScene` is the always-on-top HUD (sticker book, star counter, grown-ups padlock, mute), `StickerBookScene` is the sticker book that opens over the walk scenes.
- `src/core/hanukkah/`: the rules of the Hanukkah activities (`menorah.ts`, `dreidel.ts`, `latkes.ts`, `coloring.ts`), plain TypeScript, unit tested in `tests/unit/hanukkah.test.ts`. Each returns right / wrong-with-a-hint / done, so every activity has the same feedback loop.
- `src/scenes/activities/`: `ActivityScene` opens over a paused world when a star spot has a `game` (set in `worlds.ts`). It shows the activity view, speaks its instruction (tap Nubbin to hear it again), plays the gentle hint on a wrong tap, and on done shows a big star; tapping it (or the close button) goes back to the world, which awards the star only if the activity was finished. `layout.ts` holds every tap target so the e2e tests use the same numbers. Views set `data-menorah`, `data-dreidel`, `data-latkes` or `data-coloring` on `#game`, plus `data-activity` and `data-activity-done`.
- `src/parent/parentArea.ts`: the grown-ups' area, plain DOM and CSS (`#parent` in `src/style.css`), behind the gate: Easy/Hard, sound on/off, reset progress.
- `src/pwa.ts`, `vite.config.ts`: vite-plugin-pwa (Workbox `generateSW`) precaches the whole build so it runs offline.
- `tests/unit/` (Vitest, jsdom), `tests/e2e/` (Playwright smoke), `tests/media/` (PR media capture).
- `docs/art/`: the one default look (Nubbin the guide, world props, palette, style sheet). The game loads these files directly; see `docs/art/README.md`.
- `docs/media/`: screenshots and a short recording of the current build.

## Progress and the parent area

Everything the app remembers lives in this browser's `localStorage`: `kla.progress` (`{ v, mode, done: ["<world>/<activity>"] }`) and `kla.muted`. Nothing goes over the network. Bad or old data loads as a fresh start, never a crash. To start over while developing, open the padlock (top right), pass the gate and tap Reset progress twice, or clear site data.

Finishing an activity in a scene is one call: `this.svc.progress.complete(worldId, activityId)` (it returns false if the star was already earned). The HUD counter, the door stars and the sticker book read from `Progress`. The `#game` element carries `data-stars`, `data-stickers`, `data-book` and `data-parent` for the e2e tests.

## Spoken lines

Every word the app says is in `content/lines/*.json`:

```json
{ "lines": { "welcome": { "text": "Hi! I'm Nubbin..." } } }
```

A line's id is `<file>.<key>` (`guide.welcome`). In a scene, speak it with `this.say(line('guide.welcome'))`, or pick one of a group of variants with `this.svc.lines.sayOneOf(lineGroup('guide.hello.'))`. Lines can also be named as data (a world's `arriveLine`). Keep lines short (20 words max) and never show the text on screen.

The unit tests fail if a line id used in `src/` is missing, if a line in `content/lines` is never spoken, or if a file is malformed. To re-voice a line later, add `"audio": "voice/<name>.mp3"` next to its text and put the clip in `public/voice/`; it plays instead of the placeholder text to speech.

## Installing on a tablet

Serve the build over HTTPS (service workers need a secure origin, except on `localhost`), open it in Safari or Chrome, then "Add to Home Screen". It opens fullscreen in landscape and works offline from then on. Capacitor wrapping comes later (README).
