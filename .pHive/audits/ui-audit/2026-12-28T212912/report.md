## Design Review: loading screen as built (artifact_target: implementation)
Artifacts: tools/boot/boot.css, boot.html, src/ui/bootScreen.ts, src/core/boot.ts, tests/e2e/boot.spec.ts, the diff to origin/dev, shots. Tests were read, not run.

## Step notes
1. Accessibility: aria-hidden, no focusable parts, no flashing loop. Unlit lantern on cream 9.05:1, lit rim on cream 5.99:1 (lit glass alone 1.57:1; size, rim and glow carry it).
2. Animations: transform and opacity only; reduced-motion rules are in place.
3. UI design: clear count of four; one of the four pane reveals cannot be seen.

## Findings
- `src/scenes/lantern/villageFlyIn.ts:reduced path` — `onShown()` drops the boot screen while `cam.fadeIn(200, 255,255,255)` starts from solid white: navy room, white, map. [severity: significant] [domain: accessibility]
- `tools/boot/boot.css:.boot-frost` — Frost against the cleared lower-left snow measures 1.02:1 (median and 50th percentile, new-tablet-60.png): that third reveal looks like nothing happened. Top left is 1.61:1. [severity: significant] [domain: design]
- `tools/boot/boot.css:.boot-wall` — Wall fades in .24 s, window grows in .3 s; a navy rim shows round the view (new-fast-hand 5171 ms). [severity: cosmetic] [domain: motion]
- `src/core/boot.ts + boot.html` — Lantern 4 is at .94, reached in the last 2% of world loading, so "all full" is brief. No added wait is asked for. [severity: cosmetic] [domain: motion]
- `tools/boot/boot.css:reduced motion` — Covers the media query only, not the app's Calm setting: a Calm user still gets the hop and grow. [severity: cosmetic] [domain: accessibility]
- `src/ui/bootScreen.ts:classic look` — The window grows into the Lantern village even when the classic hub follows. [severity: cosmetic] [domain: design]

## Recommended Changes
- Reduced path: delete the `cam.fadeIn(ARRIVAL.reducedFadeMs, 255, 255, 255)` line, or fade from navy `(..., 26, 47, 78)`.
- `#boot .boot-frost { background: radial-gradient(circle at 50% 55%, #7f9fd0, #a9c2ea 70%, #e8f1ff); }` then re-run make-boot.py and re-measure.
- Cosmetics: see the polish audit.

## Remaining Questions
- new-phone-hand: the frames from 12216 to 13038 ms do not change, then the map cuts to another framing with the HUD at 13155 ms. The layered stand-in should zoom for 900 ms. Capture it again, and on origin/dev, before calling it right.

## Summary
The build does what was asked and fixes the earlier blocking items (lights tied to CSS, no zoom under reduced motion, halo breathes). Two local fixes remain. Accepted deviations (no invented wait, grown window on every tier) are not re-raised.

## Verdict
needs_optimization
