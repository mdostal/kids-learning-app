# Design discussion: every game earns its star

Epic `games-deep-dive`, for the version after New Year. Draft 4, revised against three grills (`grill-record.md`, 37 findings; `grill-record-2.md`, 30; `grill-record-3.md`, 22; section 11 says where each is answered). Research: `research-brief.md` and `audit/`.

Collaborative review is off (one planner). The horizontal and vertical plans are folded into sections 6 and 7. Sign-off is skipped, and no story waits for the founder to look: the open questions in section 10 carry the answer the plan follows until he says otherwise, and he is shown the work once, at the end, when it is fit to play-test. Two things do go to him first: room in the first download, if story 00 cannot find it (question 5), and any change that would take away something a child sees today (question 9).

## 0. Earlier decisions, and what this plan does with each

Line numbers are in `docs/decisions.md`.

| Decision | Here |
|---|---|
| 2026-12-25, morning (line 164): "They have to get it wrong three times before we're going to give them a hint." Built in 1.1.2 as: the answer lights on the third wrong try. | **Changed, on his words of the same evening** ("the hint, instead of just giving them the answer, should be ... popping up the little hint that kind of walks through it ... before we start to give them the answer"). The third wrong try on a question brings the card. The answer comes on the fourth. |
| 2026-12-25 (line 164): "The quiet ring that points at the answer follows the same count." The code does not do this. | **Built as written.** The answer is pointed at only by the count: it is lit on the fourth wrong try. Waiting alone shows nothing. Today the ring pulses after 8 quiet seconds with no wrong try, which is not what the entry says. |
| 2026-12-25: writing shows its model on the second not-yet; spin games show the letter on the second rest ("each locked letter starts a fresh hint ladder", line 27); memory lights the partner after three misses in a row. | Kept. The count of wrong tries starts again with each question, as these already do. |
| 2026-12-25 (line 166): slide games say how to play once. | Kept. |
| 2026-12-22: a how-to sample shows the real way to play. | Kept. A changed first level changes its sample. |
| 2026-12-22 and standing: spoken lines use the recorded voice; letter sounds are the founder's own voice. | Kept. |
| 2026-12-20: the founder's hint card for sounds, his voice, pictures lighting as he reads. | **Partly built here.** The letters-and-sounds card uses his recorded sounds and the example pictures the game already has. The full card needs his 130 takes and about 145 pictures that do not exist; that stays on the backlog (Rule 2). |
| 2026-12-25: "Why is the 3D fly-in disappearing? ... the story of flying in ... is expected to increase and improve." | The fly-in stays. This epic does not touch it or its files. |
| 2026-12-18 and 22 (lines 154, 156): the 55 MB first-download limit stays. Line 151: each large map tile is at the lowest quality that passes its check. | Kept, all three. The plan does not raise the limit and does not save map pictures again. |
| Line 51: a new game opens at the band's level or the best level she reached in the same skill, whichever is higher; with Hard as her default it opens at the top. | Kept, with one change: a level reached by pressing Easy or Hard is not "reached" for other games. |
| Line 51: "up when 4 of the last 5 were right first time". | **Changed for a round that is one question: 5 of the last 6** (Rule 5). Pair, puzzle and doing rounds keep 4 of 5. |
| Line 164: "After a wrong tap the next tap waits while the hint is said (2.2 s at most)". | **Changed, on his words** ("locks you out a little bit"): the wait lasts as long as the line being said, and grows by 2 seconds, twice at most, for a child who taps straight through. |
| Line 164: "With the sound off nothing is said, so nothing waits beyond a moment." | Kept. The moment is one second after a round is drawn, and with the sound off a card may be closed after one second. |
| 2026-12-05: the founder does not look until the backlog is dry and the game is fit to play-test. | Kept. No pilot is shown early. |
| Line 99: Hungry Fish has no "equal" rounds. | Kept. No "the same" answer is added anywhere. The one "the same" round that More or Less L3 has today stays as it is. |
| Line 100: Make Ten ends the moment the balance is level, so she can never drop one apple too many. | Kept. Its two drag levels (L1, L2) are doing levels; L3, numerals, asks a question (Rule 4). |
| Line 27: in spin games tapping is never wrong by itself. Line 89: a sight-word memory miss is not a wrong answer. | Kept. The two audit changes that go against them are declined. |
| Line 39: Snow Friend L1 glows the next ball. | Kept. It is a shown level: the next ball glows from the start, and another ball is refused (`steps.ts:117`). |
| Line 17: Kinara, "Easy glows the next candle; Hard doesn't". | Kept. Easy is a shown level. The counting the sign promises is worked at Hard. |
| Line 32: "Gelt hunt's only wrong item is a dreidel". | Kept. Its first level gets more dreidels, not other things. |
| Line 105: in play coins the 1s never run out, and "paying exactly is the round's point". | Kept. The audit changes "a small supply of ones" and "let the child say paid" are declined. |
| Line 38: the Kwanzaa table L1 and L2 set the symbols freely. | Kept. The new naming level goes between L2 and L3. |
| Line 35: one decorate engine runs all six decorating games. | Kept. It is on the list of shared views (section 6). |
| Standing: making games have no wrong place; colouring has no wrong colour; a wrong try takes nothing away; no failure screens; nothing a child draws or taps leaves the device. The writing band is never narrower than half the touch size. | Kept, and it holds for the new checks too: no distance in checks 1 and 3 of Rule 6 is smaller than that floor. |

Rows with a date and no line number are from his messages, not from the file.

## 1. Goal

A child of 3 to 7 who cannot read plays any game and:

1. hears the question before her tap counts;
2. cannot move up a level by guessing, and cannot guess her way past the question or the teaching;
3. is shown how to work it out before she is shown the answer;
4. has to draw a corner where the shape has a corner;
5. finds a first level she can do at 3 or 4, in every game marked too hard today, or the game's card says plainly it is for older children. No game is closed to her.

**What guessing can still do, said plainly.** A child who taps at random still reaches the end of a sitting and its star. A wrong try takes nothing away. What changes is what a guessed sitting is like: taps wait for the question, a wrong try is answered with what is wanted, the card comes, and her level does not rise.

Not in this epic: new painted scenes or characters, new games, how many rooms a place has (t-094), the map, the studios, the fly-in.

## 2. Words, with a picture

```
ONE QUESTION, THREE OR MORE ANSWERS            ONE TWO-SIDED QUESTION (which is heavier?)
question, heard before a tap counts            question, heard before a tap counts
  wrong 1 -> try-again line                      wrong -> the reason, on these things
  wrong 2 -> try-again line                               ("This one went down. It is heavier.")
  wrong 3 -> THE CARD, then the question         then the second question of the pair
  wrong 4 -> the answer lit, with its reason
right on the third tap (two wrong)?             both questions of a pair wrong?
  -> the card plays before the next question      -> the card plays before the next pair
The count of wrong tries starts again with every question.
```

| Word | Meaning | Size |
|---|---|---|
| Question | One thing asked, with its answers on screen. | |
| Round | One unit of a sitting: one question; or a pair of two-sided questions; or, in a puzzle, the whole piece. | |
| Warm-up | A question of two answers asked before a level's rounds. Not a round; writes nothing. | Two at most; Rule 4. |
| Sitting | One opening of a game, played to its star. | A fixed number of rounds asked: 2 to 6 today. Of 191 level rows, 94 have 3, 50 have 4, 34 have 2, 9 have 5, 1 has 6, and 3 making rows have none. |
| Level | L1, L2, L3: rows of a game's level table. Some games have two. | The Easy and Hard buttons jump to the first and last row. |
| Doing level | A level she learns by doing. Free: nothing is wrong (colouring, making, Make Ten's drag levels). Shown: the next thing to do glows from the start and anything else is refused (Snow Friend L1, Kinara on Easy). Each finished round is written `first`, as today. | Listed by level and kind in `tools/guess/exempt.json`. |
| Play | "Just play": the same game. The question is heard and the lines are said. A card is always the short form and closes on a tap. No growing wait. Her record does not move. | |
| Try-again line | What the guide says after a wrong try: what is wanted, and what she picked where the game can say it. | 2 to 4 seconds. |
| The card | A panel over the game that teaches with other things than this question's, then closes. His "hint". | Full: 5 to 8 seconds. Short: about 3. 670 x 520 of 1180 x 820. |
| Recorded round | A round written to her record. `first`: no wrong try. `hint`: one wrong try. `glow`: two or more. In a pair, count the questions missed. In a puzzle: `first` when the wrong tries are at most a quarter of the pieces (at least 1), `glow` when more than half, else `hint`. | The level rule reads the last recorded rounds. Play, and a sound-only sitting with the sound off, write none. |
| A small child | A child in band A on Easy, which is what a new child is. The game stores a band and a mode, not an age. | First level: the first row of a game's table. Band B opens a new game at the middle row, bands C to E at the top (line 51). |
| Touch size | The smallest thing she must touch. | 96 px for band A (80 for B, 64 for C). |
| Made-up children | Test players. Blind: taps any answer at random. One-side: always the same place. Each-in-turn: tries every answer once. Knows-it: right 8 times in 10. | 300 of each, seeded. |
| Corner | A marked place in a model where the line must turn sharply. | Marked in a table, not guessed. |

## 3. The shared rules

### Rule 1. The question is heard

- **Which questions.** A question that changes from round to round is said, and taps on answers wait until it has been said (`hear`, which 1.1.2 has and only the letters games use). Games whose one instruction covers every round keep saying it once.
- **First hearing.** The first time this child opens a game, the spoken opening is heard in full. The how-to card opens over the game at the same moment, as today; its "Let's play!" button and a tap beside it wait until the voice has finished. "Heard" is saved for the child and the game when the voice reaches the end. The wait lasts as long as the lines really take, not a fixed 12 or 25 seconds.
- **Later sittings.** The explanation is said again, and a tap may cut it short; that tap is not judged. The short question is still heard before a tap counts.
- **After a wrong try.** The wait lasts as long as the try-again line. It grows by 2 seconds, twice at most, when a wrong tap comes within 1.5 seconds of taps opening or lands on the same wrong answer again, with "Slow down. Listen first." The growth starts again with each question.
- **The longest wait.** Within a question, from one tap to the moment a tap counts again is never more than 12 seconds. The parts are held to it: a try-again line is 4 seconds at most and the growth 4, so 8; on the third wrong try the card stands in for the try-again line, and a card's script is 8 seconds at most with the question after it 3, so 11. After a round won on the third tap: a one-second praise, the card, then the next question. A test on the real clip lengths holds each part.
- **Sound off.** Nothing is said, so the question's picture carries it and taps wait one second after each round is drawn. A question that is only a sound cannot be asked: the game shows the speaker picture, and such a sitting is not recorded. With the sound off a card may be closed after one second.

### Rule 2. Teach before telling

| Wrong tries on this question | What happens |
|---|---|
| 1 | Try-again line |
| 2 | Try-again line. If her next tap is right, the card plays before the next question. |
| 3 | The card, then the question again |
| 4 | The answer is lit and its reason said. After that the other answers only bob. |

- The count starts again with every question, in every game. A card never arrives on a question she has only just met.
- **Two-sided questions.** One wrong try already tells her the answer, so the reason is said and shown on these things at once. The card plays after a pair in which both questions were missed.
- **How often.** At most one card per round. The first time this child meets a card it plays in full and cannot be closed. After that it is the short form, and a tap closes it after one second.
- **Try-again lines** are written once per kind of question, not per game, and built from clips the game has (numbers, letter sounds, names): "That is five. We want the one with fewer." A game whose only help today is the question said again (55 games in the audit data) gets its kind's line.
- **Nine cards, by kind of question.** Seven show a worked example with other things: comparing; counting; adding and taking away; order and what comes next; sorting by a rule; sounds in words; building a word. Two are for facts, where there is no method to show: **letters and sounds**, and **names** (a shape, a colour, a word, a symbol). A fact card teaches the thing she picked ("This letter says mmm, like moon and mouse. We want sss."), which is another example and does not hand over the answer.
- **The letters-and-sounds card.** It shows the letter, plays the founder's recorded sound, and lights up to three example pictures, only from words the game already has a picture for. A letter with none shows the letter and the mouth card. His sentence takes play when they exist, from the later download; the card never depends on them.
- **Four groups get no card, because the game's own showing is the teaching:** strokes (the model draws itself slowly), memory pairs, ways and pieces (mazes, jigsaws, the treasure map), tunes and beats.
- **Praise.** A right answer after a wrong try gets its own kind of line ("You fixed it!"). Eight new lines join the four that every game shares.
- **Play** says the same lines. A card is always the short form and closes on a tap, and there is no growing wait. Nothing is recorded. Today Play has no card; this is question 10.

### Rule 3. Waiting costs nothing and gives nothing

- Nothing points at the answer while a child is quiet. Shown levels are the one exception, by written decision (lines 17 and 39): there the next thing glows from the start.
- After 12 quiet seconds the question is said again, and once more 20 seconds later. Then the guide only bobs. A repeat is held back while her finger is on the screen. It is not a wait: a tap during it counts.
- Thinking time never changes what is recorded.

### Rule 4. No coin flips

- **A recorded round can be guessed right at most 1 time in 3.**
- **Three or more answers** where the question allows it. `more-or-less` and `measure` ask about three things. `more-or-less` L1 asks only "which has the most?", of three nets with 1 to 5 fish; L2 asks most and fewest, to 9; L3 has four nets and keeps today's one "the same" round. Two-basket sorts get a third basket. Yes-or-no sound games ask "which one" of three.
- **Pairs** where the question is two-sided by nature (`balance` L1, `hungry-fish`, and any other the level tables show): two questions with different things are one round, right first time only when both were. A blind child is right 1 time in 4. A sitting of a pair level is three pairs, six questions.
- The right answer's place is spread evenly, so a child who always taps one side does no better than a blind one.
- **Warm-ups.** A first level may open with warm-up questions of two answers: two at most, never more than half the level's rounds, and only in her first two sittings at that level. A missed warm-up gets its reason and is not asked again. They come before the level's rounds, are not rounds, and write nothing. So one sitting of `more-or-less` L1 is 3 to 5 questions, and one of `hungry-fish` is 6.
- **Doing levels.** A first level with no wrong answer on screen either gets one (`tide-pool-count`, `abc-train`, `wreath-walk`; `gelt-hunt` L1 gets more dreidels) or is named a doing level with its reason (`make-ten` L1 and L2, `coins` L1; `calm-maze` and `rhythm` first levels if the code agrees). A doing level writes each finished round `first`, as today, so she leaves it after four or five rounds. A game's top level always asks a question, and that level is what guessing cannot climb past.
- **Answers grow with the level:** three, then four, then four or five or less picture help. A game that keeps three is named, with its reason.
- **A sitting is a fixed number of rounds asked.**
- Doing levels are exempt from this rule and from Rule 5's targets, level by level, and shown levels from Rule 3 as well. The opening wait and the fixed sitting still apply to them.

### Rule 5. Moving up

Worked exactly (`audit/probes/bars3.txt`), counted in recorded rounds so that it holds whatever the length of a sitting:

| Bar | Knows it 8 in 10: up within 10 rounds | Blind, three answers: up within 24 rounds | Blind, four answers or a pair |
|---|---|---|---|
| 4 of the last 5 (today) | 95.8% | 37.3% | 16.3% |
| **5 of the last 6** | **86.3%** | **16.2%** | **5.1%** |
| 6 of the last 8 | 87.5% | 13.4% | 3.5% |

- **The bar is 5 of the last 6 recorded rounds right first time**, for a round that is one question. **Pair rounds, puzzle rounds and doing rounds keep today's 4 of the last 5.**
- **Pairs, worked the same way** (`audit/probes/pairs.txt`). A child right 8 times in 10 on each question is right on both in 0.64 of pairs. With 5 of 6 she would move up within 10 rounds only 53.7% of the time, so pair levels keep 4 of 5: she moves up within 10 rounds 74.7% of the time and within 15 rounds 89.6%; a blind child (1 pair in 4) within 24 rounds 16.3%.
- **Targets:** a child who knows it 8 times in 10 moves up within 10 recorded rounds at least 8 times in 10; fewer than 20 blind or one-side players in 100 move up within 24 recorded rounds. On a pair level the first target is within 15 recorded rounds, five sittings. In a game of two rounds a sitting, 10 rounds are five sittings; the sweep reports this per game.
- **What the sweep measures.** These are true figures. The sweep plays 300 made-up children, so its lines sit off the true figure by about four times the scatter: a round guessed right in more than 40 of 100 fails (three answers give 33, two give 50); 25 or more blind players in 100 moving up fails (true 16.2); fewer than 75 in 100 who know it moving up fails (true 86.3; on a pair level 89.6).
- **Puzzle rounds.** Where the round is the whole piece (a jigsaw, a maze, a picture, the whole jar), a sitting is one round. It is written `first` when the wrong tries are at most a quarter of the pieces (at least 1). Then a child who places a piece right 8 times in 10 moves up within 10 sittings in 78% to 97% of runs, by the size of the puzzle, and one who is right half the time in 12% or less (`audit/probes/pairs.txt`). Today the worst piece decides the round, and a child right 9 times in 10 writes `first` for only 39% of 9-piece puzzles. Story 03 sets these numbers.
- **Moving down** stays as it is: three `glow` in the last five. Story 10 reports how often a blind child who moved up comes back within 9 more rounds; the target is 8 in 10 where the next level has four answers. On a pair level `glow` is both questions missed, so only about 24 in 100 come back within 9 rounds; she stays at a level where every wrong try gets its reason, and climbs no further (5.7% within 10 more rounds). That figure is reported, not a target.
- **The Hard button** stays, and a child may press it; that is not "moving up by guessing" and the plan says so. A level reached by a button no longer counts as reached for other games. Her default mode is untouched (line 51).
- **Saved levels are kept.** Where a new row is added in front of a table or inside it, a saved number at or above the new row moves up by one, in the same story that adds the row, and a mark saved per game stops it happening twice.

### Rule 6. Corners count

The drawn line is a list of points with no times, so nothing here depends on speed or stopping. The numbers are starting values as shares of the side (the model's line between two corners). No distance in checks 1 and 3 is ever smaller than half the touch size at that level (40 px at L2 of `trace-shapes`, 32 at L3): the floor is about how far a finger may stray and still pass, whatever the check is called. On a short side (an arm of E, about 56 px) the floor leaves checks 1 and 3 loose, and the turn check carries the corner. Story 11 tunes them until both lists of the scribble sweep pass, and writes the final table to `content/writing/judge.json`.

| Check | Starting value |
|---|---|
| 1. Corner reached | The line passes within 0.11 of the side from each marked corner. (On the first triangle, 300 px, the allowance is the floor, 40 px. "Rounded by a quarter" means: the line leaves each side a quarter of the side before the corner and joins the next side by an arc that touches both. It then misses the corner by 43 to 45 px and fails; by an eighth, about 22 px, and passes.) |
| 2. Turn | Across the corner, the line's direction changes by at least 60% of the model's turn, measured between two stretches of 0.2 of the side. |
| 3. Straight sides | Between two corners the line stays within 0.10 of the side from the straight line joining them. (Only the circle through the three corners bows out by 0.29. The circles the audit found passing, 1.2 to 1.4 times the inner circle, bow out 0.06 to 0.12 and miss each corner by 60 to 69 px: check 1 is what fails them. A circle of 1.7 times comes within 26 px of each corner and is failed by checks 2 and 3.) |
| 4. Closed or open | A closed shape ends within 0.15 of the side from its start. An open one (C) ends at least 0.3 away. |
| 5. Forward only | Progress along the model never goes back by more than 0.15 of the stroke. |
| 6. Strokes meet | Where two strokes of a model meet, the drawn ones come within 0.15 of the letter's height. The judge is given the strokes already accepted, which it is not given today. |

- **Corners are marked, not guessed.** A tool lists every sharp turn in the print models; the table is read by eye once (`content/writing/sharp-turns.json`; the level table's field `corner` already means something else).
- **Cursive gets no corner check.** Some of its sharp turns and its going-back turns are 5 degrees or less apart (168 to 174 in `audit/probes/turns.txt`). The four cursive games get forward-only and the fix for the S that a zigzag passes. Cursive's 31 plainly sharp turns get no check in this epic either; measuring cursive is a backlog entry.
- **The two lists** (story 02). Pass: each model drawn with a slow wobble of up to 15 px and a jitter of 3 px, at each level's size. Fail: a clean and a wobbly circle on each cornered shape from 0.8 to 1.7 times its inner circle; corners rounded by a quarter and by half, as defined in check 1; the to-and-fro scribble; an oval on V and v; a closed O on C; a zigzag on S, z, e and m; a 12 px mark, in Play. A model that no setting serves keeps today's judge and is named.
- **Teaching it.** The model shows a dot at each corner. A not-yet says what was missed ("Go right to the corner, then turn") and that corner pulses.
- **Play.** No wrong sound and no counted try, as today. A mark anywhere no longer counts: a line must follow the stroke (widest band) and reach its corners (check 1 at twice the distance). After the model has drawn itself twice for one stroke, the stroke becomes "trace with me", a dot she pulls along the line, as in the ladybug warm-up. The no-model turns get the same way on.
- "All by yourself" needs some likeness: three scribbles no longer earn a letter.
- On-device recognizers were read up (`recognizers.md`, story 20): they name a drawing and cannot say which corner was missed. Rules stay.

### Rule 7. One way of answering a wrong tap

`menorah`, `dreidel`, `latkes` and the candle step of `hanukkah-window` move to the shared path. `hanukkah-coloring` has no right answer: its only change is that a tap outside the picture is not a wrong try. The table of Play rules that no view reads (`src/core/play.ts`) is made to say what the game does, or removed.

### Rule 8. Tools that hold the rules

- **The sitting book.** What is written for a round, and the count of wrong tries, move out of the scene into a plain class that the game and the tests both use.
- **Guess sweep** (`npm run guess:sweep`). Against rules and the sitting book, in seconds, the four made-up children. It fails when a sitting does not end, when a recorded round can be guessed right more than 1 time in 3, when either target of Rule 5 is missed by the blind or the one-side child, or when a game has no card and is not on the show-again list.
- **Its browser part**, with the listening wait on: the child who waits 15 seconds at the first level with sound on (nothing may point at the answer), and the child who taps before the question ends, at the first and top level with sound on and off (the tap must not be judged). The budget is one hour at two workers; story 01 measures it. Stories that change every game's panel (05, 06) run all of it on their pull request; other stories run their own games.
- **Scribble sweep.** Rule 6's two lists as a kept test.
- Both keep an exact list of known failures. A line that stays at the end of the epic has its reason and a backlog entry.
- The scripts used to plan this are kept in `audit/probes/`, not in scratch, the third review's own among them (`bars-check`, `down-check`, `puzzle-check`) and `pairs.mjs`.

## 4. Which card each game gets

| Card or group | Games |
|---|---|
| Comparing | `more-or-less`, `hungry-fish`, `measure`, `balance`, `snow-friend` (L2, L3), `shell-sort` (by size) |
| Counting | `count`, `count-tap`, `match-amount`, `quick-look`, `ten-frame`, `firefly-numbers`, `tide-pool-count`, `corn-for-each`, `harvest`, `presents`, `gelt-hunt`, `ornament-hunt`, `wreath-walk`, `menorah`, `kinara`, `latkes` |
| Adding and taking away | `hop-in`, `fly-away`, `make-ten` (L3), `number-line`, `coins` (above L1), `shop-change` |
| Order and what comes next | `order-numbers`, `missing-number`, `skip-count`, `pattern`, `patterns`, `pattern-quilt` (L2), `abc-train`, `dot-to-dot` |
| Sorting by a rule | `leaf-sort`, `season-sort`, `shape-sort`, `harvest-walk`, `color-hunt` (two buckets), `scavenger-list`, `season-tree` (top level) |
| Sounds in words | `first-sound`, `first-sound-hunt`, `letter-leaves`, `rhyme-time`, `rhyme-basket`, `syllable-clap`, `blend-it`, `sound-match`, `slide-sled` |
| Building a word | `spelling-bee`, `missing-letter`, `word-family`, `holiday-words`, `compound-words`, `sentence-builder`, `picture-word`, `letter-tiles` |
| Letters and sounds | `sound-bench`, `sound-bee`, `letter-sounds`, `find-letter`, `letter-pairs`, `letter-wheel`, `letter-dice`, `dreidel`, `dreidel-letters` |
| Names | `shape-hunt`, `shape-walk`, `color-hunt` (one bucket), `build-house` (L2, L3), `kwanzaa-table` (L3), `sight-pop`, `look-find`, `hanukkah-window` (above L1), and the goal levels of `gingerbread`, `trim-tree`, `decorate` and `my-room` |
| Show again: strokes | the 18 tracing and writing games, `my-name`, `greeting-card` |
| Show again: pairs | `memory`, `sight-memory` |
| Show again: ways and pieces | `maze`, `calm-maze`, `treasure-map`, `jigsaw` |
| Show again: tunes and beats | `xylophone`, `rhythm`, `spin-blocks`, `big-blocks` (second rest) |
| Doing levels | by level, in `tools/guess/exempt.json` |

Story 08 checks this table against the code game by game; a game that fits no row is named in its report, not forced into one.

## 5. What each family needs after the shared rules

The per-game checklists are the `changes` arrays in `audit/<family>.json` (286 items; 221 small), carried in the story files. Each family story opens by reading them against the shared rules as built and against `docs/decisions.md`: a change that goes against a written decision is declined unless section 0 names it.

| Family | Games | Own work beyond the shared rules |
|---|---|---|
| letters-sounds | 16 | `syllable-clap`: a done button, not a one-second timer. |
| words-reading | 14 | Blind tapping must not finish `word-family` and `holiday-words`. Reading games say a word on the first tap and pick on the second. |
| numbers | 21 | Each comparing, counting and adding game's own list. |
| writing-drawing | 22 | `trace-numbers` L3 counts the fish aloud. `dot-to-dot` says the number. `greeting-card` says its words. |
| calm-make-sort | 24 | `rhythm` L3 gets a way out. `season-tree`'s two small changes. |
| finds-holidays | 21 | `kinara` (Hard) and `latkes` (above Easy) reworked so the child does the counting. Hunts put unwanted things on the field. |

Each row above is a criterion of its family story with its own test, and cannot be marked declined. Any other listed change may be declined only for a written decision or a missing picture.

**A first level a small child can do** is its own story (10b), before the families, for the 26 games marked too hard at 3. A first level passes when all eight hold: no reading is needed; one thing is asked at a time; numbers are 5 or less and can be counted on screen; a sound question has picture help; what she must touch is at least the touch size (96 px); the question is said in eight words or fewer; the line or drop her hand must make is as wide as the widest band the game has; and nothing has to be done on a beat or inside a time limit. The first levels that stories 07 and 09 change are checked the same way in those stories.

**No game is closed.** A game that cannot meet the eight points keeps opening exactly as it does today, and its card carries a "for older children" mark: a picture mark and a spoken line. The list of such games goes to the founder (question 8). The checklist is filled in per game, by play on the preview.

**A help is not taken away by a story on its own.** A change that removes something a child sees today is listed for the founder and the game keeps it until he answers (question 9). Known so far: the Easy glow in `latkes`, the glow in `firefly-numbers` on Play, and the Easy and Hard buttons on the sound bench. A child who has the Blend stone open keeps it. The quiet ring is not one of these: line 164 already says it follows the count.

Any change that needs a painted picture the game does not have is listed in the story's report and left for the art backlog.

## 6. Layers touched (horizontal)

| Layer | Files | Change |
|---|---|---|
| First download | `content/voice-later.json`, `scripts/budget.mjs` | Voice lines no child can hear in her first sitting come with the later download; the build prints sizes by kind |
| Sitting book | new `src/core/sitting.ts`; `ActivityScene.ts`, `src/core/skills.ts`, `src/core/progress.ts` | Record values, the ladder's count, `heard`, the two bars, button jumps, the per-game level move |
| Listening | `ActivityScene.ts`, `src/core/listen.ts`, every view whose question changes | `hear` for each question, first hearing with the how-to card, growing wait, the 12-second cap, quiet time |
| The card | new `src/core/teach.ts`, new `src/scenes/activities/TeachCard.ts`, `src/core/soundHints.ts` | Nine cards, the card map, try-again lines by kind |
| Drawing judge | `src/core/activities/writing/trace.ts`, `tracing.ts`, `geometry.ts`, `src/core/play.ts`, new `content/writing/judge.json` and `sharp-turns.json` | Rule 6 |
| Shared views | `SpinBlocksView` (`spin-blocks`, `holiday-words`, `big-blocks`), `CollectView` (16 hunts, walks and sorts, `dreidel-letters` among them), `LetterSoundsView` (`letter-sounds`, `sound-bee`), `SlideVoice`, `DecorateEngine` (the six decorating games) | Any story may change one where its rule needs it; it then replays one game of each family that uses the view |
| Game rules, views, levels | `src/core/activities/**`, `src/scenes/activities/**`, `content/**/levels.json`, `src/core/tutorials.ts` | Per-game lists |
| Spoken lines | `content/lines/*.json`, the voice packs | Lines by kind of question, card lines, praise |
| Tools and tests | new `tools/guess/`, `tools/scribble/`, unit and browser tests | Rule 8 |
| Docs | `docs/decisions.md`, `docs/dev.md` | Each rule with its numbers; changed entries amended |

**Spoken lines, counted.** By kind of question: nine kinds, each with about 3 try-again lines, 3 reasons and 6 card lines (about 110); 8 praise lines; "Slow down. Listen first."; 3 hint lines and the `look-find` names (story 04); the missing questions of 13 games (about 20 after reuse); about 6 not-yet lines for writing. That is about 150 lines a first level can need, about 1.5 MB. The family lists hold up to 129 more changes that mention something said; lines only heard above a first level go in the later download, and story 00's tool counts the first-level ones among them before story 13.

**Room, by story** (about 9.8 KB a clip): 04 about 10 clips, 0.1 MB; 05 about 25, 0.25; 07 about 30, 0.3; 08 about 80, 0.8; 10b about 10, 0.1; 11 and 12 about 6, 0.06; the families 0.2 between them; new code 0.15. That is 1.96 of the 2 MB. Every pull request states its clips, its bytes and the room left, and a story that would leave less than the stories after it are owed stops and reports. If story 00 finds less than 2 MB, it moves what there is, the question goes to the founder at once, and the stories go on in order while the room lasts; 03, 01, 02, 06 and 10 add no spoken line at all. The founder's 130 hint takes are his own to record, are about 4 MB, and never go in the first download.

## 7. Stories (vertical)

Stories run one after another, in the order below. Only the reading note (20, done) ran beside the rest.

```mermaid
graph LR
  accTitle: Story order for games-deep-dive
  accDescr: Room and plain faults first, then the tools, the shared rules, first levels, the two judges, the family stories one after another, and the proof.
  s00[00 room in the first download] --> s03[03 plain faults: calm and puzzles]
  s00 --> s04[04 plain faults: reading, numbers, hunts]
  s03 --> s01[01 sitting book and guess sweep]
  s04 --> s01
  s01 --> s02[02 scribble sweep]
  s02 --> s05[05 the question is heard]
  s05 --> s06[06 one wrong-tap path, quiet time]
  s06 --> s07[07 the ladder and the card, on more-or-less]
  s07 --> s08[08 a card and a try-again line for every kind]
  s08 --> s09[09 no coin flips]
  s09 --> s10[10 moving up]
  s10 --> s10b[10b a first level a small child can do]
  s10b --> s11[11 corners in shapes]
  s11 --> s12[12 corners and joins in letters]
  s12 --> s13[13 letters and sounds]
  s13 --> s14[14 words and reading]
  s14 --> s15[15 numbers: comparing and counting]
  s15 --> s16[16 numbers: adding, order, shop]
  s16 --> s17[17 writing and drawing: the rest]
  s17 --> s18[18 calm, make and sort]
  s18 --> s19[19 hunts and holidays]
  s19 --> s21[21 proof and review page]
  r20["20 on-device recognizers, reading only (done) ‖ read-only"]
```

`A --> B` means B waits for A. `‖` marks a story that may run beside the others.

| Slice | Stories | What the child gets |
|---|---|---|
| A. Room and plain faults | 00, 03, 04 | Levels that were skipped are played; a `sound-bench` sitting ends; hints stop pointing the wrong way; `look-find` says each thing. Can ship as a small fix release. |
| B. Tools | 01, 02 | Nothing visible. Today's faults become failing checks. |
| C. Listening | 05, 06 | Every changing question heard; nothing points at the answer for waiting; the Hanukkah games answer like the rest. |
| D. Teaching | 07, 08 | The ladder, the card, a try-again line that says what is wanted. |
| E. Guessing | 09, 10 | No coin flips; levels that guessing does not climb. |
| F. Small children | 10b | A first level for the 26 games marked too hard, or a plain mark on the card. None is closed. |
| G. Corners | 11, 12 | A triangle needs corners; then letters and numerals. |
| H. Families | 13 to 19 | Each game's own list, one game at a time. |
| I. Proof | 21 | Both sweeps clean, every game looked at on the deployed preview and the emulator, a review page to play. |

**One owner per fault.** Off-by-one levels and piece-as-round scoring: 03. The `sound-bench` sitting and the three wrong-way lines: 04. `more-or-less`: its wrong-way line in 04, everything else, at every level, in 07; story 15 only replays it. What a whole puzzle writes: 03. Which levels are doing levels (`make-ten` L2 among them): 01's list, checked against the code. Answers and pairs in level tables: 09. New first rows and the saved-level move: 10b. The bar: 10. The drawing judge: 11 and 12.

**The every-game version is all 23 stories.** No date is fixed here: each story carries the full unit suite, the browser suite, the sweeps and an independent review on a shared machine, so this is weeks. If something must go out sooner it is a fix release that says which slices are in it; it is not called the every-game version.

## 8. How it is checked, game by game

- **Test first.** Stories 03 and 04 bring their own failing tests. Stories 01 and 02 write the failing checks for everything after them; later stories turn them green.
- **The loop per family, the proof per game.** A family story opens with its own grill (section 5). Then each game is worked and verified as its own unit. A game is done when: its lines are gone from both known-failures lists, or the line that stays has a reason; each audit change is done or declined with a reason; it was played on the preview at its first and top level; and that evidence is one block in `docs/verify/<family>.md`.
- The independent review, the full browser suite and the motion sweep run on each story's pull request into `dev`.
- Stories 05, 11 and 21 time and draw things in the browser and on the Android emulator. Nothing in research was measured on a tablet.
- **Baselines.** A number that the sweep will verify is set by the sweep's first run (story 01 or 02), not by a count made while reading. Counts from reading are marked as such in the story files.

## 9. Risks

| Risk | How it is held |
|---|---|
| A stricter judge refuses a careful small child. | The pass list is checked beside the fail list. A model that cannot pass both keeps today's judge and is reported. "Trace with me" means nobody is stuck. |
| More waiting makes games feel slow. | Waits end when the voice ends; 12 seconds at most within a question; the card is short after its first showing; later sittings can skip the explanation. |
| Three things to compare is too hard at 3. | Warm-ups with two things; first recorded rounds use 1 to 5 with countable pictures; story 10b's checklist is filled in by play. |
| A blind child meets a card in 44 rounds of 100 with three answers, 56 with four. | That is the teaching doing its work. It is the short form after the first, and the sitting still ends. |
| The first download is full: about 30 KB of room under a limit that stays. | Story 00 goes first. Its only source is voice lines no child can hear in her first sitting (lines used only above a first level), sent with the later download as the far villages' lines were on 12-22. It measures before it moves anything. If 2 MB is not there, the question goes to the founder at once (question 5) and the stories go on while the room lasts. |
| A child set to an older band opens new games above the first level (line 51), so on a fresh install she can meet a moved line before the later download lands, and hear it in the device's voice. | Story 00 measures how long that is and fetches the home map's lines first. Over 60 seconds, nothing is moved for games on the home map and he is asked. |
| The Play and App Store builds may not carry the later download. | Story 00 checks what is inside both builds before any line is moved, and records it. |
| Many stories edit the same shared files. | Stories run one after another; a changed shared view is replayed across its families. |
| Tests pin today's behaviour. | Each story changes the tests it makes untrue and names them in its pull request. |

## 10. Open questions, with the answer the plan follows

1. **The hint on the third wrong try, the answer on the fourth.** Plan: yes, from his words of the same evening.
2. **Does a guessing child still get the star at the end of a sitting?** Plan: yes. Her level does not rise and every wrong try is answered.
3. **Play in writing games.** Plan: no wrong sound and no count, but a line must follow the stroke and reach its corners; "trace with me" after two redraws.
4. **Reset saved levels?** Plan: no.
5. **First-download size.** Plan: the 55 MB limit stays. Room comes only from sending upper-level voice lines with the later download. If that is under 2 MB he is asked at once: a larger first download, or fewer spoken lines. Until the later download lands, which story 00 measures, a child set to an older band may hear an upper-level line in the device's voice, as the far villages' lines already are since 12-22. Plan: accepted up to 60 seconds.
6. **How sharp is a corner where the triangle is first drawn?** Plan: rounded by an eighth of the side passes, by a quarter does not.
7. **Three nets in More or Less.** Plan: L1 asks "which has the most?" of three nets with 1 to 5 fish, after two warm-up questions with two nets in her first two sittings. "Fewest" comes at L2. This is the change he will see first in his own example.
8. **Games that stay hard at 3.** Plan: none is closed. Each keeps opening as today and its card carries a "for older children" mark. He is shown the list.
9. **Helps a child sees today.** The Easy glow in `latkes`, the Play glow in `firefly-numbers`, the Easy and Hard buttons on the sound bench: the audit proposes taking each away. Plan: each stays until he says.
10. **Just play.** Today it has no card and no wait after a wrong try. Plan: the question is heard, the lines are said, a card is the short form and closes on a tap, and there is no growing wait.

## 11. Where each grill finding is answered

Round 1 (37): all answered in draft 2 and kept, except the three that round 2 found answered only on paper:

| Round 1 | Answer |
|---|---|
| V6 Play | Section 2 "Play"; Rule 2 last point; Rule 6 "Play"; stories 05, 07 and 11 each carry a Play criterion |
| H3 Hard button | Rule 5 "The Hard button"; section 0 (line 51); story 06 |
| U7 too hard at 3 | Section 5 checklist; story 10b |

Round 2 (30):

| Finding | Answer |
|---|---|
| V1 warm-up miss | Rule 4 "Warm-ups": not recorded, counts towards nothing. Section 2 "Recorded round" no longer names it |
| V2 which count | Section 2 picture and "Recorded round": wrong tries on this question; nothing carries |
| V3 when the answer shows | Rule 2 table, row 4; story 07 |
| H1 a wrong answer tapped twice | Rule 2 table (the fourth wrong try); Rule 1 (growing wait); the blind child may tap it again; risks row 4 |
| H2, C2 room | Section 0 (lines 151, 154, 156); risks row 5; story 00; question 5 |
| H3 clip count | Section 6 "Spoken lines, counted" |
| H4 hint card pictures and takes | Section 0 (2026-12-20); Rule 2 "The letters-and-sounds card" |
| H5 what the judge is given, numbers | Rule 6 opening and table; story 11 |
| H6 the two lists | Rule 6 "The two lists"; story 02 |
| H7 first hearing and the how-to card | Rule 1 "First hearing"; story 05 |
| H8 each wrong try says why | Rule 2 "Try-again lines"; story 08 |
| U1 bar and targets | Rule 5 table and targets; "Puzzle rounds"; Rule 4 "Warm-ups" |
| U2 card on a new question | Rule 2: the count starts again with every question; the three audit changes are done by it |
| U3 coming back down | Rule 5 "Moving down" |
| U4 the one-side child | Rule 4 (place spread evenly); Rule 8 (the sweep fails on her too) |
| U5 owners | Section 6 "Shared views"; section 7 "One owner per fault" |
| U6 order | Rule 5 "Saved levels"; story 10b; the graph (13 waits for 12) |
| U7 browser time | Rule 8 "Its browser part" |
| U8 the longest wait, "the same" | Rule 1 "The longest wait"; Rule 2 "How often"; "the same" dropped |
| U9 repeats | Rule 3 |
| C1 Hungry Fish | Section 0 (line 99); Rule 4 "Pairs" |
| C3 where a new game opens | Section 0 (line 51); Rule 5 "The Hard button" |
| C4 five game decisions | Section 0 (lines 17, 27, 39, 89, 100); section 5 opening |
| P1 baselines | Section 8 "Baselines" |
| P2 scratch files | Rule 8 last point; `audit/probes/` |
| P3 what is cut first | Story 10b; section 7 last paragraph |
| Notes | Story 20 marked done; `sharp-turns.json` avoids the word in use; levels written L1 to L3; section 4 counts and levels corrected; a known-failures line may stay only with a reason and a backlog entry; a two-sided wrong try tells the answer and the plan says so (Rule 2) |

Round 3 (22):

| Finding | Answer |
|---|---|
| V1 round, asked or written | Section 2 "Round", "Warm-up", "Recorded round"; story 01 check (a) counts questions asked, warm-ups included |
| V2 rounds in a sitting | Section 2 "Sitting" (2 to 6, counted); Rule 5 "Targets" (two rounds a sitting) |
| V3 small child, touch size | Section 2 "A small child", "Touch size" |
| V4 what a puzzle writes | Section 2 "Recorded round"; Rule 5 "Puzzle rounds"; story 03 |
| H1 story 07 before the bar | Story 07: check (c) keeps its known-failures line until story 10; its metric is the share of rounds a blind child gets right |
| H2 pairs | Rule 5 "Pairs, worked the same way" and "Moving down"; story 10 |
| H3 the seed | Rule 5 "What the sweep measures"; story 01 |
| H4 older bands and moved lines | Risks; question 5; story 00 |
| H5 doing levels | Section 2 "Doing level"; Rule 4 "Doing levels"; section 0 (lines 17, 39, 100, 105); story 01's list |
| H6 the six points | Section 5: eight points; stories 07 and 09 fill them in for the first levels they change |
| H7 the corner example | Rule 6: the floor, what "rounded by a quarter" means, which check fails which circle, cursive |
| U1 twelve seconds | Rule 1 "The longest wait" |
| U2 warm-ups and pairs | Rule 4 "Warm-ups", "Pairs" |
| U3 room | Section 6 "Room, by story"; risks; question 5; story 00 |
| U4 "for older children" | Section 5 "No game is closed"; question 8; story 10b |
| U5 More or Less above L1 | Rule 4 "Three or more answers"; section 0 (line 99); story 07 |
| U6 family criteria | Section 5, under the table; each family story's own-work criteria |
| C1 six more decisions | Section 0 (lines 32, 38, 51, 105, 164 twice) |
| C2 the floor | Section 0 last row; Rule 6 opening |
| C3 wrong code claims | Section 0 (line 39); Rule 6 (cursive); the story files' line numbers and counts |
| P1 closing games | Section 5 "No game is closed"; goal 5 |
| P2 helps taken away | Section 5 "A help is not taken away"; section 0 (the ring); questions 9 and 10 |
| Notes | "A round dealt again" removed; the card share for a blind child corrected; story 21 names t-091 and t-099; rows put inside a table move saved levels; 55 games; the decorate engine is a shared view; dates in local time |

## 12. Scale

Large: 118 games, the shared panel, the level record, the drawing judge, two tools. 23 stories. The horizontal and vertical plans are sections 6 and 7; each story's outline is its YAML in `stories/`.
