# Decisions

- 2026-11-28: stack TypeScript + Vite + Phaser 3, PWA first, Capacitor for tablets (spec recommendation).
- 2026-11-29 (PANT-1542): scaffold keeps the README stack unchanged. Phaser is pinned to 3.x (`^3.90.0`) because npm's `latest` is now Phaser 4 and the spec says Phaser 3. PWA via vite-plugin-pwa (Workbox generateSW). Tests: Vitest for logic, Playwright for the smoke and offline checks against the production build. Scaffold art and sounds are drawn/synthesized in code (original placeholders, no asset files). Phaser's own audio is off; `SoundGate` creates the AudioContext only on the first tap.
