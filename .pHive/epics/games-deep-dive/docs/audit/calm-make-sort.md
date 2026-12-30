# Calm, making and sorting: game audit

Family `calm-make-sort`, 23 games, read on branch `feat/games-deep-dive` (1.1.2 rules in place). Rubric: `RUBRIC.md` in this folder.

## How to read this

- **Measured** means a throwaway unit probe ran the real rule classes (1,000 seeded games a level, stopped at 4,000 taps). Its numbers are in `/pantheon/scratch/kids-learning-app/games-deep-dive/calm-make-sort-probe.txt`. The probe file is deleted.
- **Read** means taken from the code, not run. Nothing was run in a browser, so nothing about timing on a real tablet, sound, or how a picture looks was checked.
- Paths are short. Rules are under `src/core/activities/`, views under `src/scenes/activities/`, the shared panel is `src/scenes/activities/ActivityScene.ts` (written `ActivityScene.ts`). `worlds.ts`, `skills.ts`, `progress.ts`, `listen.ts`, `play.ts` are in `src/core/`. Spoken lines are in `content/lines/`. Each section gives the game's two full paths. In the maker games `board.ts`, `levels.ts`, `house.ts`, `room.ts`, `quilt.ts` and `steps.ts` are rules (`src/core/activities/maker/`); `layout.ts`, `stages.ts` and `DecorateEngine.ts` are view files (`src/scenes/activities/maker/`).
- "Random taps" is a child who taps any choice on screen, the same one again if it comes up. "Same tap" is the first choice shown, every time.
- Three ids in the task list are not the ids in the code: `decorate` is the game kind of activity `tree` (`worlds.ts:1292-1293`), `calm-maze` is activity `mazes`, `calm-coloring` is activity `coloring` in world `calm` (`worlds.ts:881-990`). `coloring` is one kind used by two places, Christmas and Kwanzaa (`worlds.ts:1331`, `worlds.ts:1596`).

How `calm-make-sort.json` fills its fields:

- `choices` is `null` for a level that does not exist (the five two-level games, and breathing) and for a level with no answer to choose.
- `eliminates` is true when trying each choice in turn reaches the answer at no cost.
- `randomTapsToFinish` is the measured mean at the first level that has a question (Easy for the two-level games). It is `null` where nothing was measured.
- `questionHeld` is true when every spoken question is held, even if the only one is in the opening.
- `playModeAcceptsAnything` is `null` where nothing is ever judged.

## What every game in this family shares

These hold for each game below unless its section says otherwise.

1. **Wrong tries climb one ladder.** First and second wrong try: a spoken hint. Third and later: the hint and the answer lit with a gold ring (`rules.ts:37`, `rules.ts:52`, `ActivityScene.ts:909-930`, `ActivityScene.ts:933`). Measured in decorate, pattern and patterns: the same wrong answer four times returns `say, say, show, show`.
2. **A wrong try costs nothing.** No point is lost, the round is not dealt again, the wrong choice stays where it was (`rules.ts:90`). So every game here with a choice can be finished by trying each choice in turn.
3. **"Wrong until it lights" always works.** After a wrong tap the next tap waits for the hint or 2.2 seconds, whichever ends first (`listen.ts:32`, `ActivityScene.ts:691-700`). Three wrong taps in about 4.5 seconds light the answer.
4. **The opening is held, later questions mostly are not.** Taps wait up to 12 seconds while the guide gives the opening line (`ActivityScene.ts:408-419`, `listen.ts:44`). After that, only a view that asks with `hear` holds taps (`ActivityScene.ts:733-737`). In this family only the two spelling-block games do; the rest ask with `say` or `sayChain` (`ActivityScene.ts:744`, `ActivityScene.ts:762`), which a tap can talk over.
5. **The idle ring gives the answer with no wrong try.** In the `numbers`, `woods`, `shore` and `maker` places a gold ring appears on the right answer after 8 seconds with nothing done (`ActivityScene.ts:974-982`). Here that is shape-sort, patterns, leaf-sort, season-sort, shell-sort, build-house, my-room and pattern-quilt. A child who waits is shown every answer. Read, not measured.
6. **Levels.** Up when 4 of the last 5 rounds were right first time, down when 3 of the last 5 needed the lit answer (`skills.ts:271`, `skills.ts:294`, `progress.ts:1466`). The new level shows the next time the game opens. Level 0 plays as Easy and the top level as Hard (`ActivityScene.ts:362-367`).
7. **Many games here count one piece as one round.** A maze step, a coloured part, a quilt square, a jigsaw piece each end a "round" (`right(true, …)` in the rules, then `ActivityScene.ts:1128`). Four of them move the child up. Measured with the real `Progress.recordRound`: one free quilt takes a new child from level 1 to level 3 after 8 squares; the same happens in calm-maze after 8 cells and jigsaw after 8 pieces; decorate, the Christmas maze and the holiday colouring page go from Easy to Hard after 4.
8. **Play mode** plays the same rules and never moves the level (`progress.ts:1471`). `play.ts:95-106` says music games are a free instrument in Play; xylophone does that, rhythm does not (measured, see both sections).
9. **Praise.** Right answer: a tap sound (a sparkle when a round ends) and the points star counts up (`ActivityScene.ts:909-930`). Where a view calls `praise`, one of four lines at random: "Yes!", "You got it!", "Great job!", "Hooray!" (`ActivityScene.ts:893-897`). Finish: "Good job! All done!", then "You're getting so good at this!" if the level went up, then the game's own closing line (`ActivityScene.ts:1049-1092`). None of the praise lines says what the child got right, except where a section quotes one.
10. **Three calm games look up the wrong level.** `calmLevel` takes a level counted from 1 (`calm/levels.ts:15`; `tests/unit/calm.test.ts:28-31` holds that). `CalmColoringView.ts:29`, `MazeTraceView.ts:37` and `MemoryView.ts:30` pass the panel's level, which counts from 0. Measured: panel levels 0 and 1 both play the first table row, panel level 2 (the top) plays the second row, and the third row is never played. The same folder's `XylophoneView.ts:32` and `RhythmView.ts:35` pass `s.level + 1` and `JigsawView.ts:80` indexes from 0, which are right.
11. **First open.** A three-step how-to card plays once per game (`ActivityScene.ts:432-436`). Not checked in detail. The guide button repeats the instruction at any time (`ActivityScene.ts:562-567`).

## Summary

| Game | Answers L1 / L2 / L3 | Random taps to finish L1 (measured mean) | Verdict |
| --- | --- | --- | --- |
| breathing | no wrong answer | 1 tap, then 40 seconds | good |
| calm-coloring | no wrong answer | not measured | good |
| calm-maze | one open way / one open way / never played | 667 on random squares | choices |
| coloring | no wrong answer | not measured | easier |
| jigsaw | 4 / 9 / 16 places | 32 drops | good |
| maze | 1 to 3 open squares | 151 beside the sled | judge |
| memory | 6 cards / 6 / 12 as played | 18 | judge |
| rhythm | any tap / 3 beats / 4 beats | 8 (L1 only) | easier |
| xylophone | 8 bars | 22 | slow |
| build-house | none / 4 / 4 then 6 places | 12 at L2 | slow |
| big-blocks | 4 letters a block | 24, no wrong try possible | rework |
| spin-blocks | 3 / 26 / 26 letters a block | 13.5, no wrong try possible | rework |
| my-room | no wrong answer at L1 | not measured | judge |
| sticker-scene | no wrong answer | not measured | good |
| pattern | 3 / 3 | 9 | good |
| pattern-quilt | none / 4 / none | 107 | judge |
| patterns | 3 / 4 / 4 (one round of 2) | 9 | slow |
| leaf-sort | 2 / 3 / 4 baskets | 18 | choices |
| season-sort | 2 / 4 / 4 trees | 18 | choices |
| shape-sort | 3 / 4 / 3 holes | 18 drops | good |
| shell-sort | 2 / 3 / 5 buckets | 18 | choices |
| snow-friend | 3 falling to 1 / same / same plus a 2-way question | 6 | choices |
| decorate | 3 / 5 | 9 | slow |

---

## breathing

Rules `src/core/activities/calm/breathing.ts`, view `src/scenes/activities/calm/BreathingView.ts`. Place: calm, music pond. One level. No right answer, so rows 1, 9, 10 and a verdict.

1. **Ask.** "Let's breathe with Nubbin. Tap the balloon to start." (`content/lines/calm.json:53`). She taps a 340 px balloon once (`BreathingView.ts:45`, `BreathingView.ts:76`). The balloon then grows for 3.5 seconds on "Breathe in." and shrinks for 4.5 seconds on "And out." (`BreathingView.ts:86`, `BreathingView.ts:105`, `src/core/tune.ts:173`). Five breaths by default, 3 or 10 from the grown-up setting (`tune.ts:175`, `breathing.ts:22`). Five breaths take 40 seconds. Taps during the breathing do nothing (`breathing.ts:26-33`).
9. **Too hard for 3 to 4?** No. One tap, then nothing can go wrong. 40 seconds of watching is long for a three-year-old; the 3-breath setting is 24 seconds.
10. **Praise.** A dot fills for each breath (`BreathingView.ts:109`). End: "Lovely slow breathing. How does your body feel now?" (`BreathingView.ts:115`, `calm.json:56`).
11. **Verdict: `good`.** No change needed.

## calm-coloring

Rules `src/core/activities/calm/coloring.ts`, view `src/scenes/activities/calm/CalmColoringView.ts`. Place: calm (activity id `coloring`). Three levels in the table. No right answer, so rows 1, 9, 10 and a verdict.

1. **Ask.** "Pick a crayon, then tap a part of the picture to color it in." (`calm.json:4`). Ten crayons on 96 px buttons (`calm/pages.ts:19`, `CalmColoringView.ts:38`). A tap on a part fills it; a filled part can be filled again in another colour (`coloring.ts:67-75`). When every part has a colour the picture is saved and the next page comes: "A new page! What colors will you use?" (`CalmColoringView.ts:111`, `CalmColoringView.ts:133`). A tap on the picture before any crayon is ignored by the rules and the guide says "First pick a crayon from the box." (`coloring.ts:69`, `CalmColoringView.ts:119`).
9. **Too hard for 3 to 4?** No, as played. Measured page sizes: level 1 has 7 pages of 3 to 6 parts, smallest part 100 to 160 px; level 2 has 7 pages of 8 to 10 parts, smallest 80 px; level 3 has 6 pages of 11 to 13 parts, smallest 64 to 70 px (`content/calm/levels.json`). Because of the level lookup (shared point 10) panel levels 1 and 2 both show the level 1 pages and the level 3 pages are never shown (measured).
10. **Praise.** A sparkle and a saved picture per page; end line "You colored a whole picture! Every color you chose made it yours." (`CalmColoringView.ts:134`, `calm.json:7`).
11. **Verdict: `good`.**
    - Pass `s.level + 1` at `CalmColoringView.ts:29` so the 6 hardest pages can be reached. S.

## calm-maze

Rules `src/core/activities/calm/trace.ts`, view `src/scenes/activities/calm/MazeTraceView.ts`. Place: calm (activity id `mazes`). Skill: planning.

1. **Ask.** "Draw a line with your finger to help Nubbin reach a friend." (`calm.json:18`). She drags from Nubbin through open squares, or taps the square beside the line's end to grow it by one (`MazeTraceView.ts:119-132`). Two mazes a game (`trace.ts:85`, `trace.ts:120`).
2. **Answers on screen.** As played (shared point 10): panel levels 1 and 2 give a 5×3 maze (squares 173 px) and a 4×4 (130 px); panel level 3 gives 8×3 (125 px) and 8×5 (104 px). The level 3 row, a generated 15×7 maze with 66 px squares, is never played (measured). The hand-drawn mazes in the first two rows are one corridor each with no side turnings (read from `content/calm/levels.json`), so at every square there is one open way forward.
3. **After a wrong try.** Touching a wall, or an open square not beside the line's end, is a wrong try (`trace.ts:112`). The drag stops (`MazeTraceView.ts:143`), the line stays, and taps wait 2.2 seconds. Nothing is lost. Dragging back over the last square takes it off the line at no cost (`trace.ts:107`).
4. **Know-nothing finish.** (a) Same tap: does nothing after the first. (b) Random squares, measured: mean 667 taps, worst 3,395, for the two first-row mazes; 882 of 1,000 games not finished in 4,000 taps on the second row. (c) Fast taps: the opening is held; there is no later question. (d) Scribble: a finger dragged around the board grows the line wherever it meets the open square beside the end, and each wall touch stops it for 2.2 seconds. With no side turnings the line can only grow the right way, so a scribble finishes it. Not measured. Wrong-until-lit: every third wall touch lights the next square (`MazeTraceView.ts:166`), and the ladder starts again after each square because each square ends a round (`trace.ts:114-116`).
5. **Listening.** `calm.mazes.intro`, held by the opening. Not pictured beyond the how-to card. No other question.
6. **Help.** First and second wall touch: "That is a wall. Find the open path." (`MazeTraceView.ts:162`, `calm.json:19`). Third: the same line and a ring on the next square of the way (`MazeTraceView.ts:166`). The line says what a wall is; it does not teach looking ahead.
7. **Judging.** Right: each new open square beside the end of the line (`trace.ts:113-116`). No wrong move passes. A right move is refused when the finger skips a square (it counts as a wrong try, `trace.ts:112`), which a fast drag can do on the 104 px squares. Not measured. Play mode: the same.
8. **Levels.** Bigger mazes with smaller squares. Up after 4 clean squares of 5: measured, 12 clean squares take a new child from level 1 to level 3 inside the first game. Because the lookup is off by one she then plays the second row, and the hardest row never comes.
9. **Too hard for 3 to 4?** No. As played it is a corridor to follow.
10. **Praise.** A tap sound per square. Between mazes "You found the way! Here is a new maze." (`MazeTraceView.ts:181`, `calm.json:20`). End: "You found the way through every maze! Good planning." (`MazeTraceView.ts:178`, `calm.json:21`). The planning praise is given for a corridor with no choice in it.
11. **Verdict: `choices`.** The game claims planning and the mazes a child can reach have no wrong turn to plan around.
    - Pass `s.level + 1` at `MazeTraceView.ts:37` so the generated mazes with real turnings are played. S.
    - Give the first-row mazes one short dead end each, so level 1 has a choice. S.
    - Count a finished maze as the round, not each square, so one clean game does not jump two levels. S.

## coloring

Rules `src/core/activities/coloring.ts`, view `src/scenes/activities/ColoringView.ts`. Places: Christmas and Kwanzaa (`worlds.ts:1331`, `worlds.ts:1596`; the view picks the page by place at `ColoringView.ts:51`). Two levels. No right answer, so rows 1, 9, 10 and a verdict.

1. **Ask.** Christmas: "Coloring time! Tap a crayon, then tap the picture." (`christmas.json:34`). Kwanzaa: "Coloring time! The kinara candles are red, black and green. Tap a crayon, then the picture." (`kwanzaa.json:32`). She taps a crayon (90×110 px, `ColoringView.ts:65`), then parts of the picture. Any colour is accepted on any part (`coloring.ts:160-166`). The game ends when every part is filled (`ColoringView.ts:141`). One thing is judged: a tap on the picture with no crayon picked is a wrong try (`coloring.ts:163`), with the hint "Pick a crayon first, then tap the picture." and, on the third, a ring on the first four crayons (`ColoringView.ts:136`).
9. **Too hard for 3 to 4?** Easy, no: 5 parts, smallest 52 page px (Christmas) and 56 (Kwanzaa), drawn at about 0.86 of that (`coloring.ts:41`, `coloring.ts:87`, `ColoringView.ts:36`). Hard, yes for small fingers: Christmas has 11 parts with ornaments about 38 px across on screen and a ribbon about 21 px wide (`coloring.ts:48-58`); Kwanzaa has 14 parts with candles about 34 px wide (`coloring.ts:100`). Each filled part is a clean round, so, measured, a new child is on the Hard page after 4 parts, that is from her second picture on. The level cannot come back down, because a missed tap on a tiny part is not a wrong try and only wrong tries move a child down (`skills.ts:294`). Whether a near miss fills the part beside it was not checked.
10. **Praise.** A tap sound per part. End lines are facts, not praise for the picture: "Beautiful! In some places, like Australia, Christmas comes in summer!" (`christmas.json:36`); "What a beautiful picture! Kwanzaa runs from December 26 to January 1." (`kwanzaa.json:34`).
11. **Verdict: `easier`.** Easy is fine; the Hard page arrives after four taps and its parts are too small.
    - Count a finished picture as the round, not each part, so Hard is not reached inside the first picture. S.
    - Give the small Hard parts (ornaments, ribbon, candles) a tap area of at least 64 px. S.

## jigsaw

Rules `src/core/activities/calm/jigsaw.ts`, view `src/scenes/activities/calm/JigsawView.ts`. Place: calm. Skill: spatial.

1. **Ask.** "Drag each piece to its place in the picture. It snaps in when it's close." (`calm.json:58`). She drags a loose piece to the board, or taps a piece and then taps the board (`JigsawView.ts:192`, `JigsawView.ts:203`). Half the time the picture is one she saved herself (`JigsawView.ts:111`).
2. **Answers on screen.** Level 1: 2×2, 4 places, with the picture's outline on the board. Level 2: 3×3, 9 places, outline. Level 3: 4×4, 16 places, no outline (`jigsaw.ts:27-30`, `JigsawView.ts:145`).
3. **After a wrong try.** A piece let go on the board away from its place is a wrong try and goes back; a piece let go off the board just stays there, no cost (`jigsaw.ts:98-109`). Placed pieces stay. Ladder as shared.
4. **Know-nothing finish.** (a) Same tap: not checked. (b) Random drops on the board, measured: level 1 mean 32, worst 149; level 2 mean 159; level 3 mean 504. (c) Fast taps: opening held; no later question. (d) Scribble: needs a pick-up and a let-go near the right place, so it does not finish by itself. Wrong-until-lit works: the third wrong drop lights where the piece goes (`JigsawView.ts:219`), about 4 drops a piece.
5. **Listening.** One opening line, held. The task is shown by the board itself.
6. **Help.** First and second wrong drop: "That piece goes in another place. Try again." (`JigsawView.ts:216`, `calm.json:60`). Third: the same and a ring on the piece's place (`JigsawView.ts:219`). The line teaches nothing; the outline on levels 1 and 2 is the only thing that shows where a piece goes.
7. **Judging.** A piece snaps when its middle is within 0.4 of a square of its place (`jigsaw.ts:40`, `jigsaw.ts:102`). Measured: 96 px at level 1, 64 px at level 2, 48 px at level 3; one piece's snap circle is 12.6%, 5.6% and 3.1% of the board. No wrong place passes. Play mode: the same.
8. **Levels.** More pieces, then no outline. Each piece is a round: measured, 4 clean pieces then 4 more take a new child from level 1 to level 3, so her third puzzle can be 16 pieces with no outline.
9. **Too hard for 3 to 4?** Level 1 no. Level 3 (16 pieces, no outline, 48 px snap) yes, and a child who does two small puzzles cleanly is sent there.
10. **Praise.** A tap sound and a snap per piece. End: "You finished the puzzle! What a lovely picture." (`JigsawView.ts:235`, `calm.json:61`).
11. **Verdict: `good`.**
    - Count a finished puzzle as the round, not each piece, so the climb to 16 pieces takes several puzzles. S.

## maze

Rules `src/core/activities/maze.ts`, view `src/scenes/activities/MazeView.ts`. Place: Christmas (`worlds.ts:1322`). Two levels. Skill: planning.

1. **Ask.** "Help the sled find the present! Tap the snow next to the sled." (`christmas.json:31`, `MazeView.ts:71`). She taps an open square beside the sled, or drags the sled (`MazeView.ts:56`).
2. **Answers on screen.** Easy: 6×4 board, 130 px squares, 8 steps to the present, one short dead end (`maze.ts:20`, `MazeView.ts:24`). Hard: 8×5, 104 px squares, 10 steps, one long dead-end loop (`maze.ts:26`). At any moment 1 to 3 squares beside the sled are open.
3. **After a wrong try.** A tap on a tree or on a square not beside the sled is a wrong try (`maze.ts:127-129`): the sled shakes and stays (`MazeView.ts:104`). A drag onto a tree is not a wrong try: "Dragging only ever moves to an open neighbour; it never scolds" (`MazeView.ts:63`). Nothing is lost.
4. **Know-nothing finish.** (a) Same tap: does nothing after the first. (b) Measured. Random squares anywhere: Easy mean 906 taps (4 of 1,000 not finished in 4,000), Hard mean 2,611 (383 of 1,000 not finished). Random squares beside the sled only: Easy mean 151, worst 981; Hard mean 464 (3 not finished). (c) Fast taps: opening held; no later question. (d) Scribble: a finger dragged around the board walks the sled through every open square it crosses, with no wrong try; not measured. Wrong-until-lit: the third wrong tap lights the next square on the way (`MazeView.ts:99`) and the ladder starts again after every step, so about 4 taps a step, 32 for Easy. Read, not measured.
5. **Listening.** `christmas.maze.intro` in the opening, held. The sled and the present are on the board. No other question.
6. **Help.** First and second: "The sled can't go through trees. Tap the snow right next to it." (`MazeView.ts:95`, `christmas.json:32`). Third: the same and a ring on the next square (`MazeView.ts:99`). The line explains the rule of the game, which helps; nothing teaches looking for the dead end.
7. **Judging.** Right: any move to an open square beside the sled, forwards, backwards or into the dead end, and each one is scored as a round done right first time (`maze.ts:134`). So wandering up and down scores as perfect play. Play mode: the same.
8. **Levels.** Easy to Hard is a bigger board with a longer dead end. Measured: a new child is at Hard after 4 steps, halfway through her first Easy maze, whichever way the steps went.
9. **Too hard for 3 to 4?** Easy no. Hard is fair for a four-year-old with help; a three-year-old will reach it after one game without having shown anything.
10. **Praise.** A tap sound per step. End: "Whee! The sled found the present!" (`MazeView.ts:113`, `christmas.json:33`).
11. **Verdict: `judge`.**
    - Count reaching the present as the round, and call it "first" only when the sled never entered the dead end. S.
    - On the third wrong tap light the whole way to the present for a moment, not one square, so the help shows the route. S.

## memory

Rules `src/core/activities/calm/memory.ts`, view `src/scenes/activities/calm/MemoryView.ts`. Place: calm. Skill: matching.

1. **Ask.** "Turn over two cards. Can you find two that match?" (`calm.json:30`). She taps two face-down cards.
2. **Answers on screen.** Table: 6, 12, 16 cards (`content/calm/levels.json`). As played (shared point 10, measured): panel levels 1 and 2 have 6 cards, panel level 3 has 12, and 16 is never dealt. Cards are 146×226 px.
3. **After a wrong try.** Two cards that differ are a wrong try (`memory.ts:74-77`). Both stay face up for 1.2 seconds, then turn back (`MemoryView.ts:16`). Nothing is lost and no card moves. Matched pairs stay face up and are no longer tappable (`memory.ts:68`), so the board shrinks.
4. **Know-nothing finish.** (a) Same tap: a face-up card is ignored, so no. (b) Random face-down cards with no memory, measured: 6 cards mean 18 taps, worst 82; 12 cards mean 73; 16 cards mean 125. (c) Fast taps: opening held; no later question. (d) Scribble: the same as random taps. Wrong-until-lit: the third miss lights a whole pair (`MemoryView.ts:111-120`), and the ladder starts again after each pair, so every pair can be had with three misses.
5. **Listening.** `calm.memory.intro`, held by the opening. Pictures only on the cards.
6. **Help.** First and second miss: "Not a match. Remember where they are!" (`MemoryView.ts:105`, `calm.json:31`). Third: the partner of the open card, or a whole face-down pair, is lit (`memory.ts:61-65`). The line names the strategy, which is real teaching; the lit pair is the answer.
7. **Judging.** A match is two cards with the same picture (`memory.ts:74`). The fault is the other way: turning over two cards she has never seen and finding they differ is scored as a wrong try, though no one could have known. Measured with a player of perfect memory: only 63% of pairs are scored right first time on 6 cards (64% on 12, 65% on 16); 37% count as a miss. Since moving up needs 4 of 5 right first time, a perfect player is held back by luck.
8. **Levels.** More cards. Up and down as shared, with the fault in row 7 and the lookup in shared point 10.
9. **Too hard for 3 to 4?** No at 6 cards. 12 is fair for four.
10. **Praise.** "A match! They are the same." on each pair (`MemoryView.ts:129`, `calm.json:32`), which says what she did. End: "You found every pair! What a good memory." (`calm.json:33`).
11. **Verdict: `judge`.**
    - Count a miss as a wrong try only when the partner of the first card had already been seen. S.
    - Pass `s.level + 1` at `MemoryView.ts:30` so the levels are 6, 12, 16. S.

## rhythm

Rules `src/core/activities/calm/rhythm.ts`, view `src/scenes/activities/calm/RhythmView.ts`. Place: calm, music pond. Skill: music.

1. **Ask.** Level 1: "Tap the drum with the frog. Boom, boom, boom!" (`calm.json:48`): 8 taps on a 300 px drum, any timing (`rhythm.ts:75`, `RhythmView.ts:51`). Levels 2 and 3: "Listen to the drum, then tap the same beats." (`calm.json:49`): the frog plays a pattern, she taps it back. A listen button plays it again (`RhythmView.ts:59`).
2. **Answers on screen.** One drum. Level 2: 3 even beats, 4 rounds. Level 3: 4 beats, long and short, 3 rounds (`rhythm.ts:18`, `rhythm.ts:49`).
3. **After a wrong try.** A copy that does not match is a wrong try (`rhythm.ts:81-84`). The guide says "Listen once more, then tap along with me." and the pattern plays again (`RhythmView.ts:158-161`). The view does not use the shared wrong-answer path, so there is no 2.2 second hold and nothing is ever lit. Nothing is lost.
4. **Know-nothing finish.** (a) Same tap: level 1 always finishes in 8 taps (measured, 1,000 of 1,000). (b) and (d) Random or scribbled tapping at levels 2 and 3: measured with evenly spaced taps, level 2 passes only when the gaps are 450 to 950 ms (no round won at 400 ms or less, or at 1,000 ms or more); level 3 was never passed by even tapping at any speed. Fast mashing fails every round. (c) Fast taps: taps while the frog is playing are not judged (`RhythmView.ts:153`), so the question cannot be cut short.
5. **Listening.** The pattern is played as sound and is the question. It is not held with `hear`, but taps during it are not judged. Whether the beats are also shown as marks was not checked.
6. **Help.** Every miss: the same line and the pattern again. The ladder returns `say, say, show, show, show` for five misses (measured) and the view does nothing with `show`. The line says "tap along with me", but tapping along is not judged, only the copy afterwards. Nothing teaches long and short.
7. **Judging.** `matchRhythm` compares each gap with the pattern: at normal speed a beat is 700 ms and a gap may be off by 250 ms; at slow speed 1,000 ms and 350 ms (`tune.ts:75`, `tune.ts:92-93`). Right refused: a child with the right number of beats and the right feel but a quick hand is refused every time. Wrong passed: at level 1 any 8 taps. Play mode is not free play (measured: `free` is false in Play at level 2), though `play.ts:95-106` says music games are.
8. **Levels.** Free taps, then 3 even beats, then 4 uneven beats. Level 1 is 8 taps, and whether those 8 count as rounds was not measured. A child who cannot keep time at level 2 never ends a round: there is no skip and no easier step inside the game, and the level only drops after three rounds that end on the lit answer, which never come because no round ends. She has to leave by the home button. Read, not run.
9. **Too hard for 3 to 4?** Yes at levels 2 and 3. Keeping gaps inside a quarter of a second is beyond most three-year-olds, and long against short beats is a five-to-six skill.
10. **Praise.** One of the four shared lines after a round (`RhythmView.ts:175`). End: "You kept the beat! Music has a beat, like your heart." (`RhythmView.ts:171`, `calm.json:51`).
11. **Verdict: `easier`.**
    - On the second miss, play the pattern with the drum flashing on each beat and accept tapping along with it; on the third, accept the right number of taps. M.
    - Make Play mode a free drum, as `play.ts` already says it is. S.
    - At level 2 judge the count of taps and a loose pace only (any even gaps from 300 to 1,200 ms). S.

## xylophone

Rules `src/core/activities/calm/xylophone.ts`, view `src/scenes/activities/calm/XylophoneView.ts`. Place: calm, music pond. Skill: music.

1. **Ask.** Level 1 and Play: play every one of the 8 bars once, in any order (`xylophone.ts:40`). Levels 2 and 3: the guide plays a short tune and she taps the same bars back; a listen button plays it again (`XylophoneView.ts:51`, `XylophoneView.ts:70`).
2. **Answers on screen.** 8 bars at every level. Level 2: tunes of 2 notes, 4 rounds. Level 3: 4 notes, 3 rounds (`xylophone.ts:58`).
3. **After a wrong try.** A wrong bar still sounds its note, then the guide says "Not that one. Listen, and try that note again." (`XylophoneView.ts:108-110`, `calm.json:39`). The view does not use the shared wrong-answer path, so there is no "oops" sound and no 2.2 second hold. The tune's place is kept. Nothing is lost.
4. **Know-nothing finish.** (a) Same tap: never (measured, 1,000 of 1,000 at level 1; a bar already played is ignored, `xylophone.ts:70`). (b) Random bars, measured: level 1 mean 22 taps, worst 67; level 2 mean 63; level 3 mean 96. (c) Fast taps: taps while the tune plays sound a note and are not judged (`XylophoneView.ts:103`). (d) Scribble: a finger run along the bars plays them all, which finishes level 1 and, since there is no hold after a wrong note, soon reaches the lit bar at levels 2 and 3. Wrong-until-lit: from the third wrong note the next bar is lit (`XylophoneView.ts:113`).
5. **Listening.** The tune is the question. It can be heard again from the listen button. Whether the bars light as the tune plays was not checked.
6. **Help.** First and second wrong note: "Not that one. Listen, and try that note again." Third: the same and a ring on the right bar (`XylophoneView.ts:113`). The ring gives the answer; nothing says "higher" or "lower".
7. **Judging.** The right bar is the next note of the tune (`xylophone.ts:73-83`). No wrong bar passes. Play mode at any level is free play (measured: `free` is true in Play at level 3), which is what `play.ts:95-106` says.
8. **Levels.** Free, then 2 notes, then 4 notes. Up and down as shared. How many rounds level 1 records was not measured.
9. **Too hard for 3 to 4?** Level 1 no. Copying 2 notes out of 8 bars by ear is hard at three or four unless the bars light during the tune (not checked); 4 notes is a five-and-up task.
10. **Praise.** Each bar rings and dips. One of the four shared lines after a tune (`XylophoneView.ts:129`). A finish line at the end (`XylophoneView.ts:125`).
11. **Verdict: `slow`.**
    - After a wrong note hold the bars for the hint line, as every other game does, so a run of the finger does not reach the lit bar in a second. S.
    - On the first wrong note play the tune again with each bar lighting, before lighting the answer. S.

## build-house

Rules `src/core/activities/maker/house.ts`, view `src/scenes/activities/maker/BlockHouseView.ts`, then the shared decorating board `src/scenes/activities/maker/DecorateEngine.ts`. Place: maker. Skill: shapes, also position words.

1. **Ask.** Level 1: no question. "Let's build a house! Add windows, a door, a chimney and a garden from the tray." (`maker.json:226`), then 5 pieces and the green done button (`board.ts:38`, `DecorateEngine.ts:459`). Level 2: a picture card of 3 blocks, and for each one "Which block is the square? Tap it." (`BlockHouseView.ts:69`, `BlockHouseView.ts:122`), then free decorating. Level 3: the card, then 2 position steps such as "Where does the door go? Under the round window. Tap there." (`house.ts:46-52`, `house.ts:61-64`), then free decorating.
2. **Answers on screen.** Level 1: none. Level 2: 4 block buttons of 96 px for each of 3 blocks (`BlockHouseView.ts:92`). Level 3: the same, then 6 places on the house for each of 2 steps (`house.ts:35`, `BlockHouseView.ts:136-139`). Whether the 6 places are marked on screen was not checked: the house drawing has the round window (`maker/stages.ts:194-195`) but no marker for the places was found.
3. **After a wrong try.** The wrong block or place stays; nothing is lost (`house.ts:123-136`). Ladder as shared.
4. **Know-nothing finish.** (a) Same tap: not checked. (b) Random taps, measured: level 2 mean 12 (3 blocks × 4), worst 38; level 3 mean 24, worst 59; then 5 pieces and done. (c) Fast taps: the opening is held; each later block is asked with `say` (`BlockHouseView.ts:122`), so a tap counts while the guide is still naming the block. (d) Scribble: the same as random taps on the block buttons. Waiting works too: the idle ring lights the right block after 8 seconds (shared point 5).
5. **Listening.** `maker.block-house.card`, then `maker.block-house.block.<shape>` for each block, then `maker.block-house.goal.<step>`. Only the opening is held. The block's name is spoken, so the picture card is not needed to answer; the card pictures the same thing for a child who looks.
6. **Help.** First and second wrong block: "Look at the card again. Which block comes next, going up?" (`BlockHouseView.ts:111`, `maker.json:244`). Third: the same and a ring on the right block (`BlockHouseView.ts:114`). Wrong place: "Listen again, and tap where it goes." and then a ring (`BlockHouseView.ts:157-158`). Neither says what a square or "under" is. The Christmas gingerbread house has lines that do ("A triangle has three sides and three corners.", `maker.json:61`); this game does not use them.
7. **Judging.** Right is the named block and the one place for the step (`house.ts:125-136`). No wrong answer passes. Play mode: the same.
8. **Levels.** Free, then the card, then the card and position words. The free game records a round when she taps done (`BlockHouseView.ts:191`), so four free visits move a new child to level 2 without a question. Read; the same thing is measured for my-room.
9. **Too hard for 3 to 4?** No for the blocks. "Under the round window" and "on the left wall" are hard at three; left and right are not secure until five or six, and two of the five steps are left and right (`house.ts:48-49`).
10. **Praise.** One of the four shared lines per block (`BlockHouseView.ts:126`); "You built the house from the card!" (`BlockHouseView.ts:131`); end: "What a lovely house! Windows, a door and a garden." (`maker.json:271`).
11. **Verdict: `slow`.**
    - Ask each block and each place with `hear`, so the name is heard before a tap counts. S.
    - Use the teaching lines the gingerbread house already has for the first wrong block ("A square has four sides, all the same length."). S.
    - Do not start the idle ring until she has tried once (shared by eight games). S.

## big-blocks

Rules `src/core/activities/letters/big-blocks.ts` (it reuses `letters/spin-blocks.ts`), view `src/scenes/activities/letters/SpinBlocksView.ts`. Place: letters, block bridge (`worlds.ts:384`). Skill: spelling words with blends.

1. **Ask.** "Bigger words! Spin each block to spell the word." (`letters.json:228`). A picture and, on level 1, the word on a sign. Each tap on a block turns it to its next letter (`SpinBlocksView.ts:157`). Three words a game.
2. **Answers on screen.** One block per letter, 4 letters on each block at every level (`content/letters/levels.json`, `big-blocks.ts:20-24`). Level 1: 4-letter words, the word stays on the sign. Level 2: 4-letter words, the sign hides after a 3.5 second peek. Level 3: 5-letter words, peek (`SpinBlocksView.ts:20`, `SpinBlocksView.ts:250`). 7 four-letter and 3 five-letter words in the list.
3. **After a wrong try.** The only wrong try is leaving a block resting on a wrong letter for 2.2 seconds (`SpinBlocksView.ts:18`, `spin-blocks.ts:112-115`). The block stays where it is. Nothing is lost.
4. **Know-nothing finish.** The moment the right letter comes up, the block locks itself, lights and says the letter (`spin-blocks.ts:102`, `SpinBlocksView.ts:194`). So tapping a block until it stops, then the next one, spells every word with no wrong try at all. Measured, mashing: level 1 mean 24 taps for the 3 words, worst 33; level 2 the same; level 3 mean 30, worst 41. (a) Tapping only the first block never finishes (measured for spin-blocks, 1,000 of 1,000), because it locks and the others are untouched. (b) Random blocks: the same numbers as mashing. (c) Fast taps: each new word is asked with `hear` and held (`SpinBlocksView.ts:244`). (d) Scribble: a hand patted across the blocks is the mash.
5. **Listening.** The picture says the word when tapped (`SpinBlocksView.ts:100`); each new word is held with `hear`. Pictured, and on level 1 written.
6. **Help.** A rest on a wrong letter: first and second, the letter's sound and "Look at the word on the sign. That letter glows."; the letter on the sign lights (`SpinBlocksView.ts:208-213`). Third: the ladder's lit answer. This does teach (it ties a sound to a letter), but a child who mashes never hears it.
7. **Judging.** Right is the right letter showing, and the block decides that for her: she never has to stop on it. So a right answer is given to a child who did not choose it. Play mode: the same.
8. **Levels.** Longer words and a hidden sign. Mashing is scored as right first time for every word. Measured for spin-blocks: a new child who only mashes is at level 2 after 4 words and level 3 after 8.
9. **Too hard for 3 to 4?** As a spelling task, yes: four- and five-letter words with blends are a six-year-old's work. As built it cannot be failed.
10. **Praise.** Each locked block says its letter name; the word is said when spelled (`SpinBlocksView.ts:232`); a finish line (`SpinBlocksView.ts:238`).
11. **Verdict: `rework`.** It claims spelling and rewards tapping.
    - Do not lock a block by itself: let her turn it and judge the word when she rests (or taps a "done" bell), so stopping on the right letter is her choice. M.
    - A block that is turned past its right letter counts as a wrong try for the level, so mashing does not move her up. S.

## spin-blocks

Rules `src/core/activities/letters/spin-blocks.ts`, view `src/scenes/activities/letters/SpinBlocksView.ts`. Place: letters, block bridge (`worlds.ts:333`). Skill: spelling three-letter words.

1. **Ask.** A picture and a three-letter word; three blocks. Each tap turns a block to its next letter (`SpinBlocksView.ts:60`, `SpinBlocksView.ts:157`). Three words a game.
2. **Answers on screen.** Level 1: 3 letters on each block, word on the sign. Level 2: all 26 letters on each block, turning both ways, word on the sign. Level 3: 26 letters, the sign hides after a 3.5 second peek (`content/letters/levels.json`, `spin-blocks.ts:48`, `SpinBlocksView.ts:80`, `SpinBlocksView.ts:250`). A block never starts on its right letter (`spin-blocks.ts:63`).
3. **After a wrong try.** As big-blocks: the only wrong try is a 2.2 second rest on a wrong letter (`spin-blocks.ts:112-115`). Nothing is lost.
4. **Know-nothing finish.** Blocks lock themselves on the right letter (`spin-blocks.ts:102`). Measured, mashing each block until it stops: level 1 mean 13.5 taps for the 3 words, worst 18; levels 2 and 3 mean 117, worst 178, all with no wrong try. (a) Only the first block: never finishes (measured, 1,000 of 1,000). (b) A random unlocked block each tap: the same numbers. (c) Fast taps: each new word is held with `hear` (`SpinBlocksView.ts:244`). (d) Scribble: the mash.
5. **Listening.** The picture says the word (`SpinBlocksView.ts:100`); new words are held. Pictured and, on levels 1 and 2, written.
6. **Help.** As big-blocks: the letter's sound, then "Look at the word on the sign. That letter glows." with the sign's letter lit (`SpinBlocksView.ts:208-213`, `letters.json:61-66`). It teaches, for a child who rests on a letter.
7. **Judging.** As big-blocks: the block chooses for her. Play mode: the same.
8. **Levels.** 3 letters, then 26, then 26 with the word hidden. Measured: a new child who mashes three games is at level 2 after 4 words and level 3 after 8 (`0,0,0,1,1,1,1,2,2`).
9. **Too hard for 3 to 4?** Level 1 with the word on the sign is letter matching, fine at four. 26 letters a block is a long turn for anyone (13 taps a block on average).
10. **Praise.** The letter name on each lock (`SpinBlocksView.ts:194`), the word when spelled (`SpinBlocksView.ts:232`), a finish line (`SpinBlocksView.ts:238`).
11. **Verdict: `rework`.**
    - Same change as big-blocks: no self-locking; judge when she rests or rings a bell. M (one change serves both games).
    - At levels 2 and 3 put 5 or 6 letters on a block, not 26, so the work is choosing and not turning. S.

## my-room

Rules `src/core/activities/maker/room.ts`, view `src/scenes/activities/maker/MyRoomView.ts`, on the shared decorating board. Place: maker. Skill: making, also position words. Level 1 has no right answer, so rows 1, 9, 10 and a verdict, with a note on levels 2 and 3.

1. **Ask.** Level 1: "This is your room! Drag in a rug, a lamp, shelves and pets to make it cozy." (`maker.json:274`), or "Welcome back to your room! Move things or add more." when a saved room is loaded. Any 5 pieces, then the green done button (`board.ts:38`, `board.ts:77`). The room is saved and shows through a window at home (`MyRoomView.ts:59`). Levels 2 and 3 add 1 and 3 spoken directions first, such as "Put the lamp next to the bed." and "Now put the cat on the rug." (`room.ts:60-67`, `MyRoomView.ts:64-79`).
9. **Too hard for 3 to 4?** Level 1 no. The directions are fair for four but the judging is tight. Measured share of the room that counts as right: lamp next to the bed 22%, rug under the bed 11%, shelf above the bed 17%, cat on the rug 13%, dog next to the lamp 25% (`room.ts:42`, `room.ts:145-151`). A rug dropped on the bed itself is refused (measured): "under the bed" means on the floor 20 to 150 px below it. A child who slides the rug under the bed the way a real rug goes is told "Not quite there. Listen again." (`MyRoomView.ts:51`). The third miss lights the place.
10. **Praise.** "You did it, just like I asked!" after a direction (`maker.json:22`). End: "What a cozy room! Look for it through Nubbin's window in the hub." (`maker.json:307`).
11. **Verdict: `judge`.**
    - Keep her room: the saved room is loaded only when the level has no directions (`room.ts:115`), and done always saves (`MyRoomView.ts:59`). Measured: four free visits move a child to level 2. From then on every visit starts from the bare bed and saves over the room she made. Load the saved room at every level and ask for a piece that is not yet placed. M.
    - Accept a rug that overlaps the bed for "under the bed". S.
    - Do not let free visits move the level; move it on directions followed. S.
    - Two comments still say the answer shows on the "second miss" (`room.ts:12`, `DecorateEngine.ts:42`); it is the third. S.

## sticker-scene

View `src/scenes/activities/maker/StickerSceneView.ts` on the shared decorating board (rules `src/core/activities/maker/board.ts`, `src/core/activities/maker/levels.ts:160-167`). Place: Christmas, snow yard (`worlds.ts:1427`). No right answer, so rows 1, 9, 10 and a verdict.

1. **Ask.** Pick one of 4 places as a backdrop (`StickerSceneView.ts:73`, `maker/levels.ts:160`), drag at least 5 stickers onto it, tap the green done button (`StickerSceneView.ts:95-98`, `board.ts:38`). A "tell" button lets the guide talk about the scene (`StickerSceneView.ts:92`, `StickerSceneView.ts:112`). The view does not read the level; both levels are the same.
9. **Too hard for 3 to 4?** No. Tray cards and stickers are 96 px. Done before 5 pieces gives "Add a few more pieces first" (`DecorateEngine.ts:463`) and nothing else.
10. **Praise.** One of the four shared lines when the backdrop is chosen (`StickerSceneView.ts:80`); after 5 pieces "That looks wonderful! Tap the green done button" (`DecorateEngine.ts:492`); a finish line.
11. **Verdict: `good`.** No change needed.

## pattern

Rules `src/core/activities/pattern.ts`, view `src/scenes/activities/PatternView.ts`. Place: Kwanzaa (`worlds.ts:1587`). Two levels. Skill: patterns.

1. **Ask.** Easy: "Let's make a bead pattern in red, black and green! Which bead comes next?" Hard: "Some beads are missing! Which bead fills the gap?" (`kwanzaa.json:25-26`, `PatternView.ts:42`). A row of beads with one gap; she taps the bead that fills it, one of 3. Three rounds a game.
2. **Answers on screen.** The 3 bead colours, red, black and green, 140 px each, at both levels (`PatternView.ts:37`). Easy: two colours taking turns (AB), 6 beads long, the gap at the end. Hard: ABC, AAB, ABB or AABB, 9 beads long, the gap anywhere (`pattern.ts:20-21`, `pattern.ts:30-31`, `pattern.ts:61-73`).
3. **After a wrong try.** The wrong bead stays; nothing is lost (`pattern.ts:87-92`). Measured ladder: `say, say, show, show`.
4. **Know-nothing finish.** (a) Always the red bead: finishes 42 games in 1,000 (measured). (b) Random taps, measured: mean 9, worst 37 (Easy), worst 26 (Hard). (c) Fast taps: the opening is held; later rounds have no spoken question, the row is the question. (d) Scribble: the same as random taps. Wrong-until-lit works in 3 wrong taps.
5. **Listening.** `kwanzaa.pattern.intro` or `intro-hard`, held by the opening. Later rounds are not asked aloud; the row is the question.
6. **Help.** First and second wrong: "Say the colors with me." (`PatternView.ts:81`, `kwanzaa.json:27`), and then the guide says no colours. Third: the same line, then the guide names up to four beads before the gap, "Red. Black. Red. Black.", and about 1.5 seconds plus 0.7 a bead later the right bead is lit (`PatternView.ts:101-106`). Saying the row aloud is how a pattern is taught, so the third hint is a teaching hint, the best in this family. The first two promise it and do not do it. When the gap is first in the row there are no beads before it to name.
7. **Judging.** Only the bead that continues the pattern (`pattern.ts:90`). No wrong answer passes. Play mode: the same.
8. **Levels.** Easy to Hard: a longer unit, a longer row, a gap in the middle. Still 3 beads to choose from. Up after 4 clean rounds of 5, so in the second game.
9. **Too hard for 3 to 4?** Easy no. Hard (AABB with a gap in the middle) is a five-year-old's task, reached only after clean Easy rounds.
10. **Praise.** The bead hops into the gap; one of the four shared lines (`PatternView.ts:94`). End: "Beautiful beads! Black is for the people, red for their struggle, green for hope." (`PatternView.ts:91`, `kwanzaa.json:31`).
11. **Verdict: `good`.**
    - Say the row aloud on the first wrong try, not the third, and name the beads after the gap too when the gap is early. S.
    - Hard still has the same 3 beads; a fourth colour would make it 1 in 4. S.

## pattern-quilt

Rules `src/core/activities/maker/quilt.ts`, view `src/scenes/activities/maker/QuiltView.ts`. Place: maker. Skill: patterns, also symmetry.

1. **Ask.** Level 1: "Let's make a quilt! Pick a color, then tap the squares to fill them all." (`maker.json:316`), no right answer. Level 2: "Look at the row on the card. Make every row the same pattern." (`maker.json:319`). Level 3: "See the line down the middle? Each square you fill shows up on the other side too!" (`maker.json:322`), no right answer.
2. **Answers on screen.** 4 colour swatches at every level; each says its name when picked, "Red, with dots." (`QuiltView.ts:80`, `QuiltView.ts:134`). Level 1: 16 squares of 96 px. Level 2: 16 squares of 80 px, a card row of ABAB, AABB or ABBA in 2 of the 4 colours. Level 3: 36 squares of 64 px, mirrored (`quilt.ts:29-32`, `maker/layout.ts:139`). Red is picked to begin with (`quilt.ts:44`).
3. **After a wrong try.** Only level 2 can be wrong: a square painted in a colour the card does not have there (`quilt.ts:84-87`). The square stays empty; nothing is lost. A painted square cannot be painted again (`quilt.ts:92`).
4. **Know-nothing finish.** (a) Same tap: one square fills and then nothing. (b) Measured. Keeping the first swatch and tapping random squares: level 1 mean 54 taps, level 3 mean 62, level 2 never (1,000 of 1,000 not finished, since one colour cannot make the pattern). Random swatch then random square: level 1 mean 107, level 2 mean 432, level 3 mean 126. (c) Fast taps: the opening is held. (d) Scribble: a finger wiped over the squares fills levels 1 and 3 completely in the colour picked. Not measured. On level 2 the third wrong square lights the right swatch (`QuiltView.ts:148`), and the idle ring does it after 8 seconds (shared point 5).
5. **Listening.** The three opening lines, held. On level 2 the card pictures the row.
6. **Help.** Level 2, first and second wrong: "That square needs the color from the card. Look at the pattern again." (`QuiltView.ts:144`, `maker.json:325`). Third: the same and a ring on the swatch. It points at the card, which is where the answer is; it does not say the pattern aloud.
7. **Judging.** Level 2 is judged square by square against the card. Levels 1 and 3 accept anything: level 3 paints the mirror square itself (`quilt.ts:90`), so the child never has to find the mirror place. The symmetry level is a demonstration, not a task. Play mode: the same.
8. **Levels.** Free, copy a row, mirror. Every painted square is a round done right first time (`quilt.ts:93`). Measured: the first 8 squares of a free level 1 quilt take a new child to level 3 (`0,0,0,1,1,1,1,2,…`). She then never meets level 2, the only level that asks anything, and cannot drop back to it, because level 3 has no wrong try.
9. **Too hard for 3 to 4?** No. Level 2's ABBA row is hard at four, but most children will skip it.
10. **Praise.** The colour's name on each pick; end: "What a cozy quilt! Every square is full." (`QuiltView.ts:154`, `maker.json:340`).
11. **Verdict: `judge`.**
    - Count a finished quilt as the round; a free quilt should not move the level two steps. S.
    - At level 3 show the mirror line and one side filled by the game, and have her paint the other side to match, judged. M.

## patterns

Rules `src/core/activities/numbers/shop.ts` (class `Patterns`, `shop.ts:205`), view `src/scenes/activities/numbers/PatternsView.ts`. Place: numbers, shape shop (`worlds.ts:770`). Skill: patterns.

1. **Ask.** "Look at the beads. What comes next? Drag the bead that fills the gap." (`cove.json:94`, `PatternsView.ts:43-44`). She drags or taps one of the beads below (`PatternsView.ts:115`). Three rounds.
2. **Answers on screen.** Level 1: AB, 6 long, gap at the end, 3 beads to choose from. Level 2: ABC or AAB, 9 long, 4 beads. Level 3: ABB or AABB, 8 long, gap anywhere, 4 beads; its last round is a clap-and-stomp sound pattern with 2 choices (`content/numbers/levels.json`, `shop.ts:218-222`, `PatternsView.ts:97`). Beads are 150 px.
3. **After a wrong try.** The wrong bead goes back and stays; nothing is lost (`shop.ts:235-238`). Measured ladder: `say, say, show, show`.
4. **Know-nothing finish.** (a) Always the left bead: finishes 31 games in 1,000 at level 1 and 22 at level 3 (measured). (b) Random taps, measured: level 1 mean 9, level 2 mean 12.5, level 3 mean 10. (c) Fast taps: the opening is held; the second and third rounds are asked with `say` (`PatternsView.ts:98`), so a tap counts while the guide is speaking. (d) Scribble: the same as random taps. The idle ring lights the right bead after 8 seconds with no try (`PatternsView.ts:96`, shared point 5).
5. **Listening.** `cove.patterns.intro`, held in the opening only. The row pictures the question; the sound round is heard (`PatternsView.ts:97`), and whether it is also pictured was not checked.
6. **Help.** First and second wrong: "Say the pattern with me, from the start. What comes next?" (`PatternsView.ts:137`, `cove.json:98`). The guide then does not say the pattern. Third: the right bead and the gap are lit (`PatternsView.ts:140-141`). The Kwanzaa pattern game does say the row aloud (`PatternView.ts:102-106`); this one promises to and does not.
7. **Judging.** Only the bead that continues the pattern (`shop.ts:238`). No wrong answer passes. Play mode: the same.
8. **Levels.** Longer units, more beads, a gap in the middle, then a sound pattern. Up and down as shared, by round.
9. **Too hard for 3 to 4?** Level 1 no. Level 3 (AABB with a middle gap, then a pattern heard and not seen) is a five-to-six task.
10. **Praise.** A check mark on the row (`PatternsView.ts:156`), one of the four shared lines (`PatternsView.ts:163`), a finish line (`PatternsView.ts:160`).
11. **Verdict: `slow`.**
    - Make the hint do what it says: name the beads in order up to the gap, as the Kwanzaa game does. S.
    - Ask rounds two and three with `hear`. S.
    - Give the sound round 3 choices, not 2. S.

## leaf-sort

Rules `src/core/activities/finds/collect.ts` with the set-up in `src/core/activities/finds/woods.ts`, view `src/scenes/activities/CollectView.ts` with `src/scenes/activities/WoodsShoreViews.ts` (`leafSortView`, line 127). Place: woods (`worlds.ts:1680`). Skill: sorting.

1. **Ask.** "Let's sort the leaves! Tap a leaf, then tap the basket with the same shape." (`woods.json:31`). She taps a leaf; Nubbin picks it up and the guide names it, "A round leaf. Which basket has round leaves?" (`CollectView.ts:349`, `woods.json:124`); she taps a basket (`CollectView.ts:283-291`).
2. **Answers on screen (measured).** Level 1: 2 baskets (three-part, round), 6 leaves. Level 2: 3 baskets (three-part, round, pointy), 9 leaves. Level 3: 4 baskets by shape and colour, 8 leaves (`woods.ts:39-43`). A sample leaf sits beside each basket (`WoodsShoreViews.ts:125`). Leaves are 116 px to tap (`CollectView.ts:259`).
3. **After a wrong try.** A wrong basket is a wrong try (`collect.ts:118-122`). Nubbin keeps holding the leaf, the baskets stay, nothing is lost. The ladder does not start again for the next leaf: it only resets when a basket fills (`collect.ts:127`, `rules.ts:85`). Measured, one wrong drop on each of four leaves in a row: `say`, `say`, `show` on the third leaf, then `say`. So the third wrong drop of the game lights the basket even though it is her first try with that leaf.
4. **Know-nothing finish.** (a) Always the first basket: never finishes (measured, 1,000 of 1,000), because a leaf for the other basket is never placed. (b) Random taps, measured: level 1 mean 18 taps (6 of them wrong drops), worst 36; level 2 mean 36; level 3 mean 40. With two baskets, "try one, then the other" places every leaf in at most 2 drops: 18 taps at most. (c) Fast taps: the opening is held; the leaf's line and the next ask are not (`CollectView.ts:349`, `CollectView.ts:405-408`). (d) Scribble: the same as random taps. The idle ring lights the right basket after 8 seconds (`CollectView.ts:431`, shared point 5).
5. **Listening.** `woods.leaf-sort.intro` held; `woods.leaf-sort.is.<kind>` on each pick-up, not held. Pictured by the sample leaf at each basket, so the game can be played without the words.
6. **Help.** First and second wrong drop: the leaf's line again, which names the shape ("A pointy leaf. Which basket has pointy leaves?", `WoodsShoreViews.ts:149`). Third: that and a ring on the right basket. Naming the shape is teaching; nothing points at what makes a leaf pointy.
7. **Judging.** The leaf's kind must equal the basket's (`collect.ts:122`). No wrong drop passes. Play mode: the first answer is lit once as the game opens (`CollectView.ts:146`), otherwise the same.
8. **Levels.** 2, 3, then 4 baskets, the last by two things at once. A round is a filled basket (`collect.ts:127`), so level changes are slower here than in the piece-per-round games: 2 rounds at level 1.
9. **Too hard for 3 to 4?** No. Level 3 (shape and colour together) is fair for five.
10. **Praise.** One of the four shared lines when a leaf lands, chained with the next ask (`CollectView.ts:405-408`). End: "Every leaf is in its basket. What a careful leaf sorter you are!" (`woods.json:37`).
11. **Verdict: `choices`.**
    - Start level 1 with 3 baskets; two is a coin flip a leaf. S.
    - Start the ladder again for each leaf, so the lit basket comes on the third wrong drop of one leaf and not the third of the game. S.
    - Do not start the idle ring until she has tried once. S (shared).

## season-sort

Rules `src/core/activities/finds/collect.ts` with the set-up in `src/core/activities/finds/walks.ts` (`SEASON_SORT_LEVELS`, line 211), view `src/scenes/activities/CollectView.ts` with `src/scenes/activities/WalksViews.ts` (`seasonSortView`, line 428). Place: woods (`worlds.ts:1723`). Skill: seasons.

1. **Ask.** "Every tree is dressed for a season. Put each thing by its season's tree." (`woods.json:205`). She taps a thing; the guide says its line, "Flowers bloom in spring." (`woods.json:226`); she taps a tree. Level 3: "The seasons go around the year. Fill the trees in order, one season after another." (`woods.json:208`), then "Spring! Find something for spring." (`woods.json:211`).
2. **Answers on screen (measured).** Level 1: 2 trees (winter, summer), 6 things. Level 2: 4 trees, 8 things. Level 3: 4 trees filled in year order, 4 things, one a season (`walks.ts:204-224`). Each tree is drawn for its season (`WalksViews.ts:441`).
3. **After a wrong try.** As leaf-sort: Nubbin keeps the thing, nothing is lost, and the ladder runs across the whole basket, not per thing (`collect.ts:118-127`).
4. **Know-nothing finish.** (a) Always the first tree: never finishes (same rule as leaf-sort; measured there). (b) Random taps, measured: level 1 mean 18, worst 36; level 2 mean 40, worst 80; level 3 mean 10, worst 32. (c) Fast taps: opening held; later lines not held. (d) Scribble: as random. The idle ring lights the right tree after 8 seconds.
5. **Listening.** `woods.season-sort.intro` held. On each pick-up the thing's line gives the answer in words: "We build a snowman in winter." The child then only has to know which tree is the winter tree, which is pictured. Not held.
6. **Help.** First and second wrong: "That one goes with another season. We want" and the season (`WalksViews.ts:445`, `woods.json:223`). Third: a ring on the right tree. The pick-up line is the teaching part: it gives a reason for the season.
7. **Judging.** The thing's season must equal the tree's; at level 3 it must also be the next season in the year (`collect.ts:97-106`). No wrong answer passes. Play mode: first answer lit once at the start.
8. **Levels.** 2 seasons, 4 seasons, then the order of the year.
9. **Too hard for 3 to 4?** Levels 1 and 2 no, since each thing's season is said aloud. Level 3 (the order of the seasons) is a five-to-six idea.
10. **Praise.** As leaf-sort. The game's description line for grown-ups, `do.season-sort`, says "Look at the picture and say which season it shows." (`content/lines/games.json:340`), which is a different game from this one.
11. **Verdict: `choices`.**
    - Start level 1 with 3 trees. S.
    - Start the ladder again for each thing. S (the same change as leaf-sort; one engine).
    - Fix the `do.season-sort` line to describe sorting things by season. S.

## shape-sort

Rules `src/core/activities/numbers/shop.ts` (class `ShapeSort`, `shop.ts:133`), view `src/scenes/activities/numbers/ShapeSortView.ts`. Place: numbers, shape shop (`worlds.ts:760`). Skill: shapes.

1. **Ask.** "Drag each block into the hole that matches its shape." (`cove.json:87`). Level 3: "Count the sides! Drag each block to the box with that many sides." (`cove.json:88`). She drags a block to a hole, or taps a block then a hole (`ShapeSortView.ts:108-129`).
2. **Answers on screen.** Level 1: 3 holes (circle, square, triangle), 3 blocks, 2 rounds. Level 2: 4 holes, 5 blocks of mixed size and colour. Level 3: 3 boxes marked by number of sides (3, 4, none) with a numeral and sticks, 6 blocks (`content/numbers/levels.json`, `shop.ts:145`, `ShapeSortView.ts:98`). Holes 180 px, blocks 128 px (`numbers/layout.ts:218-220`).
3. **After a wrong try.** The block goes home and stays; nothing is lost (`shop.ts:172-177`, `ShapeSortView.ts:162`). The ladder starts again for each block (`shop.ts:18`). Measured: three wrong drops of one block give `say, say, show`, and the next block's first wrong drop gives `say`.
4. **Know-nothing finish.** (a) Always the same hole: not measured; by the rule it cannot finish, since blocks for the other holes go home. (b) Random drops, measured: level 1 mean 18, worst 50; level 2 mean 40; level 3 mean 36. (c) Fast taps: opening held; no later question, the block is the question. (d) Scribble: needs a drag that ends on a hole; not measured. The idle ring lights the right hole after 8 seconds (`ShapeSortView.ts:197`, shared point 5).
5. **Listening.** One opening line, held. Levels 1 and 2 are pictured by the holes. Level 3 needs "count the sides", helped by the numeral and sticks on each box.
6. **Help.** First and second wrong: "Look at the edges and corners. Which hole fits?" and the shape's name, or on level 3 "Three sides." (`ShapeSortView.ts:155`, `cove.json:89-92`). Third: a ring on the right hole (`ShapeSortView.ts:158`). The line tells her what to look at, which is teaching.
7. **Judging.** The block's shape must equal the hole's, whatever its size or colour (`shop.ts:172-175`). A circle is not accepted in the triangle hole. No right block is refused. Play mode: the same.
8. **Levels.** Same shape, then shape with size and colour as distractions, then sides. A round is a full set of blocks, so level changes take more than one game.
9. **Too hard for 3 to 4?** Levels 1 and 2 no. Counting sides is a five-year-old's task.
10. **Praise.** A check mark on the block (`ShapeSortView.ts:181`), one of the four shared lines (`ShapeSortView.ts:187`). End: "Every block is in the box! A sorter box sticker for your book!" (`cove.json:93`).
11. **Verdict: `good`.**
    - Do not start the idle ring until she has tried once. S (shared).

## shell-sort

Rules `src/core/activities/finds/collect.ts` with the set-up in `src/core/activities/finds/shore.ts` (`SHELL_LEVELS`, line 18), view `src/scenes/activities/CollectView.ts` with `src/scenes/activities/WoodsShoreViews.ts` (`shellSortView`, line 160). Place: shore (`worlds.ts:1790`). Skill: size.

1. **Ask.** "Let's sort the shells by size! Tap a shell, then tap its bucket." (`shore.json:19`). On pick-up: "A small shell. Which bucket is for small shells?" (`shore.json:25`). Level 3: "Let's line up the shells, from the smallest to the biggest!" (`shore.json:22`).
2. **Answers on screen (measured).** Level 1: 2 buckets (small, large), 6 shells. Level 2: 3 buckets (small, medium, large), 6 shells. Level 3: 5 shells onto a plank in turn, smallest first (`shore.ts:18-25`, `WoodsShoreViews.ts:175`). Each bucket shows its size (`WoodsShoreViews.ts:195`).
3. **After a wrong try.** As leaf-sort: Nubbin keeps the shell, nothing is lost, the ladder runs across the bucket and not per shell (`collect.ts:118-127`).
4. **Know-nothing finish.** (a) Always the first bucket: never finishes (same rule as leaf-sort). (b) Random taps, measured: level 1 mean 18, worst 36; level 2 mean 24, worst 54; level 3 mean 15, worst 46. (c) Fast taps: opening held; pick-up lines not held. (d) Scribble: as random. The idle ring lights the right bucket, or at level 3 the next shell, after 8 seconds. At level 3 a wrong shell also calls for the ring at once (`CollectView.ts:317`), which does nothing while the wrong-answer hold is on. Read, not run.
5. **Listening.** `shore.shell-sort.intro` held; `shore.shell-sort.is.<size>` on pick-up, not held. Pictured by the bucket sizes.
6. **Help.** First and second wrong: the shell's line again (`WoodsShoreViews.ts:200`); at level 3 "Find the smallest shell that's left." (`shore.json:34`). Third: a ring on the answer. "Not big, not small. Which bucket is in the middle?" (`shore.json:28`) teaches what medium means.
7. **Judging.** The shell's size must equal the bucket's; at level 3 it must be the smallest left (`collect.ts:97-106`). No wrong answer passes. Whether small and large shells look different enough on screen was not checked (`shore.ts:25` sets the scale). Play mode: first answer lit once at the start.
8. **Levels.** 2 sizes, 3 sizes, then 5 in order.
9. **Too hard for 3 to 4?** No. Ordering 5 by size is fair for four to five.
10. **Praise.** As leaf-sort. End: "Every shell found its place. Little ones, big ones, all lovely!" (`shore.json:37`).
11. **Verdict: `choices`.**
    - Start level 1 with 3 buckets (the level 2 set), and make level 2 the ordering of 3. S.
    - Start the ladder again for each shell. S (one engine, the same change as leaf-sort).

## snow-friend

Rules `src/core/activities/maker/steps.ts` (`SNOW_LEVELS`, line 60), view `src/scenes/activities/maker/SnowFriendView.ts`, then the shared decorating board. Place: Christmas, snow yard (`worlds.ts:1417`). Skill: size.

1. **Ask.** "Let's build a snow friend! Put the biggest snowball down first." (`maker.json:133`). Three snowballs lie on the ground in mixed order. She taps the biggest first, then "Now the next biggest one on top." (`SnowFriendView.ts:50`, `SnowFriendView.ts:58`, `SnowFriendView.ts:107`). Then she dresses the snow friend: 5 pieces and done. Level 3 builds two friends (3 balls and 2 balls) and asks "Which friend is taller? Tap the taller one." (`SnowFriendView.ts:124-133`, `maker.json:148`).
2. **Answers on screen.** 3 balls, then 2, then 1, each 120 px to tap (`steps.ts:60-63`). Level 1: a ring on the friend shows the size of the next ball (`SnowFriendView.ts:83`). Level 2: no ring. Level 3: two friends, then a 2-way question.
3. **After a wrong try.** The wrong ball stays on the ground; nothing is lost (`steps.ts:114-119`). The ladder does not start again between balls, because a stacked ball does not end a round (`steps.ts:119`, `rules.ts:85`).
4. **Know-nothing finish.** (a) Same tap: not checked. (b) Random taps, measured: levels 1 and 2 mean 6 taps, worst 22; level 3 mean 11, worst 26. The last ball is always a free point, and the taller question is a coin flip. (c) Fast taps: opening held; "Now the next biggest one" is not (`SnowFriendView.ts:107`). (d) Scribble: as random. No idle ring here (Christmas is not in the list, `ActivityScene.ts:976-977`).
5. **Listening.** `maker.snow.intro`, held by the opening; then `maker.snow.next`, `maker.snow.friend2` and `maker.snow.taller`, said with `say` and `instruct` and not held (`SnowFriendView.ts:107`, `SnowFriendView.ts:114`, `SnowFriendView.ts:133`, `ActivityScene.ts:793-796`). At level 1 the ring pictures the size wanted, so the words are not needed.
6. **Help.** First and second wrong ball: "Look for the biggest snowball still on the ground. Big ones go at the bottom." (`SnowFriendView.ts:94`, `maker.json:142`). Third: the same and a ring on the right ball (`SnowFriendView.ts:98`). Wrong friend: "The taller one's head is higher up. Look at the tops." (`SnowFriendView.ts:141`, `maker.json:151`). Both lines say what to look at, which is teaching. At level 1 the size ring is on from the start, which is the answer shown before any try.
7. **Judging.** The biggest ball left (`steps.ts:114-117`); the taller friend (`steps.ts:129-131`). No wrong answer passes. The stacking does not record rounds for the level (no `record` in the view), so how this game's level moves was not worked out. Play mode: the same.
8. **Levels.** Ring, no ring, two friends and a comparison.
9. **Too hard for 3 to 4?** No.
10. **Praise.** One of the four shared lines when the stack is done (`SnowFriendView.ts:112`, `SnowFriendView.ts:151`). Then the dressing: "Now dress up your snow friend: a hat, a scarf, a nose and more!" (`SnowFriendView.ts:152-153`). End: "Your snow friend is ready! Big on the bottom, small on top." (`SnowFriendView.ts:159`, `maker.json:157`), which says the rule she used.
11. **Verdict: `choices`.**
    - Level 2 and up: 4 or 5 snowballs, so the first choice is not one in three. S.
    - Ask "which is taller" among 3 friends, or ask her to build the taller one; a 2-way question is a coin flip. M.
    - Ask the next-ball line with `hear`. S.

## decorate

Rules `src/core/activities/decorate.ts`, view `src/scenes/activities/DecorateView.ts`. Place: Christmas (activity id `tree`, `worlds.ts:1292-1293`). Two levels. Skill: colours.

1. **Ask.** Easy opens with "Let's decorate the tree! Find the ornament that matches the glowing ring.", Hard with "Let's decorate the tree! Listen for the color, then tap that ornament." (`christmas.json:10-11`, `DecorateView.ts:65-67`). Then for each spot on the tree: "Find the red ornament!" (`christmas.json:12`). She taps one ornament in the tray.
2. **Answers on screen.** Easy: 3 ornaments, 3 spots. Hard: 5 ornaments, 5 spots (`decorate.ts:13-14`). Each ornament is 120×130 px to tap (`DecorateView.ts:60`). The tray stays full all game: a copy of the ornament hops to the tree (`decorate.ts:28-29`, `DecorateView.ts:108-112`). In Easy the ring on the tree shows the colour wanted (`decorate.ts:33`, `DecorateView.ts:82`); in Hard the ring is plain and the colour is only spoken.
3. **After a wrong try.** The ornament shakes and stays; nothing is lost (`decorate.ts:44`, `DecorateView.ts:105`). Measured ladder: `say, say, show, show`.
4. **Know-nothing finish.** (a) Always the first ornament: never finishes (measured, 1,000 of 1,000). (b) Random taps, measured: Easy mean 9, worst 36; Hard mean 25, worst 62. (c) Fast taps: the opening and the first ask are held. Every later ask is said with `say` (`DecorateView.ts:115`), so a tap counts while "Find the…" is still being said; in Hard that is the only place the colour is given. (d) Scribble: as random. Wrong-until-lit works in 3 taps an ornament.
5. **Listening.** `christmas.tree.find.<colour>` per spot, only the first held. Pictured in Easy by the ring's colour, not pictured in Hard.
6. **Help.** First and second wrong: "Hmm, look again. Red, like a strawberry." (`DecorateView.ts:98`, `christmas.json:17-21`). Third: the same and a ring on the right ornament in the tray (`DecorateView.ts:101`). Tying the colour word to a thing she knows is teaching.
7. **Judging.** Only the colour asked for (`decorate.ts:44`). No wrong answer passes. Play mode: the same.
8. **Levels.** Easy is matching a colour she can see, 1 of 3. Hard is finding a colour by its name, 1 of 5. Measured: a new child is on Hard after 4 clean ornaments, that is from her second tree. There is no step between.
9. **Too hard for 3 to 4?** Easy no. Hard needs five colour names by ear, which many three-year-olds do not have; the hints carry her through.
10. **Praise.** The ornament hops onto the tree with a tap sound; no praise line per ornament. End: "What a pretty tree! Christmas trees are evergreen, so they stay green all winter." (`DecorateView.ts:114`, `christmas.json:22`).
11. **Verdict: `slow`.**
    - Ask each ornament with `hear`, so the colour is heard before a tap counts. S.
    - Add a middle step: 3 ornaments by name with no coloured ring, before 5. S.

---

## Covered

All 23 ids in the list were found and are covered above:

breathing, calm-coloring, calm-maze, coloring, jigsaw, maze, memory, rhythm, xylophone, build-house, big-blocks, spin-blocks, my-room, sticker-scene, pattern, pattern-quilt, patterns, leaf-sort, season-sort, shape-sort, shell-sort, snow-friend, decorate.

Not found: none. Three are filed under another activity id in `worlds.ts`: `decorate` is activity `tree`, `calm-maze` is `mazes`, `calm-coloring` is `coloring` in the calm place.

Not checked, and why: anything that needs a screen (whether the six places on the block house are marked, whether xylophone bars light during a tune, whether rhythm beats are drawn, how different the shell sizes look), because no browser run was allowed; how many rounds xylophone and rhythm level 1 record; how snow-friend's level moves.

---

## season-tree

Added by the planner on 2026-12-25: the game list given to the audits had 117 ids and `src/core/worlds.ts` has 118. This one was missing. Read from the code only, no measured runs.

Rules `src/core/activities/maker/season.ts`. View `src/scenes/activities/maker/SeasonTreeView.ts` on the shared `DecorateEngine`. Levels are the four seasons (`skills.ts:229`), chosen by the device date or a grown-up, not steps of difficulty.

1. **Ask.** Decorate the bare tree on Learning Lane with things that go with the season. Five pieces give the star; each season gives its own badge.
2. **Answers on screen.** Easy and Play: a tray of this season's four pieces, so nothing can be wrong. Hard: the same four and one piece from another season (`season.ts:67-71`).
3. **After a wrong try.** Hard only: the piece does not go on, its tray picture shakes, one fixed line for the season is said (`SeasonTreeView.ts:57`), and the shared wait applies. On the show step a right piece glows in the tray.
4. **Know-nothing finish.** Easy: any five placements. Hard: one tray piece in five is refused, so random play finishes with about one wrong try.
5. **Listening.** One intro line per season; nothing is asked per piece.
6. **Help.** The fixed line again. It does not say what she picked or which season it belongs to.
7. **Judging.** A piece is right when it is in this season's list and lands on the crown, trunk or grass.
8. **Levels.** None in the usual sense.
9. **Too hard for 3 to 4?** No.
10. **Praise.** The shared making finish (`maker.season-tree.done`), the star and the season badge.
11. **Verdict: `good`** as a making game.
    - Hard's refused piece: say what she picked and its season ("Mittens are for winter"), then the ask. S.
    - Hard: two pieces from other seasons, not one, so the season is looked at more than once. S.
