# Numbers family: game audit

21 games, all found. Read from the code on branch `feat/games-deep-dive`; nothing was run in a browser.

**How to read the claims.** "Measured" means a throwaway unit probe drove the real rule classes (2,000 seeded games per game and level, then deleted; numbers kept in `/pantheon/scratch/kids-learning-app/games-deep-dive/numbers-probe.txt`). Everything else is read from the code at the `file:line` given. Timing of the real voice was not measured.

**The three tappers in the measured numbers.**

- *Same*: always taps the first (leftmost) thing.
- *Random*: taps any answer on screen, wrong ones again too.
- *Sweep*: tries each answer in turn and never repeats a wrong one in a step. This is "elimination".

**Short paths used below.**

| Short | Full path |
|---|---|
| `AS` | `src/scenes/activities/ActivityScene.ts` |
| `rules.ts` | `src/core/activities/rules.ts` |
| `games.ts`, `sense.ts`, `shop.ts`, `hop.ts`, `levels.ts` | `src/core/activities/numbers/` |
| `count.ts` | `src/core/activities/count.ts` |
| `collect.ts`, `woods.ts`, `shore.ts`, `holiday.ts` | `src/core/activities/finds/` |
| `<Name>View.ts`, `kit.ts`, `askCard.ts`, `layout.ts` | `src/scenes/activities/numbers/` |
| `CountView.ts`, `CollectView.ts`, `WoodsShoreViews.ts`, `FindsViews.ts` | `src/scenes/activities/` |
| `levels.json` | `content/numbers/levels.json` |
| `cove.json` and other line files | `content/lines/` |

**What the JSON fields mean here.**

- `choices`: how many different answers a tap can be at the first step of a round. 1 means no wrong answer exists on screen. `count` has two levels (Easy, Hard); its L3 repeats Hard. `firefly-numbers` has four levels; L4 (by twos, 10 fireflies) is not in the JSON.
- `eliminates`: true when the answer can be reached by trying each choice in turn. It is true for all 21. No game takes a wrong choice off the screen, and no game deals a new round after a wrong try.
- `sameTapFinishes`: true only when tapping one fixed spot finishes the game (only `coins`).
- `randomTapsToFinish`: the Random tapper's mean taps at L1, measured.
- `questionHeld`: false for all 21. No numbers game calls `hear`; only the letters games do (`grep "\.hear("` finds it in `src/scenes/activities/letters/` only).

## What all 21 games share

These apply to every section below and are not repeated there.

1. **The opening is held.** Taps wait while the opening lines are said, up to a cap worked out from the word count (`AS:409-419`, `AS:691-700`, `src/core/listen.ts:38-41`). The wait ends 300 ms after the voice stops (`AS:703-712`, `src/core/listen.ts:29`). The bar's own buttons stay free (`AS:663-684`).
2. **Later rounds are not held.** Each view locks taps during its own "yes" and round change, then unlocks at the same moment the next question starts. A tap can answer before that question has been said. Line references are in each section.
3. **A wrong try costs nothing.** The rules only count wrong tries (`rules.ts:90-93`); points never go down (`rules.ts:69-70`); the round stays as it was. Measured for `more-or-less`, `hungry-fish`, `measure`, `balance`, `count-tap`: the same wrong answer four times returns say, say, show, show, with points and round unchanged.
4. **After a wrong try**: a soft sound, the hint line, and the next tap waits up to 2.2 s (`AS:922-929`, `src/core/listen.ts:32`). On the third wrong try the view lights the answer (`rules.ts:37`, `AS:929`).
5. **A ring appears on the answer after 8 quiet seconds, with no wrong try at all.** `setTarget` starts an 8 s timer for every game in the worlds `numbers`, `woods`, `shore`, `maker` and for `corn-for-each` (`AS:974-982`); the timer draws a pulsing ring on the answer (`AS:962-971`). After the opening, or after a wrong try's wait, it starts again from 8 s (`AS:723-726`). The third wrong try also draws it at once (`AS:922`), and it stays until the right answer. Of these 21 games only `count` (world `christmas`) has no ring. The browser tests check the ring is absent just after the first and second wrong try and present after the third (`tests/e2e/numbers.spec.ts:115-125`); no test waits 8 s with no wrong try.
6. **A round answered by following the ring counts as "right first time".** The ring does not mark the round (`AS:962-971` has no `noteRound`); a right tap with no wrong try before it is recorded as `first` (`AS:917`; the worst try of a round is the one kept, `AS:1118-1121`).
7. **Moving up a level.** The record goes up when 4 of the last 5 rounds were right first time, and down when 3 of the last 5 needed the lit answer (`src/core/skills.ts:294-300`, `src/core/progress.ts:1466-1486`). The level is read when the game opens (`AS:394`).
8. **Just play** uses the same rules, the same level and the same three-wrong ladder. Its rounds never move the level (`src/core/progress.ts:1470-1474`). The table in `src/core/play.ts` is not read by any view (no caller of `playRule` outside that file). One difference: the three walk-and-collect games light the next item as they open (`CollectView.ts:146`).
9. **Praise.** A right answer: a tap or sparkle sound (`AS:915`), a green check mark (`src/scenes/activities/letters/kit.ts:89-103`), the star counter in the top bar goes up by one (same file, `:69-86`), and one of four cheers picked at random, "Yes!", "You got it!", "Great job!", "Hooray!" (`AS:893-897`, `activity.json:7-10`). Finishing: an "All done!" banner with 14 little stars and its own sound (`AS:1000-1046`, `AS:130`), a big star, "Good job! All done!", "You're getting so good at this!" when the level went up, then the game's own closing line (`AS:1092`, `activity.json:11-12`).
10. **The guide button** repeats the instruction and the current question (`AS:562-567`). The "Show me how" button replays the three-step card (`AS:536-540`); that card opens by itself on a game's first open (`AS:432-436`). Not checked: whether the card's step text is spoken.

## Family findings, most important first

1. **Games with only two answers.** `more-or-less` (L1, L2), `hungry-fish` (L1, L2, L3), `measure` (L1), `balance` (L1), `match-amount` (L1: two buckets), and by kind of thing `corn-for-each` (corn or fruit, every level) and `tide-pool-count` (L2: two kinds of creature).
2. **Games where no wrong move exists at the first level.** `make-ten` (L1, L2), `coins` (L1, and with one-coins at every level), `tide-pool-count` (L1). `corn-for-each` stops by itself at the right count. In all four the game does the deciding, not the child.
3. **Random play moves a child up.** Measured share of Random tappers whose record goes up from L1 within 6 plays: `make-ten` 100%, `coins` 100%, `tide-pool-count` 100%, `measure` 83%, `balance` 82%, `hungry-fish` 81%, `more-or-less` 71%, `firefly-numbers` 67%, `match-amount` 54%, `quick-look` 40%. Under 5%: `number-line`, `order-numbers`, `skip-count`, `ten-frame`.
4. **The 8-second ring** (point 5 above) gives the answer to a child who simply waits, in 20 of the 21 games, and the record counts it as right first time.
5. **Hint lines that do not fit what is asked.** `more-or-less` on "fewer", `measure` on "shorter", `balance` on "lighter": each line points at the other answer. Details in those sections.
6. **Too hard at L1 for a 3 to 4 year old:** `skip-count` (by tens to 100), `missing-number`, `order-numbers`, `shop-change` (bare numerals, adding).

---

## more-or-less (the founder's example)

Rules `games.ts:278-318`, view `MoreOrLessView.ts`, levels `levels.json:28-32`, lines `cove.json:26-31`. Tests: `tests/unit/numbers.test.ts:284-326`, `tests/e2e/numbers.spec.ts:58-61`.

1. **Ask.** "Which net has more fish? Tap it." (L1, L2) or "Which net has fewer fish?" (L3). She taps one of two nets; L3 adds a third button for "the same" (`games.ts:287`, `MoreOrLessView.ts:83`, `:86-97`).
2. **Answers on screen.** L1 two, L2 two, L3 three. The same in Easy, Hard and Just play.
3. **After a wrong try.** The wrong net wiggles and stays tappable (`MoreOrLessView.ts:119-120`). The round is not changed and nothing is lost (`games.ts:311-317`). With two nets the other one is the answer, so one wrong try always finds it. Measured: the same wrong net four times gives say, say, show, show; points 0, round 0, same fish.
4. **Know-nothing finish.**
   - (a) Same side again and again: finishes only when all three answers fall on that side. Measured 13% of games for one chosen side (26% of games have all three answers on one side, either one). In the other 87% she sticks on a round until she tries the other net once.
   - (b) Random: always finishes. Measured mean 5.9 taps, 95% within 11, worst seen 18. L3: mean 12.2.
   - Sweep (try one, then the other): at most 2 taps a round, 6 for the game; mean 4.5. L3: at most 9.
   - (c) Fast taps: round 1 is protected by the opening wait. From round 2 the lock lifts 1.6 s after the right answer and the question starts at that same moment (`MoreOrLessView.ts:133-139`), so a tap can land before "Which net has more fish?" has been said.
   - Waiting: after 8 s the ring is on the right net (shared point 5).
   - The side of the answer is a fair coin each round (`games.ts:300`); measured left 50%.
5. **Listening.** Opening: `cove.more-or-less.intro` then `cove.more-or-less.ask.more` or `.ask.fewer`, plus `.ask.same` on L3 (`MoreOrLessView.ts:42-51`), held. Each later round the ask lines are said again with `sayChain`, not held (`:136-139`). The question is also pictured: a card under the name plate shows two dots beside five dots, the wanted pile gold with a hand over it (`:62-64`, `askCard.ts:24-40`).
   - The card's piles never move: few on the left, many on the right (`layout.ts:302-307`). On L1 and L2 the hand is therefore always over the right-hand pile, and on L3 always over the left-hand one. A child who copies the side the hand is on taps the same net every round. This is a reading of the layout, not something observed.
6. **Help.**
   - 1st and 2nd wrong: "Let's line the fish up, one and one. Which side has fish left over?" (`cove.json:30`). The fish do not line up on these tries; only the words are said (`MoreOrLessView.ts:111-118`: the line-up is inside `show`).
   - 3rd wrong: the fish swim into two rows, one under the other, for 3.2 s (`:144-161`), and at the same moment the right net is lit and ringed (`:114-116`, `AS:922`). The line-up is real teaching (one to one, the extras stick out), but it arrives together with the answer.
   - The one hint line is wrong for L3: when "fewer" is asked the answer is the side with no fish left over, and when the nets are the same no side has any.
7. **Judging.** A tap on a net is that net; nothing loose. Just play: same.
8. **Levels.** L1: 1 to 9 fish, the nets differ by 3 to 8. L2: 3 to 10, differ by exactly 1. L3: asks "fewer", 4 rounds instead of 3, differ by 1 to 3, and one round in four has the same in both (measured 25%) (`levels.json:28-32`). Within a level the question never changes. Moving up: shared point 7. Measured for a Random tapper: up from L1 within 3 plays 40%, 6 plays 71%, 10 plays 90%.
9. **Too hard for 3 to 4?** L1 no: no reading, nets 400 by 340 (`layout.ts:99`). L2 (differ by one, up to 10 fish in rows of four) needs counting. L3 changes the word to "fewer", shown only by the card.
10. **Praise.** Shared point 9. The net pops, a check mark lands on it (`MoreOrLessView.ts:125-127`), one of four cheers (`:132`). End: "Sharp eyes! A fish net sticker for your book!"
11. **Verdict: `choices`.**
    - A wrong try costs nothing and the round stays: after a wrong try line the fish up, then deal a new pair; finishing needs three rounds right first time. **M**
    - Show the line-up on the first wrong try without lighting the answer; give "fewer" and "the same" their own hint lines. **S**
    - Hold taps while each round's question is said, and mix "more" and "fewer" inside a level so the card has to be read. **S**

## hungry-fish

Rules `sense.ts:351-391`, view `HungryFishView.ts`, levels `levels.json:53-57`, lines `cove.json:60-63`. Tests: `tests/unit/number-sense.test.ts:211-242`, `tests/e2e/numbers.spec.ts:104-126`.

1. **Ask.** "This fish is always hungry for the bigger number. Tap the number it wants." She taps one of two number cards.
2. **Answers on screen.** Two at every level (`HungryFishView.ts:57-65`).
3. **After a wrong try.** The card wiggles and stays (`:89`); same pair, nothing lost. One wrong try finds the answer.
4. **Know-nothing finish.** (a) Same side: never, measured 0%; the bigger number is never on one side more than twice running and there are four rounds (`sense.ts:367-370`). (b) Random: mean 7.9 taps, 95% within 13, worst seen 23. Sweep: at most 7. (c) From round 2 nothing is said, so there is nothing to cut off. Waiting 8 s: ring on the answer.
5. **Listening.** The question is said once, in the opening (`:37-39`), held. Later rounds show a new pair and say nothing (`:116-121`). No picture of the question; the fish looks left and right while it waits (`:70`).
6. **Help.** 1st and 2nd wrong: "Which number is bigger? When you count, the bigger one comes later." then the two numbers, smaller first (`:81-87`). 3rd: the same, and the right card is lit (`:84-86`). The counting-order line is a small piece of teaching; nothing is shown. After a right answer the fish swims over and the number is said (`:102-110`).
7. **Judging.** Nothing loose. There are no equal pairs (`sense.ts:365`).
8. **Levels.** L1 1 to 10, numeral with its dots (`:56`). L2 1 to 20, numerals only. L3 10 to 100, and the fish turns into the < or > sign after each answer, explained once (`:105-110`, `:132-144`). Measured for a Random tapper: up from L1 within 3 plays 48%, 6 plays 81%, 10 plays 94%.
9. **Too hard for 3 to 4?** L1 no: dots under each numeral, cards 260 by 220 (`layout.ts:174`). L2 and L3 need numerals read.
10. **Praise.** Shared point 9, plus the fish eating and the number said. End: "Yum, yum! A hungry fish sticker for your book!"
11. **Verdict: `choices`.**
    - Two answers at every level: after a wrong try deal a new pair, and count the round only when right first time. **M**
    - Say the two numbers and the question at each new pair, and hold taps while they are said. **S**
    - L3 jumps from "1 to 20" to "10 to 100": add a step between. **S**

## measure

Rules `shop.ts:431-514`, view `MeasureView.ts`, levels `levels.json:93-97`, lines `cove.json:109-116`. Tests: `tests/unit/shape-shop.test.ts:249-300`, `tests/e2e/shape-shop.spec.ts`.

1. **Ask.** L1 "Which ribbon is longer?" or "shorter?", tap one of two ribbons. L2 "Tap the plants from the shortest to the tallest", three plants. L3 put blocks along a ribbon (tap the pile or drag), then tap how many.
2. **Answers on screen.** L1 two. L2 three, then two, then one. L3 one pile (no wrong move), then three number buttons.
3. **After a wrong try.** Stays tappable, same round (`shop.ts:485-492`). L2: a plant already tapped right is ignored (`shop.ts:488`). On L1 and L2 a wrong ribbon or plant does not even wiggle (`MeasureView.ts:265`).
4. **Know-nothing finish.** (a) Same thing: 7% at L1. (b) Random L1: mean 8.0 taps, 95% within 14, worst seen 24; L2 17.9; L3 27.1 (most are block taps). Sweep L1 at most 8. (c) From round 2 the question is said as taps open (`:315-318`, `:80`); on L1 it changes between "longer" and "shorter" from round to round, so a fast tap answers a question not yet heard. Waiting 8 s: ring on the answer.
5. **Listening.** Opening `cove.measure.intro` and the round's ask, held (`:49-59`). Later rounds: the ask, not held. Pictured on a card: a short bar and a long bar, the wanted one gold under a hand; three numbered bars for the plants; "block = ?" for L3 (`:88-128`).
6. **Help.** Every wrong try, at every level: "Line them up at the same start. Which one goes farther?" (`:259`, `:290`). 3rd: the answer is lit. The ribbons already start at the same line (`:131-149`). When "shorter" is asked the line points at the wrong ribbon. It fits neither the plants nor "how many blocks". Nothing is shown or counted.
7. **Judging.** L1 lengths are at least two blocks apart (`shop.ts:447-451`). L3 blocks snap end to end, so there are never gaps (`shop.ts:495-499`); a block dropped anywhere near the ribbon counts (`MeasureView.ts:211-217`).
8. **Levels.** L1 longer or shorter, 4 rounds. L2 order three plants, 3 rounds. L3 measure with blocks and count, 2 to 10, 3 rounds. Measured for a Random tapper: up from L1 within 3 plays 56%, 6 plays 83%, 10 plays 95%.
9. **Too hard for 3 to 4?** L1 no. L2 is a three-step order. L3 needs numerals 1 to 10 (number buttons are numerals only, `:242`).
10. **Praise.** Shared point 9. L2 numbers each plant 1, 2, 3 as it is tapped (`:268-278`). End: "You measured everything! A ruler ribbon sticker for your book!"
11. **Verdict: `choices`.**
    - L1 has two ribbons: after a wrong try deal a new pair (or show three), and count the round only when right first time. **M**
    - One hint line per question; today's line is wrong for "shorter". **S**
    - Hold taps while each round's "longer" or "shorter" is said. **S**

## balance

Rules `shop.ts:547-607`, view `BalanceView.ts`, levels `levels.json:98-102`, lines `cove.json:117-123`. Tests: `tests/unit/shape-shop.test.ts:301-`, `tests/e2e/shape-shop.spec.ts`.

1. **Ask.** L1 "Which one is heavier?" or "lighter?", tap one of two things on a tipped balance. L2 "Tap them from the lightest to the heaviest", three things on a table. L3 two number weights on one pan, "Which weight is the same as both of these together?", tap one of four numbers.
2. **Answers on screen.** L1 two, L2 three, L3 four.
3. **After a wrong try.** The thing wiggles and stays (`BalanceView.ts:213-216`); same round.
4. **Know-nothing finish.** (a) Same thing: 6% at L1. (b) Random L1: mean 7.9 taps, 95% within 14, worst seen 24; L2 18.1; L3 12.0. Sweep L1 at most 8. (c) From round 2 the ask is said as taps open (`:288-291`, `:85`). Waiting 8 s: ring on the answer.
   - On L1 the card under the name plate draws a small balance tipped the same way as the big one, with the hand over the wanted pan (`:79`, `askCard.ts:46-66`). The hand is therefore always on the same side as the right answer: tapping the side the hand is on is right every round.
5. **Listening.** Opening `cove.balance.intro` and the ask, held (`:55-65`). Later rounds: the ask, not held. Pictured on L1 only (the card); L2 and L3 have no card (`:80`).
6. **Help.** Every wrong try, at every level: "Think of holding them. Which would pull your hand down more?" (`:207`, `:241`); 3rd: answer lit. When "lighter" is asked the line points at the wrong thing; on L3 (numbers) it does not fit. On L3 a wrong weight makes the balance wobble the way it is off, too heavy or too light (`:247-255`); that is the one piece of teaching.
7. **Judging.** Things come from three weight groups (light like a pin, middle like a cup, heavy like a pig) and a pair always takes two different groups (`shop.ts:521-525`, `:564-566`). On L1 the balance itself already shows which is heavier (`BalanceView.ts:125-130`).
8. **Levels.** L1 heavier or lighter, 4 rounds. L2 order three, 3 rounds. L3 add two weights (sum 2 to 10), numerals only. Measured for a Random tapper: up from L1 within 3 plays 52%, 6 plays 82%, 10 plays 94%.
9. **Too hard for 3 to 4?** L1 no (pictures, targets 180 by 180, `layout.ts:272`). L3 is addition with bare numerals.
10. **Praise.** Shared point 9. End: "Nice and level! A balance sticker for your book!"
11. **Verdict: `choices`.**
    - The L1 card copies the real tilt, so its hand sits on the answer's side: draw the little balance one fixed way. **S**
    - L1 has two answers: after a wrong try deal a new pair, and count the round only when right first time. **M**
    - Give "lighter", the order level and the number weights their own hint lines. **S**

## match-amount

Rules `games.ts:96-152`, view `MatchAmountView.ts`, levels `levels.json:8-12`, lines `cove.json:9-11`. Tests: `tests/unit/numbers.test.ts:105-150`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** "Count the shells in each bucket. Drag each number flag to its bucket." She drags a numeral flag onto a bucket, or taps a flag (its number is said) and then a bucket (`MatchAmountView.ts:90-106`).
2. **Answers on screen.** Buckets: L1 two, L2 three, L3 four; one flag for each.
3. **After a wrong try.** The flag goes back and can be tried again (`:143-147`). A bucket that already holds a flag refuses any other (`games.ts:142`), so each right flag removes one bucket. The last flag of every round is forced. On L1 the first flag is a coin flip and the second is forced.
4. **Know-nothing finish.** (a) Same flag on the same bucket: 0%. (b) Random L1: mean 6.0 drops, 95% within 10, worst seen 17; L2 11.9; L3 20.2. Sweep: at most 6, 12, 20. (c) Nothing is said after the opening. Waiting 8 s: ring on the next flag, then on its bucket (`:175-185`).
5. **Listening.** Said once, in the opening, held (`:48-50`). No question per round; not pictured beyond the flags and buckets themselves.
6. **Help.** 1st and 2nd wrong: "Count the shells again. Which bucket has that many?" 3rd: the right bucket is lit (`:136-142`). Nothing is counted aloud. A picked flag does say its number (`:95`).
7. **Judging.** A drop within the bucket's box plus a margin counts (`:113-116`); outside it the flag goes home with no wrong try (`:117-120`). Nothing loose.
8. **Levels.** L1 1 to 3 shells, 2 buckets. L2 1 to 5, 3 buckets. L3 1 to 10, 4 buckets. 2 rounds each. Measured for a Random tapper: up from L1 within 3 plays 25%, 6 plays 54%, 10 plays 77%.
9. **Too hard for 3 to 4?** L1 mostly no: flags are bare numerals 1 to 3 (`:78`) but a touched flag says its number, and the shells can be counted. Dragging is not needed (tap, tap). Flags 130 by 110, buckets 200 by 210 (`layout.ts:35-39`).
10. **Praise.** Each right flag says its number (`:154`); round end: check mark, cheer. End: "Every flag is in its bucket! A bucket sticker for your book!"
11. **Verdict: `choices`.**
    - Give L1 three buckets, or a spare flag that fits none. **S**
    - Keep one more bucket than flags so the last flag is not forced. **S**
    - On a wrong try count the shells of the tried bucket aloud instead of lighting the right one. **M**

## count

Rules `count.ts:40-67`, view `CountView.ts`, levels in code `count.ts:13-16`, lines `christmas.json:23-25`. Two levels (`src/core/skills.ts:143`). Tests: `tests/unit/christmas.test.ts:88-128`, `tests/e2e/christmas.spec.ts`.

1. **Ask.** "How many ornaments are on the tree? Count them, then tap the number." She taps one of the number cards.
2. **Answers on screen.** Easy three cards, each numeral with its dots; Hard four cards, numerals only (`count.ts:13-16`, `CountView.ts:92-105`). Just play uses the Easy table (`src/core/progress.ts:58-67`).
3. **After a wrong try.** The card wiggles and stays; same tree (`CountView.ts:116`).
4. **Know-nothing finish.** (a) Same card: 0%. (b) Random Easy: mean 9.2 taps, 95% within 18, worst seen 38; Hard 12.1. Sweep: at most 9 (Easy), 12 (Hard). (c) Nothing is said after the opening. This game has no 8-second ring (world `christmas`, `AS:976-977`).
5. **Listening.** Said once, in the opening, held (`:73-75`). Later rounds say nothing (`:127-132`). Pictured: a note above the tree, "ornament = ?" (`:65-69`).
6. **Help.** 1st and 2nd wrong: "Let's count together. Touch each one." Nothing is counted, and the ornaments take no tap (they are drawings with no touch area, `:84-91`). 3rd: the guide counts each ornament aloud while it bounces and the note counts up, then the right card is lit (`:136-147`). That count-along is real teaching, on the third try only. The next tap is free after 2.2 s, so it can cut the count-along short.
7. **Judging.** Nothing loose. One wrong card is always one more or one less than the answer when it fits (`count.ts:29-38`).
8. **Levels.** Easy 1 to 5 with dots, Hard 3 to 10 numerals only, 3 rounds each. Measured for a Random tapper: up from Easy within 3 plays 13%, 6 plays 29%, 10 plays 45%.
9. **Too hard for 3 to 4?** Easy no. Cards 120 wide.
10. **Praise.** The card pops and its number lands in the note (`:118-122`); cheer. End: "Great counting! Lots of families hang ornaments on their Christmas tree."
11. **Verdict: `slow`.**
    - Make a touched ornament say its number, as the crabs do in `count-tap`; today the hint asks for a touch that does nothing. **S**
    - Count along on the first or second wrong try and keep the lit card for the third. **S**
    - Say "how many?" at each new tree and hold taps while it is said. **S**

## count-tap

Rules `games.ts:28-86`, view `CountTapView.ts`, levels `levels.json:3-7`, lines `cove.json:5-8`. Tests: `tests/unit/numbers.test.ts:50-104`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** "Crabs on the rocks! Tap each crab to count it.", then "How many crabs? Tap the number." She taps crabs (each says the next number and keeps a badge), then one number button.
2. **Answers on screen.** L1 three (dots only), L2 three (numeral with dots), L3 four (numerals only).
3. **After a wrong try.** The button wiggles and stays (`CountTapView.ts:108`); same crabs. The crabs keep their badges.
4. **Know-nothing finish.** The number buttons work before any crab is counted: the rules do not look at the count (`games.ts:78-85`). Measured: the right number with no crab counted is accepted. (a) Same button: 0%. (b) Random over the buttons, L1: mean 9.1 taps, 95% within 17, worst seen 38; L3 12.0. Sweep: at most 9, 9, 12. (c) From round 2 the opening line is said as taps open (`:121-126`). Waiting 8 s: ring on the next crab, then on the right number (`:131-137`).
5. **Listening.** Opening `cove.count-tap.intro`, held. After the last crab: `cove.count-tap.ask` (`:87-90`), not held. Each new round says the intro again, not held (`:125`). Pictured: a note, "crab = ?", that counts up with the taps (`:33`, `:76`).
6. **Help.** Before answering: each crab tapped says its number and wears it (`:74-91`). That is the teaching, and it is optional. 1st and 2nd wrong: "Let's count again. Tap each crab just one time." But counted crabs stay counted, and a counted crab only wiggles (`:69-72`; the count clears only after a right answer, `games.ts:83`), so she cannot count again. 3rd: the right number is lit (`:102-106`).
7. **Judging.** A crab counts once (`games.ts:63-68`). Nothing loose in the answer.
8. **Levels.** L1 1 to 5 in a row; L2 1 to 10 in a row; L3 1 to 20, scattered and turned (`games.ts:41`, `CountTapView.ts:54`). 3 rounds each. Measured for a Random tapper: up from L1 within 3 plays 14%, 6 plays 30%, 10 plays 46%.
9. **Too hard for 3 to 4?** L1 no: dots, no numerals; crabs 104 by 96, buttons 150 by 112 (`layout.ts:21-28`). L3 (up to 20, scattered) is for older children.
10. **Praise.** The number lands in the note, check mark, cheer, and the number is said (`:113-126`). End: "You counted all the crabs! A crab sticker for your book!"
11. **Verdict: `slow`.**
    - On L1 and L2 keep the number buttons asleep until every crab has its number. **S**
    - Clear the badges on a wrong try so "count again" is possible. **S**
    - Hold taps while "How many crabs?" is said. **S**

## hop-in

Rules `hop.ts:32-41`, `:61-93`, `games.ts:241-249`; view `HopView.ts`; levels `levels.json:18-22`; lines `cove.json:16-20`. Tests: `tests/unit/numbers.test.ts:223-283`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** A story: some frogs sit on a log, more hop on one at a time, then "How many frogs are on the log now?" She taps one number button.
2. **Answers on screen.** L1 three (dots), L2 three (numeral with dots), L3 four (numerals).
3. **After a wrong try.** The button wiggles and stays (`HopView.ts:190`); same story, not told again.
4. **Know-nothing finish.** (a) Same button: 0 to 1%. (b) Random L1: mean 9.1 taps, 95% within 18, worst seen 30; L3 12.1. Sweep: at most 9, 9, 12. (c) Taps are locked for the whole story of every round (`:72`, `:129`, `:140`), so a fast tapper has to sit through it; the lock lifts as the question starts (`:140-142`), so that last line can be cut. Waiting 8 s after the story: ring on the answer (`:219-224`).
5. **Listening.** Each round: `cove.hop-in.story`, the starting number, then one number per hop ("one, two, three": the hops, not the running total, `:168`), then `cove.hop-in.ask`. All but the ask are locked. Pictured: a note, "frog = ?"; every frog stays on the log to be counted.
6. **Help.** 1st and 2nd wrong: "Let's count the frogs on the log together." Nothing is counted. 3rd: the right button is lit, each frog bounces in turn and the note counts up to the answer, silently (`:177-189`). The helper that would say the running total (5, 6, 7) exists but no view uses it (`hop.ts:44`).
7. **Judging.** Nothing loose. Stories never go above the level's top number (`hop.ts:32-41`).
8. **Levels.** L1 sums to 5, L2 to 10, L3 to 20. 3 rounds. Measured for a Random tapper: up from L1 within 3 plays 12%, 6 plays 27%, 10 plays 45%.
9. **Too hard for 3 to 4?** L1 no: up to five frogs, dots for answers.
10. **Praise.** The number is said and lands in the note, check mark, cheer (`:192-209`). End: "Hop, hop, hooray! A frog sticker for your book!"
11. **Verdict: `good`.**
    - Count the frogs aloud on the first wrong try; today the count-along is silent and comes with the lit answer. **S**
    - Hold taps while the question is said. **S**

## fly-away

Same engine and view as `hop-in` (`hop.ts`, `HopView.ts`, `games.ts:251-260`); levels `levels.json:23-27`; lines `cove.json:21-25`. Everything in `hop-in` holds, with these differences.

1. **Ask.** Birds on a wire, some fly away one at a time, "How many birds are left on the wire?"
2. **Answers on screen.** L1 three (dots), L2 three, L3 four; on L3 a "0" button can appear, since all the birds may leave (`levels.json:26`, `hop.ts:76`).
3. **After a wrong try.** As `hop-in`.
4. **Know-nothing finish.** (a) Same button: 3 to 8%. (b) Random L1: mean 9.0 taps, 95% within 17, worst seen 36; L3 12.0. Sweep: at most 8, 9, 11.
5. **Listening.** As `hop-in`, with `cove.fly-away.story` and `cove.fly-away.ask`. The birds that left are gone from the wire, so the ones left can be counted.
6. **Help.** As `hop-in`: "Let's count the birds still on the wire."; on the 3rd the birds still there bounce in turn (`HopView.ts:184`).
7. **Judging.** Never below zero (`hop.ts:38-40`).
8. **Levels.** Start up to 5, 10, 20. Measured for a Random tapper: up from L1 within 3 plays 12%, 6 plays 28%, 10 plays 46%.
9. **Too hard for 3 to 4?** L1 no.
10. **Praise.** As `hop-in`. End: "Tweet, tweet! A bird sticker for your book!"
11. **Verdict: `good`.**
    - Count the birds aloud on the first wrong try. **S**
    - Hold taps while the question is said. **S**

## quick-look

Rules `sense.ts:72-111`, view `QuickLookView.ts`, levels `levels.json:33-37`, lines `cove.json:43-46`. Tests: `tests/unit/number-sense.test.ts:34-77`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** "The turtle shows dots on its shell, then hides them. How many dots? Tap the number." She taps one number button; tapping the turtle shows the dots again, as often as she likes.
2. **Answers on screen.** L1 three (dots), L2 three (numeral with dots), L3 four (numerals).
3. **After a wrong try.** The button wiggles and stays (`QuickLookView.ts:101`); same dots.
4. **Know-nothing finish.** (a) Same button: 0%. (b) Random L1: mean 12.2 taps, 95% within 21, worst seen 39; L3 16.1. Sweep: at most 9, 11, 15. (c) Later rounds say nothing. Waiting 8 s: ring on the answer (`:62`).
5. **Listening.** Said once, in the opening, held (`:38-40`). Pictured: a note, "turtle = ?".
   - The first round's dots show for 2 s from the moment the game is built (`:61`, `:66-78`, `sense.ts:28-31`), while the 16-word opening is still being said and taps wait. By the time she may tap, the dots have tucked away; she has to tap the turtle to see them at all. Read from the code; not timed.
6. **Help.** 1st and 2nd wrong: "Tap the turtle to see the dots again. Look for little groups." 3rd: the dots come back by themselves and the right button is lit (`:93-100`). Showing the dots again is the right help for this skill; it comes by itself only on the third try.
7. **Judging.** Nothing loose. Peeking is free and never counted against her (`sense.ts:97-101`). She can answer while the dots are showing, so on L1 (dot answers) it can be played as matching two pictures.
8. **Levels.** L1 dice faces 1 to 4. L2 scattered 1 to 6. L3 two groups, 5 to 10, numerals. 4 rounds. Measured for a Random tapper: up from L1 within 3 plays 20%, 6 plays 40%, 10 plays 56%.
9. **Too hard for 3 to 4?** L1 no. The 2 s look is the only time limit, and peeking removes it.
10. **Praise.** The dots come back, the number is said, check mark, cheer (`:103-121`). End: "Quick eyes! A turtle sticker for your book!"
11. **Verdict: `slow`.**
    - Start the first look when the opening has ended. **S**
    - Say a short "How many?" as each later round's dots show, with taps held until they tuck. **S**
    - Show the dots again on the first wrong try. **S**

## make-ten

Rules `sense.ts:134-184`, view `MakeTenView.ts`, levels `levels.json:38-42`, lines `cove.json:47-52`. Tests: `tests/unit/number-sense.test.ts:78-121`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** L1 "Make five. Add apples until both sides are the same." (L2 ten). She taps or drags apples into the empty basket. L3: a number, then "What number goes with it to make ten?", tap one of four numbers.
2. **Answers on screen.** L1 and L2: any apple in the pile, and every one is right. L3: four numerals.
3. **After a wrong try.** L1 and L2 have no wrong try: the round ends the moment the balance is level, before an apple too many can be added (`sense.ts:162-169`; the view says so at `MakeTenView.ts:197`). L3: the button wiggles and stays (`:271`).
4. **Know-nothing finish.** L1 and L2: tapping apples always finishes, with every round recorded as right first time. Measured: 100% of games, mean 7.5 taps on L1 and 15.0 on L2, never a wrong try. The same spot does not work twice (a used apple is switched off, `:208`), but any apple does. L3 Random: mean 12.0 taps, worst seen 46; Sweep at most 12.
5. **Listening.** Opening `cove.make-ten.intro` and the ask, held (`:60-69`). Each later round: the ask, not held (`:291-294`). Pictured by the balance itself; L3 shows "7", "?" and "10" on cards (`:90-94`).
6. **Help.** L1 and L2: none is ever reached. L3, 1st and 2nd wrong: "Count on from the first basket. Stop when both sides are the same." There are no apples on L3 to count. 3rd: the right number is lit (`:264-270`).
7. **Judging.** L1 and L2: the game, not the child, decides when to stop. The pile holds two apples more than needed (`sense.ts:147`), but they can never be placed. A drop near the basket counts; elsewhere the apple goes home with no wrong try (`:171-177`).
8. **Levels.** L1 make five with apples. L2 make ten with apples. L3 make ten with numerals only. 3 rounds. Measured: a tapper's record goes up from L1 within 3 plays 100% of the time. The same holds from L2, so about four plays of tapping apples put a child on L3, the bare-numeral level.
9. **Too hard for 3 to 4?** L1 and L2 no. L3 yes: number bonds to ten with numerals only.
10. **Praise.** The number needed is said, check mark, cheer (`:277-297`). End: "Level every time! An apple basket sticker for your book!"
11. **Verdict: `rework`.** The apple levels ask the child to decide nothing.
    - Let the child add and take back apples, and tap the balance to check; stopping at level is then the answer. **M**
    - Rounds with no possible wrong move must not count as right first time. **S**
    - Add a level between apples and bare numerals: apples shown, answer by number button. **M**

## ten-frame

Rules `games.ts:180-238`, view `TenFrameView.ts`, levels `levels.json:13-17`, lines `cove.json:12-15`, `:32-41`. Tests: `tests/unit/numbers.test.ts:152-222`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** L1 and L2: "Put three friends in the boat." She taps seats to add friends (a tap on a friend sends the last one off), then taps the sail. L3: some are seated; "How many more will fill it? Tap the number."
2. **Answers on screen.** L1 and L2: ten seats and the sail. L3: three number buttons (numeral with dots, `TenFrameView.ts:95`).
3. **After a wrong try.** The sail wiggles; the friends stay seated (`:147`, `games.ts:217-222`). She can add or remove one and try again.
4. **Know-nothing finish.** Random taps over seats and sail almost never get there: measured mean 747 taps on L1 (94% finished inside 3,000 taps), and under half finished on L2. But "add one friend, tap the sail, repeat" always finishes: the sail is wrong until the count is right and removes nobody. That is 2n taps for n friends (read from the rule, not measured). Tapping the sail with an empty boat only repeats the question (`:134-138`). Waiting: the ring walks her through, the next seat, then the sail (`:199-210`); each tap restarts its 8 s. L3 Random: mean 9.2 taps; Sweep at most 9.
5. **Listening.** Opening `cove.ten-frame.intro` and `cove.ten-frame.ask.<n>`, held. Each later round the ask is said as taps open (`:191-193`), not held. Pictured on L1 and L2: a flag with a friend, the numeral and its dots (`:79-86`).
6. **Help.** Each seat tap says the count so far (`:127`). 1st and 2nd wrong: "Count the friends in the boat. The top row fills first." 3rd: the last seat to fill is lit (L3: the right number and the first empty seat) (`:140-146`, `:156-165`).
7. **Judging.** Right only with exactly the number asked (`games.ts:220`). Seats fill left to right, top row first, whichever seat is tapped (`games.ts:203-207`). Nothing loose.
8. **Levels.** L1 seat 1 to 5. L2 seat 6 to 10. L3 fill: how many more make ten. 3 rounds. Measured for a Random tapper: up from L1 within 6 plays 3%, 10 plays 5%.
9. **Too hard for 3 to 4?** L1 no: counting to five, each tap counted aloud, seats 110 by 110 (`layout.ts:68`). Two steps to remember (seat, then sail).
10. **Praise.** Check mark, the number is said, the boat sails off (`:175-196`). End: "Everyone is sailing! A boat sticker for your book!"
11. **Verdict: `good`.** The one game here where the child has to stop at the right number herself.
    - After a wrong sail, empty the boat so the count starts again. **S**
    - On the third wrong try count the friends aloud against the flag's dots instead of lighting a seat. **S**
    - Hold taps while each round's ask is said. **S**

## number-line

Rules `sense.ts:198-269`, view `NumberLineView.ts`, levels `levels.json:43-47`, lines `cove.json:53-55`, `:72-81`. Tests: `tests/unit/number-sense.test.ts:122-165`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** "Jump three forward." A frog sits on a numbered plank; she taps the plank where it lands. L3 asks two jumps in a row.
2. **Answers on screen.** Ten planks at every level (`sense.ts:187`).
3. **After a wrong try.** The plank wiggles and stays (`NumberLineView.ts:131-132`); same jump.
4. **Know-nothing finish.** (a) Same plank: 0%. (b) Random L1: mean 29.9 taps, 95% within 60, worst seen 104; L3 60.2. Sweep: at most 30 (L1, L2), 57 (L3); on L1 93% of its rounds reach the lit answer. (c) Each jump is said as taps open (`:166-172`). Waiting 8 s: ring on the landing plank (`:112-113`).
5. **Listening.** Opening `cove.number-line.intro` and `cove.number-line.ask.forward.<n>` (or `.back.<n>`), held. Later jumps: the ask, not held. Pictured: a card with an arrow the way the frog goes and one dot per plank (`:92-111`).
6. **Help.** Every wrong try: "Count the hops with me, one plank at a time." then the number of each plank on the way (`:124-130`). That is a real count-along and its last number is the answer. Nothing moves while it is said. It can run longer than the 2.2 s wait, so the next tap cuts it. 3rd: the landing plank is lit.
7. **Judging.** Nothing loose. After a right tap the frog hops plank by plank and the landing number is said (`:139-160`).
8. **Levels.** L1 forward only on 0 to 10, jumps of 1 to 5. L2 adds back jumps. L3 0 to 20, two jumps. 3 rounds. Measured for a Random tapper: up from L1 within 10 plays 1%.
9. **Too hard for 3 to 4?** Borderline at L1. It can be done by counting planks from the frog with the card's dots, without reading. Planks are 80 wide (`layout.ts:155`), the smallest targets in this family. Jumps go up to five from the first level.
10. **Praise.** The frog's hops, the number said, check mark, cheer. End: "Hop, hop, splash! A pier sticker for your book!"
11. **Verdict: `good`.** Guessing does not pay and the hint counts.
    - Light each plank as its number is said in the count-along. **S**
    - Hold taps while each jump is said, and let the count-along finish before the next tap. **S**
    - Start L1 with jumps of one to three. **S**

## missing-number

Rules `sense.ts:289-342`, view `MissingNumberView.ts`, levels `levels.json:48-52`, lines `cove.json:56-59`. Tests: `tests/unit/number-sense.test.ts:166-210`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** "Some planks lost their numbers! Put the right buoy in each gap." She taps a buoy (it floats to the first empty gap) or drags it there.
2. **Answers on screen.** Three buoys at every level: L1 one answer and two that do not fit; L2 two gaps, two answers and one that does not fit; L3 as L1, counting back.
3. **After a wrong try.** The buoy goes home and stays (`MissingNumberView.ts:149-153`); same gap.
4. **Know-nothing finish.** (a) Same buoy: 4%. (b) Random L1: mean 9.0 taps, 95% within 17, worst seen 39; L2 15.0. Sweep: at most 9, 15, 9. (c) Nothing is said after the opening. Waiting 8 s: ring on the right buoy (`:184-190`).
5. **Listening.** Said once, in the opening, held (`:46-48`). Pictured by the gaps (a dashed hole in a plank).
6. **Help.** Every wrong try: "Count along the pier. What number comes next?" then the numbers before the gap (`:141-148`). That is real counting-on; nothing lights up as it is said. 3rd: the right buoy is lit. After the round the whole run is read out (`:169`).
7. **Judging.** The first plank is never a gap and two gaps never sit side by side (`sense.ts:304-308`). A tap on a buoy is already the answer: there is no way to hear a buoy's number before choosing it (`:103-108`).
8. **Levels.** L1 a run of 5 within 1 to 10, one gap. L2 a run of 6 within 1 to 20, two gaps. L3 counting back, one gap. 3 rounds. Measured for a Random tapper: up from L1 within 3 plays 12%, 6 plays 27%, 10 plays 44%.
9. **Too hard for 3 to 4?** Yes at L1: every number is a bare numeral up to 10, with nothing to count.
10. **Praise.** The run read out, check mark, cheer. End: "The pier is fixed! A buoy sticker for your book!"
11. **Verdict: `easier`.**
    - Add a first level, 1 to 5, with dots under each numeral. **S**
    - Let the first tap say the buoy's number and the second send it. **S**
    - Light each plank as its number is said in the count-along. **S**

## order-numbers

Rules `sense.ts:401-447`, view `OrderNumbersView.ts`, levels `levels.json:58-62`, lines `cove.json:64-68`. Tests: `tests/unit/number-sense.test.ts:244-278`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** "The seals have number balls. Put them in a row, smallest first." (L3: biggest first.) She taps a ball (it goes to the next place) or drags it to the row.
2. **Answers on screen.** L1 three balls, L2 four, L3 five; one fewer after each right one.
3. **After a wrong try.** The ball goes home and stays (`OrderNumbersView.ts:129-133`).
4. **Know-nothing finish.** (a) Same ball: 0%. (b) Random L1: mean 18.1 taps, 95% within 27, worst seen 43; L2 30.1; L3 44.6. Sweep: at most 18, 30, 41. (c) Nothing is said after the opening. Waiting 8 s: ring on the next ball (`:169-172`).
5. **Listening.** Said once, in the opening, held (`:47-57`). The empty row is drawn, but nothing on screen shows which end is first, or that L3 wants the biggest first.
6. **Help.** 1st and 2nd wrong: "Which number is smallest? It comes first when you count." (L3: "Which number is biggest? It comes last when you count.") 3rd: the next ball is lit (`:122-128`). Nothing is counted or shown. After the round the row is read out (`:148`).
7. **Judging.** A ball dropped anywhere on the row goes to the next place (`:105-107`). A tap on a ball is already the answer.
8. **Levels.** L1 three numbers from 1 to 10. L2 four from 1 to 20. L3 five from 1 to 20, biggest first. 3 rounds. Measured for a Random tapper: up from L1 within 6 plays 2%, 10 plays 4%.
9. **Too hard for 3 to 4?** Yes at L1: bare numerals to 10 and a three-step order.
10. **Praise.** The seals bob, the row is read out, check mark, cheer (`:145-158`). End: "Clap, clap, clap! A seal sticker for your book!"
11. **Verdict: `easier`.**
    - Add a first level, 1 to 5, with dots on each ball. **S**
    - Let the first tap say the ball's number and the second send it. **S**
    - Show on screen which end of the row comes first, and say it each round; L3's "biggest first" is said once only. **M**

## skip-count

Rules `sense.ts:460-502`, view `SkipCountView.ts`, levels `levels.json:63-67`, lines `cove.json:69-71`. Tests: `tests/unit/number-sense.test.ts:279-306`, `tests/e2e/numbers.spec.ts`.

1. **Ask.** "Cross the water! Tap the stones in skip order. Listen: ten, twenty, thirty." She taps numbered stones in order.
2. **Answers on screen.** Twelve stones at every level: ten on the path and two that are not (`sense.ts:470-475`).
3. **After a wrong try.** The stone wiggles and stays (`SkipCountView.ts:106-110`).
4. **Know-nothing finish.** (a) Same stone: 0%. (b) Random: mean about 150 taps at every level, 95% within 209, worst seen 303. Sweep: about 85, and every round reaches the lit answer. Waiting 8 s: ring on the next stone, twenty times (`:142-148`).
5. **Listening.** Opening `cove.skip-count.intro` and the first three numbers of the path, held (`:35-38`). Later rounds say nothing.
6. **Help.** Every wrong try: "Count on from the last stone. Which number comes next?" then the last two stones crossed (`:98-105`). With no stone crossed there is nothing to count on from. 3rd: the next stone is lit.
7. **Judging.** Nothing loose. Each right stone says its number (`:116`).
8. **Levels.** L1 by tens to 100. L2 by fives to 50. L3 by twos to 20. Ten stones a round, 2 rounds: twenty right taps to finish. Measured for a Random tapper: never goes up.
9. **Too hard for 3 to 4?** Yes, well beyond: two-digit numerals, counting by tens, twenty steps.
10. **Praise.** The frog hops stone to stone and onto the far bank; check mark, cheer (`:120-137`). End: "You made it across! A stepping stones sticker for your book!"
11. **Verdict: `easier`.**
    - Add a first level that counts by ones to 5, then by twos to 10; the levels file alone sets this. **S**
    - Say the first stones again at each new river. **S**
    - With no stone crossed, let the hint name the first stone. **S**

## coins

Rules `shop.ts:292-342`, view `CoinsView.ts`, levels `levels.json:83-87`, lines `cove.json:100-103`. Tests: `tests/unit/shape-shop.test.ts:164-215`, `tests/e2e/shape-shop.spec.ts`.

1. **Ask.** "Let's play shop! Drag coins to the counter to pay just the right amount." then "This toy costs" and the price. She taps or drags coins from a tray to a counter; a coin on the counter can be tapped back.
2. **Answers on screen.** Coin kinds in the tray: L1 one (the one-coin), L2 two (1, 5), L3 four (1, 5, 10, 25). The tray never runs out (`CoinsView.ts:77-79`).
3. **After a wrong try.** Only a coin that would pay too much is wrong; it bounces back (`shop.ts:328`, `CoinsView.ts:123-127`). Nothing is lost.
4. **Know-nothing finish.** (a) Tapping the one-coin again and again always finishes, at every level, with no wrong try: the round ends by itself at the exact price (`shop.ts:329-333`). Measured: 100% of games; mean 16.6 taps on L1, 37.6 on L2, 90.3 on L3; one L3 price of 38 was paid with 38 one-coins and no wrong try. (b) Random over the coin kinds: L2 mean 23.8, L3 43.9. Waiting 8 s: ring on the biggest coin that still fits (`:202-206`).
5. **Listening.** Opening `cove.coins.intro`, `cove.coins.price` and the price, held (`:49-52`). Each later round the price is said as taps open (`:84`, `:175-178`), not held. The price is a numeral on a tag (`:74`); the counter shows a running total (`:75`) and says it after each coin (`:157`).
6. **Help.** 1st and 2nd wrong: "That is too much. Count what is on the counter, then add a smaller coin." 3rd: the biggest coin that fits is lit (`:116-122`). The running total, shown and said, is the teaching.
7. **Judging.** Exact payment ends the round by itself. Under-paying is never judged, because the child never says "done". On L1 no wrong move exists.
8. **Levels.** L1 ones only, prices 1 to 10. L2 ones and fives, 5 to 20. L3 four coins, 10 to 50. 3 rounds. Measured: a tapper's record goes up from L1 within 3 plays 100% of the time; a one-coin tapper is "right first time" on every round at every level.
9. **Too hard for 3 to 4?** Not to finish. What it claims to teach (coin values, paying exactly) is for older children. Coins 140 by 140 (`layout.ts:235`).
10. **Praise.** The price is said, check mark, cheer (`:161-180`). End: "You paid for every toy! A piggy coin sticker for your book!"
11. **Verdict: `rework`.**
    - Let the child say "paid" (a bell to tap); too little and too much are then both wrong. **M**
    - Give a small supply of one-coins on L2 and L3 so the bigger coins are needed. **S**
    - Rounds with no possible wrong move must not count as right first time. **S**

## shop-change

Rules `shop.ts:356-410`, view `ShopChangeView.ts`, levels `levels.json:88-92`, lines `cove.json:104-108`. Tests: `tests/unit/shape-shop.test.ts:216-248`, `tests/e2e/shape-shop.spec.ts`.

1. **Ask.** A friend buys two things: "Three cents and four cents. How much for both? Tap the number." L3 adds a second step: the friend pays with 25 or 50, "How much change do they get?"
2. **Answers on screen.** L1 three (numeral with dots), L2 four (numerals), L3 four for the total and four for the change.
3. **After a wrong try.** The button wiggles and stays (`ShopChangeView.ts:117`).
4. **Know-nothing finish.** (a) Same button: 0 to 2%. (b) Random L1: mean 9.1 taps, 95% within 17, worst seen 42; L2 12.0; L3 24.0. Sweep: at most 9, 12, 22. (c) Each round's prices and question are said as taps open (`:139-142`, `:75`); so is the change question (`:130-136`). Waiting 8 s: ring on the answer (`:98-99`).
5. **Listening.** Opening `cove.shop-change.intro`, the two prices and `cove.shop-change.ask.total`, held (`:35-45`). Later rounds and the change step: not held. On screen: two numerals with a plus sign between them (`:67-70`). Nothing to count.
6. **Help.** 1st and 2nd wrong: "Count on from the first price. Use your fingers!" 3rd: the answer is lit (`:110-116`). Nothing is counted or shown.
7. **Judging.** Nothing loose. One wrong button is one more or one less than the answer when it fits (`levels.ts:28-34`).
8. **Levels.** L1 totals 2 to 10. L2 to 20. L3 totals under 25 or 50, then the change. 3 rounds. Measured for a Random tapper: up from L1 within 3 plays 11%, 6 plays 27%, 10 plays 44%.
9. **Too hard for 3 to 4?** Yes: adding two numerals from the first level.
10. **Praise.** The total is said with its currency word, check mark, cheer (`:119-143`). End: "What a good shopkeeper! A shop bell sticker for your book!"
11. **Verdict: `easier`.**
    - On L1 show each price as that many coins beside its numeral, so the two can be counted together. **M**
    - On the second wrong try count on aloud across those coins. **M**
    - Hold taps while each round's prices and question are said. **S**

## firefly-numbers

Rules `woods.ts:11-31` on the shared `collect.ts:97-107`; view `WoodsShoreViews.ts:42-86` on `CollectView.ts`; lines `woods.json:19-30`, `:40-123`. Four levels (`src/core/skills.ts:249`). Tests: `tests/unit/findsEverywhere.test.ts:55-75`, `tests/e2e/everywhere.spec.ts:28`.

1. **Ask.** "The fireflies have numbers! Catch them in order into the jar, smallest number first." She taps a numbered firefly; the guide walks over and it flies to the jar.
2. **Answers on screen.** L1 five fireflies (1 to 5), L2 ten, L3 twenty (1 to 20), L4 ten (2, 4, ... 20). One fewer after each catch.
3. **After a wrong try.** The firefly wiggles and stays (`CollectView.ts:314-319`). Caught ones are gone, so the last is forced and the one before it is a coin flip.
4. **Know-nothing finish.** (a) One spot again and again does nothing: a caught firefly is gone. (b) Random L1: mean 14.8 taps, 95% within 27, worst seen 44; L2 55.4; L3 209. Each tap also costs the guide's walk (`CollectView.ts:263-281`). Waiting 8 s: ring on the next firefly. (c) Nothing is asked per firefly.
5. **Listening.** Opening `woods.firefly-numbers.intro` and `woods.firefly-numbers.first`, held (`WoodsShoreViews.ts:67-68`). After that only each caught number is said (`:74`). Numerals only, on a pale light under each firefly (`:49-54`).
6. **Help.** Every wrong try names the number before: "What comes after two?" (`:69-73`). 3rd: the next firefly is lit (`CollectView.ts:312`, `:431-434`). The view asks for the ring on every wrong tap (`CollectView.ts:317`), but the wait started by that same tap blocks it (`AS:964`); it comes 8 s after the wait.
7. **Judging.** Only the next number is right (`collect.ts:101`). Nothing loose. Just play lights the first firefly as the game opens (`CollectView.ts:146`).
8. **Levels.** As in 2. The record counts every firefly as a round (each one fills its own bin, `woods.ts:30`, `collect.ts:104-106`), and the last ones are forced. Measured for a Random tapper: 46% of L1 "rounds" are right first time; up from L1 within 3 plays 39%, 6 plays 67%, 10 plays 85%.
9. **Too hard for 3 to 4?** L1 is the easiest this skill gets (1 to 5), but the numerals have no dots. Touch areas 116 by 116 (`CollectView.ts:259`). L3 (to 20) is for older children.
10. **Praise.** Each caught number is said. At the end the jar opens and the fireflies fly home (`WoodsShoreViews.ts:78-84`): "You caught them all! Now let's open the jar and let them fly home. Bye, fireflies!"
11. **Verdict: `good`.**
    - Record the whole jar as one round, so forced catches do not move a child up. **S**
    - Add the dots under the numeral on L1. **S**
    - Drop the opening glow in Just play. **S**

## tide-pool-count

Rules `shore.ts:64-127` on `collect.ts`; view `WoodsShoreViews.ts:221-277`; lines `shore.json:40-69`. Tests: `tests/unit/findsEverywhere.test.ts:144-205`, `tests/e2e/everywhere.spec.ts:31`, `tests/e2e/all-done.spec.ts`.

1. **Ask.** "Tap each sea friend to take its picture for our field book." then "Find every starfish." She taps creatures in three pools; each one found is counted aloud. L3 ends with "Which pool had the most sea friends? Tap that pool."
2. **Answers on screen.** L1 three to five creatures, all of the one kind wanted: no wrong thing exists (measured: 0 of another kind). L2 two kinds, one wanted at a time. L3 three kinds, then three pools.
3. **After a wrong try.** The creature wiggles and stays (`CollectView.ts:314-319`). A found one fades and can no longer be tapped (`CollectView.ts:363-370`).
4. **Know-nothing finish.** L1: any taps finish; measured mean 4.0 taps, every game right first time. L2 Random: mean 11.5 taps, worst seen 39. L3: 22.9. Sweep: at most 5, 8, 12. Waiting 8 s: ring on the next creature, and on the right pool for the last question (`WoodsShoreViews.ts:260`).
5. **Listening.** Opening `shore.tide-pool-count.intro` and `shore.tide-pool-count.ask.<kind>`, held. Each next kind is asked after the cheer, not held (`CollectView.ts:405-408`). Pictured: a field-book card for each kind with its creature and one empty dot per creature to find (`WoodsShoreViews.ts:239-243`, `CollectView.ts:204-212`).
6. **Help.** Each one found says the count so far (`WoodsShoreViews.ts:247`, `CollectView.ts:393`). Wrong: "Look for a starfish. It has five arms." (`:246`); 3rd: the next one is lit. Last question wrong: "Count the friends in each pool. Which pool has more?"; 3rd: the pool is lit (`:262-266`).
7. **Judging.** "How many" is never asked: the game counts, and the card's dots already show how many there are. On the "most" level one pool always holds more than the others (`shore.ts:105-106`).
8. **Levels.** L1 one kind, 3 to 5. L2 two kinds, 2 to 4 each. L3 three kinds, 2 to 3 each, then "which pool had the most". Measured: L1 is always right first time, so every child's record goes up after four plays (100% within 6).
9. **Too hard for 3 to 4?** No. Creatures at least 120 apart (`shore.ts:55-61`).
10. **Praise.** The count said per find, a cheer per kind (`CollectView.ts:405-408`). End: "We looked, and we left them in their home. Great spotting!"
11. **Verdict: `choices`.**
    - Add two creatures of another kind to L1 so a tap can be wrong. **S**
    - After the last one of a kind, ask how many with number buttons (dots on L1). **M**
    - A round with no possible wrong tap must not count as right first time. **S**

## corn-for-each

Rules `holiday.ts:101-121` on `collect.ts`; view `FindsViews.ts:233-305`; lines `kwanzaa.json:43-46`. Tests: `tests/unit/finds.test.ts:201`, `:263-266`, `tests/e2e/finds.spec.ts`.

1. **Ask.** "Look at this family! Find one ear of corn for each child." She taps ears of corn lying in a field; each goes to the mat under the family picture.
2. **Answers on screen.** Two kinds of thing: ears of corn (two more than there are children) and two pieces of fruit (`holiday.ts:117`). L1 6 or 7 things, L2 and L3 8 to 10.
3. **After a wrong try.** Only fruit is wrong; it wiggles and stays. Every ear is right until each child has one, and then the game ends by itself (`collect.ts:101-106`). Measured on L1 with 3 children and 5 ears: right, right, right and done; the two spare ears are never judged.
4. **Know-nothing finish.** Tapping corn finishes with no wrong try and no counting. Random over corn and fruit, L1: mean 3.9 taps, 95% within 7, worst seen 14; L2 and L3 7.1. Waiting 8 s: ring on an ear (`AS:976-977`, `CollectView.ts:445-446`).
5. **Listening.** Said once, in the opening, held (`FindsViews.ts:277`). L3 adds "How many children were there? Find one ear of corn for each. Tap the picture to peek." when the picture is covered after 3.5 s (`:292-296`); the opening wait is still on then, and whether the two overlap was not checked. Pictured: the family, and a mat with one empty dot per child (`:276`, `CollectView.ts:204-212`).
6. **Help.** Each ear says the count so far (`FindsViews.ts:279`). Wrong (fruit): "That's fruit. Find an ear of corn, one for each child."; 3rd: an ear is lit.
7. **Judging.** The rule says nothing about "one for each": it accepts corn until the count is reached and then stops for her. The child never decides she has enough. On L3 the children are covered, but the game still stops at the right count, so remembering how many is not needed.
8. **Levels.** L1 2 or 3 children. L2 4 to 6. L3 4 to 6 with the picture hidden after a look. One round a game. Measured for a Random tapper: up from L1 within 6 plays 7%, 10 plays 15% (a corn-only tapper is right first time every game, so goes up after four plays; read from the rule).
9. **Too hard for 3 to 4?** No.
10. **Praise.** The count said per ear. End: "One for each child! At Kwanzaa, each ear of corn stands for a child."
11. **Verdict: `rework`.** It is a "tap the corn, not the fruit" game.
    - Let the child take ears freely and tap the family to say "done"; too few or too many is the wrong try, and spare ears can go back. **M**
    - With that change L3's hidden picture starts to matter; until then it adds nothing. **S**
    - Say the question again when she goes quiet, and hold taps while it is said. **S**

---

## Measured numbers (Random tapper unless said)

| Game | Level | Answers | Same finishes | Random mean taps | Random worst seen | Sweep worst | Rounds right first time | Record up from L1 within 6 plays |
|---|---|---|---|---|---|---|---|---|
| more-or-less | L1 | 2 | 13% | 5.9 | 18 | 6 | 51% | 71% |
| more-or-less | L3 | 3 | 0% | 12.2 | 42 | 9 | 33% | |
| hungry-fish | L1 | 2 | 0% | 7.9 | 23 | 7 | 50% | 81% |
| measure | L1 | 2 | 7% | 8.0 | 24 | 8 | 49% | 83% |
| balance | L1 | 2 | 6% | 7.9 | 24 | 8 | 50% | 82% |
| match-amount | L1 | 2 buckets | 0% | 6.0 | 17 | 6 | 49% | 54% |
| count | Easy | 3 | 0% | 9.2 | 38 | 9 | 33% | 29% |
| count-tap | L1 | 3 | 0% | 9.1 | 38 | 9 | 34% | 30% |
| hop-in | L1 | 3 | 0% | 9.1 | 30 | 9 | 33% | 27% |
| fly-away | L1 | 3 | 4% | 9.0 | 36 | 8 | 33% | 28% |
| quick-look | L1 | 3 | 0% | 12.2 | 39 | 9 | 33% | 40% |
| missing-number | L1 | 3 | 4% | 9.0 | 39 | 9 | 34% | 27% |
| shop-change | L1 | 3 | 2% | 9.1 | 42 | 9 | 33% | 27% |
| order-numbers | L1 | 3 | 0% | 18.1 | 43 | 18 | 17% | 2% |
| number-line | L1 | 10 | 0% | 29.9 | 104 | 30 | 10% | 1% |
| skip-count | L1 | 12 | 0% | 150.5 | 303 | 114 | 0% | 0% |
| ten-frame | L1 | 10 seats + sail | 0% | 747 | not finished in 6% | not measured | 16% | 3% |
| make-ten | L1 | any apple | any apple: 100% | 7.5 | 9 | 9 | 100% | 100% |
| coins | L1 | 1 coin | 100% | 16.6 | 27 | 27 | 100% | 100% |
| tide-pool-count | L1 | 1 kind | any creature: 100% | 4.0 | 5 | 5 | 100% | 100% |
| corn-for-each | L1 | corn or fruit | any corn: 100% | 3.9 | 14 | 3 | 34% | 7% |
| firefly-numbers | L1 | 5 | not possible | 14.8 | 44 | not measured | 46% | 67% |

Notes on the table:

- "Same finishes" for `make-ten`, `tide-pool-count` and `corn-for-each` is for "any apple", "any creature", "any corn": the things sit in different places, so one fixed spot does not work, but no thought is needed.
- `ten-frame` Sweep and `firefly-numbers` Sweep were not measured in a way that means anything: the probe's sweep order matched the right order by accident for the fireflies, and could not model seat taps for the boat.
- Not measured anywhere: real voice timing, the 8-second ring on a device, whether the first-open card speaks its steps.

## Games covered

balance, coins, corn-for-each, count, count-tap, firefly-numbers, fly-away, hop-in, hungry-fish, make-ten, match-amount, measure, missing-number, more-or-less, number-line, order-numbers, quick-look, shop-change, skip-count, ten-frame, tide-pool-count.

Not found: none.
