# Grill Record: ui-redo, loading screen

**Source draft:** .pHive/epics/ui-redo/docs/loading-screen-design.md
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** absent (heuristic pass)
**round_number:** 1
**unresolved_count:** 0 (7 raised, all answered below)
**Generated:** 2026-12-28T21:20:00-05:00

## Summary
Vocabulary: 1. Hidden assumptions: 3. Unresolved tensions: 2. Convention violations: 1. Posture: clean.

## Vocabulary mismatches
- **V1** "Lantern" is the guide's name, the lights on his head and the lights on the sill. Which one does the test hook `.boot-lantern` mean? *Answer: the guide (his name is Lantern). It moves from the first frame.*

## Hidden assumptions
- **H1** "Paints on the very first frame": the built page has the stylesheet in the head, and a stylesheet in the head holds back the first paint. *Answer: true, so the build moves that one link to just after `#boot`; a unit test holds it.*
- **H2** "The clip starts from the same picture": the clip starts 120 ms after the map shows, over everything, and shows its poster (the LAST frame) until it plays. *Answer: the arrival waits until the window has grown, the clip stays unseen until it has a frame to show, and the grown window stays up until then (1.5 s at most). The poster is gone; nothing else used it, so 0.09 MB leaves the first download.*
- **H3** Container units everywhere: iOS 15 has none. *Answer: window units first, container units after; only a turned page on iOS 15 would be mis-sized.*

## Unresolved tensions
- **U1** "No invented wait" against a window that grows for 0.3 s. *Answer: the same 0.3 s today's fade takes; the map is running underneath and nothing waits for it. The design review's extra 400 ms hold is refused for this rule.*
- **U2** The view of the last pane is only whole at 0.94, and the game can come soon after. *Answer: accepted; the grown window shows the whole view again.*

## Convention violations
- **C1** The native side: Android 12 draws its own start screen on a white or black ground unless told, and the web view is white until the page paints. *Answer: both set to the start picture's navy.*

## Posture mismatches
Clean.
