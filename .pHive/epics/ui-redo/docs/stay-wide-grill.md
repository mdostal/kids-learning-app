# Grill Record — ui-redo, stay wide (t-125)

**Source draft:** .pHive/epics/ui-redo/docs/stay-wide-design.md
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** absent (heuristic pass)
**round_number:** 1
**unresolved_count:** 9
**Generated:** 2026-12-29T03:01:07Z

## Summary

- Vocabulary mismatches: 1 finding
- Hidden assumptions: 5 findings
- Unresolved tensions: 2 findings
- Convention violations: 1 finding
- Posture mismatches: clean

## Vocabulary mismatches

- **V1** — "Wide" means the window in "Words" and the screen in "Which way".
  - Draft: "While wide, the angle the browser drew at is remembered"
  - Question for planner: a half-screen window on an upright tablet is wide too. Is its angle remembered?

## Hidden assumptions

- **H1** — A drag keeps its start as an event. `studioRack.ts` stores the press event and subtracts later.
  - Draft: "its page place hardly moves: a carry goes on"
  - Why this matters: after a turn, the old event's glass place read with the new turn is somewhere else, and the piece jumps across the table.
  - Question for planner: when is the start turned into a page place?
- **H2** — The stood-up sheet "stays so until it is closed", with no word on who ends it.
  - Why this matters: the sheet is one element hidden and shown again; left marked, the next gate opens a quarter turn off.
  - Question for planner: what clears it on every way of closing?
- **H3** — Points inside a stood-up sheet are not turned, but `pagePoint` turns every point.
  - Why this matters: the testers' drawing canvas is in such a sheet.
  - Question for planner: how does the one place know?
- **H4** — `pointer: coarse` is taken to mean "a tablet in hand". With a mouse or a trackpad cover some tablets report a fine pointer.
  - Question for planner: what does a child then see upright?
- **H5** — Phaser reads its box at the next frame after a resize, and may hear the resize before the page has turned.
  - Question for planner: what keeps the order?

## Unresolved tensions

- **U1** — "Not do the flippity-floppity" against browsers that turn the screen themselves. The system plays its own turning movement, and the page can only end up where it was.
  - Question for planner: is that accepted, and is it told?
- **U2** — Locking the iPad's screen keeps the picture still, but a lock taken at the wrong moment keeps it upside down.
  - Draft: "so it never holds the picture upside down"
  - Question for planner: what lets go of it, and what if it never compiles or is never granted?

## Convention violations

- **C1** — Decisions and docs say plainly what nobody has checked. The draft's platform list reads as fact for devices nobody has held.
  - Convention: docs/ios.md ("Not looked at on an iPad")
  - Question for planner: which lines are unverified?

## Posture mismatches

Clean.
