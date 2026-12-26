# Game audit rubric (games-deep-dive, research phase)

One row per game. Read the rules (`src/core/activities/**`), the view (`src/scenes/activities/**`), the levels (`content/**/levels.json`), the lines (`content/lines/*.json`) and the game's tests. Say what the code does, with `file:line`. Do not propose art. Do not guess: where you could not tell, write "not checked" and why.

The child is 3 to 7 and cannot read. The founder watched his daughter (about 4) play on 2026-12-25 and saw:

- a two-answer game ("which net has fewer") finished by tapping one side over and over, with no idea what was asked;
- taps landing before the instructions had been said;
- a hint that only lights the answer up, teaching nothing;
- a circle accepted where a triangle was asked for;
- some games too hard for her.

What 1.1.2 (already in this checkout) does for every game: taps wait while the guide explains a game as it opens (`ActivityScene.listen`, up to 12 s); after a wrong tap the next tap waits up to 2.2 s; the answer is shown on the third wrong try (`WRONGS_BEFORE_SHOW` in `src/core/activities/rules.ts`; writing games on the second, `WRITING_TRIES_BEFORE_SHOW`). Reading games also hold taps while each round's sound or word is said (`ActivityScene.hear`).

## For each game, answer

1. **Ask.** What the child is asked each round, in one line, and how she answers (tap one of N, drag, trace, draw, sort, free play with no right answer).
2. **Answers on screen.** How many choices at each level (L1/L2/L3) in each mode that differs. Two is a coin flip.
3. **After a wrong try.** Does the wrong choice stay tappable, get removed, or does the round change? With N choices, can the answer be reached by elimination without understanding? Does a wrong try cost anything (round re-dealt, a right-in-a-row count)?
4. **Know-nothing finish.** Could a child who understands nothing finish by: (a) tapping the same thing again and again, (b) tapping things at random, (c) tapping fast before the question ends, (d) scribbling (drawing games)? Give the expected number of taps to finish under random play where it is easy to work out (rounds x choices), and the worst case.
5. **Listening.** Is each round's question spoken (which line ids)? Is it held (`hear`) or can taps cut it off? Is the question pictured as well as said?
6. **Help.** What happens on the 1st, 2nd and 3rd wrong try (what is said, what is shown). Is there anything that teaches (a worked example, counting aloud, the corners shown) or only the answer lit up?
7. **Judging** (trace, draw, drag, sort, build). What counts as right. Any wrong thing that passes, any right thing that is refused. What Play mode accepts.
8. **Levels.** What changes from L1 to L3 (more answers, harder content, less shown, more rounds). What makes a child move up a level.
9. **Too hard for a 3 to 4 year old?** Reading needed, small targets, fine control, many steps to remember, time pressure.
10. **Praise.** What is said and shown on a right answer and on finishing. Does it vary.
11. **Verdict**, one of: `good` (leave it), `slow` (only needs the listening and wait rules), `judge` (how it decides right is wrong or too loose), `choices` (needs more answers or harder levels), `easier` (needs an easier first level), `rework` (the game does not teach what it claims). Then the top one to three changes, each one line, each sized S (hours), M (a day), L (days).

Games with no right answer (free draw, colouring, my room) get rows 1, 9, 10 and a verdict only.

## Output

Two files in `.pHive/epics/games-deep-dive/docs/audit/`:

- `<family>.md`: one section per game with the eleven answers, `file:line` beside each claim.
- `<family>.json`: an array, one object per game: `{"id", "rules": "path", "view": "path", "kind": "tap|drag|trace|draw|sort|free", "choices": {"L1": n, "L2": n, "L3": n}, "eliminates": true|false, "sameTapFinishes": true|false|"not checked", "randomTapsToFinish": n|null, "questionSpoken": true|false, "questionHeld": true|false, "teachingHint": true|false, "playModeAcceptsAnything": true|false|null, "tooHardFor3": true|false, "verdict": "...", "changes": [{"what": "...", "size": "S|M|L"}]}`.

End your report with the list of game ids you covered and any id in your list you could not find.
