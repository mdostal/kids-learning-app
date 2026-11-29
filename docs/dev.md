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
- `src/scenes/`: Phaser scenes. `BootScene` draws the placeholder art in code, `HubScene` and `WorldScene` share `WalkScene` (tap or drag to walk, tappable spots with at least 64 px hit areas), `UiScene` is the always-on-top mute button.
- `src/pwa.ts`, `vite.config.ts`: vite-plugin-pwa (Workbox `generateSW`) precaches the whole build so it runs offline.
- `tests/unit/` (Vitest, jsdom), `tests/e2e/` (Playwright smoke), `tests/media/` (PR media capture).
- `docs/media/`: screenshots and a short recording of the current build.

## Installing on a tablet

Serve the build over HTTPS (service workers need a secure origin, except on `localhost`), open it in Safari or Chrome, then "Add to Home Screen". It opens fullscreen in landscape and works offline from then on. Capacitor wrapping comes later (README).
