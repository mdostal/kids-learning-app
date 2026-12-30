# Grill Record 2 — games-deep-dive

**Source draft:** `.pHive/epics/games-deep-dive/docs/design-discussion.md` (draft 2, commit `ca1b1712`), `epic.yaml` and the 22 story files (commit `1fb3b30f`)
**Round 1:** `grill-record.md` (37 findings)
**CONTEXT.md substrate:** absent (reduced fidelity). The draft and the stories were read against `docs/decisions.md`, the code and the audits.
**round_number:** 2
**unresolved_count:** 30
**Generated:** 2026-12-25T21:20:00-06:00

The count is 3 round-1 findings answered only on paper (Part A) plus 27 new findings (Part B).

## How this pass was done

- Part A was checked against the story files' acceptance criteria, not against section 11's table.
- Every code claim has `file:line` beside it. Line numbers are from this branch.
- Three small node scripts were run for this pass (no browser, no build). Scripts and output are in `/pantheon/scratch/kids-learning-app/games-deep-dive/grill2/`:
  - `bars2.mjs` / `bars2.txt`: the share of made-up children who clear a bar "K of the last W", worked exactly (no sampling), with the round-1 model: each recorded round is right first time with a fixed chance, rounds are independent, only rounds at the current level count, the rule is asked after every recorded round (`src/core/skills.ts:294-300`, `src/core/progress.ts:1466-1486`).
  - `ladder.mjs` / `ladder.txt`: the ladder of draft 2 played by made-up children, 100,000 each: the count of misses across rounds, the card on the third, what is recorded, and the up and down rules.
  - `oneside.mjs` / `oneside.txt`: the child who always taps one side of a comparing game that has "the same" as a third answer.
- Not done: nothing was run in a browser, no build was made, no file in the first download was measured.

## Part A. The 37 round-1 findings

Status is one of: **answered**; **on paper** (the design discussion says something, but no story's acceptance criteria would make it true); **not answered**.

| Finding | Status | Where, or why |
|---|---|---|
| V1 | answered | Section 0 row 1, section 2 words; story 07 description, AC5, AC9. The card is the "hint" and comes on the third miss. |
| V2 | answered | Section 2 "Recorded round"; story 07 AC2; the quiet-time card is dropped (story 06 AC2). The two-answer value is given twice and differently: see Part B, V1. |
| V3 | answered | Section 2 "Level"; Rule 5; story 06 AC5; question 7. |
| V4 | answered | Rule 1 "spoken opening"; story 05 design decision ("Instructions here means the spoken opening"). |
| V5 | answered | Section 2 "Round" and "Blind player"; story 03 AC2; story 01 description. The sitting sizes that follow from it are Part B, U1. |
| V6 | on paper | "Play runs Rules 1 to 4 as the same game" is written only in section 11's table. No criterion in stories 05, 07 or 09 says what Play does with the held question, the card, a warm-up or a counted miss. Story 06 AC6 says the Play table "says what the game does, or is removed". `src/core/play.ts:40-78` still says a hunt in Play lights everything findable. |
| H1 | answered | The target gave way (5 in 100 became 20 in 100) and a second target was added: Rule 5; story 10 AC1, AC2. Whether the new pair of numbers can be met is Part B, U1. |
| H2 | answered | One bar for every game (Rule 5); three answers in every recorded round (Rule 4; story 09 AC1). |
| H3 | on paper | Story 06 AC5 stops a button from raising `best`. The Hard button does a second thing that neither Rule 5 nor AC5 names: it saves Hard as the child's default (`ActivityScene.ts:611-612`), and with that default every game never played, of any skill, opens at its top level (`src/core/progress.ts:1439`; `docs/decisions.md:51`). |
| H4 | answered | No two-answer recorded rounds are left (story 09 AC1, AC3); the card counts as `glow` (story 07 AC2); the four Hanukkah games can move down (story 06 AC3); story 10 AC3 measures it. The measured shares are Part B, U3. |
| H5 | answered | Rule 6 points 2 and 3; story 11 AC2 (closing corner), story 12 AC2 (strokes meet). What the judge is given to do it with is Part B, H5. |
| H6 | answered | Corners come from a table read by eye (story 11 AC1); cursive gets no corner check (story 12 AC3). |
| H7 | answered | Story 02 AC2 (pass list), AC3 (fail list), AC4; the fallback "keeps today's judge and is named" (story 11 AC4, story 12 AC4). What is in the two lists is Part B, H6. |
| H8 | answered | Section 4; nine cards and four show-again groups; story 08 AC2, AC3. Section 4 names no row for `decorate`, `slide-sled` and `my-room` L2 and L3; check (e) would report them. |
| H9 | answered | Rule 2 "fact cards"; story 08 AC1. |
| H10 | answered | Section 0 (2026-12-20); story 08 AC4. What the card has to show is Part B, H4. |
| H11 | answered | Story 00 runs first; AC1, AC2, AC7. Where the room is to come from is Part B, H2. |
| H12 | answered | Rule 1 "Sound off"; story 05 AC7; story 07 AC3; story 01 AC7 (sound on and off). |
| H13 | answered | Rule 8; story 01 AC1 (sitting book), AC6 ("browser only" is listed, never skipped), AC7. The time of the browser part is left to be measured: Part B, U7. |
| H14 | answered | Section 7: one story after another; engine owners named. Whether the owners match the code is Part B, U5. |
| U1 | answered | Section 1 "What guessing can still do"; Rule 4; story 09 AC6; question 2. A blind child gets the star and that is said plainly. |
| U2 | answered | `more-or-less` gets "the same" and misses carry across rounds (story 07 AC1, AC4, AC8). How often the card is met is Part B, U2. |
| U3 | answered | Warm-ups are not recorded (Rule 4; story 09 AC3); one bar. |
| U4 | answered | Rule 3; story 06 AC2. |
| U5 | answered | Section 0 row 1 says "Changed"; question 1; story 07 AC9. |
| U6 | answered | Rule 1; story 05 AC3, AC4, AC5. What else is on screen at the first hearing is Part B, H7. |
| U7 | on paper | Goal 5 is tested by "the knows-it child of the sweep moves up within two sittings" (family AC3; story 09 AC8). That child is right 8 times in 10 by definition, whatever the level asks, so the check measures the bar and the sitting length, not whether a child of 3 can do the level. Only "the first recorded rounds need no reading" looks at the level itself. Goal 5's criteria sit in the family stories, which section 7 cuts first. |
| U8 | answered | Section 0 row 3; Rule 2 show-again groups; story 08 AC7. |
| U9 | answered | Rule 6 "Play"; story 11 AC7 (no counted try; "trace with me" after two redraws). |
| U10 | answered | Rule 6 "How strict"; story 11 AC3; question 6. |
| C1 | answered | Section 0 last row; story 11 AC5; story 12 AC8. Six "size it as a share of the letter" changes are still in story 12's game lists, for its grill step to decline. |
| C2 | answered | Story 06 AC7 amends the 12-25 entry (the ring is gone). Section 0 row 2 still calls it "the code is fixed to match". |
| C3 | answered | Rule 4 last point; story 01 AC5 (by level, with reasons; `snow-friend` and `build-house` L2, L3 not exempt). |
| C4 | answered | Section 0 voice row; story 00 AC6; "inside the first download" in stories 04, 07, 08 and the family AC5. |
| C5 | answered | Growing wait: story 05 AC6. Answers grow: story 09 AC5. Praise: story 07 AC7. |
| P1 | answered | Section 8; the family stories' `grill` and `verify` steps write one block per game; AC1, AC4. The grill is one pass over a family's audit changes; no game gets its own plan step. |
| P2 | answered | Header; section 0 (2026-12-05); story 07 "No early look"; story 21. |

## Part B. New findings

- Vocabulary mismatches: 3
- Hidden assumptions: 8
- Unresolved tensions: 9
- Convention violations: 4
- Posture mismatches: 3

## Vocabulary mismatches

- **V1** — A two-answer miss is recorded as `glow`, and two-answer rounds are not recorded.
  - Plan location: section 2, "Recorded round" (`glow` is "two or more misses, or the card played, or the answer shown, or a two-answer miss"); story 07 AC2 (the same words).
  - Found: Rule 4 says two answers are a warm-up and "warm-ups are not recorded"; story 07 AC4 ("two warm-up rounds of two answers that are not recorded"); story 09 AC1 ("every recorded round ... has at least three answers") and AC3 ("No level stays on two answers"). After story 09 there is no recorded round in which a two-answer miss can happen.
  - Question for planner: is a miss in a warm-up written to the record or not, and does it add to the count of misses that brings the card?

- **V2** — "Two or more misses" can be read two ways, and the two readings send the same child opposite ways.
  - Plan location: section 2 ("Misses carry from round to round"; `hint` is "right after one miss", `glow` is "two or more misses"); story 07 AC1, AC2.
  - Found: the count now runs across rounds, so "two or more misses" is either misses inside this round or the running count. In `ladder.txt`, a child who is always right on her second tap (one miss every round, three or four answers, three rounds a sitting): if it means this round, 67% of her rounds are `hint` and 33% `glow` (the card), and she never moves down; if it means the running count, 67% are `glow` and she moves down in 100 of 100 runs. The plan also does not say whether the count starts again at each sitting; for the child who tries each answer in turn that moves the share of sittings with a card from 52% to 60%.
  - Question for planner: which count decides `hint` or `glow`, and does the count of misses carry from one sitting to the next?

- **V3** — "Miss 4" has no meaning once "the count goes back to nothing after the card", and no criterion says when the answer is shown.
  - Plan location: section 2 picture ("miss 3 -> THE CARD, then the question; miss 4 -> the answer, with its reason"); Rule 2 ("the count goes back to nothing after a round right first time or after the card"); story 07 description.
  - Found: if the count is nothing after the card, the next miss is miss 1 and brings a try-again line; the answer would then never be lit, and three more misses bring the card again. If the count is not reset inside the round, the reset "after the card" has another meaning that is not written. Story 07's nine criteria cover the count, the record, the card, the warm-ups, the try-again line for `more-or-less`, praise and the sweep. None says that the answer is lit after the card, that its reason is said, or what a warm-up miss says. Story 08 has none either.
  - Question for planner: after the card has played, which miss lights the answer, in the same round and in the next, and which story's criterion holds "the answer with its reason"?

## Hidden assumptions

- **H1** — The Rule 2 table assumes a wrong answer cannot be tapped twice.
  - Plan location: Rule 2 table, row "Three": "Miss 3: The round is won by now"; Rule 5: "trying each in turn makes two misses".
  - Why this matters: the brief says "The wrong answer stays, the round is not dealt again" (`research-brief.md:67`), and Rule 1 plans for it ("or land on the same wrong answer again"). A blind child, as the sweep defines her ("taps any answer at random"), can then miss any number of times in one round. In `ladder.txt` (three answers, three rounds a sitting): the child who tries each in turn meets 18 to 24 cards in 100 rounds; the blind child who can tap a wrong answer again meets 54 to 58 in 100 rounds, so more than every second round stops for a card of 5 to 8 seconds. No story says wrong answers are taken away or stay.
  - Question for planner: after a miss, does the wrong answer stay tappable, and is the sweep's blind child one who can tap it again?

- **H2** — Story 00 assumes 1.5 MB is in three places, and none of the three has a size.
  - Plan location: story 00 description (sizes by kind only: map art 30.63 MB, voice 18.23, code 3.23, music 1.49, icons 0.50, ui 0.36), AC2, AC3; risks, row 4.
  - Why this matters: (1) "files that no code path loads": no file or size is named. (2) "voice lines only heard in places outside the first nine map tiles, moved to the later pack the way outer tiles already are": outer tiles are not in a later pack; they are left out of the build's install list and "only shown with `?world=all` while the map is being built" (`vite.config.ts:31-33`). If every place a child can reach is inside the nine tiles, AC4 ("nothing said in the first nine tiles, in any game reachable from them") leaves this place empty; the country villages' lines already went to the later pack on 12-22 (`docs/decisions.md:156`). (3) "the largest map pictures saved again": see C2. The target (53.5 MB) and the metric are fixed before any of the three is measured.
  - Question for planner: how many bytes are in each of the three places today, and which lines can a child not hear from the nine tiles?

- **H3** — The allowance of 120 new clips is stated without a count of the lines the rules ask for.
  - Plan location: risks row 4 ("The epic's allowance is 120 new clips (about 1.2 MB) and the code"); story 00 AC7; story 08 risk ("count before recording").
  - Why this matters: counting only what the plan names: a try-again line "that names what she picked and what is wanted" and a reason for the shown answer, for each game with a right answer (story 08: "about 90 games"); lines for nine cards; 8 praise lines; a spoken question for 13 games; three hint lines and the `look-find` names (story 04); "Slow down. Listen first."; the not-yet lines of story 11; and the family lists (round 1 counted 129 of 286 audit changes that mention something said). The founder's hint lines are 130 by themselves (`content/lines/hints.json`: 65 sentences and 65 "three times" lines), which is more than 120 before any other line. Whether his takes count against the first download was not checked in this pass; his set is marked `default: true` (`content/voice/founder.json`). The fallback in question 5 (58 MB) is about 300 clips of room.
  - Question for planner: how many new clips do Rules 1, 2 and 6 need when counted game by game, and are the founder's 130 hint takes inside the allowance?

- **H4** — The hint card assumes pictures and takes that were not found.
  - Plan location: section 0 (2026-12-20: "pictures that light as he reads. The 130 lines exist"); story 08 AC4 ("Where none exists it plays the pictures with his recorded sound clip"); section 1 ("Not in this epic: new painted scenes or characters").
  - Why this matters: the 65 hint sentences name 179 different example words (`hints.json`, `words`). A file with the word's name exists under `docs/art` or `public/assets` for 34 of them (a rough match by file name; a picture under another name would be missed). Not found, for example: ant, bath, beard, cage, cereal, elbow, igloo. The founder's voice set holds 56 clips in all (`content/voice/founder.json`) against 130 hint lines, and no hint line is spoken anywhere today (`src/core/soundHints.ts:8-10`). Family AC6 says "nothing is drawn as a placeholder".
  - Question for planner: for a letter whose three example words have no picture and whose line has no take, what does the letters-and-sounds card show and say?

- **H5** — Rule 6 assumes the judge can see things it is not given, and its tests have no numbers.
  - Plan location: Rule 6 points 1 to 6; story 11 AC2, AC3; story 12 AC2.
  - Why this matters:
    - A drawn line is a list of `{x, y}` with no time (`src/core/activities/writing/trace.ts:22-27`). "Stopping on the corner dot and turning also counts" cannot be told from a line that did not stop.
    - The judge gets one drawn line and the model (`checkStroke`, `checkTrace`, `trace.ts:220-248`); the rule class keeps the index of the stroke due, not the lines already drawn (`tracing.ts:98-113`). "The drawn strokes must meet there" needs the earlier drawn stroke. "Within the band" is 34 to 50 px either side (`content/writing/levels.json`) on letters 112 to 350 px tall, and each accepted stroke already starts within 40 to 56 px of the model's start.
    - No number is given for "turns sharply", "a short stretch", "stays near the straight line" or how near the ends must be for "closes". Story 02 reports today's roundest passing corner (AC4) and whether a corner check "could tell" the lists apart (AC6); no criterion in 02, 11 or 12 writes the thresholds down or says which story sets them.
    - The one fixed outcome is the triangle at L2 (story 11 AC3). Worked for that shape (`geometry.ts:128-129`, size 300): rounding by a quarter of the side cuts the corner about 43 to 44 px inside the point and turns over about 89 px of line; by an eighth, about 22 px and 44 px. The band there is 42 px. At L3 (size 280, band 34) the same two cases are about 41 and 20 px. For the square, for shapes inside other games, and for every letter and numeral, no pass or fail rounding is stated.
  - Question for planner: which story fixes the numbers for each of the six conditions, in pixels or as a share of the shape, and what does the judge receive for "stopped at the corner" and for "strokes meet"?

- **H6** — The pass list and the fail list do not hold the line a child draws.
  - Plan location: story 02 AC2 ("the model with every point pushed up to 15 px sideways"), AC3 (the fail list); Rule 6 "How strict".
  - Why this matters: the square and the triangle are 5 and 4 points (`geometry.ts:126-129`); with "every point" pushed they are still shapes with sharp corners and straight sides, so they do not test the new checks. The audit's own wobble resampled each stroke every 24 px and pushed each point 10 to 15 px (`zz-writing-drawing-probe.test.ts:181-186`): a line that turns sharply everywhere. The fail list has clean circles only. A wobbly circle on the triangle, which is what a small child's circle is, is in neither list, and under a check for "a sharp turn within a short stretch" it may show sharp turns at the corners. The audit found careful lines refused at 20 to 25 px of wobble (round 1, H7); the pass list stops at 15. Story 12 AC8 says small letters "are fixed by the corner and forward-only checks"; the audit's small-letter faults include a blind zigzag passing as e and m, which have no corners, and the fail list names S and z only.
  - Question for planner: how is the pass-list wobble made for a model of four points, and is a wobbly circle on the triangle, and a zigzag on e and m, on the fail list?

- **H7** — "The first hearing in full" assumes nothing else is on screen.
  - Plan location: Rule 1 "First hearing"; story 05 AC3, AC4; section 0 ("The silent how-to card is not changed by this epic").
  - Why this matters: on a child's first open of a game the how-to card opens by itself over the game (`ActivityScene.ts:437-439`) in the same moment the spoken opening starts (`:411-423`). It is a film with written captions and a "Let's play!" button, and it closes on a tap beside it (round 1, V4). So the hearing that must be complete, and that story 05 makes as long as the lines take with no 12 or 25 second end, plays under a moving card. Nothing says whether a tap on "Let's play!" during the voice is one of the taps that wait, or whether "heard" is saved when the voice ends behind an open card.
  - Question for planner: on a first open, which comes first, the card or the voice, and does closing the card while the voice is still speaking count as heard?

- **H8** — "Each miss says why" has a criterion for one game.
  - Plan location: section 1 ("each miss says why"); section 2 ("Try-again line: what she picked, and what is wanted"); Rule 2 table (misses 1 and 2 in every game).
  - Why this matters: story 07 AC6 gives `more-or-less` a try-again line that names the pick. No criterion in story 08 or 09 does it for the other games; the family lists hold hint changes for some games, each in its own words. Brief line 76 counts 54 games whose help today is "the question said again".
  - Question for planner: after story 08, what does a child hear on her first miss in a game whose audit proposed no new hint line?

## Unresolved tensions

- **U1** — The bar, the sitting size and the two targets cannot all hold.
  - Plan location: Rule 5 ("5 of the last 6"; knows it 8 in 10 moves up within two sittings at least 8 times in 10; fewer than 20 blind players in 100 within six sittings); story 10 AC1, AC2, and its risk ("sittings are about five recorded rounds, so two sittings can meet 5 of 6"); section 2 ("Round: 3 to 6 in a sitting").
  - Tension: worked exactly in `bars2.txt` for 5 of the last 6:

    | Recorded rounds a sitting | Knows it 8 in 10, up in two sittings (want 80% or more) | Blind, three answers, up in six (want under 20%) | Blind, four answers |
    |---|---|---|---|
    | 1 | 0% | 1.8% | 0.5% |
    | 2 | 0% | 6.9% | 2.0% |
    | 3 | 65.5% | 11.6% | 3.6% |
    | 4 | 77.6% | 16.2% | 5.1% |
    | 5 | 86.3% | 20.5% | 6.5% |
    | 6 | 92.7% | 24.6% | 8.0% |

    With three answers no row meets both targets. Over every bar "K of the last W" with W up to 10: none meets both at 2, 3 or 4 recorded rounds a sitting (nearest at 4: 6 of 8, 79.7% and 13.4%); at 5 a sitting, 6 of 8 and 7 of 10 do. Today's 4 of 5 gives 80.3% and 28.4% at 3 a sitting.
    Sittings: of the 191 rows that give a number in the four `content/*/levels.json` files, 94 have 3 rounds, 50 have 4, 37 have 2, 9 have 5 and 1 has 6. Story 03 AC2 makes one sitting one recorded round in `pattern-quilt`, `jigsaw`, `calm-maze`, `calm-coloring` and `decorate`; stories 15 and 18 make the whole jar (`firefly-numbers`), the whole picture (`coloring`) and the whole way (`maze`) the round. With one or two recorded rounds a sitting, no child can move up in two sittings. The plan does not say whether a first level's two warm-ups are two of its rounds (a 3-round level then records 1) or are added in front of them.
  - Question for planner: how many recorded rounds does a sitting have, level by level, after stories 03 and 09, and which of the three gives way where the answer is under five: the bar, the "two sittings" target or the "20 in 100" target?

- **U2** — Misses carried across rounds bring the card on a question she has only just met, and the audits call that a fault.
  - Plan location: section 2 ("a child who tries each of three answers in turn meets the card at her third miss, one round later"); Rule 2; story 07 AC1, AC8 ("The each-in-turn child meets the card").
  - Tension: in `ladder.txt`, for the child who tries each of three answers in turn, two cards in three come on a round's first tap: one miss on a new question, then a card about another example, when the two misses that earned it were on the question before. In a three-round sitting she meets a card in 52% of sittings (75% with five rounds), so AC8 holds about every second sitting. The same carry-over is listed as a fault to fix in three audits whose changes are in the stories: `leaf-sort` ("the third wrong drop of the game lights the basket on a leaf's first try": start the ladder again for each leaf; stories 09 and 18), `picture-word` ("count wrong tries per card, not per round"; story 14), `dot-to-dot` ("count them for each dot"; story 03). `docs/decisions.md:27` says of the spin games: "Each locked letter starts a fresh hint ladder."
  - Question for planner: when her third counted miss is the first tap of a new round, does the card play there, and are the three audit changes above done, declined or changed by Rule 2?

- **U3** — "A blind player who moves up comes back" is short of its own number in some cases, and the down rule also takes children who are not guessing.
  - Plan location: Rule 5 third point; story 10 AC3 ("at least 9 in 10 are back down within three more sittings").
  - Tension: from `ladder.txt`. A blind player just moved up, three more sittings: back down in 83% to 98% of runs where the next level has four answers (83% is three rounds a sitting, each answer tried in turn, "two or more misses" read as this round); 57% to 92% where the next level still has three answers. Rule 4 gives "three, then four", but `shell-sort` ("level 2 an ordering of 3") and `blend-it` (three at L2 and L3 today) keep three. For other children at a second level, six sittings of three rounds: knows it 8 in 10 moves down in 1% to 5% of runs; knows it 6 in 10 moves down in 30% to 39% (and up in 56% to 60%); always right on her second tap moves down in 0% or 100%, by the reading in V2.
  - Question for planner: is AC3 meant for every level or only where the next level has four answers, and is a child who is right first time 6 times in 10 one the down rule is meant to move?

- **U4** — The child the founder described, who taps one side, is not a pass or fail in the sweep.
  - Plan location: story 01 AC3 (c) and (d) name the blind child and the knows-it child; the first-answer child and the each-in-turn child have no number to meet; Rule 4 ("Comparing games get 'the same' as the third").
  - Tension: a child who always taps the same net is right whenever the answer is on her side. Today "the same" is the answer in 1 round of 4 at the one level that has it (`content/numbers/levels.json:31`; `numbers/games.ts:287-293`). At that rate her chance a round is 37.5%, and with 5 of the last 6 she moves up within six sittings in 18%, 25% or 31% of runs (3, 4, 5 rounds a sitting; `oneside.txt`). If "the same" is right in 1 round of 10: 34%, 45%, 54%. Only at 1 round in 3 is she the sweep's blind child (11.6%, 16.2%, 20.5%). How often "the same" is the right answer is not written in Rule 4 or in stories 07 and 09.
  - Question for planner: how often is "the same" the right answer at a first level, and does the sweep fail a game where the one-side child moves up more often than the blind child's limit?

- **U5** — "Each engine has one owner" does not match the code or the stories' own lists.
  - Plan location: section 7 slice table; story 14 AC8 and `owns_engines`; story 18 AC8; story 19 AC8; story 09 design decision ("This story owns every level table").
  - Tension:
    - Story 14 lists the spin engine as "spin-blocks, big-blocks, letter-dice, dreidel-letters". In the code `SpinBlocksView` serves `spin-blocks`, `holiday-words` and `big-blocks` (`ActivityScene.ts:194-199`); `letter-dice` has its own view (`:206`); `dreidel-letters` is a `CollectView` game (`ActivityScene.ts:223`, `FindsViews.ts:199`), which is story 19's engine. `holiday-words` is in story 14's own game list and not in its engine list.
    - The collect engine's owner is story 19, the last family. Changes inside it are needed by story 05 (ask each round with `hear`), 06 (the ring), 09 (three baskets in `leaf-sort`, `shell-sort`, `season-sort`), 13 (`first-sound-hunt`, `letter-leaves`), 14 (`dreidel-letters`: "serves every walk-and-collect game") and 18 (the sorts).
    - The decorate engine's owner is story 18; story 03 AC2 changes how `decorate` records.
    - `more-or-less`'s three audit changes are in the game lists of stories 04, 07 and 15. One of them ("finish needs three rounds right first time") is the opposite of Rule 4's fixed sitting.
    - Story 09 owns every level table; stories 13 and 16 add first rows and change rows (`letter-wheel`, `missing-letter`, `skip-count`, `missing-number`, `order-numbers`, `shop-change`).
  - Question for planner: for the collect engine, which story makes a change that stories 05 to 18 need before story 19 runs, and which games does each engine's owner list hold when read from the code?

- **U6** — Three things are built before the story that they depend on, or tested before they exist.
  - Plan location: story 10 AC4; story 03 AC2; story 13 `grill` step; section 7 ("slices A to F are the must-haves ... The family stories go on after it, each one releasable").
  - Tension: (a) story 10 AC4 builds the one-time level move for first rows that stories 13 to 19 add later, with a unit test that "loads a save from 1.1.2"; the rows it moves for do not exist when it is tested. If slices A to F ship first and each family story ships after, a child's save passes through several versions, and "once" has to be once for each game in whichever version adds its row. (b) Story 03 changes what five games write to the record before story 01 moves that writing into the sitting book. (c) The family stories' grill step reads changes "against the shared rules as they are now built (stories 05 to 12)", while stories 13 to 16 depend on story 10 only.
  - Question for planner: what marks, per game, that a saved level has already been moved, and does story 13 wait for story 12?

- **U7** — Several criteria need the whole browser sweep, which the plan says a pull request does not run.
  - Plan location: Rule 8 ("a full run is for a release, and a pull request runs its own games"); story 05 AC9; story 06 AC1 ("the waiting child (30 seconds) passes everywhere"); story 21 AC1; every story's `checks` ("npm run guess:sweep").
  - Tension: the waiting child alone is 30 seconds at the first and the top level of each game, with sound on and off: 118 x 2 x 2 x 30 s is 3.9 hours of waiting before any game loads, about 2 hours with two workers, on a machine that is shared. The early-tap child is extra. Story 01 AC7 leaves the real time to be measured and written down. Stories 05 and 06 each touch every game's panel, so "its own games" is all of them.
  - Question for planner: for stories 05 and 06, is the full browser part run on the pull request, and what is done if it does not fit in a working session on this machine?

- **U8** — On her third miss a small child waits through a line, a lock, a card and the question, with a third answer she did not have before.
  - Plan location: section 2 sizes (try-again line 2 to 4 s; the card about 5 to 8 s); Rule 1 "After a miss" (2 s more each time, up to 8); story 07 AC3 ("Taps on the game wait while it plays"), AC4; risks rows 2 and 3.
  - Tension: by the plan's own sizes the third miss costs 9 to 16 seconds before a tap counts again (line, card, question), and up to about 24 with the growing wait. Nothing lets her close the card. For a blind child who can tap a wrong answer again that is every second round (H1). At the same time `more-or-less` L1 goes from two nets to two nets and "the same": today "the same" exists only at the top level (`numbers/games.ts:268`), and at L1 the right answer to "which has more" will sometimes be "neither". The founder's words on the other side: "locks you out a little bit" and his daughter "wants to play a lot of them but there are some that are tough". The check that a first level is still easy is the one in Part A, U7.
  - Question for planner: what is the longest a child waits after one tap, and at a first level is "the same" an answer a child of 3 is meant to give?

- **U9** — The question is said again every 20 seconds with no end.
  - Plan location: Rule 3 ("After 12 quiet seconds the question is said again, and every 20 seconds after that"); story 06 AC2.
  - Tension: a tablet left open in a game says the question 180 times an hour. Today the quiet ring is silent. The slide games' rule of the same day is "a reminder is said at most once in 8 seconds ... a lift part-way is answered once per page" (`docs/decisions.md:166`). A child who is thinking, which Rule 3 says costs nothing, is spoken to every 20 seconds.
  - Question for planner: after how many repeats does the guide stop, and is a repeat held back while her finger is on the screen?

## Convention violations

- **C1** — "The same" in `hungry-fish` contradicts a written decision that is not in section 0.
  - Plan location: Rule 4 ("Comparing games get 'the same' as the third (`more-or-less`, `hungry-fish`, `measure`, `balance`)"); story 09 AC2.
  - Convention: `docs/decisions.md:99` (2026-12-03, PANT-1667): "bigger number has no 'equal' rounds at any level. On L3 (10 to 100) the fish turns into the < or > sign, its open mouth facing the bigger number." The game teaches the sign by the fish's mouth; a round whose answer is "the same" has no mouth to face.
  - Question for planner: is the 12-03 decision changed, and what does the fish do in a round where the two numbers are the same?

- **C2** — Raising the limit, and saving the big map pictures again, go against three written entries.
  - Plan location: story 00 AC3 (3), AC5; question 5 ("the plan raises the limit to 58 MB ... he can say no").
  - Convention: `docs/decisions.md:154` (2026-12-18): "The 55 MB install budget is not raised for it ... a full second voice needs the budget question answered first." `:156` (2026-12-22): "the limit stays". `:151` (2026-12-12): each large tile "takes the lowest WebP quality that passes check C2", so a lower setting fails that check by its own definition; the entry before it (`:150`) is the founder on "the lines and blockiness you told me we fixed". Question 5 rests on "a small first download matters", which is the thing being raised. Section 0 lists none of the three.
  - Question for planner: is the budget question one the plan may answer for him in story 00, and which pictures are "the largest map pictures" if the large tiles are already at their floor?

- **C3** — "One row below the best she has earned" changes a written rule for where a new game opens, and says nothing about bands.
  - Plan location: Rule 5 fourth point; story 06 AC5.
  - Convention: `docs/decisions.md:51`: "A new activity starts at the band's level (A lowest, C highest, B the middle rounded down) or at the best level the child reached in another activity with the same skill, whichever is higher; with Hard as the child's default it starts at its top level." The code is `progress.ts:1435-1440` and `skills.ts:277-282`. A child in band C, D or E opens every new game at the top whatever she has earned. Section 0 does not list this entry.
  - Question for planner: for a child in band B or C, and for one whose default is Hard, at which row does a game never played open after story 06?

- **C4** — The family lists change five game decisions that section 0 does not name.
  - Plan location: section 0 ("Earlier decisions, and what this plan does with each"); the game lists of stories 09, 14, 16, 18, 19.
  - Convention, each from `docs/decisions.md`:
    - `:17`: kinara, "Easy glows the next candle; Hard doesn't." Story 19: "show the glow only after a wrong try or a wait".
    - `:27`: spin blocks, "Tapping is never wrong on its own, because a child has to turn past wrong letters to reach the right one." Story 18, `big-blocks`: "A block turned past its right letter counts as a wrong try for the level".
    - `:89`: "a sight word memory miss is not a wrong answer ... because guessing is how the game is played." Story 14, `sight-memory`: "Record a pair by how it was found (misses, glow)".
    - `:100`: make ten, "rounds end the moment the balance is level, so a child can never drop one apple too many". Stories 09 and 16: "let the child add and take back apples and tap the balance to check".
    - `:39`: snow friend, "L1 glows the next ball". Rule 3 and story 06: nothing points at the answer.
    The family grill step reads each change "against the shared rules as built"; it is not told to read it against `docs/decisions.md`.
  - Question for planner: are these five changed on purpose, and where is each change written as one?

## Posture mismatches

- **P1** — Several metrics have a baseline that was not measured by the thing that will verify it.
  - Plan location: the `metric` blocks of stories 05, 06, 08, 09 and 13 to 19.
  - Posture reference: founder, 2026-12-12: a real verification pass before anything goes live.
    - Story 08: baseline 54 "games with a right answer and no teaching", source "guess sweep check (e)". Story 01 AC3 says every game with a right answer fails (e) on the day the sweep is written. The 54 is the brief's count of games whose help is the question said again (`research-brief.md:76`); the audit data has 55 with `teachingHint: false`.
    - Story 05: baseline 68 is 55 plus 13 from reading the code; the source that verifies it is the browser sweep at first and top level only.
    - Story 06: baseline "about 60 (four worlds and three games)".
    - Story 09: baseline 25 is games (19 and 6); check (b) counts lines per game and level, and two-answer rounds above the first level are in it too (`hungry-fish` at every level, `patterns` L3, `shape-walk` L3).
    - Stories 13 to 19: the baselines add up to the audits' 286 changes, but each counts changes owned by other stories (story 18's 49 include the off-by-one and piece-as-round changes of story 03), so they reach 0 by marking, not by work in the story. Stories 15 and 16 share one metric name and one checklist file with baselines 36 and 25.
  - Question for planner: which baselines are set by the sweep's first run in story 01, and which stay as counts from reading?

- **P2** — Stories name working files outside the repo as things to read and reuse.
  - Plan location: story 01 `key_files` (`/pantheon/scratch/.../grill/bars.mjs`, "reuse its method"); story 02 (`zz-writing-drawing-probe.test.ts`, "the probe used in the audit"); story 10 (`grill/bars.txt`); story 21 (`/pantheon/scratch/kids-learning-app/emu-check/evidence/scripts/`).
  - Posture reference: the standing rule that scratch is cleaned when a task is done; founder, 2026-12-12: repeated work is pulled into documented tools in the repo. A story run weeks from now may find none of the four.
  - Question for planner: which of these are copied into `tools/guess` and `tools/scribble` by the stories that need them?

- **P3** — What the founder asked for by name is in the part the plan cuts first.
  - Plan location: section 7 ("If the New Year version is cut ... slices A to F are the must-haves ... The family stories go on after it").
  - Posture reference: `epic.yaml` `source.founder`: "for the post-New Year's release, I would really like us to have deep dived basically every game"; "loop of grill, triage, plan, execute, verify for all the little games coming up for the new years release"; his daughter "wants to play a lot of them but there are some that are tough". The per-game loop, the 26 games marked too hard at 3, and goal 5's criteria are in stories 13 to 19 only. No date is given, and section 7 says 22 stories are "weeks, not days".
  - Question for planner: if the cut falls after slice F, what is the New Year version called to him, and which of the too-hard games has a first level by then?

## Notes

Signals, not findings.

- **Story 20.** `gdd-20-recognizers-reading.yaml` went to `status: complete` while this pass ran (commit `a1a0371b`; `docs/recognizers.md` now exists). `epic.yaml` still says "not started".
- **Already built.** Stories 12 and 17 carry "make PenInput check the listening shield" for nine games. `docs/decisions.md:164`, point (1), says it was built on 12-25, and `src/scenes/activities/writing/kit.ts:120` checks `this.s.listening`.
- **A word in use.** The writing level table already has a field `corner` that means "the tiny model in the corner" (`tracing.ts:488-490`, `words.ts:261-263`). Story 11 adds `corners.json` beside it.
- **Easy and Hard for levels.** Story 01 AC5 says "season-tree (Easy)" and section 4 "season-tree (Hard)", after section 2 defines levels as L1 to L3.
- **Exempt and carded.** `gingerbread` and `trim-tree` are exempt with no level in story 01 AC5 and are on the Names card in section 4; `hanukkah-window` L1 is both.
- **Counts.** Section 4 says "the 20 tracing and writing games"; the writing family has 22, and with `free-draw`, `dot-to-dot`, `my-name` and `greeting-card` named apart that leaves 18.
- **Two files, one rule.** Story 09's risk says a game that needs a missing picture stays "on the known-failures list with the reason"; its AC1 says check (b) "passes everywhere and its lines leave the known-failures list"; story 21's target is 0.
- **A warm-up tells the answer on one miss.** "This net has five. That one has two. Two is fewer." is said after the first miss of a warm-up (Rule 2 table). The plan says so openly; the founder's sentence is three wrong tries before a hint.
- **Sound off.** Rule 1 says "the question's picture carries it". Not every question has a picture ("which letter says sss").
- **What draft 2 does well against round 1.** 34 of 37 findings have a criterion in a story, the terms are defined before they are used, the fly-in is kept in three places (section 0, story 00 description and AC2), and the founder is shown the work once, at the end.

## Out of scope (this pass)

Grill does NOT propose solutions, score quality, gate work, or prioritize findings. Each finding ends with a question for the planner.
