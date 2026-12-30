## Work Report: Visual QA — t-126 loading screen
Against .pHive/design/loading-screen/brief.md ("Built" wins). Pictures and code read; tests not run. No wireframe PNG beyond round-1/v3 exports.

## Findings
Matches: guide at lower right, 25 em; four lanterns on a cream, wood-rimmed board; unlit small, dark and grey; lit about 1.37x (1.18 / .86), amber, glowing; thresholds .235/.47/.705/.94; panes TL, BR, BL, TR; first painted frame navy with the guide centred, room lights and guide hops over 0.8 s; window grows to the game rectangle in 0.3 s; no words or taps; inline block 36.9 KB (limit 40).
- `tools/boot/boot.css:.boot-frost, .boot-lit` vs `brief.md:Shared rules` — transitions .3 s, brief says .25 s ease-out. [severity: cosmetic]
- `tools/boot/boot.css:reduced motion` vs `brief.md:Contrast and accessibility` — halo breathes over 3 s, brief says 2.4 s. [severity: cosmetic]
- `tools/boot/boot.css:reduced motion` vs `brief.md:Contrast and accessibility` — the guide jumps to the right-hand place under the navy cover, so it does not stay where the native picture shows it. [severity: cosmetic]
- `tools/boot/boot.css:.boot-frost` vs `brief.md:Built` ("Panes clear") — the lower-left clear is not visible (1.02:1). [severity: significant]

## Changes Made
None (QA pass).

## Remaining Issues
- The brief's older C text (waving guide, sill lantern, pips) is superseded but still in the file.
- White before 273 ms in new-start.png is the browser before the page; the match with the native start picture was not checked on a device.
- Phone hand-over with the layered stand-in not confirmed (see the ui-audit report).
- The brief records that the builder took touchpoints 1 and 2 (choosing, sign-off); no person has signed off.

## Summary
The build follows the Built section closely; one reveal is weaker than designed.
Verdict: fidelity-acceptable
