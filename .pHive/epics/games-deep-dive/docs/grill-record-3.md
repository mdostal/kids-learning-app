# Grill Record 3 — games-deep-dive

**Source draft:** `.pHive/epics/games-deep-dive/docs/design-discussion.md` (draft 3), `epic.yaml` and the 23 story files, all at commit `b474678a`
**Earlier rounds:** `grill-record.md` (round 1, 37 findings), `grill-record-2.md` (round 2, 30 findings)
**CONTEXT.md substrate:** absent (reduced fidelity). The draft and the stories were read against `docs/decisions.md`, the code and the audits.
**round_number:** 3
**unresolved_count:** 22
**Generated:** 2026-12-25T21:56:00-06:00

The count is the 22 new findings of Part B. Seven round-2 findings are marked "partly" in Part A. Each of them is carried by a Part B finding named beside it, so it is not counted twice. No round-2 finding is marked "not".

## How this pass was done

- Part A was checked against the story files' acceptance criteria, not against section 11's table.
- Every code claim has `file:line` beside it. Line numbers are from commit `b474678a`.
- Four small node scripts were run (no browser, no build, no dev server). They are in `/pantheon/scratch/kids-learning-app/games-deep-dive/grill3/`. The method of each is written here, so the record stands without them.
  - `bars-check.mjs`: the bar "K of the last W", worked exactly, written without reading `bars3.mjs`. Model, from `src/core/skills.ts:294-300` and `src/core/progress.ts:1475-1483`: after each recorded round the rule looks at the last W rounds played at this level, or at all of them while there are fewer than W; rounds are independent; each is right first time with a fixed chance. Every history of the last W rounds is carried with its exact chance.
  - `down-check.mjs`: the same for the down rule (three `glow` in the last five).
  - `puzzle-check.mjs`: a round that is a whole puzzle of 4, 9 or 16 pieces.
  - `own.py`: reads the 23 story files and the six audit files and compares game lists, counts and owners.
- Not done: nothing was run in a browser, no build was made, no file in the first download was measured. `dist/` does not exist in this checkout, so the 54.97 MB figure of story 00 was not checked.

## What held (not findings)

- **The bar arithmetic.** My figures match `audit/probes/bars3.txt` to the decimal:

  | Bar | Knows it 8 in 10, up within 10 rounds | Blind, 1 in 3, up within 24 | Blind, 1 in 4, up within 24 |
  |---|---|---|---|
  | 4 of the last 5 | 95.8% | 37.3% | 16.3% |
  | 5 of the last 6 | 86.3% | 16.2% | 5.1% |
  | 6 of the last 8 | 87.5% | 13.4% | 3.5% |

  For a round that is one question, both targets hold with 5 of 6: 86.3% is at least 8 in 10, and 16.2% and 5.1% are under 20 in 100. The margin: the blind share reaches 20% when a round is guessed right 35.3% of the time, and the knows-it share falls to 80% when she is right 76.4% of the time. Where the targets do not hold is H1 and H2.
- **The corner example.** With the geometry stated in H7 the figures hold: about 43 to 45 px for a quarter, about 22 px for an eighth, and 0.29 of the side for one particular circle.
- **Line numbers of `docs/decisions.md` in section 0.** Lines 17, 27, 39, 51, 89, 99, 100, 151, 154, 156, 164 and 166 each hold the words section 0 gives them. Three rows give a date and no line (2026-12-22 how-to sample, 2026-12-20 hint card, 2026-12-05 "does not look"); no entry with those words is in the file.
- **Code claims that hold.** `listen.ts:29-44` (300, 2200, 25 000, 12 000 ms). `skills.ts:294-300` (4 of 5 up, 3 `glow` of 5 down). `progress.ts:1435-1440` (`levelOf`), `:1450-1459` (`setLevel` raises `best`), `:1500-1508` (`bestInSkill`). `ActivityScene.ts:603-615` (the button sets the level and saves the mode). `trace.ts:22-27` (a point is `x` and `y`, no time). `ActivityScene.ts:437-439` (the how-to card on a first open) and `:411-423` (the spoken opening at the same moment). `scripts/budget.mjs:25-38, 61-62` (sums each file of the service worker's list once; limit 55 x 1024 x 1024 bytes). `content/voice-later.json` (738 clips). `hear` is called only from views under `letters/`. `tracing.ts:54, 103` (Play takes any line of 12 px).
- **Story files against `epic.yaml`.** Dependencies, titles and complexity agree for all 23. Each of the 118 games is in exactly one family story. The family lists add up to the audits' 286 changes. Story 10b's 26 games are the audits' 26.

## Part A. The 30 round-2 findings

| Finding | Status | Where, or why |
|---|---|---|
| R1-V6 Play | answered | Section 2 "Play"; story 05 AC8, story 07 AC9, story 11 AC6, story 06 AC6. |
| R1-H3 Hard button | answered | Rule 5 "The Hard button"; story 06 AC5 with a test for bands A, B, C. Line 51 is kept on purpose. What it does to story 10b is U4. |
| R1-U7 too hard at 3 | partly | Story 10b's six points are filled in by play. They do not hold the reason 8 of the 26 were marked, and the games that get a third answer are outside the list: H6. |
| V1 warm-up miss | answered | Rule 4 "Warm-ups"; story 07 AC4. How many warm-ups a sitting has is U2. |
| V2 which count | answered | Section 2; story 07 AC1. |
| V3 when the answer shows | answered | Rule 2 table, row 4; story 07 AC2. |
| H1 a wrong answer tapped twice | answered | Story 01 description ("may tap a wrong answer again where the game leaves it on screen"); story 07 AC1. |
| H2 where the room comes from | partly | One source is left and it still has no size. It also rests on where a child starts: H4, U3. |
| H3 clip count | partly | About 150 lines are counted by kind. The "up to 129" family changes are not split into first level and above, and code bytes are not counted: U3. |
| H4 hint card pictures and takes | answered | Rule 2 "The letters-and-sounds card"; story 08 AC5. |
| H5 what the judge is given, numbers | partly | Numbers, their table and their story are named, and the judge gets the accepted strokes (story 12 AC2). The numbers are shares of the side, which on a letter's short sides is a few pixels: H7, C2. |
| H6 the two lists | answered | Story 02 AC2, AC3. |
| H7 first hearing and the how-to card | answered | Rule 1 "First hearing"; story 05 AC3, AC4. |
| H8 each wrong try says why | answered | Rule 2 "Try-again lines"; story 08 AC2. |
| U1 bar and targets | partly | Holds for a round of one question. Not for a pair (H2), and story 07 is asked to meet it before the bar exists (H1). |
| U2 card on a new question | answered | The count starts again with every question; story 07 AC1. |
| U3 coming back down | answered | Story 10 AC4, AC5. A pair level is not named there: see H2. |
| U4 the one-side child | answered | Rule 4; story 01 AC3 (b), (c); story 09 AC4. |
| U5 owners | answered | Section 6 "Shared views"; section 7 "One owner per fault"; stories 13 and 14 name the views from the code. Two places still have no owner: H5 (`make-ten` L2) and U5 (`more-or-less` above L1). |
| U6 order | answered | Story 10b AC4; story 03 description; story 13 waits for 12. |
| U7 browser time | answered | Rule 8; story 01 AC7; the `checks` line of every story. |
| U8 the longest wait, "the same" | partly | "The same" is gone. The 12 seconds are stated, and the parts add up to more: U1. |
| U9 repeats | answered | Rule 3; story 06 AC2. |
| C1 Hungry Fish | answered | Section 0 (line 99); story 09 AC3. |
| C2 the limit and the tiles | answered | Section 0; story 00 description, AC5, AC6. |
| C3 where a new game opens | answered | Section 0 (line 51); story 06 AC5, AC7. |
| C4 five game decisions | partly | The five are named. One row is wrong about the code (H5), and six more changes to written entries are not named: C1. |
| P1 baselines | answered | Section 8 "Baselines"; the `metric` blocks now say "set by story 01's first run". |
| P2 scratch files | answered | `audit/probes/`; no story file names a scratch path. |
| P3 what is cut first | answered | Story 10b runs before the families; section 7 fixes no date and names the fix release. |

## Part B. New findings

- Vocabulary mismatches: 4
- Hidden assumptions: 7
- Unresolved tensions: 6
- Convention violations: 3
- Posture mismatches: 2

## Vocabulary mismatches

- **V1** — A "round" is what is written to the record, and the plan has rounds that are not written.
  - Plan location: section 2, "Round": "What is written to her record once." "Sitting": "A fixed number of rounds asked". Rule 4: "A sitting is a fixed number of rounds asked."
  - Found: Rule 4 "Warm-ups": "two questions of two answers that are not recorded and count towards nothing". Section 2 "Play": "her record does not move". Rule 1 "Sound off": "such a sitting is not recorded". By the definition a warm-up is not a round, a Play sitting has no rounds, and "recorded round" says the same thing twice. Story 01 AC3 (a) checks that "a sitting ends within a fixed number of rounds asked"; a warm-up is outside that count whichever way it is read.
  - Question for planner: is a round what is asked or what is written, and which of the two does check (a) count?

- **V2** — "3 to 6 rounds in a sitting" is not what the level tables hold, and three places give three figures.
  - Plan location: section 2, "Sitting": "A fixed number of rounds asked: 3 to 6 today." Story 01 design decision: "Sittings are 1 to 6 rounds long". Story 09 `key_files`: "of 191 level rows that give a number of rounds, 94 have 3, 50 have 4, 37 have 2, 9 have 5, 1 has 6".
  - Found: counted from the four `content/*/levels.json` files: 191 rows; 94 have 3, 50 have 4, 34 have 2, 9 have 5, 1 has 6, and 3 have 0. Two rounds a sitting is every level of `match-amount` (`content/numbers/levels.json:9-11`), `skip-count`, `shape-sort`, `picture-word`, `write-words` and `trace-shapes`. At two rounds a sitting, "within 10 recorded rounds" is five sittings and "5 of the last 6" needs at least three.
  - Question for planner: which figure is right, and for a game of two rounds a sitting is five sittings what "moves up within 10 recorded rounds" is meant to allow?

- **V3** — "A small child", "for older children", "the Hard side", "first level" and "first sitting" are used as if the game knew them.
  - Plan location: section 5: "opens for a small child only from the Hard side". Story 10b AC2: "only when Hard is her mode or the button is pressed". Section 6: "Voice lines no child can hear in her first sitting". Story 10b point (5): "at least the touch size".
  - Found: the game stores a band (`a` to `e`, set in the grown-ups' area, `src/parent/parentArea.ts:959`) and a mode (`easy`, `hard`, `play`; a new child is `easy` and band `a`, `src/core/progress.ts:258`). It stores no age. The level a child meets first is the band's level, not the first row (`progress.ts:1439-1440`; `skills.ts:277-282`: band B the middle row, bands C, D, E the top row). "The touch size" has three values (`content/writing/levels.json:2`: "A 96, B 80, C 64") and section 2 gives none.
  - Question for planner: in the game's own terms, who is "a small child", and which of the three touch sizes does point (5) mean?

- **V4** — "First", "hint" and "glow" have no stated meaning for a round that is a whole piece.
  - Plan location: section 2, "Round": "in a puzzle, the whole piece". "Recorded round": "`first`: no wrong try. `hint`: one wrong try. `glow`: two or more." Rule 5: "Puzzle rounds keep today's 4 of 5." Story 03 AC2: "one sitting writes one recorded round: a unit test plays a whole sitting and counts the entries".
  - Found: story 03 AC2 counts entries and does not say which value is written. Today the worst answer of the round is kept (`ActivityScene.ts:1146-1149`: "the worst one counts"), and a wrong drop in the jigsaw is a wrong try (`src/core/activities/calm/jigsaw.ts:108`). Read that way, a child who places a piece right first time 9 times in 10 writes `first` for 66% of 4-piece puzzles, 39% of 9-piece and 19% of 16-piece. With 4 of 5 and one round a sitting she moves up from the 9-piece puzzle within ten sittings in 23% of runs. A child right 8 times in 10 moves up from the 4-piece puzzle in 27% (`puzzle-check.mjs`). By section 2's words two or more wrong drops in a puzzle is `glow`, and three of those in five move her down.
  - Question for planner: what does one whole jigsaw, maze, picture or jar write to the record, and how many wrong tries in it still count as right first time?

## Hidden assumptions

- **H1** — Story 07 must pass checks that only story 10's bar can make pass.
  - Plan location: story 07 AC10: "Guess sweep on more-or-less: checks (a) to (e) pass for the blind, one-side and knows-it children". Its metric: `more_or_less_blind_players_moving_up`, "target: 20", "window: this story", "verify_at: integrate". Story 10 AC1: "The bar is 5 of the last 6 recorded rounds". Order: 07, 08, 09, 10.
  - Why this matters: check (c) is "fewer than 20 blind ... in 100 move up within 24 recorded rounds" (story 01 AC3). When story 07 integrates the bar is still 4 of 5 (`skills.ts:296`). With three nets a blind child is right first time 1 round in 3, and with 4 of 5 she moves up within 24 rounds in 37.3% of runs. That is the plan's own figure (Rule 5 table, row "4 of the last 5 (today)").
  - Question for planner: is check (c) a pass condition of story 07, or does `more-or-less` keep a known-failures line until story 10?

- **H2** — The knows-it target assumes one question in a round. In a pair her chance is 0.64.
  - Plan location: Rule 4 "Pairs": "two questions with different things are one round, right first time only when both were". Rule 5 table, third column: "Blind, four answers or a pair". Story 01: "the child who knows it picks the right answer 8 times in 10". Story 10 AC3: "checks (c) and (d) pass for every game and level that asks a question".
  - Why this matters: the table gives a pair for the blind child only. A child right 8 times in 10 on each question is right on both in 0.8 x 0.8 = 0.64 of pairs. With 5 of 6 she moves up within 10 rounds in 53.7% of runs, within 15 in 73.9% and within 20 in 85.1% (`bars-check.mjs`). The target is 80%. The pair games are `hungry-fish` at every level and `balance` L1 (story 09 AC3). Today, with one question and 4 of 5, the same child moves up in 95.8%. Coming back down has the same gap: in a pair `glow` is both questions missed, 1 pair in 4 for a blind child, and she is back down within 9 rounds in 24% of runs against the 8 in 10 that story 10 AC4 names for four answers (`down-check.mjs`: 86% with four answers where a wrong one can be tapped again, 77% where each is tried once).
  - Question for planner: is the knows-it child right 8 times in 10 on each question or on each round, and for a pair level which gives way: the bar, the 10 rounds or the 8 in 10?

- **H3** — Checks (b) and (c) are measured on 300 made-up children, and at three answers the true figures sit on or near the line.
  - Plan location: story 01 AC3: "(b) a recorded round is right first time for the blind child and for the one-side child at most 1 time in 3 (measured over the 300); (c) fewer than 20 blind and fewer than 20 one-side players in 100 move up". AC4: "The sweep exits 0 only when the failures found are exactly that list". Story 09 AC1.
  - Why this matters: with exactly three answers the true share for (b) is exactly 1 in 3. A measured share is over 1 in 3 in 48% to 49% of seeds, whatever the number of rounds (`bars-check.mjs`). For (c) the true share is 16.2%, and 60 or more of 300 children move up in 4.6% of seeds. The seed is fixed, so each line is stable, but about half the three-answer levels would fail (b) by the seed alone, and the list is exact.
  - Question for planner: does (b) count answers on screen or measure taps, and what margin does (c) allow for 300 children?

- **H4** — Story 00 assumes every child's first sitting is at a first level.
  - Plan location: story 00 description: "The one source: voice lines no child can hear in her first sitting, which are lines used only above a first level." AC4: "A unit test fails if any line a first level, a doing level, the opening, the map or a card can say is outside the first download." Its risk: "A child presses Hard on a fresh install and hears device speech for a few seconds."
  - Why this matters: a child in band B opens every new game at its middle row, and one in band C, D or E at its top row (`progress.ts:1440`; `skills.ts:277-282`; `docs/decisions.md:51`). With Hard as her mode every new game opens at the top (`progress.ts:1439`). For these children a line "used only above a first level" is heard in the first sitting. Until the later download lands such a line is "spoken by the device" (`docs/decisions.md:156`). The story's own standing rule is "never device speech", and the 12-22 entry is the founder asking for Leda "instead of some of the more robotic stuff". About 2 MB is about 200 lines that are in the recorded voice from the first second today. The store builds have no service worker (story 00 `key_files`); AC1 checks that case, and no criterion checks the band case.
  - Question for planner: for a child set to band B or C before she first plays, which lines does she hear in the device's voice after story 00, and for how long?

- **H5** — "Doing level" is an exemption with no way out, and two of the levels it covers have a right answer or no owner.
  - Plan location: Rule 4: "Doing levels are exempt from this rule and Rule 5, level by level." "The level after a doing level must ask a question." Section 0: "Line 39: Snow Friend L1 glows the next ball. Kept. That level has no wrong answer." Story 01 AC5: "the first levels of trim-tree, gingerbread, season-tree, snow-friend, build-house, make-ten and hanukkah-window ... A level with a goal or a right answer is never exempt." Story 06 AC1: "Nothing points at the answer while a child is quiet, in any game: the guess sweep's waiting child passes everywhere".
  - Why this matters:
    - Nothing says what a doing level writes to the record or how a child leaves it. Story 01 measured "make-ten, coins, tide-pool-count 100%" of blind players moving up. For `make-ten` L1 the plan's answer is to exempt the level. If its rounds still count, she moves up as before. If they do not, she never does, except by the Hard button.
    - `make-ten` L2 is also a drag level (`content/numbers/levels.json:40`: `"task": "drag"`), and line 100, which section 0 keeps, ends every drag round "the moment the balance is level". The audit: "L1 and L2 end the round the moment the balance is level, so no apple is ever wrong". So L2 cannot "ask a question" while line 100 is kept. Story 09 AC5 names L1 only. Story 16 declines the one change that would give L2 a wrong move. Section 4 puts "`make-ten` (above L1)" on a card.
    - `snow-friend` L1 has a wrong answer: `src/core/activities/maker/steps.ts:117`, `if (ball !== this.next) return this.wrong();`, at every level. Its ring shows the next ball "from the start" (`steps.ts:54-55, 61`). Section 0's sentence is wrong on this commit, the level is on AC5's exempt list against AC5's own last sentence, and it cannot pass story 06 AC1 unless the waiting child skips it. Rule 4 exempts doing levels from Rules 4 and 5, not from Rule 3.
    - Story 09's description lists `calm-maze` and `rhythm` among six games that "open with no wrong answer on screen". AC5 gives them neither a wrong answer nor a place on the exempt list, and neither is in story 09's game list.
  - Question for planner: what does a doing level write to the record, how does a child move from `make-ten` L1 to L2 and from L2 to L3, and is `snow-friend` L1 a doing level or a level with a right answer?

- **H6** — The six points assume the 26 games were marked for those six reasons, and that only those 26 get a harder first level.
  - Plan location: story 10b description: "fine control: the four cursive games, free-letters, coloring, big-blocks; other: rhythm, look-find, kwanzaa-table". The six points (no reading; one thing at a time; numbers 5 or less; picture help for a sound; touch size; eight words). AC1: "one block per game below". Story 07 risk: "Three nets make the first level too hard at 3", mitigation "story 10b's checklist is filled in by play". Story 09 risk, the same.
  - Why this matters: none of the six points looks at fine control or at keeping time. The four cursive games, `free-letters`, `coloring`, `big-blocks` and `rhythm` can pass all six as they are, and AC2 then counts them done (the metric goes from 26 to 0). On the other side, the games that get a third thing in stories 07 and 09 are not in story 10b's list: `more-or-less`, `measure`, `match-amount`, `leaf-sort`, `shell-sort`, `season-sort`, `rhyme-time`, `blend-it`, `compound-words`, `letter-pairs`, `sound-match` are all `too_hard_at_3: false`. Only `first-sound` and `sight-pop` are in both. Stories 07 and 09 have no criterion that a changed first level passes the six points; the family stories have one (AC4) for what they change themselves. In `more-or-less` the new first level asks "which has the fewest?" (story 07 AC4), and today "fewer" is asked only at the top row (`content/numbers/levels.json:29-31`). "First recorded rounds use 1 to 5" is in story 07's risk and in no criterion; today's first row is 1 to 9.
  - Question for planner: which check says a child of 3 can do the cursive games and `rhythm`, and which story fills in the six points for the first levels that stories 07 and 09 change?

- **H7** — Rule 6's example holds for one geometry, its 0.29 is not the circle that was drawn, and "a share of the side" is a few pixels on a letter.
  - Plan location: Rule 6 table: check 1 "(On the first triangle, 300 px: a corner rounded by a quarter of the side misses by about 43 px and fails; by an eighth, about 22 px, and passes.)"; check 3 "(A circle on a triangle bows out by 0.29.)". Story 11 description: "A circle on the triangle bows out from each side by 0.29 of the side and fails check 3." Rule 6: "Cursive gets no corner check. Its sharp turns and its going-back turns are 9 degrees apart."
  - Why this matters:
    - Geometry I assumed. The model is `geometry.ts:129` with size 300: top point at (0, -150), base corners at (-150, 120) and (150, 120). Base 300 px, slanted sides 308.9 px, angle 58.1 degrees at the top and 60.95 at the base. "Rounded by a quarter of the side" is taken as: the curve leaves each side a quarter of the side (75 px) before the corner and is a circle arc touching both sides. Its radius is then 75 x tan(half the angle), and the nearest it comes to the corner is radius x (1 / sin(half the angle) - 1): 42.9 px at a base corner, 44.1 to 45.4 px at the top. For an eighth: 21.4 to 22.7 px. Check 1 allows 0.11 x 300 = 33 px, so the plan's sentence holds.
    - It holds only for that reading. If "a quarter of the side" is the arc's radius, the miss is 73 px for a quarter and 36 px for an eighth, and an eighth fails. Story 02 AC3 asks for corners "rounded by a quarter and by half of the side" and story 11 AC4 for "an eighth"; no file says which reading.
    - 0.29 of the side is how far the circle through the three corners bows out (an equal-sided triangle: 0.577 - 0.289 = 0.289). That circle is 2.0 times the inner circle. The circles the audit found passing are 1.2 to 1.4 times (story 02 description), and the fail list runs "from 0.8 to 1.7". Worked on an equal-sided triangle of side 300, which the model is to within 3%, those bow out by 0.06 (at 1.2), 0.09 (1.3), 0.12 (1.4) and 0.20 (1.7) of the side. At 1.2 and 1.3 check 3 (0.10) passes them, and they miss each corner by about 69 and 60 px, so check 1 is what fails them. At 1.7 the circle is about 26 px from each corner, inside check 1's 33 px, and checks 2 and 3 must fail it.
    - Shares of the side on letters. Letters are "112 to 350 px tall" (story 02 `key_files`). On an arm of E of about 56 px, check 1 is about 6 px and check 3 about 6 px. The pass list draws each model with "a slow wobble of up to 15 px ... and a jitter of 3 px" (story 02 AC2). No setting of a share can pass both lists there, so such a model "keeps today's judge and is named" (story 12 AC5). How many models that is, is not known before story 12.
    - Cursive. Rule 6 says the two kinds of turn are 9 degrees apart. Story 12 gives 158 to 169 against 174 to 180, which is 5. `audit/probes/turns.txt` has cursive turns at 168, 169, 172, 173 and 174, and 31 cursive turns between 60 and 140 degrees, which are nowhere near a going-back turn and get no check either.
  - Question for planner: what does "rounded by a quarter of the side" mean as a drawn line, which check is meant to fail the 1.2 to 1.4 circle, and for which letters are the six checks expected to stay off?

## Unresolved tensions

- **U1** — The 12-second longest wait, against the parts that happen after a third wrong try.
  - Plan location: Rule 1 "The longest wait": "From one tap to the moment a tap counts again is never more than 12 seconds, the card included." Section 2: try-again line "2 to 4 seconds"; the card "Full: 5 to 8 seconds". Rule 2: "The first time this child meets a card it plays in full and cannot be closed"; row 3 "The card, then the question again". Rule 1: taps "wait until it has been said"; the wait "grows by 2 seconds" on a fast wrong tap. Story 07 AC3: "unit test on the full card after a long try-again line". Story 05 AC6.
  - Tension: by the plan's own sizes, a third wrong try on her first card is a line (2 to 4 s), the card (5 to 8 s) and the question said again (1 to 3 s): 8 to 15 seconds, and 2 seconds more for each growth step. A line of 4 and a card of 8 are 12 seconds before the question is said. The other path has the same sum: a right third tap, praise, the full card, then the next question. Three things are each promised: the question is heard before a tap counts (Rule 1), the first card is played in full (Rule 2), and 12 seconds is never passed. Both unit tests name "the longest case" and neither says which of the three is cut. Draft 2 capped the growing wait at 8 seconds; draft 3 gives it no limit of its own and does not say whether it starts again with each question.
  - Question for planner: when the line, the full card and the question add up to more than 12 seconds, which one is shortened?

- **U2** — Warm-ups and pairs, against "a fixed number of rounds asked".
  - Plan location: Rule 4 "Warm-ups": "They come before the level's rounds, not out of them." Story 07 AC4: "A warm-up miss gets the reason on those nets and a new warm-up question." Rule 4 "Pairs": "two questions ... are one round". Story 09 AC2, AC3, AC7.
  - Tension: (a) If a missed warm-up brings a new one until two are answered right, a blind child, who misses one in two, is asked 4 warm-ups on average and 8 or more in 1 sitting of 16. If the two warm-ups are simply two questions, AC4's "a new warm-up question" has another meaning. (b) Nothing says whether warm-ups open every sitting at a first level or only the first one. At `match-amount` L1 (2 rounds, `levels.json:9`) two warm-ups each time would be half of what she is asked, and none of it recorded. (c) `hungry-fish` has 4 rounds at every level (`levels.json:54-56`). As pairs that is 8 questions a sitting, each wrong one with its reason said, where today it is 4. If the 4 rounds become 2 pairs, 5 of 6 needs three sittings. No file says which.
  - Question for planner: how many questions does a child answer in one sitting of `more-or-less` L1 and of `hungry-fish` L1 after story 09, at the least and at the most?

- **U3** — Story 00 may stop and ask, and every later story needs its room.
  - Plan location: header: "no story waits for the founder to look". Question 5: "If that is under 2 MB, story 00 stops and he is asked". Story 00 AC5: "the story moves nothing, reports the figure, and the question goes to the founder". Its risk: "stories 03 and 04 need almost no room and can go on". Section 6: "about 150 lines a first level can need, about 1.5 MB. The family lists hold up to 129 more changes that mention something said".
  - Tension: the room today is 0.03 MB, about three clips at 9.8 KB (18.05 MB over 1,844 clips). Story 04 AC3 puts three new lines "inside the first download" and adds the `look-find` names "if not recorded". Story 05 adds "Slow down. Listen first." and about 20 questions. Story 07 AC8, story 08 AC6 and story 10b AC7 each say first-level lines are in the first download, and "for older children" is a new line too. If story 00 finds less than 2 MB, none of these can be met while the limit and the voice rule both stay, and `epic.yaml` puts every story but the finished story 20 after story 00. If it finds exactly 2 MB, 1.5 MB is spoken for, and what is left must hold the new code (`sitting.ts`, `teach.ts`, `TeachCard.ts`, the judge) and every first-level line among the 129 family changes, which nobody has counted. No criterion measures the room again before story 13.
  - Question for planner: if story 00 reports 1.2 MB, which stories still run, and how many of the 129 family changes say something at a first level?

- **U4** — "For older children", against line 51 and what the Hard button does.
  - Plan location: story 10b AC2: "the game opens at its present first level only when Hard is her mode or the button is pressed." Section 0, line 51: "with Hard as her default it opens at the top. Kept".
  - Tension: with Hard as her mode a game never played opens at its top row, not its first (`progress.ts:1439`: `if (this.me.mode === 'hard') return levels - 1;`). The Hard button sets this game to its last row (`ActivityScene.ts:611`). So neither way named in AC2 opens "its present first level"; both open the hardest row of a game marked too hard. The Easy and Hard buttons are drawn inside the open game (`ActivityScene.ts:582-617`), so a child whose game does not open cannot press one. The other place the mode is set is the grown-ups' area (`parentArea.ts:964`). One press of Hard, in any game, also makes every other never-played game open at its top (line 51, kept).
  - Question for planner: what does a child with Easy as her mode see when she taps the sign of a "for older children" game, and at which row does that game open for a child with Hard as her mode?

- **U5** — `more-or-less` above its first level belongs to story 07, and story 07 says nothing about it.
  - Plan location: section 7: "`more-or-less`: its wrong-way line in 04, everything else in 07; story 15 only replays it." Story 07 AC4: three nets "after two warm-up questions with two nets at the first level". Rule 4: "Answers grow with the level: three, then four, then four or five". Section 0: "Draft 2's 'the same' answer is dropped everywhere." Story 09: "more-or-less (done in 07)"; it is not in story 09's game list, where AC6 lists answers per level.
  - Tension: no criterion of story 07 says how many nets L2 and L3 show. Today L3 has "the same" as a third answer in one round of four (`content/numbers/levels.json:31`: `"same": 1`; `games.ts:287-293`). Story 07's design decision gives line 99 as a reason against "the same"; line 99 is about `hungry-fish` ("bigger number has no 'equal' rounds"), not this game. Whether the "the same" round that ships today stays is not written.
  - Question for planner: how many nets do L2 and L3 of `more-or-less` show, and does today's "the same" round at L3 stay?

- **U6** — The family stories' own work has no criterion, and their first criterion cannot fail.
  - Plan location: stories 13 to 19, AC1 to AC7 (the same seven in each; only the checklist's file name differs). AC1: every audit change is marked "already done ..., done here, or declined with a reason". Descriptions: story 13 "syllable-clap gets a done button"; story 14 "blind tapping must not finish word-family and holiday-words, or move her up"; story 17 "trace-numbers L3 counts the fish aloud"; story 18 "rhythm L3 ... has no way out"; story 19 "kinara and latkes are reworked so the child does the counting".
  - Tension: each of these is in a description only. AC1 passes whichever of the three marks a change gets, and the mark is given by the story's own first step. AC2 and AC7 hold only what the sweeps measure; a done button, a way out of `rhythm` L3 and counting aloud in `latkes` are not sweep checks. The amendment of line 17 for `kinara` is in story 19's description and in story 21 AC7, and in no criterion of story 19.
  - Question for planner: which criterion fails if story 18 ships with `rhythm` L3 as it is and the change marked "declined"?

## Convention violations

- **C1** — Six more changes to five written entries, and section 0 names none of them.
  - Plan location: every story's standing rule: "A change that goes against an entry in docs/decisions.md is not made unless section 0 of the design discussion names it." Section 0, line 51: "Kept, with one change: a level reached by pressing Easy or Hard is not 'reached' for other games." Story 21 AC7: "each entry this epic changed (lines 17, 51, 164) is amended".
  - Convention, each from `docs/decisions.md`:
    - `:51`: "up when 4 of the last 5 were right first time". Story 10 AC1 makes it 5 of the last 6. Section 0 gives line 51 one change, and it is another one.
    - `:164`: "After a wrong tap the next tap waits while the hint is said (2.2 s at most)". Story 05 AC6: the wait "lasts as long as what is being said" and grows, up to 12 seconds.
    - `:164`: "With the sound off nothing is said, so nothing waits beyond a moment." Rule 1: "taps wait one second after each round is drawn". Story 07 AC3: the card "with sound off ... plays in full as pictures", 5 to 8 seconds the first time.
    - `:32`: "Gelt hunt's only wrong item is a dreidel". Story 09 AC5: "gelt-hunt L1 gets more than one wrong thing".
    - `:105`: play coins, "1s never run out, so a child can always finish ... Paying exactly is the round's point." Story 09 AC5 gives `coins` L1 a wrong answer; the change in its list is "give a small supply of ones on L2 and L3" and "let the child say 'paid'".
    - `:38`: "The Kwanzaa table L1 and L2 set the symbols freely". Story 10b AC3: "kwanzaa-table gets a naming level before it asks for seven names". Story 01 AC5 lists "kwanzaa-table L1 and L2" as doing levels.
  - Question for planner: are these six changes made on purpose, and does the standing rule stop stories 05, 07, 09, 10 and 10b until section 0 names them?

- **C2** — Checks 1 and 3 are, in effect, a band narrower than the floor the plan says it keeps.
  - Plan location: section 0, last row: "The writing band is never narrower than half the touch size. Kept." Story 11 AC2: "The band is never narrower than half the touch size (unchanged)." Story 12 AC9: the six changes that size the band "as a share of the letter" are declined: "the band's touch-size floor stays". Rule 6, check 3: "the line stays within 0.10 of the side from the straight line".
  - Convention: `content/writing/levels.json:2`: "corridor is half the corridor's width and start the radius of the start dot's catch area; both are at least half the target". At L2 of `trace-shapes` the target is 80 and the corridor 42. Check 3 on that triangle is 0.10 x 300 = 30 px either side of each straight side, under the 40 px floor. At L3 it is 28 px against a floor of 32. On letters it is far less (H7). A line that stays inside the band and strays 31 px from a side is refused. The declined audit changes asked for the same thing by another name.
  - Question for planner: is the floor a rule about the band's number only, or about how far a finger may stray and still pass?

- **C3** — Claims about the code that are wrong on this commit.
  - Plan location and evidence:
    - Section 0: Snow Friend L1 "has no wrong answer". `steps.ts:117` returns `this.wrong()` for any ball but the next one, at every level.
    - Story 01 and story 06 `key_files`: "the quiet ring (962 to 982)". On this commit lines 956 to 972 of `ActivityScene.ts` are `glow` and `shake`; the ring is `:974-1010` and its 8-second timer is `:1009` and `:745`.
    - Story 01 `key_files`: "the record written per round (near line 917)". Line 917 is inside `praise()`. The record is `noteRound` (`:1146`) and `endRound` (`:1156`), called from `:888`, `:901`, `:939`, `:945`.
    - Story 09 `key_files`: "37 have 2" rounds. 34 have 2 and 3 have 0 (V2).
    - Rule 6: cursive turns "9 degrees apart"; story 12: 158 to 169 against 174 to 180; `turns.txt`: 168, 169, 172, 173, 174 (H7).
  - Question for planner: do the stories' research steps correct these, or is a builder meant to trust the line numbers as written?

## Posture mismatches

- **P1** — Story 10b can close up to 26 games to a child playing on Easy, and the founder is not asked.
  - Plan location: section 5: "A game that cannot meet this says 'for older children' on its card and opens for a small child only from the Hard side." Story 10b AC2, AC6 ("the game takes the 'for older children' way for now"). Its risk: "Several games cannot get an easy first level without new pictures."
  - Posture reference: the founder's standing rule that nothing players see is switched off or removed without his explicit yes (`docs/decisions.md:168`: "'Cleaned up' means made better, not taken out"). His words in story 10b's own description: his daughter "wants to play a lot of them but there are some that are tough". Section 10 holds seven open questions and this is not one of them. A new child is on Easy (`progress.ts:258`), and each of the 26 opens for her today. The story's metric reaches 0 whether a game gets a first level or gets the label.
  - Question for planner: after story 10b, can a child on Easy still open and play each of the 26 games, and where is the founder asked about the ones she cannot?

- **P2** — Helps that players see today are taken away on the plan's own reading, with no question to him.
  - Plan location and what goes:
    - The quiet ring. Section 0: "Changed: the ring is removed." Story 06 AC1. It shows today in four worlds and three more games (`ActivityScene.ts:1004-1009`).
    - `kinara`: "Easy glows the next candle" (line 17) becomes a glow only after a wrong try. Section 0: "Changed on purpose."
    - In the family lists, for the first step of each story to keep or decline: `latkes` "Easy glows the next tool at every step: show the glow only after a wrong tap or a wait"; `firefly-numbers` "Just play lights the next firefly as the game opens: drop that glow"; `sound-bench` "Take the Easy and Hard buttons off the bench".
    - Just play. Section 2: "the same game with the same waits, lines and card". Story 07 AC9. Today Play has no card, and a card that "cannot be closed" is new there.
    - `sound-bench`: story 04 AC2 changes what opens the Blend stone. No criterion says what happens for a child who has it open today.
  - Posture reference: the same standing rule. Section 10 asks him about the card on the third try, the star, Play in writing, saved levels, the download, the corner and three nets. It does not ask about the ring, the Easy glows, or the card and waits in Just play. The family stories' first step reads each change against `docs/decisions.md` and the shared rules; no standing rule in the story files tells it to hold a removal for his yes.
  - Question for planner: which of these does the founder see as a question before it ships, and what tells a family story's first step that taking a help away needs his yes?

## Notes

Signals, not findings.

- **A round dealt again.** Rule 4 and story 09 AC7 say "a round dealt again counts as asked". In draft 3's ladder a question with three answers stays until it is answered, and a pair moves on to its second question. Nothing in Rule 2 deals a round again; the words come from the audit ("after a wrong try deal a new pair").
- **The card for a blind child.** Risks row 4 says "about four rounds of ten". That is 44% with three answers where a wrong one can be tapped again. With four answers it is 56%, with five 64%, and answers grow with the level.
- **Triage items.** `epic.yaml` holds t-091, t-092, t-095, t-096, t-097 and t-099. Story 21 AC6 closes four of them and does not name t-091 or t-099.
- **Rows put in the middle.** The saved-level move covers a row "added in front" (story 10b AC4). The lists also hold rows put in the middle (`make-ten` "a level between apples and bare numerals", `decorate` "a middle step", `hungry-fish` "a step between"). A child saved at the top then opens the new middle row.
- **Test first.** Section 8 says stories 01 and 02 write the failing checks and later stories turn them green. Stories 03 and 04 run before 01 and bring their own tests.
- **54 and 55.** Rule 2 and story 08 say 54 games have only the question said again; the audit data has 55 with `teachingHint: false`. The baseline is now set by the sweep, so nothing rests on it.
- **Shared views.** The standing rule names four (SpinBlocksView, CollectView, LetterSoundsView, SlideVoice). The one decorate engine serves six games (`docs/decisions.md:35`) and is not on the list.
- **Dates.** `epic.yaml` says the plan is of 2026-12-26; the files are dated 2026-12-25.
- **What draft 3 does well against round 2.** 23 of 30 findings have a criterion in a story. The limit, the map tiles and the fly-in are each kept in section 0, in story 00 and in every story's standing rules. Baselines come from the sweep's first run. The scripts behind the numbers are in the repo. The targets are counted in rounds, and for a round of one question they hold exactly as written.

## Out of scope (this pass)

Grill does NOT propose solutions, score quality, gate work, or prioritize findings. Each finding ends with a question for the planner.
