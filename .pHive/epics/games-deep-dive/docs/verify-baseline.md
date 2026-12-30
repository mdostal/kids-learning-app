# Verify evidence: the founder's 2026-12-25 rules against the code as it is

skill_invoked: skills/verify/SKILL.md
Checked against: `fix/steady-size-and-hints` at 22b439c0 (the 1.1.2 fix, merged into this branch). Evidence only, no verdict. This is the baseline the games-deep-dive stories start from.

## Verify Evidence

### Acceptance Criteria
- **[supported]** AC-1: When a game opens, taps on the game wait until the instructions have been said.
  Artifact: `src/scenes/activities/ActivityScene.ts:408-418` (the hold), `tests/e2e/listen.spec.ts:54` (passes)
- **[absent]** AC-2: The app remembers, per child, which games' instructions she has heard in full, and the first hearing has no upper limit.
  Artifact: none; the hold is the same on every visit and is capped (`src/core/listen.ts:35`, `:44`: 25 s and 12 s)
- **[supported]** AC-3: After a wrong answer the next tap waits while the hint is said.
  Artifact: `src/scenes/activities/ActivityScene.ts:928`, `src/core/listen.ts:32` (2.2 s), `tests/e2e/listen.spec.ts:82` (passes)
- **[absent]** AC-4: The wait grows when wrong taps come fast or always on the same answer.
  Artifact: none; the wait is a fixed 2.2 s at most
- **[failed]** AC-5: A two-answer game cannot be finished by tapping one side.
  Artifact: `src/core/activities/numbers/games.ts:287` (two answers at levels 1 and 2), `:310-316` (a wrong tap leaves the same round up, so the other net is right by elimination), `content/numbers/levels.json:29-31` (3 or 4 rounds)
- **[absent]** AC-6: Two-answer games move quickly to more answers ("which is the least").
  Artifact: `content/numbers/levels.json:29-31`; a third answer ("the same") appears only at level 3
- **[absent]** AC-7: A hint walks through the same kind of question with a different example before the answer is shown.
  Artifact: `src/core/activities/rules.ts:37-60` (the ladder says the hint line, then shows the answer); no worked example anywhere
- **[supported]** AC-8: The answer itself is not shown before the third wrong try.
  Artifact: `src/core/activities/rules.ts:37`, `tests/unit/listen.test.ts` (passes); writing games on the second by decision (`rules.ts:44`)
- **[failed]** AC-9: A circle does not pass for the sailboat's triangle.
  Artifact: `src/core/activities/writing/tracing.ts:103` and `:124` (Play mode: any line longer than a tap is right, any drawing is right), measured in `docs/audit/probe-circle-on-triangle.txt` (last line)
- **[failed]** AC-10: Drawn shapes are judged on corners and straight sides.
  Artifact: `docs/audit/probe-circle-on-triangle.txt`: a circle drawn for the square with no model is "ok" at every size in Easy and Hard; `src/core/activities/writing/trace.ts:329-336` (a point-cloud match with no notion of a corner)
- **[supported]** AC-11: In Easy and Hard a true circle traced over the triangle is refused.
  Artifact: `docs/audit/probe-circle-on-triangle.txt` (triangle rows: off, short or direction at every size)
- **[absent]** AC-12: Every game has been through grill, triage, plan, execute, verify.
  Artifact: none yet; audits under way in `docs/audit/` (117 games in six families)
- **[absent]** AC-13: The tablets' own recognizers have been tried as a help for judging drawing.
  Artifact: none; triage t-099
- **[absent]** AC-14: No place is more than two rooms side by side plus a garden.
  Artifact: none; triage t-094 (after the New Year map)

### Fallback Claims
- **[supported]** With the sound off nothing waits beyond a moment (a child is never locked out by a missing voice).
  Artifact: `src/core/listen.ts:12-13`, `:35` (the longest any wait can last)

### Command/Test Results
- **[supported]** Unit suite on 22b439c0: 216 files, 2971 tests passed.
  Artifact: run of 2026-12-25 19:50 (this session)
- **[supported]** `listen.spec.ts` and `motion.spec.ts`: 7 passed.
  Artifact: run of 2026-12-25 (this session, before the last small edits)
- **[absent]** Whole browser suite on 22b439c0.
  Artifact: running; `/pantheon/scratch/kids-learning-app/steady/e2e-full.log`

## Summary
7 supported, 3 failed, 7 absent: evidence only, no verdict.
