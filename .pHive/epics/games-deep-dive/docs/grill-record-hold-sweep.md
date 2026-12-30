# Grill Record — the held-press sweep (story 02b)

**Source draft:** `.pHive/epics/games-deep-dive/docs/hold-sweep-design.md` (draft 1)
**CONTEXT.md substrate:** absent (reduced fidelity). The draft was read against the code on dev `4aafa13c` (`tools/taps`, `tools/motion`, `tools/guess`, `src/scenes/askCard.ts`, `src/main.ts`) and `docs/decisions.md`.
**round_number:** 1
**unresolved_count:** 9
**Generated:** 2026-12-26T09:20:00-06:00

Findings only. Each ends with the question the planner has to answer.

## Vocabulary mismatches

**V1. "Finding" and "failure".** The draft says "finding" for a difference between two tries, and "a known list, exact, as in the guess sweep". The guess sweep's list is `known-failures.json` and its lines are checks that fail. The tap sweep and the motion sweep have no known list at all (`grep known tools/taps tools/motion tools/layout`: nothing). Which word does this tool use, and is its list a list of faults, or of differences that include harmless ones?

**V2. "Thing".** Section 2 says "one thing a child can press"; section 3 says the things come from the tap probe. The probe lists what is interactive in Phaser and the DOM, by name. A whole-screen catcher (the card's shade, the fault we had) is skipped by the tap sweep on purpose (docs/dev.md: "Skipped on purpose: whole-screen catchers"). Is a catcher a "thing" here? If the sweep inherits the tap sweep's skips it cannot see the lift that closed the name card, only its effect.

## Hidden assumptions

**H1. A seeded game.** Section 6 says the comparison "must use a seeded game". Nothing in `src/main.ts` or the test hooks sets a seed (`__klaOpenGame` opens a game; there is no `__klaSeed`). The guess sweep plays real rounds as they come. What makes the quick try and the held try start from the same round?

**H2. The motion sweep's way in is enough.** `openGame` in `tools/motion/sweep.mjs` opens a game with the listening wait off and nothing else. After the first try the game has moved on (a right answer starts the next round; a wrong one changes the try count). The draft's "again" try assumes what the quick try opened can be closed "the way a child would". For an answer tile there is nothing to close. What is the "again" try for a thing that opens nothing?

**H3. 150 ms is the right hold.** The live checks used 150, 150 and 300 ms and the test in `writing.spec.ts` uses 40, 150 and 400. Some handlers may act on a hold length (a long-press, a drag threshold). One length cannot tell "acts on any lift" from "acts on a long hold". Is one length enough, and which?

**H4. The fault is only "open on press, close on lift".** The triage title also says "answered". A press that opens a question and a lift that lands on the answer under the finger would answer it. That needs a thing that appears under the finger, not just one that disappears. Does the comparison see an answer given by the lift (a round judged) as well as a card closed?

**H5. A browser sweep is the only way to find them.** The code has 90 lift handlers that are not on a game object (`'pointerup'` or `POINTER_UP` on the scene's input), 25 on game objects, and 115 press handlers. The name card's fault was a shade acting on any lift, visible by reading `askCard.ts`. A list of every lift handler, each either through a shared press helper or on a list with its reason, is cheap and complete, and the founder said most of this can be done "heuristically". Why is the reading of the code not part of the tool?

## Unresolved tensions

**T1. Run time against coverage.** Section 6 admits three tries a thing triples a sweep that already takes over two hours, then says screens "can sample". The goal in section 1 is "every such place". Which wins, and what is the run a reviewer makes on a pull request?

**T2. Fixing in a tool story.** Section 8 says the story may fix "a few" faults. The epic's stories 01 and 02 change nothing a child sees, and the review of this story then has to cover game code as well as a tool. How many fixes before they become their own story, and who decides?

## Convention violations

**C1. Reusable tools.** The live-site check of t-102 lives in scratch (`/pantheon/scratch/kids-learning-app/t-102-live/room.mjs`) and the release-build driver in `emu-check/evidence/scripts/d.sh`. The founder's rule (12-12) is that repeated work goes into documented tools in the repo. The draft does not say whether `--url` (a deployed site) is in scope, which is what would replace `room.mjs`. Is it?

## Posture mismatches

None found. The tool sits beside the other sweeps, shares their harness and changes no game by default.
