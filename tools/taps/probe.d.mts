/** Types for tools/taps/probe.mjs (used by tests/e2e/layout.spec.ts, through the layout probe). */
/** Install the tap sweep's probe: sets `window.__klaTapSweep` (so the game is on `window.__klaGame`) and `window.__tapProbe`. Hand it to `addInitScript`. */
export function installTapProbe(opts?: { tappable?: string }): void;
