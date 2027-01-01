# Grill Record — open-world, a building answers like its sign (ow-15)

**Source draft:** `.pHive/epics/open-world/docs/buildings-design.md` (draft 1)
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** absent (heuristic pass)
**round_number:** 1
**unresolved_count:** 7
**Generated:** 2027-01-01T11:10:00-06:00

## Summary
- Vocabulary mismatches: 1 finding
- Hidden assumptions: 3 findings
- Unresolved tensions: 2 findings
- Convention violations: 1 finding
- Posture mismatches: clean

Code was read, and the tap areas were read from the running game. The pass was run by the planner itself, not by a second agent.

## Vocabulary mismatches
- **V1** — "Building" covers books, blocks, a log and a letter box. `HOME_HOUSES` also feeds the dusk windows (`homeToys.ts`), the village story (`storyStage.ts`, first `house`) and the lamplight.
  - Question for planner: what do those readers do with a house that has no window and is not a house?

## Hidden assumptions
- **H1** — The draft assumes it is clear which sign the big books in the north-west belong to. Books could mean Reading.
  - Evidence: the Reading Cabin's sign stands at (-1210, 1230); the books stand at y -230 to 770, beside the Writing sign at (-600, 760), and the path to their little door starts there.
  - Question for planner: which card opens, and why would a child expect it?
- **H2** — The draft assumes the second cottage is the Dress-up House.
  - Evidence: one sign stands by the two, and the trail has a stop at the door of the upper one.
  - Question for planner: is a door that opens the neighbour's card better than one that does nothing?
- **H3** — The draft assumes the moved firs are in view from their trail stop.
  - Evidence: `worldThings.test.ts` asks that of every thing; the painted clump is about 400 painting px from the old spot.
  - Question for planner: what if it is not in view?

## Unresolved tensions
- **T1** — A hold that begins on a building does not walk the guide (`POINTER_DOWN` returns when something is under the finger). More buildings mean more places where a hold does not scroll the land.
  - Question for planner: is that accepted?
- **T2** — A lift after a walk opens nothing, yet a small finger slides a little in an ordinary tap. And signs have the same fault as houses.
  - Question for planner: how far must the finger have gone, and does the rule cover the signs?

## Convention violations
- **C1** — "Cleanup means improve, not remove" (founder, 12-25). Three tap areas are taken away.
  - Question for planner: what does a child lose?

## Posture mismatches
- No findings.
