# Contributing to Ramble Hollow

Thank you for helping make **Ramble Hollow** a cozy, joyful, and 100% free learning world for kids ages 3–7!

## Non-Negotiable Principles

Before opening a pull request, please keep these rules top of mind — several of them are enforced automatically by our test suite:

1. **Zero Network, Zero Data Collection (`tests/unit/privacy.test.ts`):**
   - No `fetch()`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `window.open()`, `_blank`, or external URLs anywhere in `src/`.
   - No accounts, analytics, telemetry, ads, or in-app purchases. All child progress and artwork stay 100% on-device.
2. **Original Art, Voices, and Characters Only:**
   - Everything we ship is original. Never copy characters, logos, songs, or visual designs from existing shows or commercial apps.
3. **No Reading Required to Play:**
   - Every child-facing instruction is spoken aloud and shown visually with generous touch targets (`>= 64px`) and zero failure screens.
4. **Cultural Accuracy & Respect:**
   - Holiday and cultural activities (Christmas, Hanukkah, Kwanzaa, and future celebrations) must be fact-checked and documented in `docs/sources.md`.
5. **Grown-Up Gate:**
   - Settings, progress views, export/print actions, and parent tools must live behind the parent gate.

## Local Development Setup

**Prerequisites:** Node.js 20+ and npm.

```bash
git clone https://github.com/mdostal/kids-learning-app.git
cd kids-learning-app
npm install
npm run dev
```

Open `http://localhost:5173` in a desktop or tablet browser (landscape 1180×820 is the primary target).

### Helpful URL Flags (Dev / Preview Only)

- `?devmap=1` (or `?devEdit=1`) — Opens the **Interactive Dev Map Editor** at once (Shift+D toggles it): move, turn and resize trees, signs, games, friends and whole props; edit walk paths (add, drag, connect, cut, delete points; trace a drawing into a path); undo/redo; a "what changed" list; pins, drawings and screencaps. **Export** downloads a file that `npm run devmap:apply -- <file>` bakes into the source (see [tools/devmap/README.md](tools/devmap/README.md)).
- `?voiceStudio=1` — Opens the **Voice Studio**: record every spoken line into a voice set (yours, or a second reader's), see how each should be said, run and rerun sections (the full phonics set in teaching order), and export the takes for `tools/voice/import-takes.mjs` ([docs/voice-studio.md](docs/voice-studio.md)). `?soundAudit=1` opens the sound audit studio. `?voice=<set>` hears one voice set in the game.
- `?voice=device` — Switches spoken narration to the browser's native SpeechSynthesis API while authoring new lines before voice packs are rebuilt.
- `?quality=high|balanced|lite` — Tests the adaptive 3D/2.5D rendering tiers.

## Running Checks Before Opening a PR

All pull requests target the `dev` branch and must pass:

```bash
npm run typecheck    # Strict TypeScript check
npm run lint         # ESLint check
npm test             # 99 test suites / 1,578+ Vitest unit tests (including privacy & asset manifest checks)
npm run build        # Production Vite + PWA bundle + voice packing
```

For browser E2E tests (Playwright):

```bash
npx playwright test
```

## Ways to Contribute

- **Phonics, Word Lists & Curriculum Data:** Expand JSON word/number/sentence lists under `content/`.
- **New Activities & Accessibility:** Add or refine games in `src/core/activities/` and `src/scenes/activities/` with full Easy/Hard rules and unit tests.
- **Holiday & Cultural Worlds:** Propose new "Winter Around the World" or seasonal celebrations with verified references in `docs/sources.md`.
- **Localization & Voice Packs:** Help translate `content/lines/*.json` or contribute gentle voice recordings.
- **Performance & Low-End Tablet Support:** Optimize textures, memory, and 60 fps rendering on older tablets.

## Pull Request Process

1. Fork the repository and create your branch from `dev`.
2. Keep PRs focused and include unit tests for new rules or bug fixes.
3. Include before/after screenshots for any visual or layout change.
4. Ensure `npm run typecheck && npm run lint && npm test && npm run build` all pass cleanly.
5. **Keep the build story going:** after a look or UI change, or when an epic merges, run `npm run story:capture -- --label <name>` and `npm run story:spend`, and commit the changes in `docs/story/` (see `docs/story/README.md`).
