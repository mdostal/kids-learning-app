# Research brief: every game, read against one rubric

Epic `games-deep-dive`. Source: triage t-098, holding t-091, t-092, t-095, t-096, t-097 and t-099. Written 2026-12-25 from six audits in `audit/`.

## What was asked

The founder watched his daughter (about 4) play on 2026-12-25 and asked for every small game to be looked at before the release after New Year. His words:

- "they're just going to sit there and repeatedly hit one side of it. They've got a 50-50 chance"
- "the first time you go through a game ... it should require the instructions to be fully read"
- "especially if you get it wrong ... it locks you out a little bit and tries to really get you to slow down and actually understand what's happening"
- "the hint, instead of just giving them the answer, should be like popping up the little hint that kind of walks through it and shows it with a different sample ... before we start to give them the answer"
- "she is somehow getting away with drawing a circle on the triangle ... make them actually pointed and angled"
- "little bear wants to play a lot of them but there are some that are tough"
- "most of it I think we can do it heuristically"

## How the audit was done

- All 118 game kinds in `src/core/worlds.ts` were read, in six families, each by a separate reader, against the eleven questions in `audit/RUBRIC.md`.
- Each family has a write-up (`audit/<family>.md`, with `file:line` beside each claim) and a data file (`audit/<family>.json`).
- **Measured** claims come from throwaway unit probes that drove the real rule classes with made-up play (300 to 2,000 seeded games a level, or made-up finger lines for the drawing games). **Read** claims come from the code.
- The code read was 1.1.2 at commit `22b439c0`. One audit finding (the pen did not wait while the guide spoke) was fixed in the next commit, `cf93de21`, before this brief.
- **Not done:** nothing was run in a browser or on a tablet. Timing with the real voice, how pictures look and how a real finger moves were not checked. The season tree was missing from the first list; the planner read it from the code afterwards, with no measured runs.

## Words used here

| Word | Meaning |
|---|---|
| Level (L1, L2, L3) | A row in a game's level table. A child moves up and down between them by how she plays. |
| Mode (Easy, Hard, Play) | What the grown-up or the game picked. Play is "just play". |
| Round | One question inside a game. A sitting is one opening of a game, played to its star. |
| Wrong try | One wrong answer. Today the hint is said on the first and second, and the answer is lit on the third. |
| Held | Taps wait until the voice has finished (`ActivityScene.hear` or `listen`). |
| The quiet ring | A gold ring that appears on the right answer after 8 seconds with no progress. |
| Blind play | A made-up child who taps any answer on screen at random. |

## The numbers

| Verdict | Games | Meaning |
|---|---|---|
| good | 24 | Leave it, or one small change. |
| slow | 17 | Only needs the listening and wait rules applied properly. |
| choices | 27 | Needs more answers on screen, or a level table that grows sooner. |
| judge | 33 | How it decides "right" is wrong or too loose. 18 of these are the writing games. |
| easier | 10 | Needs an easier first level. |
| rework | 7 | The game does not teach what its sign says. |

The audits propose 286 changes: 221 small, 58 medium, 7 large. Many are the same change seen in many games, so the list below groups them.

## Findings shared by many games, most important first

### 1. Only the opening question is held

- 1.1.2 holds taps while a game explains itself as it opens. Later rounds are different.
- `hear` (say it, then let taps in) is called only by the letters games. In 55 games the question of round 2 onward is spoken but a tap can land before it or cut it off. In 13 more the question is not spoken at all after the opening (`count`, `quick-look`, `hungry-fish`, `match-amount`, `look-find`, `read-reveal`, `sight-memory` and six others).
- In several views the lock lifts at the same moment the next question starts (`MoreOrLessView.ts:133-139`).
- The wait after a wrong try ends at 2.2 s even when the hint line is longer (`listen.ts:32`), so the next tap can cut the hint off. Read, not timed.

### 2. The quiet ring gives the answer for waiting

- In the worlds `numbers`, `woods`, `shore` and `maker`, and in three games by name, a ring pulses on the right answer after 8 quiet seconds (`ActivityScene.ts:962-982`). No wrong try is needed.
- A round answered by following the ring is recorded as right first time (`ActivityScene.ts:917`).
- It applies to 20 of the 21 numbers games and to most hunts and sorts. No test waits 8 seconds, so no test sees it. `docs/decisions.md:164` (2026-12-25) says the ring "follows the same count, and its 8 seconds start when the explanation ends"; the code does not do that: the ring's clock starts with no wrong try. (Corrected after the grill: an earlier draft of this brief said no decision was found.)

### 3. Guessing finishes games, and moves a child up

- A wrong try costs nothing in any game. The wrong answer stays, the round is not dealt again, and no count is lost (`rules.ts:69-93`). In 86 of 118 games trying each answer in turn always reaches the right one.
- 19 games open on two answers: `more-or-less`, `hungry-fish`, `measure`, `balance`, `match-amount`, `corn-for-each`, `blend-it`, `rhyme-time`, `sight-pop`, `compound-words`, `slide-sled`, `first-sound`, `letter-pairs`, `sound-match`, `sound-bench`, `leaf-sort`, `shell-sort`, `season-sort`, `dreidel`.
- 6 games open with no wrong answer on screen: `make-ten`, `coins`, `tide-pool-count`, `abc-train`, `calm-maze`, `rhythm`. Several hunts are close to that (`wreath-walk` L1 has nothing wrong on screen; `gelt-hunt` L1 has one wrong thing in six).
- A child moves up when 4 of her last 5 rounds were right first time (`skills.ts:294-300`). Measured share of blind players who move up from L1 within six sittings: `make-ten`, `coins`, `tide-pool-count` 100%; `measure` 83%; `balance` 82%; `hungry-fish` 81%; `more-or-less` 71%; `firefly-numbers` 67%; `match-amount` 54%.
- A level reached in one game opens other games of the same skill at that level (`progress.ts:1435-1441`). So a level reached by guessing in an easy game makes a harder game open too high.
- `more-or-less`, the founder's example: blind play finishes in a mean of 5.9 taps. Tapping one side only finishes 13% of games; in the rest she is stuck until she tries the other side once.

### 4. The hint does not teach

- In 54 of 118 games the help on a wrong try is the question said again, then the answer lit.
- Where a line does teach, three of them point the wrong way: `more-or-less` on "fewer", `measure` on "shorter", `balance` on "lighter".
- No game shows a worked example with different things, which is what the founder asked for.
- Good patterns that exist already and can be copied: the mouth card in `sound-bench`, counting aloud in the counting games, the dot card that pictures the question in `more-or-less` (`askCard.ts`).

### 5. Shapes and letters are judged by where the line runs, not by its corners

Measured in `trace-shapes` and the letter games. Full tables are in `audit/writing-drawing.md`.

- **Play mode judges nothing.** Any line of 12 px anywhere counts as the stroke that is due (`tracing.ts:103`). 19 writing games are finished this way. This was written on purpose (`play.ts:58-59`).
- **Easy and Hard check a corridor.** A line passes when it starts near the dot, stays mostly inside a band round the model and gets most of the way round (`trace.ts:220-234`). Nothing counts corners, straight sides or whether the shape closes. A true circle 1.2 to 1.4 times the triangle's inner circle is accepted as the triangle at L2 and L3. A to-and-fro scribble along the grey line is accepted for every model.
- **With no model, a circle and a square are the same thing** (`trace.ts:329-335`).
- The same holes in letters: an oval passes as V and as small v, a closed O passes as C, a blind zigzag passes as S and z.
- **Careful children are not refused.** The model with every point pushed 10 to 15 px sideways passed 20 times in 20 everywhere. So there is room to be stricter about corners without being stricter about wobble.
- The corridor is a fixed number of pixels (48 px on a 140 px small letter), so small letters are judged more loosely than capitals.
- The models already hold what a corner judge needs: where each corner is and how far the line turns there. Turns near 180 degrees are the pen going back over its line (9, 3, most cursive) and must not be counted as corners.
- Not known: which mode his daughter was in when the circle passed. Both routes give what he saw.

### 6. Two ways of answering a wrong tap

- Most games answer through `feedback`: sound, hint, wait, lit answer on the third try.
- Five holiday games (`menorah`, `dreidel`, `latkes`, `hanukkah-coloring`, the candle step of `hanukkah-window`) use the older `react` path: no wait, nothing ever pointed at, and the level can go up but never down.

### 7. Faults in single games

| Game | Fault | Size |
|---|---|---|
| `sound-bench` | A child who misses once in every round never finishes a sitting: two misses in a row add two rounds and nothing caps the length (0 of 400 sittings ended). | S |
| `sound-bench` | Stars count first-try right answers ever, so blind play opens the Blend stone by sitting 4. | M |
| `calm-maze`, `memory`, `calm-coloring`, `dot-to-dot` | The level is read off by one: level 2 repeats level 1 and the hardest level is never played. | S |
| `pattern-quilt`, `jigsaw`, `calm-maze`, `calm-coloring`, `decorate` | Every piece is recorded as a finished round, so one sitting can jump levels. | S |
| `rhythm` | L3 never passes with even tapping and has no way out. | M |
| `my-room` | Her room is overwritten after she moves up. | S |
| `word-family`, `holiday-words` | Finished by blind tapping, and move her up. | M |
| `read-reveal`, `slide-sled` | One touch on the last letter counts as sliding the whole word. | S |
| `kinara`, `latkes` | Easy keeps a glow on the next step all game; the counting the sign promises is never said. | M |
| `look-find` | Only the first thing to find is said; the rest are text she cannot read. | S |
| `cursive-joins`, `letter-partners` | The no-model turn has no way on after junk lines. | S |
| `free-letters`, `my-name`, `write-words` | Three scribbles earn the letter and "all by yourself". | M |

### 8. Too hard at the first level for a child of 3 or 4

26 games were marked. The main groups:

- **Needs reading:** `sentence-builder`, `sight-pop`, `spelling-bee`, `word-family`, `missing-letter`, `letter-wheel`.
- **Bare numerals or adding:** `skip-count` (by tens to 100), `missing-number`, `order-numbers`, `shop-change`.
- **Sounds with no picture help:** `first-sound`, `first-sound-hunt`, `letter-leaves`, `letter-sounds`, `sound-bee`, `syllable-clap` (which also judges one second after the last tap).
- **Fine control:** the four cursive games, `free-letters`, `coloring`, `big-blocks`.
- **Other:** `rhythm`, `look-find`, `kwanzaa-table` (its only level with a right answer asks for seven Swahili names).

### 9. What already works

- 24 games are good as they are. The making games (`trim-tree`, `gingerbread`, `free-draw`, `sticker-scene`, `snow-friend`, `season-tree`) have no wrong answer by design and should keep that.
- 1.1.2's opening hold, the wait after a wrong try and the third-try rule are in place in every `feedback` game (measured: say, say, show).
- Praise is the same four lines everywhere. That is thin, and no audit called it a fault.

## All 118 games

"Answers" is how many things a tap can be at the start of a round (– means nothing to choose between, or the level does not exist). "Random taps" is the measured mean for blind play to finish L1.

### letters-sounds (16)

| Game | Answers L1 / L2 / L3 | Random taps to finish L1 | Question held | Hint teaches | Verdict | First change proposed |
|---|---|---|---|---|---|---|
| abc-train | 1 / 2 / 5 | 3 | yes | no | choices | L1 gets two or three loose letters for its one empty car; today no wrong move exists at L1 (measured) (S) |
| find-letter | 3 / 4 / 6 | 12 | yes | no | good | The L2 and L3 hint says "Listen again" but does not say the letter again; say its name, as letter-dice does (S) |
| first-sound | 2 / 3 / 4 | 8 | yes | yes | choices | L1 shows 3 letters, not 2 (S) |
| first-sound-hunt | 6 / 6 / 6 | 9 | yes | yes | slow | No idle pointer in a learning walk until the third wrong try; today a ring shows the answer after 8 idle seconds (S) |
| hush-song | – / – / – | 30 | no | no | slow | The second tap on a landmark waits until its sound has been said; today a fast double tap cuts the sound off (S) |
| letter-dice | 3 / 4 / 6 | 15 | yes | no | good |  |
| letter-leaves | 3 / 5 / 6 | 6 | yes | no | easier | L1 writes the word faintly on the sign so she matches each leaf to it; L2 keeps today's L1 (S) |
| letter-pairs | 2 / 3 / 4 | 8 | yes | no | choices | L1 shows 3 pots, not 2 (S) |
| letter-sounds | 3 / 3 / 3 | 12 | yes | no | good | L2 and L3 show 4 cards, as sound-bee does (S) |
| letter-tiles | 3 / 5 / 7 | 9 | yes | no | judge | A tapped tile is right only when it is the next letter, left to right; today a tap puts any tile of the word in its own slot, so L1 cannot be got… (S) |
| letter-wheel | 26 / 26 / 26 | 236 | yes | no | easier | L1's wheel shows 8 letters, L2 13, L3 all 26 (M) |
| missing-letter | 3 / 3 / 3 | 9 | yes | no | choices | 4 bubbles at L2, 5 at L3, and 4 rounds a game (S) |
| sound-bee | 3 / 4 / – | 15 | yes | no | good |  |
| sound-bench | 2 / 3 / 3 | 39 | yes | no | judge | A sitting ends after a fixed number of rounds whatever was missed; today a child who misses once each round never reaches the end (measured: 0 of… (S) |
| sound-match | 2 / 4 / 6 | 10 | no | no | choices | L1 shows 3 pictures, not 2 (S) |
| syllable-clap | 6 / 6 / 6 | 40 | yes | yes | judge | Check the count 2 seconds after the last tap, not 1; a slow tapper is judged mid-word today (S) |

### words-reading (14)

| Game | Answers L1 / L2 / L3 | Random taps to finish L1 | Question held | Hint teaches | Verdict | First change proposed |
|---|---|---|---|---|---|---|
| blend-it | 2 / 3 / 3 | 7.9 | yes | no | choices | Three pictures at L1, still with different first sounds (S) |
| compound-words | 2 / 3 / 3 | 5.9 | yes | no | choices | Three pieces at L1 (S) |
| holiday-words | 3 / 4 / 4 | 27.7 | yes | yes | judge | Lock a block only when she stops on the right letter; passing it must not lock it (shared with spin-blocks, big-blocks, word-family) (M) |
| picture-word | 3 / 3 / 3 | 35.6 | no | no | slow | Hold taps while a picked card's word is said at L1 (S) |
| read-reveal | 0 / 0 / – | 3 | no | no | judge | Let a touch read at most the next tile and one skipped tile, so one touch on the last tile no longer reads the word (S) |
| rhyme-basket | 4 / 6 / 2 | 4.9 | yes | yes | choices | More things that do not rhyme at L1, and a third rhyme family from pictured words already in the lists (S) |
| rhyme-time | 2 / 3 / 3 | 7.9 | yes | yes | choices | Three pictures at L1 (S) |
| sentence-builder | 3 / 4 / 6 | 18.0 | yes | no | easier | A first level where a touched tile says its word (nine sentence words have no spoken line yet) (M) |
| sight-memory | 8 / 12 / 12 | 31.6 | no | no | judge | Record a pair by how it was found (misses, glow), not always as first-try: one sitting of random turning moves her up (S) |
| sight-pop | 2 / 4 / 4 | 7.9 | yes | no | choices | Three bubbles at L1 (S) |
| slide-sled | 2 / 3 / – | 12.0 | yes | yes | judge | Let a touch read at most the next tile and one skipped tile (same change as read-reveal) (S) |
| spelling-bee | 5 / 26 / 26 | 45.1 | yes | no | good | On the second miss, say the word sound by sound and stop on the one that is due (S) |
| word-family | 3 / 26 / 26 | 4.5 | yes | yes | judge | Win the round only when she stops on the asked word; passing it must not win (same change as holiday-words) (M) |
| dreidel-letters | 4 / 4 / 4 | 10.1 | no | yes | slow | Ask each next letter with hear in CollectView so taps wait for the name (serves every walk-and-collect game) (S) |

### numbers (21)

| Game | Answers L1 / L2 / L3 | Random taps to finish L1 | Question held | Hint teaches | Verdict | First change proposed |
|---|---|---|---|---|---|---|
| balance | 2 / 3 / 4 | 8 | no | no | choices | L1 picture card copies the real tilt, so its hand sits on the answer's side: draw the little balance one fixed way (S) |
| coins | 1 / 2 / 4 | 17 | no | no | rework | The round ends by itself at the exact price: let the child say 'paid' (a bell to tap), wrong when under or over (M) |
| corn-for-each | 2 / 2 / 2 | 4 | no | no | rework | The game stops by itself when every child has an ear, so 'one for each' is never decided: let the child take ears freely and tap the family to say… (M) |
| count | 3 / 4 / 4 | 9 | no | yes | slow | The hint says 'Touch each one' but ornaments take no tap: make a touched ornament say its number, as the crabs do (S) |
| count-tap | 3 / 3 / 4 | 9 | no | no | slow | The number buttons take a tap before any crab is counted: on L1 and L2 keep them asleep until every crab has its number (S) |
| firefly-numbers | 5 / 10 / 20 | 15 | no | yes | good | Every firefly counts as a round and the last ones are forced, so random play moves a child up (67% within 6 plays): record the whole jar as one round (S) |
| fly-away | 3 / 3 / 4 | 9 | no | yes | good | The count-along comes only with the glow on the third wrong try and is silent: count the birds aloud on the first wrong try (S) |
| hop-in | 3 / 3 / 4 | 9 | no | yes | good | The count-along comes only with the glow on the third wrong try and is silent: count the frogs aloud on the first wrong try (S) |
| hungry-fish | 2 / 2 / 2 | 8 | no | yes | choices | Two answers at every level: after a wrong try deal a new pair, and count the round only when right first time (M) |
| make-ten | 1 / 1 / 4 | 8 | no | no | rework | L1 and L2 end the round the moment the balance is level, so no apple is ever wrong: let the child add and take back apples and tap the balance to… (M) |
| match-amount | 2 / 3 / 4 | 6 | no | no | choices | L1 has two buckets: the first flag is a coin flip and the second is forced. Give L1 three buckets, or a spare flag that fits none (S) |
| measure | 2 / 3 / 3 | 8 | no | no | choices | L1 has two ribbons: after a wrong try deal a new pair (or show three ribbons), and count the round only when right first time (M) |
| missing-number | 3 / 3 / 3 | 9 | no | yes | easier | Everything is a bare numeral up to 10 on L1: add a first level 1 to 5 with dots under each numeral (S) |
| more-or-less | 2 / 2 / 3 | 6 | no | yes | choices | A wrong try costs nothing and the round stays: after a wrong try line the fish up, then deal a new pair; finish needs three rounds right first time (M) |
| number-line | 10 / 10 / 10 | 30 | no | yes | good | The count-along is said but nothing moves: light each plank (or hop the frog there and back) as its number is said (S) |
| order-numbers | 3 / 4 / 5 | 18 | no | no | easier | L1 is three bare numerals from 1 to 10: add a first level 1 to 5 with dots on each ball (S) |
| quick-look | 3 / 3 / 4 | 12 | no | yes | slow | The first round's dots show for 2 s and tuck away while the opening is still being said and taps wait: start the look when the opening ends (S) |
| shop-change | 3 / 4 / 4 | 9 | no | no | easier | L1 is adding two numerals: show each price as that many coins beside the numeral, so a small child can count them all (M) |
| skip-count | 12 / 12 / 12 | 151 | no | yes | easier | L1 is counting by tens to 100, ten stones a round, two rounds: add a first level that counts by ones to 5, then by twos to 10 (S) |
| ten-frame | 11 / 11 / 3 | 747 | no | no | good | 'Add one friend, try the sail' always finishes: after a wrong sail, empty the boat so the count starts again (S) |
| tide-pool-count | 1 / 2 / 3 | 4 | no | yes | choices | L1 holds one kind of creature and nothing else, so no tap can be wrong: add two creatures of another kind (S) |

### writing-drawing (22)

| Game | Answers L1 / L2 / L3 | Random taps to finish L1 | Question held | Hint teaches | Verdict | First change proposed |
|---|---|---|---|---|---|---|
| cursive-joins | – / – / – | – | no | yes | judge | L3 no-model turn has no way on (200 junk lines never finish): give it the tries rule the word games have (S) |
| cursive-lower-1 | – / – / – | – | no | yes | judge | Play counts any mark of 12 px anywhere as the stroke: require the line to start near the stroke and run along half of it (founder to decide what… (S) |
| cursive-lower-2 | – / – / – | – | no | yes | judge | Corridor is 48 px on a 140 px letter: size it as a share of the letter so an oval is not a v and a blind zigzag is not a z, e or m (M) |
| cursive-upper | – / – / – | – | no | yes | judge | Cursive capital S is passed by a blind zigzag at every level: check the line follows the stroke in order, or raise cover for long winding strokes (M) |
| cursive-warm-up | – / – / – | – | no | yes | good | The drag does not wait while the guide speaks or after a wrong line: make PenInput check the listening shield, with a browser test (S) |
| free-draw | – / – / – | – | yes | no | good |  |
| free-letters | – / – / – | 9 | no | yes | judge | Three scribbles earn each letter and the 'all by yourself' finish (9 junk lines at L1): a counted third try should need some likeness and get a… (M) |
| greeting-card | – / – / – | – | no | yes | judge | Word buttons show only the written word and a tap picks at once: say the word on a first tap, pick on the second (S) |
| letter-partners | – / – / – | – | no | yes | judge | L2 and L3 no-model turns have no way on: give them the tries rule the word games have (S) |
| my-name | 3 / – / – | – | no | yes | judge | In Play, L1 is one tap on a card and one mark anywhere: require the line to start near the stroke and run along half of it (founder to decide what… (S) |
| print-lower-c | – / – / – | – | no | yes | judge | Corridor is 48 px on a 140 px letter: size it as a share of the letter so an oval is not a v and a blind zigzag is not a z, e or m (M) |
| print-lower-down | – / – / – | – | no | yes | judge | Every letter here starts with a straight down line: judge that it is straight (part of the shared corner judge) (L) |
| print-lower-humps | – / – / – | – | no | yes | judge | Corridor is 48 px on a 140 px letter: size it as a share of the letter so an oval is not a v and a blind zigzag is not a z, e or m (M) |
| print-lower-rest | – / – / – | – | no | yes | judge | Count the sharp turns of v (1), w (3), z (2): today an oval passes as v and a blind zigzag as z at every level (M) |
| print-upper-curves | – / – / – | – | no | yes | judge | C must stay open and O must close (a closed oval passes as C at every level); bowls of B, D, P, R must meet their stems (L) |
| print-upper-lines | – / – / – | – | no | yes | judge | Judge straight sides and L's corner; E and F need their strokes to meet (shared corner judge) (L) |
| print-upper-slants | – / – / – | – | no | yes | judge | Count the sharp turns of M (3), N (2), V (1), W (3), Z (2) and check the sides between are straight; A's two slants must meet at the top. Today… (L) |
| trace-numbers | – / – / – | – | no | yes | judge | Corners of 1, 2, 4, 5, 7 (rounded ones pass at every level); 0 and 8 must close (shared corner judge) (L) |
| trace-shapes | – / – / – | – | no | yes | judge | Check corners, straight sides and closedness for square and triangle, traced and with no model: today a circle 1.1 to 1.5 times the triangle's… (M) |
| warm-up-lines | – / – / – | – | no | yes | good | The drag does not wait while the guide speaks or after a wrong line: make PenInput check the listening shield, with a browser test (S) |
| write-words | – / – / – | – | no | yes | judge | L3 finishes on 6 scribbles in Easy or Hard and 2 marks in Play: a counted third try should need some likeness and should not move the level up (M) |
| dot-to-dot | 10 / 10 / 20 | 38 | yes | no | choices | Level is off by one (view passes 0, 1, 2 to a loader that counts from 1): levels play 10, 10, 20 dots and the top row (count by twos, a to z) is… (S) |

### calm-make-sort (24)

| Game | Answers L1 / L2 / L3 | Random taps to finish L1 | Question held | Hint teaches | Verdict | First change proposed |
|---|---|---|---|---|---|---|
| breathing | – / – / – | 1 | yes | no | good |  |
| calm-coloring | – / – / – | – | yes | no | good | Pass s.level + 1 at CalmColoringView.ts:29 so the 6 hardest pages can be reached (measured: levels 1 and 2 show the same pages, level 3 pages… (S) |
| calm-maze | 1 / 1 / 1 | 667 | yes | no | choices | Pass s.level + 1 at MazeTraceView.ts:37 so the generated mazes with real turnings are played (measured: the hardest row never is) (S) |
| coloring | – / – / – | – | yes | no | easier | Count a finished picture as the round, not each part (measured: the Hard page comes after 4 filled parts and the level cannot come back down) (S) |
| jigsaw | 4 / 9 / 16 | 32 | yes | no | good | Count a finished puzzle as the round, not each piece (measured: 8 clean pieces lead to the 16-piece puzzle with no outline) (S) |
| maze | 3 / 3 / – | 151 | yes | no | judge | Count reaching the present as the round, right first time only if the sled never entered the dead end (now every step, even backwards, is a clean… (S) |
| memory | 6 / 6 / 12 | 18 | yes | no | judge | Count a miss as a wrong try only when the first card's partner had already been seen (measured: a perfect-memory player has 37% of pairs scored as… (S) |
| rhythm | 1 / 1 / 1 | 8 | yes | no | easier | On the second miss flash the drum on each beat and accept tapping along; on the third accept the right number of taps (now nothing is ever shown… (M) |
| xylophone | 8 / 8 / 8 | 22 | yes | no | slow | After a wrong note hold the bars for the hint line, as other games do (the view skips the shared wrong-answer hold) (S) |
| build-house | – / 4 / 4 | 12 | no | no | slow | Ask each block and each place with hear, so the name is heard before a tap counts (S) |
| big-blocks | 4 / 4 / 4 | 24 | yes | yes | rework | Do not lock a block by itself on the right letter; judge when she rests or rings a bell (measured: mashing spells all 3 words in 24 taps with no… (M) |
| spin-blocks | 3 / 26 / 26 | 13.5 | yes | yes | rework | Do not lock a block by itself on the right letter; judge when she rests or rings a bell (measured: mashing spells all 3 words in 13.5 taps and… (M) |
| my-room | – / – / – | – | no | no | judge | Load the saved room at every level; now levels 2 and 3 start from the bare bed and done saves over the room she made (measured: four free visits… (M) |
| sticker-scene | – / – / – | – | yes | no | good |  |
| pattern | 3 / 3 / – | 9 | yes | yes | good | Say the row aloud on the first wrong try, not the third (the first two hints say 'Say the colors with me' and then say none) (S) |
| pattern-quilt | – / 4 / – | 107 | yes | no | judge | Count a finished quilt as the round (measured: 8 squares of a free quilt jump a child from level 1 to level 3, past the only level that asks anything) (S) |
| patterns | 3 / 4 / 4 | 9 | no | no | slow | Make the hint do what it says: name the beads in order up to the gap, as the Kwanzaa pattern game does (S) |
| leaf-sort | 2 / 3 / 4 | 18 | no | yes | choices | Start level 1 with 3 baskets; two is a coin flip a leaf (S) |
| season-sort | 2 / 4 / 4 | 18 | no | yes | choices | Start level 1 with 3 trees, not 2 (S) |
| shape-sort | 3 / 4 / 3 | 18 | yes | yes | good | Do not start the 8-second idle ring on the answer until she has tried once (S) |
| shell-sort | 2 / 3 / 5 | 18 | no | yes | choices | Start level 1 with 3 buckets and make level 2 an ordering of 3 (S) |
| snow-friend | 3 / 3 / 3 | 6 | no | yes | choices | From level 2 use 4 or 5 snowballs, so the first choice is not one in three (measured: 6 random taps finish the stack) (S) |
| decorate | 3 / 5 / – | 9 | no | yes | slow | Ask each ornament with hear; in Hard the colour is only spoken and only the first ask is held (S) |
| season-tree | – / – / 5 | – | no | no | good | Hard's refused piece gets one fixed line for the season: say what she picked and its season ('Mittens are for winter'), then the ask (S) |

### finds-holidays (21)

| Game | Answers L1 / L2 / L3 | Random taps to finish L1 | Question held | Hint teaches | Verdict | First change proposed |
|---|---|---|---|---|---|---|
| color-hunt | 8 / 8 / 8 | 12.2 | yes | no | judge | L3: two toys in every game belong in no bucket; picked up, the hint names a bucket that is not there and the view reads a missing card (likely… (S) |
| dreidel | 2 / 4 / – | 15.6 | no | yes | choices | Easy shows two cards and says which to tap: show all four cards, keep the spoken meaning (S) |
| gelt-hunt | 6 / 10 / 14 | 7.2 | yes | yes | choices | Only 1 thing in 6 is wrong at L1 (2 in 14 at L3): add more things that are not coins (S) |
| gingerbread | – / 4 / 4 | – | no | yes | good | A used shape is only faded and a second tap on it counts as a wrong try: stop it taking taps (S) |
| hanukkah-coloring | – / – / – | – | yes | no | good | A tap outside the picture is a wrong try with a soft wrong sound and stops the game counting as clean: say nothing and count nothing (S) |
| hanukkah-window | – / 9 / 9 | – | no | yes | slow | Candle step: wrong taps get no wait and no shown answer; use the shared wait and show rules (same work as menorah) (M) |
| harvest | 3 / 4 / – | 8.8 | no | yes | slow | Rounds 2 and 3 take taps 0.7 s before their question starts: ask each round with hear (S) |
| harvest-walk | 7 / 8 / 9 | 9.5 | yes | yes | judge | L2 and L3 say the kind and the basket as she picks a thing up, before she chooses: say only its name, keep the rest for after a wrong basket (S) |
| kinara | 7 / 7 / – | 47.1 | yes | yes | rework | Each day's line (the principle) is cut by the next tap after 0.7 s: hold it (S) |
| kwanzaa-table | – / – / 7 | – | no | no | easier | L1 and L2 are free play and L3 is seven Swahili names from seven buttons: make L2 a first naming level with three symbols (M) |
| latkes | 5 / 5 / – | 57.8 | no | yes | rework | The menu promises counting and no number is ever said: count the latkes aloud as they go in the pan and as they flip (S) |
| look-find | 4 / 6 / 8 | 10.2 | no | no | slow | Only the first thing is asked for aloud; after each find the next name is set as text and never said: say it and hold it with hear (S) |
| menorah | 9 / 9 / – | 66.5 | no | yes | slow | Wrong taps get no wait and nothing is ever pointed at (react path): move menorah, dreidel, latkes and the window's candle step to the shared wait… (M) |
| ornament-hunt | 7 / 10 / 10 | 9.5 | no | yes | judge | L3 asks for three or four and the basket closes itself at the number, so stopping is never tested: leave it open until she taps it to say that's… (M) |
| presents | 3 / 4 / – | 9.2 | yes | yes | good | Optional: three presents at Easy is thin; add a fourth after her first clean game (S) |
| scavenger-list | 5 / 5 / 5 | 6.2 | yes | no | choices | L1 has 5 things and 4 are on the list, so tapping everything finishes with one wrong try: show 7 or 8 things for a list of 4 (S) |
| shape-hunt | 3 / 4 / 4 | 11.9 | no | yes | slow | Rounds 2 on say the shape after taps are open: ask each round with hear (S) |
| shape-walk | 6 / 6 / 6 | 8.2 | yes | yes | slow | Do not ring the answer after 8 quiet seconds (S) |
| treasure-map | 4 / 4 / 8 | 10.0 | no | no | choices | L1 is one dig among four mounds (a first tap wins 1 game in 4): play three maps in a row before the star (M) |
| trim-tree | – / – / – | – | yes | no | good | Any five pieces give the star; the spoken wishes (star on top, red low, a garland pattern) are praised but not needed. If top, bottom and pattern… (M) |
| wreath-walk | 4 / 9 / 5 | 4.0 | no | yes | choices | L1 and L3 have nothing wrong on screen (random play finishes in exactly 4 and 5 taps): put unwanted things on the field at every level (S) |

## Things the plan must not trip over

These are for the grill (`inconsistency_risk_signals`).

1. **The decision of the same day.** `docs/decisions.md` (2026-12-25) records "they have to get it wrong three times before we're going to give them a hint". The new ask puts a teaching step before the answer. The plan must say what happens on tries 1, 2 and 3 and must not undo 1.1.2.
2. **Play mode was made loose on purpose.** `play.ts` says a stroke is never scored wrong. The founder now wants corners. The plan must say what Play keeps.
3. **Words that mean two things.** "Level" (L1 to L3) and "mode" (Easy, Hard, Play) are mixed in the code and in speech; "hint" means both the spoken line and the lit answer.
4. **New spoken lines.** A teaching hint for each game means many new lines. New lines need the recorded voice, not device speech, and the first download is at 54.97 MB of a 55.00 MB budget.
5. **Making games must stay free.** A rule such as "no game can be finished by random taps" would break the games with no wrong answer.
6. **A stricter judge can refuse a careful child.** The measured room is 10 to 15 px of wobble; past 20 px refusals start today.
7. **Nothing was checked on a tablet.** Every timing claim is read from code.
8. **Her saved levels.** Children already have levels that guessing gave them. The plan must say whether those are kept.
9. **Two wrong-try paths.** Any shared change made only in `feedback` misses the five `react` games.
10. **Tests that pin today's behaviour.** `tests/e2e/numbers.spec.ts:115-125` expects the ring after the third wrong try; unit tests pin the level tables.

## Not checked

- Anything on a real tablet or in a browser.
- Whether the how-to card's steps are spoken on a first open.
- How long each spoken line really is.
- On-device shape recognizers (t-099): no research was done here; the corner judge is planned as plain geometry first.
