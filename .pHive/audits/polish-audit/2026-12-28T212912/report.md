## Polish audit: loading screen (t-126)
Built on: .pHive/audits/ui-audit/2026-12-28T212912/report.md (verdict: needs_optimization). Animations pass, then ui-designer synthesis. All low effort (CSS only). Re-run make-boot.py after editing.

## Opportunities, best first
1. Lanterns pop as they light (the reward a non-reader notices).
`#boot .boot-lit { transform: scale(calc(.6 + .4 * clamp(0, (var(--boot-progress, 0) - var(--at)) * 1000 + 1, 1))); transition: opacity .2s ease-out, transform .35s cubic-bezier(.34, 1.56, .64, 1); }`
Reduced motion: `#boot .boot-lit { transform: none; transition-property: opacity; }`
2. Frost that visibly leaves.
`#boot .boot-frost { background: radial-gradient(circle at 50% 55%, #7f9fd0, #a9c2ea 70%, #e8f1ff); transition: opacity .25s ease-out; }`
3. No navy rim in the hand-over (wall leaves as the window arrives). Place after the shared .boot-done rule.
`#boot.boot-done .boot-wall { transition: opacity .2s ease-in .1s; }`
4. Frost lifts instead of only fading: `#boot .boot-frost { transform: scale(calc(1 + .08 * clamp(0, 1 - (var(--at) - var(--boot-progress, 0)) / .235, 1))); transition: opacity .25s ease-out, transform .25s ease-out; }` Reduced: `transform: none`.
5. Earlier lights so the full board is seen without any added wait: --at .22/.44/.66/.88 (pane divisor .22); update boot.spec.ts.

## Not recommended
More moving things, sound or an extra hold: the screen is calm and the founder rules out invented waits.

## Summary
Five opportunities, all low effort; 1 to 3 are worth doing now.
Verdict: opportunities_identified
