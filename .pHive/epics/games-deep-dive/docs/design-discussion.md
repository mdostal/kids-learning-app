# Design discussion: every game earns its star

Epic `games-deep-dive`, for the version after New Year. Draft 2, revised against the grill (`grill-record.md`, round 1, 37 findings; section 11 says where each is answered). Research: `research-brief.md` and `audit/`.

Collaborative review is off (one planner). The horizontal and vertical plans are folded into sections 6 and 7. Sign-off is skipped, and no story waits for the founder to look: the open questions in section 10 carry the answer the plan follows until he says otherwise, and he is shown the work once, at the end, when it is fit to play-test.

## 0. Earlier decisions, and what this plan does with each

| Date | Decision | Here |
|---|---|---|
| 2026-12-25, morning | "They have to get it wrong three times before we're going to give them a hint." Built in 1.1.2 as: the answer lights on the third wrong try. | **Changed, on his words of the same evening** ("the hint, instead of just giving them the answer, should be ... popping up the little hint that kind of walks through it ... before we start to give them the answer"). The third wrong try now brings the card. The answer comes after the card. Written to `docs/decisions.md` as a change when built. |
| 2026-12-25 | "The quiet ring that points at the answer follows the same count." The code does not do this: the ring's 8 seconds start with no wrong try. | **The code is fixed to match.** Nothing points at the answer before the count is reached. |
| 2026-12-25 | Writing shows its model on the second not-yet. Spin games show the letter on the second rest. Memory games light the partner after three misses in a row. | Kept, all three. These games teach by showing again and get no card (Rule 2). |
| 2026-12-25 | Slide games say how to play once; after that each new word only shows. | Kept. Rule 1 is about questions that change from round to round. |
| 2026-12-22 | A how-to sample shows the real way to play. | Kept. The silent how-to card is not changed by this epic. |
| 2026-12-22 | Spoken lines use the recorded voice, not device speech. Letter sounds are the founder's own voice, never a machine's. | Kept. A teaching line the app has no clip for is not said by the device: the card plays with pictures and sounds only. |
| 2026-12-20 | The founder's hint card for sounds: "This letter makes a /h/ sound like in hat, happy, or heart", with pictures that light as he reads. The 130 lines exist; the card was "coming later". | **This epic builds it.** It is the card for letter and sound questions. |
| 2026-12-26 | "Why is the 3D fly-in disappearing? ... the story of flying in ... is expected to increase and improve." | The fly-in stays as it is in 1.1.1 until the New Year 3D work replaces it. This epic does not touch it and does not take its film out of the first download. |
| 2026-12-05 | The founder does not look until the backlog is dry and the game is fit to play-test. | Kept. No pilot is shown early. |
| 2026-12-02 and standing | Making games have no wrong place. Colouring has no wrong colour. A wrong try takes nothing away; no failure screens. Nothing a child draws or taps leaves the device. | Kept. |
| Writing levels | A band round a stroke is never narrower than half the touch size. | Kept. Draft 1's "band as a share of the letter" is dropped. |

## 1. Goal

A child of 3 to 7 who cannot read plays any game and:

1. hears the question before her tap counts;
2. cannot move up a level by guessing, and cannot guess her way past the question or the teaching;
3. is shown how to work it out before she is shown the answer;
4. has to draw a corner where the shape has a corner;
5. finds a first level she can do at 3 or 4, in every game marked too hard today, or the game says plainly it is for older children.

**What guessing can still do, said plainly.** A child who taps at random still reaches the end of a sitting and its star. A wrong try takes nothing away; that rule stays. What changes is what a guessed sitting is like: each miss says why, the third brings the card, taps wait for the question, and her level does not rise.

Not in this epic: new painted scenes or characters, new games, how many rooms a place has (t-094), the map, the studios, the Easy and Hard buttons' place on the bar.

## 2. Words, with a picture

```
ONE ROUND, FOUR OR MORE ANSWERS             ONE ROUND, TWO ANSWERS (warm-up only)
question, heard before a tap counts         question, heard before a tap counts
  miss 1 -> try-again line                    miss -> the reason, on this round's things
  miss 2 -> try-again line                            ("This net has five. That one has two.
  miss 3 -> THE CARD, then the question               Two is fewer.") then a new round
  miss 4 -> the answer, with its reason
Misses carry from round to round until a round is right first time. So a child who tries
each of three answers in turn meets the card at her third miss, one round later.
```

| Word | Meaning | Size |
|---|---|---|
| Round | One question. In the record, one recorded result. | 3 to 6 in a sitting. |
| Sitting | One opening of a game, played to its star. | A fixed number of rounds asked. |
| Level | L1, L2, L3: rows of a game's level table. Some games have two. | The **Easy** and **Hard** buttons jump to the first and last row. |
| Play | "Just play": the same game at her level; the record does not move. | |
| Try-again line | What the guide says after a miss: what she picked, and what is wanted. | 2 to 4 seconds. |
| The card | A panel over the game that teaches, then closes. His "hint". | About 5 to 8 seconds; 670 x 520 of 1180 x 820. |
| The answer shown | The right answer lit on the board with its reason said. | After the card. |
| Recorded round | `first` (right, no miss, no card), `hint` (right after one miss), `glow` (two or more misses, or the card played, or the answer shown, or a two-answer miss). | The level rule reads the last recorded rounds. |
| Blind player | A made-up child in a test who taps any answer at random. | 300 made-up children of six sittings each. |
| Corner | A marked place in a model where the line must turn sharply. | Marked in a table, not guessed from angles. |

## 3. The shared rules

### Rule 1. The question is heard

- **Which questions.** A question that changes from round to round is said, and taps wait until it has been said (`hear`, which 1.1.2 already has and only the letters games use). Games whose one instruction covers every round (the slide games, `read-reveal`, "find everything red") keep saying it once.
- **First hearing.** The first time this child opens a game, the spoken opening is heard in full. The wait lasts as long as the lines really take, not 12 or 25 seconds. "Heard" is saved for the child and the game when the voice reaches the end, not when the game opens; a hearing cut off by leaving is said in full next time.
- **Later sittings.** The explanation is said again, and a tap may cut it short; that tap is not judged. The question itself is short and is still heard before a tap counts. This is the founder's "once you've heard the instructions, we can interrupt it".
- **After a miss.** The wait lasts as long as what is being said. It grows when wrong taps come fast (inside 1.5 seconds of taps opening) or land on the same wrong answer again: 2 seconds more each time, up to 8, with "Slow down. Listen first." This is his "locks you out a little bit".
- **Sound off.** Nothing can be heard, so the question's picture carries it and taps wait a fixed second after each round is drawn. The card is pictures first and plays in full without sound.

### Rule 2. Teach before telling

| Answers on screen | Miss 1 | Miss 2 | Miss 3 | Miss 4 |
|---|---|---|---|---|
| Two (warm-up) | The reason on this round, then a new round | (new round) | (new round) | |
| Three | Try-again line | Try-again line | The round is won by now; the count carries on | |
| Four or more | Try-again line | Try-again line | The card | The answer with its reason |

- Misses are counted across rounds, and the count goes back to nothing after a round right first time or after the card. So "three wrong before the hint" holds with any number of answers.
- **Nine cards, by kind of question.** Seven show a worked example with other things than this round's: comparing; counting; adding and taking away; order and what comes next; sorting by a rule; sounds in words; building a word. Two are for facts, where there is no method to show: **letters and sounds** (the founder's hint card) and **names** (a shape, a colour, a word, a symbol). A fact card teaches the thing she picked ("This letter says mmm, like moon and mouse. We want sss."), which is another example and does not hand over the answer.
- **Four groups get no card, because the game's own showing is the teaching:** strokes (the model draws itself slowly and stops at each corner), memory pairs, ways and pieces (mazes, jigsaws, the treasure map), tunes and beats.
- Every game with a right answer is on the card map or on the show-again list. The guess sweep fails a game that is on neither.
- **Praise.** A right answer after a miss gets its own kind of line ("You fixed it!"). Eight new lines join the four that every game shares.

### Rule 3. Waiting costs nothing and gives nothing

- Nothing points at the answer while a child is quiet. After 12 quiet seconds the question is said again, and every 20 seconds after that. It is not held: a tap during it counts.
- Thinking time never changes what is recorded.

### Rule 4. Three answers, and warm-ups

- Every recorded round has at least three answers. Comparing games get "the same" as the third (`more-or-less`, `hungry-fish`, `measure`, `balance`). Two-basket sorts get a third basket. Yes-or-no sound games ask "which one" of three.
- **Two answers are a warm-up.** A first level may open with two rounds of two answers, where a miss gives the reason and a new round. Warm-ups are not recorded, so no child stays on a coin flip and none is held back by one.
- A first level with no wrong answer on screen gets one (`make-ten`, `coins`, `tide-pool-count`, `abc-train`, `wreath-walk`).
- **Answers grow with the level:** three, then four, then four or five or less picture help. This is his "as things get harder it needs to be more difficult to get the right answer".
- **A sitting is a fixed number of rounds asked.** A round dealt again counts as asked. Nothing adds rounds without limit.
- **Levels with no right answer** are exempt from this rule and from Rule 5, level by level, from a list the sweep reads (`tools/guess/exempt.json`, a reason beside each). The opening hold and the fixed sitting still apply to them. `snow-friend` and `build-house` L2 and L3 have right answers and are not exempt.

### Rule 5. Moving up

- The bar is one rule for every game: 5 of the last 6 recorded rounds right first time (today 4 of 5). The record already keeps ten rounds.
- Two targets, both measured by the sweep, set the final numbers. A child who knows the answer 8 times in 10 moves up within two sittings at least 8 times in 10. Fewer than 20 blind players in 100 move up within six sittings (today 54 to 100). Draft 1's "5 in 100" could not be met by any count of recent rounds without holding back children who know the answer.
- A blind player who does move up comes back: with three answers, trying each in turn makes two misses, which is a `glow`, and three `glow` in five moves her down.
- The Hard button stays, and a child may press it. It no longer raises the best level that other games of the same skill open at. A game never played opens one row below the best she has earned in that skill, not at it.
- Saved levels are kept. Where a new first row is added in front of a table, saved numbers for that game move up by one, once, so she stays on the same content.

### Rule 6. Corners count

A line passes when it passes today's band check and also:

1. **Corners.** At each marked corner the line turns sharply within a short stretch. Stopping on the corner dot and turning also counts.
2. **The closing corner.** In a closed shape the corner where the line starts and ends is checked across the join.
3. **Strokes meet.** Where two strokes of a model meet (the point of A, the corners of E, F, T, H, K, the top of 5), the drawn strokes must meet there.
4. **Straight sides.** Between two corners the line stays near the straight line joining them.
5. **Closed or open.** A square, triangle, O, 0 and 8 close. A C stays open.
6. **Forward only.** A to-and-fro scribble along the grey line does not pass.

- **Corners are marked, not guessed.** A tool measures every sharp turn in the print models and writes a table (`content/letters/corners.json`) that is read by eye once. Nothing at run time has to tell a corner from the pen going back over its line.
- **Cursive gets no corner check.** Its sharp turns and its going-back turns are 9 degrees apart. The four cursive games get forward-only and the fix for the S that a zigzag passes.
- **How strict.** Story 02 makes the measurements that do not exist yet: a pass list (each model with every point pushed 15 px, at each level's size) and a fail list (a circle on the triangle from 0.8 to 1.7 times its inner circle, corners rounded by half, the scribble, an oval on v, a zigzag on S and z, a closed O on C). Where the triangle is first drawn (L2 of `trace-shapes`), a corner rounded by a quarter of the side does not pass; one eighth does. If no setting passes both lists for some model, that model keeps today's judge and is named in the story's report.
- **Teaching it.** The model shows a dot at each corner. A not-yet says what was missed ("Stop at the corner, then turn") and that corner pulses.
- **Play.** No wrong sound and no counted try, as today. A mark anywhere no longer counts: a line must follow the stroke (widest band) and a cornered shape must turn at its corners (loosest setting). So that nobody is stuck: after the model has drawn itself twice for one stroke, the stroke becomes "trace with me", a dot she pulls along the line, as in the ladybug warm-up. The same way on is given to the no-model turns that have none today.
- "All by yourself" needs some likeness: three scribbles no longer earn a letter.
- On-device recognizers (t-099) are a reading task beside the release. Nothing depends on them.

### Rule 7. One way of answering a wrong tap

`menorah`, `dreidel`, `latkes` and the candle step of `hanukkah-window` move to the shared path, so they wait, teach and can move down like the rest. `hanukkah-coloring` has no right answer: its only change is that a tap outside the picture is not a wrong try. The table of Play rules that no view reads (`src/core/play.ts`) is brought in line with what the game does.

### Rule 8. Tools that hold the rules

- **The sitting book.** What is written to the record for a round, and the miss count, move out of the scene into a plain class that both the game and the tests use.
- **Guess sweep** (`npm run guess:sweep`). Against rules and the sitting book, in seconds: the blind child, the child who always picks the first answer, the child who tries each in turn. It fails when a sitting does not end, when a level with a right answer has fewer than three answers in a recorded round, when either target of Rule 5 is missed, or when a game has no card and is not on the show-again list. In the browser, with the listening wait on: the child who only waits (nothing may point at the answer) and the child who taps before the question ends (the tap must not be judged), with sound on and off. The browser part runs the first and top level of each game; a full run is for a release, and a pull request runs its own games (`--only`).
- **Scribble sweep.** Rule 6's pass and fail lists as a kept test.
- Both keep a list of known failures, one line per game, level and check. A story removes the lines it fixes. View faults that the sweeps cannot see (a level read off by one) get their own unit tests in the story that fixes them.

## 4. Which card each game gets

| Card or group | Games |
|---|---|
| Comparing | `more-or-less`, `hungry-fish`, `measure`, `balance`, `snow-friend`, `shell-sort` (by size) |
| Counting | `count`, `count-tap`, `match-amount`, `quick-look`, `ten-frame`, `firefly-numbers`, `tide-pool-count`, `corn-for-each`, `harvest`, `presents`, `gelt-hunt`, `ornament-hunt`, `wreath-walk`, `menorah`, `kinara`, `latkes` |
| Adding and taking away | `hop-in`, `fly-away`, `make-ten`, `number-line`, `coins`, `shop-change` |
| Order and what comes next | `order-numbers`, `missing-number`, `skip-count`, `pattern`, `patterns`, `pattern-quilt`, `abc-train`, `dot-to-dot` |
| Sorting by a rule | `leaf-sort`, `season-sort`, `shape-sort`, `harvest-walk`, `color-hunt` (two buckets), `scavenger-list`, `season-tree` (Hard) |
| Sounds in words | `first-sound`, `first-sound-hunt`, `letter-leaves`, `rhyme-time`, `rhyme-basket`, `syllable-clap`, `blend-it`, `sound-match` |
| Building a word | `spelling-bee`, `missing-letter`, `word-family`, `holiday-words`, `compound-words`, `sentence-builder`, `picture-word`, `letter-tiles` |
| Letters and sounds (his hint card) | `sound-bench`, `sound-bee`, `letter-sounds`, `find-letter`, `letter-pairs`, `letter-wheel`, `letter-dice`, `dreidel`, `dreidel-letters` |
| Names | `shape-hunt`, `shape-walk`, `color-hunt` (one bucket), `build-house`, `kwanzaa-table`, `sight-pop`, `look-find`, `gingerbread`, `hanukkah-window`, `trim-tree` goals |
| Show again: strokes | the 20 tracing and writing games, `my-name`, `greeting-card` |
| Show again: pairs | `memory`, `sight-memory` |
| Show again: ways and pieces | `maze`, `calm-maze`, `treasure-map`, `jigsaw` |
| Show again: tunes and beats | `xylophone`, `rhythm`, `spin-blocks`, `big-blocks` (second rest) |
| No right answer | per level, in `tools/guess/exempt.json` |

Story 08 checks this table against the code game by game; a game that fits no row is named in its report, not forced into one.

## 5. What each family needs after the shared rules

The per-game checklists are the `changes` arrays in `audit/<family>.json` (286 items; 221 small). Each game is its own unit of work inside its family story (section 8).

| Family | Games | Own work beyond the shared rules |
|---|---|---|
| letters-sounds | 16 | `syllable-clap`: a done button, not a one-second timer. Picture help for first sounds at the first level. `sound-bee`, marked too hard with no change proposed: a first level, or a plain "for older children". |
| words-reading | 14 | Blind tapping must not finish `word-family` and `holiday-words`. A slide must cross every letter. Reading games say a word on the first tap and pick on the second. |
| numbers | 21 | New first rows for `skip-count`, `missing-number`, `order-numbers`, `shop-change` (dots beside numerals, drawn by code). |
| writing-drawing | 22 | `trace-numbers` L3 counts the fish aloud. `dot-to-dot` says the number. `greeting-card` says its words. |
| calm-make-sort | 24 | Sorts open with a warm-up, then three baskets. `rhythm` L3. |
| finds-holidays | 21 | `kinara` and `latkes` reworked so the child does the counting. Hunts put unwanted things on the field. `kwanzaa-table` gets a naming level before seven names. |

Any change that needs a painted picture the game does not have is listed in the story's report and left for the art backlog.

## 6. Layers touched (horizontal)

| Layer | Files | Change |
|---|---|---|
| Install list | `vite.config.ts`, `scripts/budget.mjs`, the voice packs | Room is made in the first download without taking out anything a child meets (the fly-in stays); the build prints sizes by kind |
| Sitting book | new `src/core/sitting.ts`; `src/scenes/activities/ActivityScene.ts`, `src/core/skills.ts`, `src/core/progress.ts` | Record values, misses across rounds, `heard`, the bar, the Hard button and carry-over, the one-time level move |
| Listening | `ActivityScene.ts`, `src/core/listen.ts`, every view whose question changes | `hear` for each question, first hearing in full, growing wait, sound-off pause, quiet time |
| The card | new `src/core/teach.ts`, new `src/scenes/activities/TeachCard.ts`, `src/core/soundHints.ts` | Nine cards, the card map, an example picker |
| Drawing judge | `src/core/activities/writing/trace.ts`, `tracing.ts`, `geometry.ts`, `src/core/play.ts`, new `content/letters/corners.json` | Rule 6 |
| Engines | spin, slide, collect, decorate (one owner story each, section 7) | Per-engine changes from the audits |
| Game rules, views, levels | `src/core/activities/**`, `src/scenes/activities/**`, `content/**/levels.json`, `src/core/tutorials.ts` | Per-game checklists; a changed first level changes its how-to sample |
| Spoken lines | `content/lines/*.json`, `content/voice/*.json`, the install packs | Try-again lines, card lines, reasons, praise |
| Tools and tests | new `tools/guess/`, `tools/scribble/`, unit and browser tests | Rule 8 |
| Docs | `docs/decisions.md`, `docs/dev.md` | Each rule with its numbers; the 12-25 entry amended |

## 7. Stories (vertical)

Stories run one after another. The family stories share engines and single files (`tutorials.ts`, the voice lists, the known-failures lists), so they are not run side by side. Only the reading note (20) runs beside the rest.

```mermaid
graph LR
  accTitle: Story order for games-deep-dive
  accDescr: Room in the download and plain faults first, then the tools, the shared rules, the two judges, the family stories one after another, and the proof.
  s00[00 room in the first download] --> s03[03 plain faults: calm and puzzles]
  s00 --> s04[04 plain faults: reading, numbers, hunts]
  s03 --> s01[01 sitting book and guess sweep]
  s04 --> s01
  s01 --> s05[05 the question is heard]
  s05 --> s06[06 one wrong-tap path, quiet time]
  s06 --> s07[07 the ladder and the card, on more-or-less]
  s07 --> s08[08 a card for every kind]
  s08 --> s09[09 three answers and warm-ups]
  s09 --> s10[10 moving up]
  s00 --> s02[02 scribble sweep]
  s02 --> s11[11 corners in shapes]
  s11 --> s12[12 corners and joins in letters]
  s10 --> s13[13 letters and sounds]
  s13 --> s14[14 words and reading]
  s14 --> s15[15 numbers: comparing and counting]
  s15 --> s16[16 numbers: adding, order, shop]
  s12 --> s17[17 writing and drawing: the rest]
  s16 --> s17
  s17 --> s18[18 calm, make and sort]
  s18 --> s19[19 hunts and holidays]
  s19 --> s21[21 proof and review page]
  r20["20 on-device recognizers, reading only ‖ read-only"]
```

`A --> B` means B waits for A. `‖` marks a story that may run beside the others.

| Slice | Stories | What the child gets | Owns |
|---|---|---|---|
| A. Room and plain faults | 00, 03, 04 | Levels that were skipped are played; a `sound-bench` sitting ends; hints stop pointing the wrong way; `look-find` says each thing. Can ship as a small fix release. | 03: the off-by-one levels, piece-as-round scoring, `my-room`. 04: `sound-bench` sitting and stars, the three wrong-way lines, the last-letter slide. |
| B. Tools | 01, 02 | Nothing visible. Today's faults become failing checks. | The two known-failures lists. |
| C. Listening | 05, 06 | Every changing question heard; nothing points at the answer for waiting; the Hanukkah games wait like the rest. | 06: the Hard button and carry-over. |
| D. Teaching | 07, 08 | The ladder and the card. | 07: the comparing card, "the same", praise lines. 08: the other eight cards, his hint card. |
| E. Guessing | 09, 10 | Three answers, warm-ups, fixed sittings; levels that guessing does not climb. | 09: every level table. 10: the bar, the one-time level move. |
| F. Corners | 11, 12 | A triangle needs corners; then letters and numerals. | 11: the corner table and Play's rule. 12: strokes meet, the no-model judge. |
| G. Families | 13 to 19 | Each game's own checklist. | 14: the spin and slide engines. 18: the decorate engine. 19: the collect engine, for every walk game whatever its family. |
| H. Proof | 21 | Both sweeps clean, every game looked at on the deployed preview and the emulator, a review page to play. | |

**If the New Year version is cut before every story is done:** slices A to F are the must-haves, in that order. The family stories go on after it, each one releasable. No date is fixed here; each story carries the full unit suite, the browser suite, the motion sweep and an independent review on a shared machine, so 22 stories are weeks, not days.

## 8. How it is checked, game by game

- **Test first.** Stories 01 and 02 write the failing checks; later stories turn them green.
- **The loop per family, the proof per game.** A family story opens with its own grill: the family's audit changes are read again against the shared rules as built, because the rules will have settled much of them. Then each game is worked and verified as its own unit. A game is done when: its lines are gone from both known-failures lists; each audit change is done or declined with a reason; it was played on the preview at its first and top level; and that evidence is one block in `docs/verify/<family>.md`.
- The independent review, the full browser suite and the motion sweep run on each story's pull request into `dev`.
- Stories 05 and 21 time the real voice in the browser and on the Android emulator, with sound on and off. Nothing in research was measured on a tablet.

## 9. Risks

| Risk | How it is held |
|---|---|
| A stricter judge refuses a careful small child. | The pass list is checked beside the fail list. A model that cannot pass both keeps today's judge and is reported. "Trace with me" means nobody is stuck. |
| More waiting makes games feel slow. | Waits end when the voice ends. Later sittings can skip the explanation. Quiet thinking is never interrupted by a wait. |
| A third answer makes a first level too hard at 3. | The warm-up rounds stay two-sided and teach. The first recorded rounds use small numbers and pictures. Story 09 runs the "knows it 8 in 10" child through every first level. |
| The first download is full: about 31 KB of room, and code counts. | Story 00 goes first and frees at least 1.5 MB without taking out anything a child meets. The fly-in stays (founder, 2026-12-26), so its 1.37 MB is not the room. Story 00 measures three places in this order: files in the first download that nothing loads; voice lines for places outside the first nine map tiles, which can come with the later pack as the outer tiles already do; the largest map pictures saved again where no difference shows at twice the size. The epic's allowance is 120 new clips (about 1.2 MB) and the code. Lines are built from clips that exist where they can be. |
| His hint lines are not all recorded. | The card plays his take where there is one, and otherwise the pictures with his recorded sound. The lines still to record go on the Voice Studio's list. Nothing waits. |
| The Play and App Store builds may not carry the later voice packs. | Story 00 checks what is inside both builds and records it. |
| Many stories edit the same shared files. | Stories run one after another; each engine has one owner. |
| Tests pin today's behaviour. | Each story changes the tests it makes untrue and names them in its pull request. |

## 10. Open questions, with the answer the plan follows

1. **The hint on the third wrong try, the answer on the fourth.** Plan: yes, from his own words of the same evening. It changes the morning's rule (answer on the third).
2. **Does a guessing child still get the star at the end of a sitting?** Plan: yes. Nothing is withheld; her level does not rise and every miss teaches.
3. **Play in writing games.** Plan: no wrong sound and no count, but a line must follow the stroke and turn at corners; "trace with me" after two redraws.
4. **Reset saved levels?** Plan: no.
5. **First-download size.** Plan: stay inside 55 MB with the room story 00 frees. The 55 MB limit is our own. If story 00 cannot free 1.5 MB without a visible loss, or the cards need more than 120 new clips, the plan raises the limit to 58 MB and says so in the release notes, on the founder's earlier word that a small first download matters and the total size does not; he can say no.
6. **How sharp is a corner where the triangle is first drawn?** Plan: an eighth of the side passes, a quarter does not.
7. **Easy and Hard buttons.** Plan: they stay where they are and stop leaking a level into other games. Moving them behind the grown-ups' gate is a separate backlog item.

## 11. Where each grill finding is answered

| Finding | Answer |
|---|---|
| V1, U5, C2 | Section 0 (first two rows), section 2 words, Rule 2 table, question 1 |
| V2, H4 | Section 2 "recorded round"; Rule 5 third point |
| V3, H3 | Section 2 "Level"; Rule 5 fourth point; question 7 |
| V4, U6 | Rule 1; section 0 (slide games, how-to card) |
| V5 | Section 2 "Round", "Blind player"; story 03 owns piece-as-round |
| V6, U9 | Rule 6 "Play"; Rule 7 last sentence; Play runs Rules 1 to 4 as the same game |
| H1, H2, U3 | Rule 4 (warm-ups, three answers); Rule 5 (one bar, two targets) |
| H5, H6, H7, C1, U10 | Rule 6; section 0 last row |
| H8, H9, H10 | Rule 2; section 4; section 0 (2026-12-20) |
| H11, C4 | Section 0 (voice row); risks; story 00; question 5 |
| H12 | Rule 1 "Sound off"; Rule 8 browser part |
| H13 | Rule 8 |
| H14 | Section 7 (stories in a line, engine owners) |
| U1 | Section 1 "What guessing can still do"; Rule 4 fixed sitting; question 2 |
| U2 | Section 2 picture; Rule 2 table |
| U4 | Rule 3 |
| U7 | Goal 5; Rule 4; risks third row; section 5 `sound-bee` |
| U8 | Section 0 third row; Rule 2 show-again groups |
| C3 | Rule 4 last point |
| C5 | Rule 1 "After a miss" (growing wait); Rule 4 "answers grow"; Rule 2 "Praise" |
| P1 | Section 8 |
| P2 | Header; section 0 (2026-12-05) |
| Notes | Order fixed in section 7; one owner per fault (slice table); level move in Rule 5; art in section 5; `hear` is the existing call; `epic.yaml` says 118 |

## 12. Scale

Large: 118 games, the shared panel, the level record, the drawing judge, two tools. 22 stories. The horizontal and vertical plans are sections 6 and 7; each story's outline is its YAML in `stories/`.
