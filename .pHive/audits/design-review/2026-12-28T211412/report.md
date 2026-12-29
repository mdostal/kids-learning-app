## Design Review: loading screen, C2 "frosty window" (artifact_target: design)
Artifacts: design/loading-screen/brief.md, brand/brand-system.yaml, ideas1.png, ideas2.png, strip-b2.png, strip-c2.png, ideas/c2.html.
The already-planned C2 changes are not repeated. Checked against src/core/boot.ts, src/core/lantern/arrival.ts, src/ui/bootScreen.ts.

## Step notes
1. Accessibility: nothing is focusable or tappable, `aria-hidden` is right, no words, sound or flashing. The issues are under reduced motion.
2. Animations: the idle hop, halo and snow show life; progress timing and the hand-over need work.
3. UI design: C2 fits the felt, wood and lantern brand and is safe across screen shapes; the reveal is weak in the lower panes.
4. Synthesis: below.

## Findings
- `ideas/c2.html:pips and panes` — Real progress stops at .95 and jumps to 1 only at hand-over (boot.ts). The 4th lantern is set at .96, so it lights only as the screen fades: a child never sees "all full". [severity: blocking] [domain: motion]
- `ideas/c2.html:reduced-motion CSS` — `.boot-done .w` still scales 1.39 and moves; `transition-property:opacity` makes it snap there instantly. The brief says no zoom. [severity: blocking] [domain: accessibility]
- `ideas/c2.html:reduced-motion CSS` — `animation:none` on everything leaves the screen frozen for up to 30 s. The brief keeps a slow halo breathe. [severity: significant] [domain: accessibility]
- `ideas/c2.html:hand-over` — The window grows into the clip's first frame, but only the rich tier plays the clip. Lite plays 4 layers and reduced motion shows the landing still (arrival.ts), so both jump. [severity: significant] [domain: motion]
- `ideas/c2.html:hand-over` — The prototype starts the clip 350 ms after done. The app drops the boot screen after FADE_MS = 300 and nothing holds the arrival, so the full window has no time on screen and the clip can run underneath. [severity: significant] [domain: motion]
- `ideas/c2.html:script and .boot-bar` — Pips light by a JS class and `--p`; the app only sets `--boot-progress` (bootScreen.ts), so a straight copy never lights them. `.boot-bar` is an empty box unrelated to the pips. [severity: significant] [domain: design]
- `shots/strip-c2.png:lower panes` — Both lower panes show mostly bare snow, hardly different from frost, and the guide covers part of the 4th. Half of the four reveals look like nothing happened. [severity: significant] [domain: design]
- `ideas/c2.html:.q` — A .7 s frost transition and .4 s pip transition are longer than the brief's .25 s and lag the value on fast loads. [severity: cosmetic] [domain: motion]
- `ideas/c2.html:inline data` — The file carries an unused lamp image and an overridden first guide image; with them it cannot meet the 40 KB limit. [severity: cosmetic] [domain: design]

## Recommended Changes
- Light lanterns at .2, .45, .7, .95. Clear pane k over the span ending at its lantern's threshold, so pane and lantern finish together.
- Reduced motion: add `.boot-done .w{transform:none}`; cross-fade only.
- Reduced motion: exempt the halo from `animation:none`; breathe opacity .7 to 1 over 2.4 s on `.boot-lantern` or its halo.
- Window zoom only when the clip path will play (rich tier, motion on, village look). Lite, reduced and classic: plain 300 ms cross-fade.
- At done: show all four lit and clear for 400 ms, then hand over. Start the arrival only after that (bootScreen.ts gives a callback; raise the removal delay to match).
- Drive pips and panes from `--boot-progress` with CSS `clamp` only. Put `.boot-bar` around the four pips and keep `.boot-lantern` moving from the first frame.
- Re-crop the window picture so a house or lit windows sit in each lower pane; keep the guide outside pane 4's centre.
- Set frost and pip transitions to .25 s ease-out. Delete the unused and overridden images and check the inline total is under 40 KB.

## Remaining Questions
- Is up to 400 ms of extra wait acceptable for showing the full window? (Recommended: yes.)
- A stalled or failed load leaves the screen idling with no next step, as today. In scope now or later?

## Summary
C2 is a sound direction: warm, on brand, countable by a non-reader and safe on any screen shape. It is not ready to build as prototyped: the finished state is never seen and reduced motion still jumps. All fixes are local; no re-scope is needed.

## Verdict
needs_revision
