# Design discussion: every game earns its star

Epic `games-deep-dive`, for the release after New Year. Draft 1, before the grill. Research: `research-brief.md` and `audit/`.

Collaborative review is off (one planner). The horizontal and vertical plans are folded into sections 5 and 6. Sign-off is skipped: the founder reads the proposals here and on the review page, and the open questions in section 9 carry a recommended answer that the plan follows until he says otherwise.

## 0. Earlier decisions this plan keeps

| Date | Decision | What this plan does with it |
|---|---|---|
| 2026-12-25 | Taps wait while the guide explains a game. The answer is shown on the third wrong try (`WRONGS_BEFORE_SHOW = 3`). | Kept. A teaching step is added on the second wrong try, before the answer. |
| 2026-12-25 | Writing shows its model on the second not-yet (`WRITING_TRIES_BEFORE_SHOW = 2`). | Kept. |
| 2026-12-22 | A how-to sample shows the real way to play, not a simpler game. | Kept. The teaching card follows the same rule. |
| 2026-12-22 | New spoken lines use the recorded voice, not device speech. Letter sounds are the founder's own voice. | Kept. Section 8 says what that costs. |
| Standing | Nothing a child draws or taps leaves the device. Play never waits on a download. | Kept. The corner judge is plain geometry on the device. |
| 2026-12-02 | Making games have no wrong place to put a piece. | Kept. They are exempt from the guessing rules, by a named list. |

## 1. Goal

A child of 3 to 7 who cannot read plays any game in Ramble Hollow and:

1. hears the whole question before her tap counts;
2. cannot finish, or move up a level, by guessing, by tapping one spot, or by waiting;
3. is shown how to work it out, with a different example, before she is shown the answer;
4. has to draw a corner where the shape has a corner;
5. finds a first level she can do at 3 or 4.

Not in this epic: new art, new games, how many rooms a place has (t-094), the map, the studios.

## 2. Words, with a picture

One round today, and one round after this epic:

```
TODAY                                   AFTER
question (held in round 1 only)         question (held in every round)
  wrong 1 -> hint line, wait 2.2 s        wrong 1 -> "You picked X. We want Y." (held to its end)
  wrong 2 -> hint line, wait 2.2 s        wrong 2 -> TEACHING CARD: another example, worked through
  wrong 3 -> answer lit                   wrong 3 -> answer shown WITH its reason (counted, sounded out)
  8 quiet s -> answer ringed              8 quiet s -> question said again; 20 s -> teaching card
  round recorded "first time" if no       round recorded "first time" only if no wrong try,
  wrong try (even after the ring)         no card and no shown answer came before the right tap
```

| Word | Meaning | Size |
|---|---|---|
| Round | One question. | A game has 3 to 10. |
| Sitting | One opening of a game, played to its star. | Fixed length after this epic. |
| Level | L1, L2, L3: rows of the game's level table. | A child moves between them. |
| Mode | Easy, Hard or Play, picked by a grown-up or the game. | Play never moves the level. |
| Teaching card | A small panel over the game. It plays one worked example with things that are not this round's things, then closes. | About 5 seconds; panel 670 x 520 of 1280 x 800, the size of the how-to card. |
| Answer shown | The right answer lit on the board, with the reason said. | Third wrong try. |
| Blind player | A made-up child in a test who taps any answer at random. | 300 seeded sittings a level. |
| Corner | A place in a model where the line turns sharply (a square has 4, a triangle 3, an L has 1). | Read from the model. |

## 3. The shared rules

### Rule 1. Every question is heard

- Every round's question goes through one call, `ask(lines)`, which holds taps until the voice has ended. Today only the letters games do this.
- The wait after a wrong try lasts as long as the line being said, not a fixed 2.2 s. It still has a cap, so a missing clip cannot hold the game.
- **First sitting of a game for this child:** the how-to and the question are heard in full; no tap shortens them. **Later sittings:** the how-to is not repeated; only the round's question is said, and it is held. The guide button replays the how-to. This is the founder's "once you've heard the instructions, we can interrupt it".
- 13 games never say the question after the opening. Each gets a spoken question for every round.

### Rule 2. Teach before telling

- Wrong try 1: the line names what she picked and what is wanted ("That net has five. We want fewer."). Where a game cannot name the pick, it says the question again.
- Wrong try 2: the teaching card. It uses the same sample types the how-to card uses (`src/core/tutorials.ts`), with one new step type: a worked example. The example is chosen so it is never this round's content.
- Wrong try 3: the answer is shown with its reason: counted aloud, sounded out, or the corners pointed at one by one.
- One card per kind of question, not one per game. Ten kinds cover the games with a right answer: compare, count, sound, rhyme, word-build, pattern, sort, order, find, stroke.
- The three lines that point the wrong way today (`more-or-less` fewer, `measure` shorter, `balance` lighter) are fixed in the first story, before the card exists.

### Rule 3. Waiting is not answering

- The quiet ring no longer points at the answer. After 8 quiet seconds the question is said again. After 20 quiet seconds the teaching card plays. The answer is shown only after wrong tries.
- A round where the card or the shown answer came first is never recorded as right first time.

### Rule 4. No coin flips

- A game with a right answer shows at least three answers at L1, unless the idea itself has two sides (more or fewer, heavier or lighter, same sound or not).
- Where two answers stay at L1: after a wrong try the other answer does not win the round. The teaching step plays, then a fresh round is dealt. L1 hands over to a three-answer level sooner ("which is the least" of three).
- A game with no wrong answer on screen at L1 (`make-ten`, `coins`, `tide-pool-count`, `abc-train`, `wreath-walk`) gets at least one.
- Every sitting has a fixed number of rounds. Nothing can add rounds without limit. This also fixes `sound-bench`.
- Making games (`trim-tree`, `gingerbread` L1, `free-draw`, `sticker-scene`, `snow-friend`, `season-tree` Easy, colouring, `my-room`, `build-house`, `breathing`) are on a named exempt list with a reason each.

### Rule 5. Moving up needs more than luck

- Today: up when 4 of the last 5 rounds were right first time, whatever the number of answers.
- After: the bar depends on how easy a guess is. Proposed table, to be set by the measurement in the guess sweep: two answers, 7 of the last 8; three answers, 5 of the last 6; four or more, 4 of the last 5 as today.
- The measured target for every game with a right answer: fewer than 5 blind players in 100 move up from L1 within six sittings.
- Saved levels are kept. The going-down rule (3 of the last 5 needed the shown answer) already exists and will settle a level that guessing gave. The five games that could never go down get the same rule (Rule 7).

### Rule 6. Corners count

A drawn line passes when it passes today's corridor check and also:

1. **Corners.** Near each corner of the model the line turns sharply, within a short stretch. A turn spread round a long curve does not count.
2. **Straight sides.** Between two corners the line stays close to the straight line joining them.
3. **Closed or open.** A square, triangle, O, 0 and 8 must close. A C must stay open.
4. **Forward only.** The line moves along the stroke. A to-and-fro scribble along the grey line does not pass.

- Turns near 180 degrees (the pen going back over its own line in 9, 3 and cursive) are not corners.
- The band round a stroke becomes a share of the letter's size, so a small letter is not judged more loosely than a capital.
- **How strict.** The numbers are set from measurements, not by eye: the model with every point pushed 15 px sideways must pass 20 times in 20; a circle on the triangle, a triangle with its corners rounded right off, and a scribble must fail 20 in 20. A corner rounded by a quarter of the side passes at L1 and L2 and fails at L3.
- **Teaching it.** The model shows a dot at each corner. On a not-yet, the line says which thing was missed ("Stop at the corner, then turn") and the missed corner pulses. The teaching card draws the shape slowly and stops at each corner.
- **Play mode.** Play keeps "never a wrong sound, never a wrong count". It stops accepting any mark anywhere: a line must start near the stroke and follow it, with the widest band, and a shape with corners must have them. The guide says what to try and the model redraws itself.
- A counted third try with no model ("all by yourself") needs some likeness to the letter; three scribbles no longer earn it.
- On-device recognizers (t-099) are a reading task only, in parallel. Nothing in the release depends on them.

### Rule 7. One way of answering a wrong tap

`menorah`, `dreidel`, `latkes`, `hanukkah-coloring` and the candle step of `hanukkah-window` move from the old `react` path to `feedback`, so every rule above reaches them.

### Rule 8. Two tools hold the rules in place

- **Guess sweep** (`npm run guess:sweep`), beside the motion sweep. For every game and level it plays five made-up children against the real rules: blind, one-spot, each-in-turn, waits-only, and taps-before-the-question. It fails when a sitting never ends, when one spot or waiting finishes a round, when more than 5 blind players in 100 move up within six sittings, or when a tap before the question's end is judged. The last check runs in the browser; the rest run in seconds as unit tests.
- **Scribble sweep**: the made-up lines from the writing audit (circle on a triangle, rounded corners, scribble, wobbly but careful) as a kept test with the verdict each must get.
- Both start with a list of today's known failures. Each story removes its games from that list. The epic is done when both lists are empty apart from the exempt making games.

## 4. What each family needs after the shared rules

The per-game checklists are the `changes` arrays in `audit/<family>.json` (286 items; 221 small).

| Family | Games | Mostly needs | Own work beyond the shared rules |
|---|---|---|---|
| letters-sounds | 16 | Rules 1, 3, 4 | `sound-bench`: fixed sitting, stars from recent asks, Easy and Hard buttons off. `syllable-clap`: a done button, not a one-second timer. Picture help for first sounds at L1. |
| words-reading | 14 | Rules 1, 4, 5 | `word-family`, `holiday-words`: blind tapping must not finish. `read-reveal`, `slide-sled`: a slide must cross every letter. Reading games say the word on a first tap and pick on the second. |
| numbers | 21 | Rules 2, 3, 4, 5 | `more-or-less` is the pilot for the teaching card. Easier L1 for `skip-count`, `missing-number`, `order-numbers`, `shop-change` (dots beside numerals). |
| writing-drawing | 22 | Rule 6 | No-model turns get a way on. `trace-numbers` L3 counts the fish aloud. `dot-to-dot` says the number. |
| calm-make-sort | 24 | Rules 1, 4 | Level off-by-one in three games, piece-as-round scoring in five, `rhythm` L3, `my-room`. Sorts open with three baskets. |
| finds-holidays | 21 | Rules 1, 3, 7 | `kinara` and `latkes` are reworked so the child does the counting. Hunts put unwanted things on the field. `look-find` says each thing. `kwanzaa-table` gets a naming level before seven names. |

## 5. Layers touched (horizontal)

| Layer | Files | Change |
|---|---|---|
| Shared panel | `src/scenes/activities/ActivityScene.ts`, `src/core/listen.ts` | `ask`, wrong-wait by line length, first-sitting rule, quiet-time ladder, card on try 2, one wrong-try path |
| Shared rules | `src/core/activities/rules.ts`, `src/core/skills.ts`, `src/core/progress.ts` | Fixed sitting length, fresh round on a two-answer miss, level bar by number of answers, what counts as first time |
| Teaching card | new `src/core/teach.ts`, new `src/scenes/activities/TeachCard.ts`, `src/core/tutorials.ts` | Ten card kinds, a worked-example step, an example picker that avoids the round's content |
| Drawing judge | `src/core/activities/writing/trace.ts`, `tracing.ts`, `geometry.ts`, `src/core/play.ts` | Corners, straight sides, closed or open, forward only; band as a share of size; Play rule |
| Game rules and views | `src/core/activities/**`, `src/scenes/activities/**`, `content/**/levels.json` | Per-game checklists |
| Spoken lines | `content/lines/*.json`, voice packs | Try-1 lines, card lines, reasons |
| Tools and tests | new `tools/guess/`, `tests/unit/guessSweep.test.ts`, `tests/unit/scribbleSweep.test.ts`, `tests/e2e/` | Section 3, rule 8 |
| Docs | `docs/decisions.md`, `docs/dev.md`, `docs/plan/` | Each rule recorded with its numbers |

## 6. Slices and stories (vertical)

Each slice leaves the game working and releasable. A story is done when its games leave the known-failures list and the full unit and browser suites pass.

```mermaid
graph LR
  accTitle: Story order for games-deep-dive
  accDescr: The two sweeps come first, then plain faults and shared rules, then the pilots, then the six family passes, then the proof.
  s01[01 guess sweep] --> s03[03 plain faults: calm and puzzles]
  s01 --> s04[04 plain faults: reading and hints]
  s01 --> s05[05 every question heard]
  s05 --> s06[06 one wrong path, no quiet ring]
  s06 --> s07[07 teaching card, pilot more-or-less]
  s07 --> s08[08 teaching cards for every kind]
  s06 --> s09[09 no coin flips]
  s09 --> s10[10 moving up needs more than luck]
  s02[02 scribble sweep] --> s11[11 corner judge: shapes]
  s11 --> s12[12 corner judge: letters and numerals]
  s08 --> f13["13 letters and sounds ‖ bounded-slice"]
  s10 --> f13
  s08 --> f14["14 words and reading ‖ bounded-slice"]
  s10 --> f14
  s08 --> f15["15 numbers ‖ bounded-slice"]
  s10 --> f15
  s12 --> f16["16 writing and drawing ‖ bounded-slice"]
  s08 --> f17["17 calm, make and sort ‖ bounded-slice"]
  s10 --> f17
  s08 --> f18["18 hunts and holidays ‖ bounded-slice"]
  s10 --> f18
  f13 --> s20[20 proof and review page]
  f14 --> s20
  f15 --> s20
  f16 --> s20
  f17 --> s20
  f18 --> s20
  r19["19 on-device recognizers, reading only ‖ read-only"]
```

`A --> B` means B waits for A. `‖` marks a story that may run beside its peers.

| Slice | Stories | What the child gets |
|---|---|---|
| A. Tools | 01, 02 | Nothing visible. Today's faults are written down as failing checks. |
| B. Plain faults | 03, 04 | Levels that were skipped are played; a `sound-bench` sitting ends; hints stop pointing the wrong way. Small and safe: may ship early as a patch. |
| C. Listening | 05, 06 | Every question heard; waiting no longer gives the answer; the Hanukkah games wait like the rest. |
| D. Teaching | 07, 08 | The card with another example before the answer. `more-or-less` first, shown to the founder, then the other nine kinds. |
| E. Guessing | 09, 10 | Three answers or a fresh round; levels that guessing cannot climb. |
| F. Corners | 11, 12 | A triangle needs corners; then letters and numerals. `trace-shapes` first, shown to the founder. |
| G. Families | 13 to 18 | Each game's own checklist, easier first levels, the seven reworks. |
| H. Proof | 20 | Both sweeps clean, a look at every game on the deployed preview, a review page with before and after to play. |

## 7. How it is checked

- Test first. Stories 01 and 02 write the failing checks; every later story turns some of them green.
- The independent review and the full browser suite run on each story's pull request into `dev`, as for every change in this repo.
- The motion sweep from 1.1.2 runs on every story (the card and the new waits add motion).
- Nothing was measured on a tablet in research. Story 05 and story 20 each time the real voice lines in the browser and on the Android emulator.
- The founder is shown two things early, as pages he can play: the `more-or-less` pilot (after 07) and the `trace-shapes` pilot (after 11). The rest follows the pilots' pattern.

## 8. Risks

| Risk | How it is held |
|---|---|
| A stricter judge refuses a careful small child. | Limits come from the wobble measurements; the scribble sweep holds "careful passes 20 in 20" beside "circle fails". Corner dots and the redraw teach rather than refuse. |
| More waiting makes games feel slow. | Waits end when the voice ends. Later sittings skip the how-to. The card plays once a round at most. |
| A fresh round after a miss feels like losing. | Nothing is taken away and no wrong sound is added; the guide says "Let's try another one". Sittings have a fixed length, so they still end. |
| New voice lines push the first download over 55 MB (it is at 54.97). | Lines are built from clips that exist where they can be (number words, sounds). New lines go in the voice's own pack. Story 07 measures the real cost before the other nine kinds are written. See question 3. |
| 286 changes spread across the same shared file. | The shared rules land first (C, D, E). Family stories touch only their own rules, views and levels, and are listed as bounded slices. |
| Children hold levels that guessing gave them. | Kept; the going-down rule settles them. See question 2. |
| A rule written for quizzes breaks a making game. | The exempt list is explicit and the sweep prints it. |
| Tests pin today's behaviour (the ring after the third try, level tables). | Each story updates the tests it makes untrue and says so in its pull request. |

## 9. Open questions, with the answer the plan follows

1. **Does Play mode still accept anything in writing games?** Plan: no. Play has no wrong sound and no count, but a mark must follow the stroke and a cornered shape needs corners.
2. **Reset the levels children already have?** Plan: no reset. The going-down rule does it gently.
3. **First-download budget.** Plan: keep 55 MB. Put new teaching lines in the voice pack and measure after story 07. If the pilot shows the lines cannot fit, the founder decides between a bigger first download and fewer spoken lines.
4. **Two-answer rounds: fresh round after a miss?** Plan: yes, after the teaching step, with a fixed sitting length.
5. **Which patch do the plain faults ride?** Plan: slice B is cut so it can go out as a small fix release after 1.1.2 if the founder wants it before the New Year version; otherwise it rides the New Year version.
6. **How strict are corners at L1?** Plan: a corner rounded by a quarter of the side passes at L1 and L2. The `trace-shapes` pilot page lets the founder draw and see the verdict before the letters follow.

## 10. Scale

Large: 118 games, a shared panel, the level record, the drawing judge and two new tools. 20 stories. The horizontal and vertical plans are sections 5 and 6; the outline of each story is its YAML in `stories/`.
