# Grill Record — games-deep-dive

**Source draft:** `.pHive/epics/games-deep-dive/docs/design-discussion.md` (draft 1, commit `8d59ed39`)
**CONTEXT.md substrate:** absent (reduced fidelity). The draft was read against `docs/decisions.md`, the code and the six audits instead.
**inconsistency_risk_signals:** present (`research-brief.md`, "Things the plan must not trip over", 10 signals, and "Not checked")
**round_number:** 1
**unresolved_count:** 37
**Generated:** 2026-12-25T20:44:01-06:00

## How this pass was done

- Every claim below was checked in the code or the audit files, not in the brief's summary. `file:line` is given beside each.
- Two small measurements were made for this pass, with plain node scripts (no browser, no build). Scripts and output are in `/pantheon/scratch/kids-learning-app/games-deep-dive/grill/`:
  - `bars.mjs` / `bars.txt`: how often a made-up child clears a level bar. Each round is right first time with a fixed chance; rounds are independent; only rounds at the current level count, as in `adapt()` (`src/core/skills.ts:294-300`). It gives 71% and 82% for today's bar with two answers, which matches the audits' 71% (`more-or-less`) and 82 to 83% (`balance`, `measure`), so the model is close to the real rules.
  - `turns.mjs` / `turns.txt`: every sharp turn inside every stroke of the 62 print and 52 cursive letter models (`content/letters/print.json`, `cursive.json`), sampled the way `src/core/letters/strokes.ts:68-110` does.
- Not done: nothing was run in a browser, and no build was made. Sizes of the built app are taken from `docs/dev.md:252` and the brief.

## Summary

- Vocabulary mismatches: 6 findings
- Hidden assumptions: 14 findings
- Unresolved tensions: 10 findings
- Convention violations: 5 findings
- Posture mismatches: 2 findings

## Vocabulary mismatches

- **V1** — "Hint" means three things, and the founder's sentence uses it for one of them.
  - Draft location: line 11 ("The answer is shown on the third wrong try ... Kept. A teaching step is added on the second wrong try"), lines 67-69 (line, card, answer), line 81 ("The teaching step plays, then a fresh round is dealt").
  - Reference: `docs/decisions.md:164` and `src/core/activities/rules.ts:32-37` quote him: "they have to get it wrong three times before we're going to give them a hint". The brief quotes him the same day calling the new pop-up "the hint ... popping up the little hint that kind of walks through it". The draft reads the first "hint" as the lit answer and puts the pop-up on try 2. "Teaching step" (lines 11, 81) and "teaching card" (line 51) are not said to be the same thing.
  - Question for planner: which thing is "the teaching step" in Rule 4 (the try-1 line or the card), and on which wrong try does the founder's "hint" (the pop-up) come: the second, as drawn, or the third, as his sentence says?

- **V2** — "Needed the shown answer" does not mean the answer was shown.
  - Draft location: line 91 ("The going-down rule (3 of the last 5 needed the shown answer)"), line 41-42 ("recorded 'first time' only if no wrong try, no card and no shown answer").
  - Reference: `src/core/activities/rules.ts:53-59` (`WRONGS_THAT_COUNT_AS_SHOWN = 2`) and `ActivityScene.ts:945`: the record writes "glow" from the second wrong try, while the answer lights on the third. The record has three values only, `first`, `hint`, `glow` (`src/core/skills.ts:265`). The draft adds two new ways a round can go (the card played, the quiet-time card played) and does not say which of the three values each one is.
  - Question for planner: what is written in the record for a round where the card played, where the 20-second card played, and where a two-answer round was dealt again, and which of those count toward going down?

- **V3** — "Level" and "mode" are defined as two things, but Easy and Hard are a jump to the first and last level, made from the child's own bar.
  - Draft location: lines 49-50 ("Mode: Easy, Hard or Play, picked by a grown-up or the game"), line 84 ("`gingerbread` L1 ... `season-tree` Easy"), line 104 ("passes at L1 and L2 and fails at L3"), line 126 ("Easy and Hard buttons off").
  - Reference: `ActivityScene.ts:608-612`: the Easy button calls `setLevel(..., 0)` and Hard `setLevel(..., levels - 1)`. The buttons sit on the game's bar and stay live while taps wait (`ActivityScene.ts:687`). Some games have two levels, not three (`src/core/skills.ts:5`). The draft's exempt list names one game by level and another by mode.
  - Question for planner: is a rule written "at L1" meant for the first level whoever chose it, and is a rule written "Easy" the same statement? Who is meant to press Easy and Hard?

- **V4** — "How-to" is used for a silent card and for a spoken opening.
  - Draft location: line 13 ("how-to sample"), line 51 ("the size of the how-to card"), line 62 ("the how-to and the question are heard in full; no tap shortens them ... the how-to is not repeated").
  - Reference: the how-to card is an animated film with written captions and a "Let's play!" button; it says nothing (`src/scenes/activities/TutorialOverlay.ts:1-22`, no speech call in the file). It closes by itself, or on "Let's play!", or on a tap beside it. What is spoken as a game opens is the view's `intro()` or `start()` (`ActivityScene.ts:411-423`), and in many games that opening is the first round's question.
  - Question for planner: in Rule 1, which of the two is "the how-to" that must be heard in full on a first sitting and is left out on later ones: the card, the spoken opening, or both?

- **V5** — "Round" is "one question" in the glossary but a step or a piece in the record the level bar reads.
  - Draft location: line 47 ("Round: One question. A game has 3 to 10"), line 89 ("7 of the last 8"), line 116 ("300 seeded sittings a level" against "within six sittings").
  - Reference: `docs/decisions.md` 2026-12-03 (PANT-1667): games answered in steps score each step. The audits measure every firefly, every jigsaw piece, every quilt square and every maze step as a recorded round (brief, section 7; `numbers.json` `firefly-numbers`). `more-or-less` has 3 or 4 rounds a sitting (`content/numbers/levels.json:29-31`).
  - Question for planner: does "7 of the last 8" count questions or recorded steps, and is the blind player's sample 300 sittings or 300 children of six sittings each?

- **V6** — "Play" is a mode with written rules of its own, and the draft says what it does only for writing.
  - Draft location: line 50 ("Play never moves the level"), line 106 (Play in Rule 6), lines 60-91 (Rules 1 to 5, silent on Play).
  - Reference: `src/core/play.ts:40-106`: in Play a choice game never fails, a hunt lights everything findable from the start (`glowFindables: true`), a making game hides its goals, music is a free instrument. `tests/unit/play.test.ts:30` pins the trace rule. Rule 3 says the answer is shown only after wrong tries.
  - Question for planner: in Play, do the held question, the teaching card, the fresh round and the fixed sitting apply to choice and hunt games, and does a hunt in Play still light what is to be found?

## Hidden assumptions

- **H1** — Draft assumes the proposed level bars meet its own target. In the model they do not, and they hold back a child who knows the answer.
  - Draft location: lines 89-90 ("two answers, 7 of the last 8; three answers, 5 of the last 6; four or more, 4 of the last 5 as today"; "fewer than 5 blind players in 100 move up from L1 within six sittings").
  - Why this matters: measured in `bars.txt`, share who move up within six sittings (3 rounds a sitting / 4 rounds a sitting):

    | Bar | Blind player | Knows it 7 times in 10 | Knows it 8 times in 10 |
    |---|---|---|---|
    | Two answers, 7 of 8 | 16% / 22% | 65% / 78% | 89% / 96% |
    | Three answers, 5 of 6 | 12% / 16% | 91% / 97% | 99% / 100% |
    | Four answers, 4 of 5 | 12% / 16% | 98% / 100% | 100% / 100% |

    All three rows are over 5 in 100. With 7 of 8 and three rounds a sitting, no child can move up before her third sitting, however well she plays; today 80% of children who know it 8 times in 10 are up after two.
  - Question for planner: which gives way when the sweep shows this: the 5-in-100 target, the bars, or the idea that a count of recent rounds is what moves a level?

- **H2** — Draft assumes the level rule can know how many answers were on screen.
  - Draft location: line 89 ("the bar depends on how easy a guess is"), line 138 ("level bar by number of answers").
  - Why this matters: `adapt(rounds, level, levels)` gets a list of results and two numbers (`src/core/skills.ts:294`). Nothing in the record (`SkillRecord`, `src/core/progress.ts:92-103`) or in the level tables' shared shape says how many answers a level shows. Some games change the count inside one sitting (`sound-bench`: two tiles, then three, `audit/letters-sounds.md`, sound-bench 2; `match-amount`: the first flag is one of two, the second is forced). The record does keep ten rounds (`KEEP_ROUNDS`, `skills.ts:269`), so "last 8" fits.
  - Question for planner: where does the number of answers for a round come from, and what bar does a game with a mixed count get?

- **H3** — Draft assumes the level bar is the only way up.
  - Draft location: lines 22-23 (goal 2: "cannot ... move up a level, by guessing, by tapping one spot"), lines 88-91.
  - Why this matters: one tap on Hard sets the top level and raises `best` (`ActivityScene.ts:608-612`, `progress.ts:1450-1459`). A game never played before opens at the highest `best` of any game with the same skill (`progress.ts:1440`, `1500-1508`). Going down lowers `level` but never `best`. So one tap, or one guessed climb, in one game still opens the other games of that skill at the top. The five made-up children in Rule 8 tap answers, not the bar.
  - Question for planner: is the Hard button, and the carry-over through `best`, inside or outside "cannot move up by tapping one spot"?

- **H4** — Draft assumes the going-down rule will settle levels that guessing gave.
  - Draft location: line 91 ("will settle a level that guessing gave"), line 214, line 221 ("The going-down rule does it gently").
  - Why this matters: going down needs three "glow" results in five (`skills.ts:297`), and "glow" needs a second wrong try in one round (`ActivityScene.ts:945`). A two-answer round can never have a second wrong try: today the other answer is right, and under Rule 4 the round is dealt again after one miss. So in the 19 two-answer games, where guessed levels are most likely, the rule that is meant to bring a child down cannot fire. The five `react` games cannot go down at all today (brief, section 6).
  - Question for planner: by what path does a child who guessed her way up in a two-answer game come back down?

- **H5** — Draft assumes a corner is something inside one stroke.
  - Draft location: lines 97-100 (the four checks), line 54 ("a square has 4, a triangle 3, an L has 1 ... Read from the model").
  - Why this matters: the models are lists of points with no corner data (`src/core/activities/writing/geometry.ts:113-131`, `content/letters/print.json`). Capital A is three separate strokes, two of them starting at the same point; E is four strokes; F, H, K and T are the same kind, and the top corner of numeral 5 is also two strokes meeting. In `turns.txt`, 11 print letters have strokes that meet but hold no sharp turn inside any stroke. The audit lists the same case: "Corners made where two strokes meet: A's point, E's two corners, F, B, D, P, R, numeral 5, small u. These need a rule across strokes" (`audit/writing-drawing.md:92`). The judge checks one stroke at a time (`trace.ts:220-234`), and none of Rule 6's four checks looks across strokes. A square and a triangle are one closed stroke: the square's line has three turns inside it and its fourth corner is where the line starts and ends (`geometry.ts:127`), so a turn cannot be measured there.
  - Question for planner: how are a corner made by two strokes, and the corner where a closed shape starts and ends, judged, and are they in story 11, story 12 or neither?

- **H6** — Draft assumes "a corner" and "the pen going back over its line" can be told apart, and that every sharp turn in a model is a corner a child must draw.
  - Draft location: line 102 ("Turns near 180 degrees ... are not corners"), line 54 ("turns sharply").
  - Why this matters: measured in `turns.txt`. Print: real corners turn 90 (L), 110 to 135 (7, Z, v, w, z, 1, 2, 4), 141 (5), 140 to 153 (W, V, M, N); going-back turns are 174 (3) and 177 (9). Cursive: R 158, B 159, S 159, then 27 turns from 168 to 180 (b and p 168, E and W 169). The gap between the sharpest corner and the mildest going-back turn is about 9 degrees. Cursive also has 20 turns between 100 and 140 (in a, g, q, o, k, r, s, y, z and the capitals A, K, Z) and 93 between 25 and 60. No number in the draft says where a corner begins or ends.
  - Question for planner: which turns in the cursive models count as corners a child must make sharply, and what is the number that separates a corner from going back?

- **H7** — Draft assumes the strictness can be "set from measurements" that do not exist yet.
  - Draft location: line 104 ("The numbers are set from measurements, not by eye"), lines 97-100 ("within a short stretch", "stays close", "some likeness" at line 107).
  - Why this matters: the audit says: "Not measured: how a corner counter behaves on a careful but wobbly line" (`audit/writing-drawing.md:95`). The same audit found the no-model judge already refuses careful small letters at 20 to 25 px of wobble (small o 6 of 20, small a 2 of 20, `writing-drawing.md:369`; small n 4 of 20, line 313). The two evidence files also disagree in their headline: `verify-baseline.md` AC-11 says a true circle on the triangle is refused in Easy and Hard (radius 0.6 to 1.0 in `probe-circle-on-triangle.txt`), and the audit says a circle 1.1 to 1.5 times the inner circle passes at L2 (`writing-drawing.md:181`).
  - Question for planner: which circle sizes and which wobble sizes are the pass and fail cases of the scribble sweep, and what happens to story 11 if no setting passes both lists?

- **H8** — Draft assumes ten kinds of question cover every game with a right answer, and that the how-to sample types supply them.
  - Draft location: line 68 ("the same sample types the how-to card uses ... with one new step type"), line 70 ("Ten kinds cover the games with a right answer: compare, count, sound, rhyme, word-build, pattern, sort, order, find, stroke").
  - Why this matters: the 17 sample types in `src/core/tutorials.ts:21-38` are ways of moving the hand (`tap-choice`, `drag-match`, `walk`, `slide-word`, `memory-flip`, `music-tap`, `holiday`), not kinds of question. Games with a right answer whose question is none of the ten, from `content/lines/games.json` skills: memory (`memory`, `sight-memory`), finding a way (`maze`, `calm-maze`, `treasure-map`), copying a tune or a beat (`xylophone`, `rhythm`), fitting pieces (`jigsaw`), adding and taking away (`hop-in`, `fly-away`, `make-ten`, `number-line`, `coins`, `shop-change`), reading a whole word (`picture-word`, `sight-pop`), word order (`sentence-builder`), naming (`kwanzaa-table`, `dreidel`, `build-house`), one for each (`corn-for-each`), measuring (`measure`, `balance`, `snow-friend`).
  - Question for planner: which card does each of those games get, and is the count of kinds still ten?

- **H9** — Draft assumes every question has a way of working it out that a different example can show.
  - Draft location: line 51 ("one worked example with things that are not this round's things"), line 68 ("never this round's content").
  - Why this matters: "which letter says sss", a letter's name, a sight word, a colour's name, a Swahili name and a dreidel letter are things a child knows or does not; a worked example with another letter shows nothing about this one. Some games have too few things for a different example to exist (`dreidel`: four letters; `kwanzaa-table`: seven symbols). The audits name what already teaches in those games: the mouth card and the two-tile board in `sound-bench` (`audit/letters-sounds.md:303`).
  - Question for planner: what does the card show when the question is a fact to remember and not a method, and when the game has no other example to use?

- **H10** — Draft does not mention the hint card the founder already asked for on 2026-12-20.
  - Draft location: lines 65-71 (Rule 2), line 139 (new `teach.ts`, `TeachCard.ts`).
  - Why this matters: `src/core/soundHints.ts:1-10` quotes him: "most of the letters and things need a hint option and me to read something like: This letter makes a <h sound> sound like in hat, happy, or heart ... a little pop up that has images and shows them and they get highlighted or move as I read it." The lines exist (`content/lines/hints.json`), are for his own voice and are never read by the device (`docs/voice-studio.md:43-47`); "the hint card in the game comes later". Rule 2 plans a "sound" card with no word about it.
  - Question for planner: is the "sound" teaching card that hint card, a second card beside it, or a replacement, and whose voice says it?

- **H11** — Draft treats the download budget as a question about voice clips only.
  - Draft location: line 212 ("New voice lines push the first download over 55 MB (it is at 54.97)"), line 222 ("measure after story 07").
  - Why this matters: `scripts/budget.mjs:24-41` adds up every file in the install list: code, line text and pictures as well as voice. 0.03 MB of room is about 31 KB. A new card scene, ten card kinds, a corner judge and the text of several hundred lines are code and JSON in that list. `npm run build` fails when the total goes over (`docs/dev.md:252`), and every story's pull request builds. Story 05 already adds lines (a spoken question for 13 games) before story 07 measures anything.
  - Question for planner: what is the budget answer for the code and text this epic adds, and which story is the first one that cannot build?

- **H12** — Draft assumes the sound is on.
  - Draft location: lines 60-63 (Rule 1), lines 67-69 (Rule 2), line 75 (Rule 3).
  - Why this matters: "With the sound off nothing is said, so nothing waits beyond a moment" (`src/core/listen.ts:12-13`, `ActivityScene.ts:711-721`). On a muted tablet no question is heard, no tap is held, the try-1 line and the spoken reason are silent, and the guess sweep's "tap before the question's end" has nothing to wait for. The how-to card's captions are written words for a child who cannot read.
  - Question for planner: what does each of Rules 1 to 3 do on a muted tablet, and is that case in the sweep?

- **H13** — Draft assumes the guess sweep can see these faults as unit tests "in seconds".
  - Draft location: line 116 ("The last check runs in the browser; the rest run in seconds as unit tests"), line 143.
  - Why this matters: what is written to the level record, the wrong-try count and the quiet ring's timer live in the scene, not in the rules (`ActivityScene.ts:930-949`, `990-1011`, `1146-1165`); the off-by-one level faults are in views (`CalmColoringView.ts:29`, `MazeTraceView.ts:37`, as the audit cites them); a "one-spot" child needs screen positions, which views and layouts hold. The audits' probes were throwaway and drove rule classes only. For the browser check: almost every browser test pins the listening wait off (`src/core/listen.ts:19-27`, `tests/e2e/test.ts:52`), so "a tap before the question's end is judged" needs its own run with the wait on, for 118 games and up to three levels each, with real voice lengths.
  - Question for planner: which of the five made-up children run against rules alone, which need the scene, and how long is the browser part of the sweep expected to take on this machine?

- **H14** — Draft assumes the six family stories touch only their own files and can run side by side.
  - Draft location: lines 164-173 (`‖ bounded-slice`), line 213 ("Family stories touch only their own rules, views and levels").
  - Why this matters: the families are audit groups, and they cut across the engines. From the audit change lists: the spin engine serves `holiday-words` and `word-family` (words-reading) and `spin-blocks` and `big-blocks` (calm-make-sort); the slide engine serves `read-reveal`, `slide-sled` and the blend step of `sound-bench` (letters-sounds); `CollectView` "serves every walk-and-collect game" across words-reading and finds-holidays; the decorate engine runs maker games in both calm-make-sort and finds-holidays (`docs/decisions.md:35`). Shared single files every family story would edit: `src/core/tutorials.ts` (a changed first level needs a changed how-to sample, by the 12-22 rule), `content/voice/leda.json` and `content/voice-later.json`, the two known-failures lists, `docs/decisions.md`, and the browser specs, which are grouped by place, not by family.
  - Question for planner: which story owns each shared engine change, and which files may two family stories edit at once?

## Unresolved tensions

- **U1** — A fresh round after a miss, a fixed sitting, and "cannot finish by guessing" cannot all hold.
  - Draft location: lines 22-23 (goal 2: "cannot finish ... by guessing, by tapping one spot, or by waiting"), line 81 ("the other answer does not win the round ... a fresh round is dealt"), line 83 ("Every sitting has a fixed number of rounds"), line 211 ("Nothing is taken away ... Sittings have a fixed length, so they still end"), line 116 (what the sweep fails on).
  - Tension: if the dealt-again round counts toward the fixed number, a blind child, and a child who taps one side only, reach the end and the star in as many taps as there are rounds: sooner than today. If it does not count, the sitting has no end for the child who keeps missing, which is the `sound-bench` fault (0 of 400 sittings ended, `audit/letters-sounds.md:295-300`), made by the same idea of adding rounds after misses. The audit's own proposal for `more-or-less` was "finish needs three rounds right first time", which is the second reading. The sweep in Rule 8 fails on a sitting that never ends and on moving up, but not on a blind child finishing. The long-standing rule is that a wrong try takes nothing away (`rules.ts:5-10`, README "no failure screens").
  - Question for planner: when the fixed number of rounds is reached by a child who got none right, does she get the star, and is that inside or outside the founder's "they're just going to sit there and repeatedly hit one side"?

- **U2** — The pilot game for the teaching card is a game where, under Rule 4, the card's moment never comes.
  - Draft location: line 38 (card on wrong 2), line 39 (answer with its reason on wrong 3), line 81 (two-answer round dealt again after one miss), line 128 and line 191 ("`more-or-less` is the pilot").
  - Tension: `more-or-less` shows two nets at L1 and L2 (`src/core/activities/numbers/games.ts:287`). After story 09 a miss there deals a new round, so no round has a second wrong try and the card on try 2 cannot play; the same holds for all 19 two-answer games. With three answers, a child who tries each in turn is right on her third tap and never makes a third wrong try, as `docs/decisions.md:164` point (2) already says; so the answer "shown with its reason" is reached only with four or more answers or a repeated wrong tap. The audits count 86 of 118 games where trying each answer in turn always finishes; no rule but the level bar speaks to it.
  - Question for planner: in a two-answer round and in a three-answer round, which of the three steps (line, card, answer with reason) actually happen, and do wrong tries carry over to the round dealt next?

- **U3** — Two-answer levels are meant to hand over sooner, and are given the highest bar.
  - Draft location: line 81 ("L1 hands over to a three-answer level sooner"), line 89 ("two answers, 7 of the last 8").
  - Tension: the founder asked to "move quickly to more answers" (`verify-baseline.md` AC-6). 7 of 8 with three rounds a sitting means at least three sittings at L1 for a child who never misses, against one or two today (`bars.txt`).
  - Question for planner: which wins at a two-answer L1: leaving it quickly, or a bar that guessing cannot clear?

- **U4** — Rule 3 marks a child who takes her time, and the founder asked for children to slow down.
  - Draft location: lines 75-76 ("After 8 quiet seconds the question is said again. After 20 quiet seconds the teaching card plays ... A round where the card ... came first is never recorded as right first time"), line 60 (a question said through `ask` holds taps).
  - Tension: counting two nets of up to ten fish, or two prices in coins, takes a four-year-old more than 20 seconds. Under Rule 3 that round is not "first time", and with a bar of 7 of 8 a careful slow counter does not move up. If the question said again at 8 seconds is held like every question, a tap she makes at that moment is swallowed. The founder's words: "tries to really get you to slow down and actually understand what's happening".
  - Question for planner: does thinking quietly for 20 seconds cost a child her "first time", and are taps held while the question is said again?

- **U5** — "Kept" is written beside a decision whose words the plan departs from in two places.
  - Draft location: line 11 ("Kept"), line 38 (card on wrong 2), line 40 ("20 s -> teaching card", with no wrong try).
  - Tension: his words, recorded the same day, are three wrong tries before any hint (`docs/decisions.md:164`). The plan gives the pop-up after two wrong tries, and after none when she is quiet. In a two-answer round the try-1 line ("That net has five. We want fewer.") tells her the answer is the other net, which is why Rule 4 deals again; in a round with a third choice (`more-or-less` L3 has "the same") the same line narrows three to two.
  - Question for planner: is the count of three kept for the pop-up, for the lit answer only, or changed, and is that change one the founder has been asked about?

- **U6** — "Once you've heard the instructions, we can interrupt it" is turned into "never repeated" and "held in every round".
  - Draft location: line 62 (Rule 1, first and later sittings), line 63 ("13 games never say the question after the opening. Each gets a spoken question for every round"), line 36 ("question (held in every round)").
  - Tension: his sentence lets later hearings be cut short; the plan holds every question in every round of every later sitting, and drops the opening explanation for good. Three more things pull on the same rule. (a) The same day's decision for slide games says the instruction is said once and "after that each new word only shows" (`docs/decisions.md:166`); `read-reveal` is one of the 13 and asks nothing per page by design (`audit/words-reading.md`, read-reveal 5). (b) "Heard" has no record: the app marks a game's how-to as seen when the card opens, not when it ends (`ActivityScene.ts:437-438`, `progress.ts:1522-1528`), and `docs/decisions.md:166` says an explanation cut off by leaving is said again in full next time. (c) Any one wait ends at 25 s, and at 12 s for a view that speaks for itself (`listen.ts:35`, `:44`); `verify-baseline.md` AC-2 asks for a first hearing with no upper limit.
  - Question for planner: what is saved to say "she has heard this game's instructions", when is it saved, and on a later sitting may a tap cut the question short or not?

- **U7** — An easy first level for a child of 3 or 4, and no coin flips at the first level.
  - Draft location: line 26 (goal 5: "finds a first level she can do at 3 or 4" in "any game"), line 80 ("at least three answers at L1"), line 130 ("Sorts open with three baskets"), lines 89, 104.
  - Tension: Rule 4 adds answers to first levels and Rule 5 lengthens them. The audits mark 26 games as too hard for a child of 3 (`*.json`, `tooHardFor3`); `sound-bee` has no change at all, and the four cursive games have changes to the judge only. Three baskets at L1 is today's L2 in `leaf-sort` and `shell-sort`. The founder: "little bear wants to play a lot of them but there are some that are tough".
  - Question for planner: for which games does goal 5 hold after this epic, and where a first level gets a third answer, what makes it still a level for a three-year-old?

- **U8** — Three ladders are kept, and one new ladder is laid over all of them.
  - Draft location: lines 11-12 (both counts "Kept"), lines 67-69 (line, card, answer on tries 1, 2, 3), line 105 ("The teaching card draws the shape slowly and stops at each corner").
  - Tension: writing games show the model on the second not-yet because "the model line is the teaching" (`rules.ts:39-44`, `docs/decisions.md:164`); the card for a stroke is also a slow drawing of the shape and also comes on try 2. Spin games show the letter on the second rest (`RESTING_TRIES_BEFORE_SHOW = 2`, `rules.ts:46-51`), which is the card's try. Memory games have no ladder and light the partner after three misses in a row. None of the three is in section 0's table of the 12-25 decision.
  - Question for planner: on the second not-yet in a writing game, the second rest in a spin game and the third miss in a memory game, what plays?

- **U9** — Play in writing games: "a stroke is never scored wrong" against "a shape with corners must have them".
  - Draft location: line 106, line 220 (open question 1, "Plan: no").
  - Tension: the draft names this one and picks a side. What it leaves open is the mechanism: a refused line in a writing game goes through `wrong()` and counts a try (`tracing.ts:103-109`), and the third try counts the letter once the model has drawn itself. "Never a wrong count" and "the model redraws itself" (line 106) do not say whether a refused Play line is a try. `play.ts:58-59` and `tests/unit/play.test.ts:30` state the opposite rule today. It is not known which mode his daughter was in (brief, section 5).
  - Question for planner: in Play, is a refused line a counted try, and can a child in Play still reach the end of a writing game without ever drawing the corner?

- **U10** — "Make them actually pointed and angled" against rounded corners that pass below the top level.
  - Draft location: line 104 ("A corner rounded by a quarter of the side passes at L1 and L2 and fails at L3"), line 225.
  - Tension: in `trace-shapes` the first level has only a circle and a cross; the square and the triangle first appear at L2 (`content/writing/levels.json`, `trace-shapes`). So in the game he watched, a triangle with rounded corners passes at every level where a child of four is likely to meet it, and fails only at the top. Corners rounded by a quarter are what passes today (`audit/writing-drawing.md:39`, `:57`).
  - Question for planner: at the level where the sailboat's triangle is first drawn, what is the roundest corner that passes, and is that what he meant by "pointed"?

## Convention violations

- **C1** — Draft proposes a band that is a share of the letter's size, which contradicts the rule that a band is never narrower than the touch size.
  - Draft location: line 103 ("The band round a stroke becomes a share of the letter's size"), line 104 (pass test in fixed pixels: "pushed 15 px sideways").
  - Convention: `content/writing/levels.json` "about" ("corridor ... at least half the target"; target is 96, 80 or 64 px by age band) and `tests/unit/writing.test.ts:104-111` ("keeps every corridor and start dot at least as wide as the level's touch target"). A small letter is 140 px tall, 112 px in `letter-partners`; at the capital's share (50 of 350) the band would be 16 to 20 px, under half of any touch size, while the wobble test stays at 15 px whatever the letter's size.
  - Question for planner: is the touch-size floor kept (then what changes for small letters), or is this a stated departure from it, and is the wobble test in pixels or in a share of the letter?

- **C2** — Section 0 marks the 2026-12-25 decision "Kept" while Rule 3 changes one of its clauses.
  - Draft location: line 11, lines 75-76.
  - Convention: `docs/decisions.md:164`: "The quiet ring that points at the answer follows the same count, and its 8 seconds start when the explanation ends." The brief says no decision about the ring was found (section 2); there is one, and the code does not match it either: the ring's 8-second clock starts with no wrong try (`ActivityScene.ts:1002-1010`). The same entry holds two more numbers the table leaves out (`WRONGS_THAT_COUNT_AS_SHOWN`, `RESTING_TRIES_BEFORE_SHOW`) and a note that help by age "for the youngest" was left for a later review.
  - Question for planner: is Rule 3 a change to the 12-25 decision, to be written as one, or a fix that makes the code do what that decision already says?

- **C3** — The list of exempt making games does not match the games that have no wrong answer.
  - Draft location: line 84, line 16 ("exempt from the guessing rules, by a named list"), line 112 (Rule 7).
  - Convention: `docs/decisions.md:13`, `:35`, `:58` (colouring has no wrong colours; a sticker has no wrong place). Checked against the audits:
    - On the list, with a right answer at every level: `snow-friend` (three snowballs, biggest first, then "which friend is taller"; verdict `choices`, `audit/calm-make-sort.md` snow-friend 1 to 7).
    - On the list without a level, with a right answer at L2 and L3: `build-house` (4 choices; its skill is shapes).
    - Not on the list, with no right answer at some levels: `kwanzaa-table` L1 and L2, `hanukkah-window` L1, `pattern-quilt` L1 and L3, `hush-song`, `read-reveal` ("There is nothing to get wrong", `src/core/activities/letters/read-reveal.ts:4`).
    - "Colouring" is not a game id; there are three (`coloring`, `calm-coloring`, `hanukkah-coloring`). `hanukkah-coloring` is exempt as colouring and is also moved by Rule 7 onto the path "so every rule above reaches" it.
  - Question for planner: what is the test for being on the list (per game or per level), and which rules still apply to an exempt game: the held question, the fixed sitting, the level bar?

- **C4** — New lines in the later pack are spoken by the device until that pack arrives, which the draft's own table says is not allowed.
  - Draft location: line 14 ("New spoken lines use the recorded voice, not device speech ... Kept"), line 212 ("New lines go in the voice's own pack"), line 222.
  - Convention: `docs/decisions.md:156` (the founder on device speech: "more robotic stuff"). "The install has no room for more voice" (`docs/dev.md`, "Later clips"); newer clips go to `leda-later.packs`, outside the install, fetched after the game is saved; "until they have arrived the line is ... spoken by the device" (`scripts/voice-sets.mjs:17-26`, `src/core/voiceDownload.ts:82-93`). 738 clips are already there. The store apps have no service worker and serve files from the app itself (`docs/android.md:34`); how later clips reach them was not traced in this pass. Letter sounds are never made by a machine voice (`docs/voice-studio.md:46`), so a card that sounds a word out needs the founder's takes to exist.
  - Question for planner: on a first play straight after install, and in the Play Store and App Store builds, which voice says a teaching line, and does any card need a recording the founder has not made?

- **C5** — Three things in the baseline and the founder's notes have no rule and no story.
  - Draft location: lines 58-118 (the eight rules), lines 186-195 (slices).
  - Convention: `verify-baseline.md` calls itself "the baseline the games-deep-dive stories start from". AC-4, "the wait grows when wrong taps come fast or always on the same answer", from his "it locks you out a little bit", is marked absent there and appears nowhere in the draft; Rule 1 makes the wait as long as the line, no longer. The planner's saved note of the day (project memory `kids-app-games-deep-dive`) also records "as things get harder, it needs to be more difficult to ... get the right answer" and "more encouragement in the games"; the brief says praise is "the same four lines everywhere" and that no audit called it a fault. This pass could not check those two against his original words.
  - Question for planner: are a growing lock-out, harder top levels and more encouragement in this epic, in another, or declined, and where is that written?

## Posture mismatches

- **P1** — Draft proposes one grill and six family stories of 14 to 24 games each, where the founder asked for the loop per game.
  - Draft location: line 5 ("Collaborative review is off (one planner) ... Sign-off is skipped"), lines 164-173, line 194, line 229 ("20 stories").
  - Posture reference: `epic.yaml` `source.founder`: "loop of grill, triage, plan, execute, verify for all the little games"; 2026-12-12: "a deep dive plan of an epic for each game" (project memory `kids-app-founder-playtest-1212`); 2026-12-12: the hive pipeline for all work, with a real verification pass before anything goes live. The audit gave each game its own section; from there on a game is one line in a family checklist. The largest family stories hold 61 changes (numbers, 13 of them a day each) and 60 (writing-drawing, 6 of them several days each), by the audits' own sizes.
  - Question for planner: where in stories 13 to 18 does one game get its own grill, plan and verify, and what is the evidence that a single game is done?

- **P2** — Draft shows the founder two unfinished pilots and leaves three answers to him, against the rule not to ask him to look until the work is play-test worthy.
  - Draft location: line 191 ("shown to the founder"), line 193, line 203, lines 222, 224, 225.
  - Posture reference: founder, 2026-12-05: "I DO NOT want to check this game out again until you've run your backlog dry" (project memory `kids-app-playtest-bar`); kids-app pull requests go through the hive loop with no drafts waiting on him. Line 5 says the plan follows the recommended answer "until he says otherwise", but line 225 says the pilot page "lets the founder draw and see the verdict before the letters follow".
  - Question for planner: does story 08 wait on his look at the `more-or-less` pilot, and story 12 on his look at `trace-shapes`, or do both go on without it?

## Notes

Signals, not findings.

- **Order of stories.** Rule 3's "after 20 quiet seconds the teaching card plays" is in story 06, and the card first exists in story 07. Rule 4's "the teaching step plays" is in story 09, which waits for 06 but not for 07 or 08. Rule 2 says the three wrong-way lines are fixed "in the first story"; by number the first story is the guess sweep, and the fix is in story 04. Slice B "may ship early as a patch" but both its stories wait for story 01, the sweep over every game and level.
- **One fault, three owners.** The `sound-bench` fixed sitting is in slice B (line 189), in Rule 4 (line 83, story 09) and in the letters family (line 126, story 13). The off-by-one levels are in slice B and in the calm family (line 130). The draft does not say which story takes a game off the known-failures list when its faults are split this way.
- **Added first levels.** "Easier L1" for `skip-count`, `missing-number`, `order-numbers` and `shop-change` is, in the audits, a new first row. A saved level is a row number (`progress.ts:92-95`), and line 91 says saved levels are kept: after a row is added in front, the same number points one row easier, and the count of levels in `skills.ts` changes with it.
- **No new art.** Line 28 puts new art outside the epic. Section 4 asks for picture help for first sounds, dots beside numerals, coins beside prices, unwanted things on hunt fields, a bell to tap and a dot at each corner. Whether all of these exist as pictures today was not checked.
- **Stories folder.** Line 229 says each story's outline is its YAML in `stories/`. The folder is empty and `epic.yaml` has `stories: []`. `epic.yaml` also says 117 games; the audits cover 118.
- **How long.** No date is given for "after New Year". Each of 20 stories carries the full unit suite, the full browser suite, the motion sweep and an independent review (lines 200-201), on a machine that is shared. Voice lines must be made and checked by `tools/voice/check-clips.mjs`; 129 of the 286 audit changes mention something said (a rough word match on the change text).
- **Names in the code.** `ActivityScene` already has a field `ask` and a call `setAsk` that mean "what the guide button repeats, not said now" (`ActivityScene.ts:320`, `:830`). The draft's new `ask(lines)` means "say it and hold taps".
- **What the draft does well against the signals.** Signals 1, 2, 5, 8, 9 and 10 each have a named answer in the draft (section 0, Rule 6 Play, the exempt list, question 2, Rule 7, the last risk row), and section 2 defines its words with a picture before using them. The findings above are about whether those answers hold, not about their absence. Signal 7 (nothing checked on a tablet) is answered by stories 05 and 20 only.

## Out of scope (this pass)

Grill does NOT propose solutions, score quality, gate work, or prioritize findings. Each finding ends with a question for the planner; the planner's job is to revise the draft (or document accepted deviations) before stories are written.
