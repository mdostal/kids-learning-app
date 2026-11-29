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
- after one visit the app reloads and plays with the network off.

## Layout

- `src/core/`: plain TypeScript game logic with no Phaser import, so it is unit tested directly: `layout.ts` (1180x820 design size, 64 px touch minimum), `navigation.ts` (hub/world scene manager), `sound.ts` (no sound before first tap, mute), `walk.ts`, `worlds.ts` (world registry: add a world here).
- `src/core/lines.ts`: the spoken-line system (catalog, `LinePlayer`, placeholder TTS voice, recorded-clip voice). `src/content.ts` bundles `content/lines/*.json` and has the `line('id')` / `lineGroup('prefix.')` helpers scenes use. `src/core/palette.ts`: the default look's colors from `docs/art/palette.json`.
- `src/scenes/`: Phaser scenes. `BootScene` loads the default-look SVGs from `docs/art/` (`textures.ts`), `HubScene` and `WorldScene` share `WalkScene` (tap or drag to walk, tappable spots with at least 64 px hit areas), `UiScene` is the always-on-top mute button.
- `src/pwa.ts`, `vite.config.ts`: vite-plugin-pwa (Workbox `generateSW`) precaches the whole build so it runs offline.
- `tests/unit/` (Vitest, jsdom), `tests/e2e/` (Playwright smoke), `tests/media/` (PR media capture).
- `docs/art/`: the one default look (Nubbin the guide, world props, palette, style sheet). The game loads these files directly; see `docs/art/README.md`.
- `docs/media/`: screenshots and a short recording of the current build.

## Spoken lines

Every word the app says is in `content/lines/*.json`:

```json
{ "lines": { "welcome": { "text": "Hi! I'm Nubbin..." } } }
```

A line's id is `<file>.<key>` (`guide.welcome`). In a scene, speak it with `this.say(line('guide.welcome'))`, or pick one of a group of variants with `this.svc.lines.sayOneOf(lineGroup('guide.hello.'))`. Lines can also be named as data (a world's `arriveLine`). Keep lines short (20 words max) and never show the text on screen.

The unit tests fail if a line id used in `src/` is missing, if a line in `content/lines` is never spoken, or if a file is malformed. To re-voice a line later, add `"audio": "voice/<name>.mp3"` next to its text and put the clip in `public/voice/`; it plays instead of the placeholder text to speech.

## Installing on a tablet

Serve the build over HTTPS (service workers need a secure origin, except on `localhost`), open it in Safari or Chrome, then "Add to Home Screen". It opens fullscreen in landscape and works offline from then on. Capacitor wrapping comes later (README).
