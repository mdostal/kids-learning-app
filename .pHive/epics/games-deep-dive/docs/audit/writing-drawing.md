# Writing and drawing: game audit

Family `writing-drawing`, 22 games, read on branch `feat/games-deep-dive` (1.1.2 rules in place). Rubric: `RUBRIC.md` in this folder.

## How to read this

- **Measured** means a throwaway unit probe drove the game's real rule classes with made-up finger lines and wrote down what the rules answered. Its full output is copied at the end of this file (Appendix) and kept at `/pantheon/scratch/kids-learning-app/games-deep-dive/writing-drawing-probe.txt`. The probe source is kept beside it (`zz-writing-drawing-probe.test.ts`) so it can become a real test; it is deleted from `tests/unit/`.
- **Read** means taken from the code, not run. Nothing here was run in a browser (Playwright was not allowed on the shared machine), so timing on a real tablet, how a picture looks and how a finger really moves were not checked.
- Paths are short. Rules are under `src/core/activities/` (`rules.ts`, `writing/`, `calm/`), views under `src/scenes/activities/` (`writing/`, `calm/`), the shared panel is `src/scenes/activities/ActivityScene.ts`, the shared pen is `src/scenes/activities/writing/kit.ts` (written `kit.ts` below). `trace.ts`, `tracing.ts`, `words.ts`, `warmup.ts` and `geometry.ts` are in `src/core/activities/writing/`. Levels are `content/writing/levels.json` (written `levels.json`) and `content/calm/levels.json`. Spoken lines are `content/lines/writing.json` and `content/lines/calm.json`, quoted by id.
- **L1, L2, L3** are the three rows of a game's level table. **Easy, Hard, Play** are the three modes a child can be in.
- **A model** is the grey letter or shape the child traces. **A stroke** is one line of it, drawn without lifting the finger. **No model** (the code says "free") means the child writes on empty lines with nothing to trace.
- **The corridor** is the band around a stroke that the finger must stay in: its half-width in pixels is the level's `corridor` number. The page is 1280 px wide; a capital letter is 350 px tall at L1 and 280 px at L2.
- In the measured tables a cell such as `1/1` or `0/3 off` means: strokes of the model that accepted the drawing / strokes in the model, then the reason the first refused stroke gave (`start`, `direction`, `order`, `off` the line, too `short`). For no-model drawings the answers are `ok`, `shape` (does not look like it), `count` (wrong number of lines) and `direction`.

How `writing-drawing.json` fills its fields:

- `choices` is `null` for a level with nothing to choose between (every tracing and writing level). For `my-name` L1 it is the 3 letter cards. For `dot-to-dot` it is the number of dots in one picture **as the game is wired today** (10, 10, 20), not as the level table is written (10, 20, 10 and 26).
- `eliminates` is true only where there are choices and a wrong one stays tappable (`my-name` L1, `dot-to-dot`).
- `sameTapFinishes` is false everywhere: measured, a tap is not a line (anything under 12 px is ignored) and tapping one dot sixty times joins one dot.
- `randomTapsToFinish` is the number of junk lines that finish the game at L1 **in Easy or Hard**; `null` means junk never finishes it there (200 lines tried). For `dot-to-dot` it is the measured mean of random taps. What Play takes is in `playModeAcceptsAnything`.
- `questionHeld` is false for every game drawn with the pen, by reading (see Shared 8); true for the two games whose touch areas are ordinary buttons.
- `tooHardFor3` is about the lowest level only. Each section says which higher levels are too hard.

## The main question: a circle where the triangle is asked for

Measured in `trace-shapes`, where the sailboat's triangle is asked for at L2 and L3. There are **three separate ways** a circle is taken as a triangle or a square. All three are in the tables below and in the Appendix.

**1. In Play mode nothing is judged.** Any line at least 12 px long counts as the stroke that is due, wherever on the page it is (`tracing.ts:103`). The sailboat appears after one such line. This is written on purpose: Play's rule for tracing is "a stroke is never scored wrong" (`src/core/play.ts:58-59`). Measured: two 14 px dashes in an empty corner finish `trace-shapes` L2 in Play.

**2. In Easy and Hard the judge looks at where the line runs, not at its corners.** A traced line passes when it starts near the green dot, keeps three quarters of its points inside the corridor and gets most of the way round (`trace.ts:220-234`). Nothing counts corners, measures how straight a side is, or checks that the shape closes. The corridor is 42 px each side at L2 and 34 px at L3 (`levels.json:10-11`), on a triangle whose inner circle has a radius of about 88 px. So a circle a little bigger than the triangle's inner circle stays inside the corridor all the way round:

| Asked | Drawn (begun on the green dot, going the way the arrows go) | L2 | L3 |
|---|---|---|---|
| triangle | true circle, 1.0 x the inner circle | refused (short) | refused (short) |
| triangle | true circle, 1.1 x | **accepted** | refused (short) |
| triangle | true circle, 1.2 to 1.4 x | **accepted** | **accepted** |
| triangle | true circle, 1.5 x | **accepted** | refused (off) |
| triangle | true circle, 1.7 x | refused (off) | refused (off) |
| triangle | corners rounded off by a quarter of the side | **accepted** | **accepted** |
| triangle | corners rounded right off (half the side: no straight side left) | **accepted** | **accepted** |
| square | true circle, 1.0 x the inner circle | **accepted** | refused (short) |
| square | true circle, 1.1 to 1.2 x | **accepted** | **accepted** |
| square | true circle, 1.3 x and bigger | refused | refused |
| square | corners rounded by a quarter, and by half | **accepted** | **accepted** |
| triangle or square | to-and-fro scribble along the grey line | **accepted** | **accepted** |
| triangle or square | the same circle drawn against the arrows | refused (direction) | refused (direction) |
| triangle or square | 3/4 of the shape, left open | refused (short) | refused (short) |
| triangle or square | 9/10 of the shape, left open | **accepted** | **accepted** |

**3. With no model (L3, "now draw the same shape again") a circle and a square are the same thing.** The no-model judge scales the drawing and the model to the same box and checks that each lies near the other (`trace.ts:329-335`); shapes are checked "by outline only" (`tracing.ts:168`). Measured:

| Asked | Drawn | Verdict |
|---|---|---|
| square | circle (any size from 0.8 to 1.7 x) | **accepted** |
| circle | square | **accepted** |
| triangle | circle, square or cross | refused |
| triangle | triangle with corners rounded by 0.1, 0.25, 0.4 of the side | **accepted** |
| triangle | triangle with corners rounded by 0.5 | refused |
| any | the right shape drawn the wrong way round, half size, or 3/4 closed | **accepted** |

**Careful children are not refused.** The model itself, and the model with every point pushed 10 to 15 px sideways, passed 20 times out of 20 at every level, traced and with no model, for every shape, capital and numeral measured. With points pushed 20 to 25 px the first refusals appear (capital E: 13 of 20 at L2). So there is room to make the judge stricter about corners without making it stricter about wobble.

Not checked: which mode the founder's child was in when the circle was accepted. Both route 1 (Play) and route 2 (Easy or Hard, a circle a bit bigger than the middle of the triangle) give what was seen.

### The same weakness in letters and numerals (measured, Easy and Hard)

| Model | Drawing | L1 | L2 | L3 | No model |
|---|---|---|---|---|---|
| capital L, M, Z; numeral 1, 4, 7 | corners rounded by a quarter of the side | accepted | accepted | accepted | accepted |
| capital L, M, Z; numeral 1, 4, 7 | corners rounded right off (half) | accepted | accepted | accepted | accepted |
| capital V | corners rounded right off (half) | accepted | accepted | refused (short) | accepted |
| capital V | an oval 80% of its size | **accepted** | **accepted** | refused | refused |
| capital C | a closed oval (an O) | **accepted** | **accepted** | **accepted** | refused |
| capital S | zigzag scribble across the whole letter box | **accepted** | **accepted** | refused | refused |
| small v | an oval over it | **accepted** | **accepted** | **accepted** | refused |
| small z | zigzag scribble across the whole letter box | **accepted** | **accepted** | **accepted** | refused |
| small z | one straight line from the dot through the middle | **accepted** | refused | refused | refused |
| every model | to-and-fro scribble along each stroke | accepted | accepted | accepted | capitals and numerals accepted; most small letters refused |
| capital A, E | ovals, a line through the middle, scribble across | refused | refused | refused | refused |
| capital A (3 strokes), E (4) | a good letter with its strokes in another order | refused (order) | refused (order) | refused (order) | **refused** (shape) |

A and E have no corner inside any one stroke: their corners are where two strokes meet. The trace judge checks one stroke at a time, so it never looks at whether the strokes meet.

### What a judge of corners would need (general)

The models already hold everything such a judge needs; nothing new has to be drawn. Per model (the probe measured these, table "The models" in the Appendix):

1. **The corners inside each stroke**: where along the stroke, and how far the line turns there. Square 4 turns of 90 degrees; triangle 3 of about 120; L 1 of 90; V 1 of 142; M 3; N 2; W 3; Z 2 of 120; numerals 1, 2, 4, 7 one each.
2. **Which turns are not corners.** A turn near 180 degrees is the pen going back over its own line (numeral 9: 177; numeral 3's waist: 174; most cursive turns). A corner judge must skip these or cursive will fail.
3. **The straight sides**: the span between two corners, or between a stroke's end and a corner, that should be straight. Curved models (C, O, S, 0, 6, 8, circle) have none.
4. **Closedness**: which strokes end where they began (circle, square, triangle, O, 0, 8, Q's first stroke, the bowls of small o, d, g, q, b, p). Today 9/10 of a closed shape passes and so does a gap of that size.
5. **Corners made where two strokes meet**: A's point (1), E's two corners (2), F (1), B (3), D (2), P (1), R (1), numeral 5 (1), small u (1). These need a rule across strokes ("this stroke must start within N px of where that one ended").
6. **Size.** Capitals are 280 px tall at L2, small letters 140 px. Any "is this a corner" window must scale with the model.

Not measured: how a corner counter behaves on a careful but wobbly line. The probe's wobble maker (10 to 15 px and 20 to 25 px) is there to test one against; a corner judge that fails those wobbly drawings would be refusing careful children.

## What every game in this family shares

These hold for each game below unless its section says otherwise.

1. **The trace judge (Easy and Hard).** One line at a time, against the stroke that is due. It passes when it starts within `start` px of the stroke's first point (`trace.ts:224-228`), no more than a quarter of its points are outside the corridor (`MAX_OFF`, `trace.ts:43`, `trace.ts:230-231`) and it gets `cover` of the way along, 80% at L1 and 85% above (`trace.ts:232-234`). Otherwise the reason is `start`, `direction`, `off`, `short`, or `order` when the line fits a later stroke (`trace.ts:243-248`).
2. **The no-model judge.** Drawing and model are scaled to the same box, so size and place do not count; each must lie near the other (`trace.ts:329-334`). Letters and numerals must also have the right number of lines, each in the model's order and direction (`trace.ts:336-350`). Shapes skip that part (`trace.ts:335`, `tracing.ts:168`).
3. **Easy and Hard are the same judge.** The mode only picks the level: Easy is L1, Hard is L3 (`ActivityScene.ts:362-367`). Measured: 0 rows differed between Easy and Hard at the same level, in every table.
4. **Play mode counts any line.** Any line of 12 px or more is the stroke that is due (`tracing.ts:103`); any no-model drawing with one such line is right (`tracing.ts:124`). The model stays up even on the no-model turn (`kit.ts:331`). It is deliberate (`src/core/play.ts:58-59`). Measured: every wrong drawing in every table is accepted in Play.
5. **A tap is not a try.** A line under 12 px that is not right is ignored (`tracing.ts:54`, `tracing.ts:104`, `tracing.ts:122`). The one exception is the dot of an i or a j.
6. **Help after a wrong line.** The wrong line is not kept, an "oops" sound plays and a line names the reason: "Start at the green dot." / "Oops, that goes the other way. Follow the arrow from the green dot." / "Do the lines in order. Follow the numbers: one, then two." / "Stay on the gray line, all the way to the end." (`kit.ts:54-65`, ids `writing.trace.again.start|direction|order|path`). From the second wrong line the green start dot also glows and a star runs along the stroke (`rules.ts:44`, `kit.ts:487-495`, `ActivityScene.ts:922-929`). Measured on capital E: wrong lines 1, 2, 3 give say, show, show; and after stroke 1 is at last right, the first wrong line on stroke 2 gives show at once. The count runs for the whole letter, not for each stroke.
7. **Help on a no-model turn.** No wrong sound. The line "Almost! Watch how it goes, then try again." (`writing.trace.free.again`) is said whatever the reason, the model fades in under the child's drawing and draws itself once, then the page clears (`kit.ts:411-432`, `kit.ts:440-482`). The child is never told that the fault was the order or direction of the lines.
8. **The pen does not wait for the guide.** The opening line is said and the panel raises its listening shield (`ActivityScene.ts:409-419`, `ActivityScene.ts:691-700`), and the 2.2 s hold follows a wrong line (`ActivityScene.ts:928`). But the pen is not a button under that shield: it listens to the scene's own pointer events and checks only `locked` and the page area (`kit.ts:117-125`). Read: Phaser sends those scene events whether or not something on top took the touch (`node_modules/phaser/src/input/InputPlugin.js:1068-1073`). So a child can draw while the guide is still explaining and straight after a wrong line. Not run in a browser; no test covers it (`tests/e2e/listen.spec.ts` covers three tap games). The pen does wait while the model draws itself (`kit.ts:446`) and between items (`kit.ts:500-510`).
9. **A wrong line costs nothing on the page.** Strokes already done stay, the item stays. The only cost is the level record: the round is noted as "needed a hint" or "needed the glow" (`ActivityScene.ts:923`).
10. **No quiet pointer.** The gold ring that points at the answer after 8 quiet seconds is off in the writing and calm worlds (`ActivityScene.ts:974-982`).
11. **Levels.** A new game starts at the level for the child's band: lowest band L1, next band L2, the rest L3 (`src/core/progress.ts:1435-1441`, `src/core/skills.ts:277-282`; which ages the bands are: not checked). A round is one item (one letter, shape, word or path). Up a level when 4 of the last 5 rounds were right first time, down when 3 of the last 5 needed the glow (`src/core/skills.ts:294-299`). Rounds in Play never move the level (`src/core/progress.ts:1471`).
12. **Praise.** A right stroke: a tap sound and the line stays in coral ink. A finished item: a sparkle sound and the points star counts up (`ActivityScene.ts:909-918`, `kit.ts:498`). Finish: "All done!" banner, a big star, "Good job! All done!", a level-up line if the level rose, then the game's own closing line (`ActivityScene.ts:1000-1115`, `ActivityScene.ts:1092`). Where a section says "one of four", it is "Yes!", "You got it!", "Great job!", "Hooray!" at random (`ActivityScene.ts:893-897`).
13. **First open.** An animated how-to sample plays once per game and again from the "?" button (`ActivityScene.ts:433-436`, `src/core/tutorials.ts:841-860`, `src/core/tutorials.ts:773-778`). Not checked in detail.
14. **Stuck is possible.** In Easy and Hard, a child who cannot make the line is never moved on: 200 junk lines did not finish any tracing level. Only the four games with a `tries` number count the third no-model attempt after showing the model (`tracing.ts:493-501`, `words.ts:48-58`).

Shared changes, named once and referred to by letter in the sections:

- **A. Corner judge** for traced strokes: use the corners, straight sides and closedness the models already hold (list above). M for shapes alone, L for every letter and numeral with tests.
- **B. Play mode**: decide what Play should take. Today it is any mark anywhere. S to require that the line at least starts near the stroke and runs along half of it; the decision itself is the founder's.
- **C. Pen waits for the guide**: `PenInput.down` also checks the listening shield. S, plus one browser test.
- **D. No-model "not yet" says why**: say the direction or order line when that was the reason. S.
- **E. A way on for a child who cannot do it**: after several wrong lines on one stroke, let the star lead slowly and take a looser line, so Easy cannot hold a child for ever. M.

## Summary

| Game | What is drawn | Junk lines to finish in Play, L1 / L2 / L3 (measured) | Junk in Easy or Hard | Verdict |
|---|---|---|---|---|
| warm-up-lines | drag a ladybug along a path | same rules in every mode | scribble along the path gets home | good |
| trace-shapes | circle, cross, square, triangle | 3 / 2 / 4-5 | never finishes | judge |
| print-upper-lines | L T I E F H | 7-9 / 9-12 / 5-9 | never | judge |
| print-upper-slants | A K M N V W X Y Z | 3-8 / 7-12 / 4-7 | never | judge |
| print-upper-curves | B C D G J O P Q R S U | 3-9 / 5-11 / 4-9 | never | judge |
| trace-numbers | 0 to 9, one teen | 3-5 / 4-6 / 4-5 | never | judge |
| print-lower-c | c a d g o q | 4-6 / 6-8 / 5-6 | never | judge |
| print-lower-down | l i t j u y k f | 5-7 / 6-9 / 5-7 | never | judge |
| print-lower-humps | h n m r b p | 5-7 / 7-9 / 5-7 | never | judge |
| print-lower-rest | e s v w x z | 4-5 / 5-7 / 4-6 | never | judge |
| letter-partners | a capital and its small letter | 4-10 / 6-12 / 6 | never | judge |
| free-letters | a letter with no model | 3 / 4 / 4 | 9 / 12 / 12 lines | judge |
| cursive-warm-up | drag a kite along a curve | same rules in every mode | scribble along the path gets home | good |
| cursive-lower-1 | 14 joined-up small letters | 3-5 / 4-7 / 4-5 | never | judge |
| cursive-lower-2 | 12 joined-up small letters | 3-4 / 4-5 / 4-5 | never | judge |
| cursive-upper | joined-up capitals | 5-9 / 5-9 / 6-10 | never | judge |
| cursive-joins | whole joined words | 5 / 3 / 4-6 | never | judge |
| write-words | whole words | 9-13 / 11-15 / 2 | never / never / 6 lines | judge |
| my-name | the child's name | 1 / 6 / 3 (name "Sam") | never / never / 9 lines | judge |
| greeting-card | a word on a card | 4 / 1 / 1 (word "love") | never / 3 / 3 lines | judge |
| free-draw | anything | no right answer | no right answer | good |
| dot-to-dot | tap numbered dots in order | 38 random taps for 20 dots (same in every mode, read) | same | choices |

---

## warm-up-lines

Rules `src/core/activities/writing/warmup.ts`. View `src/scenes/activities/writing/WarmUpLinesView.ts`. Levels `content/writing/levels.json:4-6`. Registered `src/core/worlds.ts:1019`.

1. **Ask.** "Help the ladybug get home! Put your finger on the ladybug, and pull it along the path." (`writing.warm-up-lines.intro`, `WarmUpLinesView.ts:84`). The child drags the ladybug along a drawn path to its home. Three paths a game (`levels.json:4-6`).
2. **Answers on screen.** One path, one ladybug. Nothing to choose.
3. **After a wrong try.** The only wrong try is putting the finger down away from the ladybug (`warmup.ts:101-112`). The ladybug stays where it got to; nothing is lost. A finger that leaves the path just stops pulling: the ladybug waits (`warmup.ts:115-128`).
4. **Know-nothing finish.** (a) Tapping does nothing: the ladybug only moves when pulled. (b) and (d) Measured: a to-and-fro scribble along the path gets home on all 11 paths; a zigzag across the whole box gets home on 3 of 11 (straight, slope-down, slant) and 18% to 67% of the way on the others. One straight swipe from start to home works only on the three L1 straight paths (0% to 15% on the rest). (c) Read: the pen does not wait for the guide (Shared 8), so the pull can start during the intro. A game is 3 pulls at the least.
5. **Listening.** The intro is spoken once as the game opens. Later paths have no new line (only the joined-up moves have one, `WarmUpLinesView.ts:32-35`, `WarmUpLinesView.ts:107`). The path, the ladybug and the home are all drawn, so the ask is pictured. Not held for the pen (Shared 8).
6. **Help.** Finger down away from the ladybug: "The ladybug is waiting for you. Put your finger on it. Then pull it along the path." (`writing.warm-up-lines.again`, `WarmUpLinesView.ts:119-142`); from the second time the ladybug also glows (`rules.ts:44`, `warmup.ts:68`). A finger that wanders 240 px off the path hears the same line once, as help, not as a wrong try (`warmup.ts:36-42`, `warmup.ts:134-136`). This teaches the one thing there is to learn here: start on the ladybug.
7. **Judging.** Right is the ladybug reaching 97% of the path (`HOME`, `warmup.ts:33`). The ladybug comes along while the finger is within reach of the path: the larger of the corridor (56 / 46 / 36 px at L1 / L2 / L3) and half the ladybug plus 4 px (`warmup.ts:72-73`, `levels.json:4-6`). Measured: the exact path and careful wobbly paths (10 to 15 px and 20 to 25 px) get home 20 of 20 on every path. Corners do not count: the zigzag (5 corners of 114 degrees), the spring (9 of 137) and the slant (1 of 42) are all finished with every corner cut by a quarter and by half. **Play is the same as Easy and Hard**: the rules have no Play branch, and all three modes gave the same result on every row. *What a corner judge would need:* only 3 of the 11 paths have corners (slant, zigzag, spring); the rest are straight lines, curves and loops. For those three it would need the corner points and a rule that the finger passes within a few pixels of each one.
8. **Levels.** L1 straight and sloped lines, L2 a hill, a wave, a slant and a valley, L3 zigzag, loops, a spring and a loop-wave; the corridor narrows 56, 46, 36 px (`levels.json:4-6`). Up and down as Shared 11.
9. **Too hard for a 3 to 4 year old?** No at L1: one pull along a straight line with a wide band, no reading. L3's loops and spring need the finger to cross its own path, which is harder.
10. **Praise.** Home reached: the ladybug's arrival, one of four lines (`WarmUpLinesView.ts:144-167`, Shared 12). Finish: "The ladybug is home! Your lines went down, across, up and around. That is how letters start." (`writing.warm-up-lines.done`).
11. **Verdict: `good`.**
   - C. The pull can start before the guide has finished the one instruction (S).
   - L3 zigzag and spring accept rounded corners; if corners are to matter anywhere before letters, it is here (M, only if change A is done).

## trace-shapes

Rules `src/core/activities/writing/tracing.ts:155-170`. View `src/scenes/activities/writing/TraceShapesView.ts`. Levels `content/writing/levels.json:9-11`. Registered `src/core/worlds.ts:1029`.

1. **Ask.** "Trace the shape. Start at the green dot and follow the arrow. Watch what it turns into!" (`writing.trace-shapes.intro`, `TraceShapesView.ts:35`), then the shape's name, for example "A triangle." (`TraceShapesView.ts:24`). The child traces one grey shape; it turns into a sun, a twinkle, a present or a sailboat (`tracing.ts:148`).
2. **Answers on screen.** One shape at a time. L1 circle and cross, L2 square and triangle, L3 two of the four (`levels.json:9-11`, `tracing.ts:160`).
3. **After a wrong try.** Shared 6 and 9: the line goes, the shape stays, nothing is lost.
4. **Know-nothing finish.** (a) No (Shared 5). (b) and (d) In Play: measured 3 / 2 / 4-5 junk lines finish L1 / L2 / L3, even a 14 px dash in a corner. In Easy and Hard: junk across the page never finishes (200 lines), but a to-and-fro scribble along the grey line is accepted for all four shapes at every level, and so are the circles and rounded shapes in "The main question" above. (c) Read: the pen is not held (Shared 8).
5. **Listening.** Intro spoken, then the shape's name. Not held for the pen. The shape is drawn, with a green start dot and arrows (`kit.ts:203-214`). At the L3 "draw it again" turn the line is "Now draw the same shape again, all by yourself, in the empty space." (`writing.trace-shapes.again-draw`): it does not name the shape, the grey model is gone (`TraceShapesView.ts:48`) and the picture it turned into has been removed (`TraceShapesView.ts:26-29`). **In Easy and Hard the page is empty and the child must remember which shape it was.**
6. **Help.** Traced: Shared 6. Nothing names a corner or a side ("Stay on the gray line, all the way to the end." is the nearest). No model: Shared 7, and measured it never ends: tries 1 to 5 with a scribble give say, show, show, show, show.
7. **Judging.** See "The main question" for the full answer. In short: traced, a circle 1.1 to 1.5 times the triangle's inner circle passes at L2 and 1.2 to 1.4 at L3; corners rounded by any amount pass at every level; a scribble along the line passes. With no model a circle passes as a square at every size and a square as a circle. Refused, rightly: shapes drawn against the arrows, half-size shapes, a line through the middle, a zigzag across the box. Refused though arguably right: nothing; wobbly careful shapes pass 20 of 20. **Play accepts anything** (Shared 4). *What a corner judge would need:* square: 4 corners of 90 degrees, 4 straight sides of 300 px (280 at L3), closed. Triangle: 3 corners of about 120 degrees turned (60 inside), 3 straight sides, closed, 300 x 270 px. Circle: no corner, closed; a drawing with 3 or 4 sharp turns is not a circle. Cross: 2 straight strokes, no corners, not closed.
8. **Levels.** L1 circle and cross, corridor 50 px; L2 square and triangle, 42 px; L3 any two shapes at 34 px, each traced and then drawn again with no model (`levels.json:9-11`). Two shapes a game at every level. Up and down as Shared 11. So the shapes with corners first appear at L2.
9. **Too hard for a 3 to 4 year old?** L1 and L2 no: one big shape, a wide band, no reading. L3's "draw it again" is too hard as built: an empty page, an unnamed shape, and no way on (Shared 14).
10. **Praise.** The shape turns into its picture and a line says so: "Your triangle turned into a sailboat!" (`writing.trace-shapes.triangle`, `TraceShapesView.ts:39-50`). After a no-model turn: "You wrote it all by yourself!" (`writing.trace.free.yes`). Finish: "Circles, crosses, squares and triangles. Those shapes are hiding inside letters!" It varies by shape only.
11. **Verdict: `judge`.**
   - A. Square and triangle need their corners and straight sides checked, traced and with no model, so a circle is not a square (M).
   - L3 "draw it again": keep the picture on the page and name the shape in the line (S).
   - B. Play shows the sailboat for any mark (S, after the founder decides).

## print-upper-lines

Rules `src/core/activities/writing/tracing.ts:296-348` (`PrintLetters`, set `LTIEFH`, `tracing.ts:175`). View `src/scenes/activities/writing/PrintLettersView.ts`. Levels `content/writing/levels.json:14-16`. Registered `src/core/worlds.ts:1039`.

1. **Ask.** "Trace the big letter. Start at the green dot, and follow the numbers, one line at a time." (`writing.print-upper-lines.intro`, `PrintLettersView.ts:80`), then each letter's own line describing its strokes (`PrintLettersView.ts:61-76`, ids `writing.upper.*`). The child traces each numbered stroke of a capital. The letters of a game usually spell a word, shown faintly on banner flags (`tracing.ts:310-326`, `PrintLettersView.ts:104-109`).
2. **Answers on screen.** One letter. 3 letters at L1, 4 at L2, 2 at L3 (`levels.json:14-16`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 7-9 / 9-12 / 5-9 junk lines finish the game. Easy and Hard: never with junk across the page; a to-and-fro scribble along each stroke is accepted for every letter measured. (c) Pen not held (Shared 8).
5. **Listening.** Intro and each letter's stroke line are spoken (`kit.ts:308-319`). Not held for the pen. Pictured: the grey letter, a green dot, arrows and stroke numbers (`kit.ts:203-225`); at L1 a star runs along the stroke first (`kit.ts:354-372`).
6. **Help.** Shared 6. The order line ("Follow the numbers: one, then two.") is the one that teaches most here, since these letters have 2 to 4 strokes.
7. **Judging.** Measured on E and L. Ovals, a line through the middle and a zigzag across the box are refused at every level. A half-size letter is refused traced, accepted with no model (size is not judged there). L with its corner rounded by a quarter or by half is accepted at every level and with no model. A to-and-fro scribble along each stroke is accepted (E: 4 of 4). A straight line across the middle of E is taken as its middle bar out of order (1 of 4, "order"). With no model, E with its strokes drawn in another order is refused as "shape" and the child hears only "Almost! Watch how it goes". Wobbly careful letters: 20 of 20 at 10 to 15 px; at 20 to 25 px E passes 20 / 13 / 16 of 20 at L1 / L2 / L3. **Play accepts anything.** *What a corner judge would need:* only L has a corner inside a stroke (1 of 90 degrees). T, I, H are straight strokes that cross or touch, no corners. E has 2 corners and F has 1 made where strokes meet, so they need the cross-stroke rule (general list, item 5). Every stroke in this set is a straight line: straightness is the thing to judge here.
8. **Levels.** L1 a solid grey letter 350 px tall, corridor 50 px, a leading star; L2 280 px, 42 px, no star; L3 a dotted letter, 34 px, and after each letter the child writes it again with no model (`levels.json:14-16`, `tracing.ts:328-331`). Up and down as Shared 11.
9. **Too hard for a 3 to 4 year old?** L1 no for L, T, I; E and H are 3 and 4 strokes in a fixed order, which is a lot to hold. No reading is needed (the word on the banner is extra). L3's no-model turn is too hard and has no way on (Shared 14).
10. **Praise.** Each finished letter is stamped on a banner flag with one of four lines (`PrintLettersView.ts:130-160`). When the letters spell a word, its picture appears and "Lift! You wrote the word lift." style line is said (`PrintLettersView.ts:117-127`, ids `writing.word.*`). Finish: "Your banner is full! Those letters are all made of straight lines."
11. **Verdict: `judge`.**
   - A. Straight sides and L's corner; E and F need their strokes to meet (L, shared with the other letter games).
   - B. Play finishes on any 7 marks (S).
   - C and D. Pen waits for the guide; the no-model "not yet" says when the order was the fault (S each).

## print-upper-slants

Rules `src/core/activities/writing/tracing.ts:296-348` (set `AKMNVWXYZ`, `tracing.ts:176`). View `src/scenes/activities/writing/PrintLettersView.ts`. Levels `content/writing/levels.json:19-21`. Registered `src/core/worlds.ts:1049`.

1. **Ask.** "These letters have slanted lines. Start at the green dot and follow the numbers." (`writing.print-upper-slants.intro`), then each letter's stroke line. Trace each stroke.
2. **Answers on screen.** One letter. 3 / 4 / 2 letters a game (`levels.json:19-21`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 3-8 / 7-12 / 4-7 junk lines. Easy and Hard: never with junk across the page; a scribble along each stroke is accepted. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** This set holds most of the cornered capitals, and it is where the judge is loosest. Measured: M (3 corners), V (1), Z (2) with every corner rounded by a quarter are accepted at every level and with no model; rounded right off (half), M and Z are still accepted everywhere and V is refused only at L3. An oval 80% of V's size is accepted as V at L1 and L2. A, whose point is made by two strokes meeting, refuses ovals and scribbles across. Strokes of A in another order: refused (order) traced, refused (shape) with no model. Wobbly careful letters pass 20 of 20 at 10 to 15 px; at 20 to 25 px A passes 20 / 19 / 18. **Play accepts anything.** *What a corner judge would need:* M 3 sharp turns (152, 125, 152 degrees turned), N 2 (153, 153), V 1 (142), W 3 (147, 140, 147), Z 2 (120, 120), all inside one stroke, with straight sides between them. A, K, X, Y have no corner inside a stroke; A's point is where strokes 1 and 2 meet. These turns are sharp (the pen nearly doubles back), so they are easy to tell from a curve: a rounded V turns the same 142 degrees but spread over a long arc.
8. **Levels.** As print-upper-lines (`levels.json:19-21`).
9. **Too hard for a 3 to 4 year old?** L1 no for V and X. M, N, W are one long stroke with 2 or 3 turn-backs; hard to keep going without lifting. L3 as print-upper-lines.
10. **Praise.** As print-upper-lines. Finish: "Your kite flies! Slanted lines lean like a slide."
11. **Verdict: `judge`.**
   - A. Count the sharp turns of M, N, V, W, Z and check the sides between them are straight; A's strokes must meet at the top (L, shared).
   - B. Play (S).
   - C. Pen waits for the guide (S).

## print-upper-curves

Rules `src/core/activities/writing/tracing.ts:296-348` (set `BCDGJOPQRSU`, `tracing.ts:177`). View `src/scenes/activities/writing/PrintLettersView.ts`. Levels `content/writing/levels.json:24-26`. Registered `src/core/worlds.ts:1059`.

1. **Ask.** "These letters have curves. Start at the green dot and follow the arrows around." (`writing.print-upper-curves.intro`), then each letter's stroke line. Trace each stroke.
2. **Answers on screen.** One letter. 3 / 4 / 2 letters a game (`levels.json:24-26`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 3-9 / 5-11 / 4-9 junk lines. Easy and Hard: never with junk in general, but measured, a zigzag across the whole box is accepted as S at L1 and L2. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** Measured on C, O, S. A closed oval is accepted as C at every level (and an 80% oval at L1 and L2): O passes for C when traced. With no model it is refused. O: an oval the right way is accepted (right), against the arrows refused, 3/4 closed refused, 9/10 closed accepted. S: ovals refused; a zigzag across the box accepted at L1 and L2. Scribble along the stroke accepted for all three. The existing tests allow O for G, O for U and U for O with no model on purpose (`tests/unit/writing-trace.test.ts:193`). Wobbly careful letters pass 20 of 20 at both wobble sizes. **Play accepts anything.** *What a corner judge would need:* here it is the other way round: C, J, O, S, U must have **no** sharp turn. O and Q's first stroke are closed; C must stay open (its ends must not meet). G has one corner (92 degrees). B, D, P, R have straight stems, and their corners are where the bowl meets the stem (B 3, D 2, P 1, R 1).
8. **Levels.** As print-upper-lines (`levels.json:24-26`).
9. **Too hard for a 3 to 4 year old?** L1 no for C, O, U, J. B, R, G, S are hard shapes for a 3 year old's hand; that is the content, not the judge. L3 as print-upper-lines.
10. **Praise.** As print-upper-lines. Finish: "A rainbow of letters! Curvy letters go around, like C and O."
11. **Verdict: `judge`.**
   - A. C must stay open and O must close; bowls must meet their stems (L, shared).
   - S's corridor swallows a blind zigzag at L1 and L2: raise `cover` or check the line follows the stroke in order (M).
   - B. Play (S).

## trace-numbers

Rules `src/core/activities/writing/tracing.ts:371-394`. View `src/scenes/activities/writing/TraceNumbersView.ts`. Levels `content/writing/levels.json:29-31`. Registered `src/core/worlds.ts:1069`.

1. **Ask.** L1 and L2: "Trace the number. Then that many fish swim into the bowl, and we count them!" (`writing.trace-numbers.intro`, `TraceNumbersView.ts:41`), then each numeral's stroke line (`TraceNumbersView.ts:59-62`). L3: "Count the fish in the bowl. Then write how many, on the lines!" (`writing.trace-numbers.intro-count`): the fish are shown first with a "fish = ?" note and the child writes the numeral with no model (`TraceNumbersView.ts:65-74`, `tracing.ts:378`).
2. **Answers on screen.** One numeral. L1 3 of 0 to 5; L2 4 of 0 to 9; L3 2 of 0 to 9 written with no model, then one number from 10 to 20 traced (`levels.json:29-31`, `tracing.ts:376-383`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 3-5 / 4-6 / 4-5 junk lines. Easy and Hard: never with junk; a scribble along the stroke is accepted. (c) Pen not held.
5. **Listening.** Intro and each numeral's line spoken; not held for the pen. L1 and L2 picture the numeral itself; after tracing, that many fish swim in and are counted aloud (`TraceNumbersView.ts:81-110`). L3 pictures the amount, not the numeral: the one level in this family with a real question.
6. **Help.** Traced: Shared 6. L3 no model: Shared 7; the first "not yet" draws the numeral, so the count is answered for the child after one try. Nothing counts the fish aloud before the child writes.
7. **Judging.** Measured on 1, 4, 7, 8 (7 and 8 are not asked at L1). Ovals refused for all four. 1, 4, 7 with corners rounded by a quarter and by half: accepted at every level and with no model. Scribble along: accepted. Half size, wrong way round, mirror image, a line through the middle: refused traced. 8 left open at 9/10: accepted. Wobbly careful numerals: 20 of 20 at both wobble sizes. **Play accepts anything**, including at L3, where the model also stays up (`kit.ts:331`), so the counting question disappears. *What a corner judge would need:* 1 has 1 corner (131 degrees turned), 2 has 1 (127), 4 has 1 in its first stroke (116), 5 has 1 (141) and its hat must meet its stem, 7 has 1 (110). 3's waist (174) and 9's (177) are turn-backs, not corners. 0 and 8 are closed with no corner; 6 has none and is open.
8. **Levels.** L1 0 to 5 at 350 px, corridor 50, a leading star; L2 0 to 9, 42 px; L3 count the fish and write with no model, then trace one teen (`levels.json:29-31`). Up and down as Shared 11.
9. **Too hard for a 3 to 4 year old?** L1 no. L3 yes: count up to 9 fish, remember the numeral's shape and write it on empty lines, with no way on in Easy or Hard except watching the model.
10. **Praise.** L1 and L2: the fish swim in and are counted aloud, one by one (`TraceNumbersView.ts:81-110`): praise that teaches. Finish: "You wrote your numbers, and the fish bowl is full of friends!"
11. **Verdict: `judge`.**
   - A. Corners of 1, 2, 4, 5, 7; 0 and 8 must close (L, shared).
   - B. Play at L3 leaves the numeral on screen, so "count and write" becomes "make a mark" (S).
   - L3: count the fish aloud once before the child writes, and say why a try was "not yet" (S).

## print-lower-c

Rules `src/core/activities/writing/tracing.ts:296-348` (set `cadgoq`, `tracing.ts:183`). View `src/scenes/activities/writing/PrintLettersView.ts`. Levels `content/writing/levels.json:34-36`. Registered `src/core/worlds.ts:1102`.

1. **Ask.** "These small letters start like a c. Start at the green dot and curve around." (`writing.print-lower-c.intro`), then each letter's stroke line (ids `writing.lower.*`). Trace each stroke of a small letter on handwriting lines.
2. **Answers on screen.** One letter. 3 / 4 / 2 letters a game (`levels.json:34-36`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 4-6 / 6-8 / 5-6 junk lines. Easy and Hard: never with junk in general; measured on small a, a zigzag across the box is taken as its first stroke at L1 and L2 (1 of 2), and an oval over it too. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** Measured on o and a. The letters are 140 px tall and the corridor is 48 px at L1, 42 at L2 (`levels.json:34-35`): the band is more than half the letter's height, so the middle of a small letter is almost all "inside". Small o: an oval accepted (right); wrong way refused. Small a: an oval is its first stroke. Scribble along each stroke: accepted traced, refused with no model. Wobbly careful letters traced: 20 of 20 at 10 to 15 px. With no model: a 19 of 20 at 10 to 15 px, and at 20 to 25 px only o 6 of 20 and a 2 of 20: the no-model judge is far stricter for small letters than the trace judge, because its allowance is a share of the letter's size (`levels.json:36`, radius 0.14: under 20 px on a small letter). **Play accepts anything.** *What a corner judge would need:* none of c, a, d, g, o, q has a corner. What matters is closedness: o and the bowls of d, g, q are closed strokes; c must stay open; a's bowl must be met by its stick.
8. **Levels.** L1 solid model, scale 4 (x-height 140 px), corridor 48 px, a leading star; L2 corridor 42 px; L3 dotted model at scale 3.5 (122 px), 34 px, then written again with no model (`levels.json:34-36`).
9. **Too hard for a 3 to 4 year old?** L1 no as judged (the band is wide), though small letters are small shapes for that age. L3's no-model turn is too hard and refuses even careful wobbly letters.
10. **Praise.** As print-upper-lines. Finish: "Your banner is full of small letters! They all start with a curve, like c."
11. **Verdict: `judge`.**
   - The corridor should be a share of the letter's size, not 48 px for a 140 px letter (M, shared by the four small-letter games).
   - The no-model allowance is too tight for small letters while the traced one is too loose: set both from the same share of size (S, in the level table).
   - B and C (S each).

## print-lower-down

Rules `src/core/activities/writing/tracing.ts:296-348` (set `litjuykf`, `tracing.ts:184`). View `src/scenes/activities/writing/PrintLettersView.ts`. Levels `content/writing/levels.json:39-41`. Registered `src/core/worlds.ts:1112`.

1. **Ask.** "These small letters start with a line down. Start at the green dot and go down." (`writing.print-lower-down.intro`), then each letter's stroke line. Trace each stroke.
2. **Answers on screen.** One letter. 3 / 4 / 2 letters a game (`levels.json:39-41`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No, except that the dot of i and j is a tap by design (`tracing.ts:101-102`). (b) and (d) Play: 5-7 / 6-9 / 5-7 junk lines. Easy and Hard: never with junk. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** Measured on small i. Ovals, a zigzag across, and a line through the middle are refused at every level. Scribble along each stroke accepted. Half size: the dot is taken, the stick refused. Wobbly careful: 20 of 20 at 10 to 15 px, traced and with no model. **Play accepts anything.** *What a corner judge would need:* no letter in this set has a corner inside a stroke. All start with a straight down line, so straightness of the first stroke is the thing to judge. t, f, k are crossings; u's stick meets its curve (1 meeting corner); k's two slants meet at the stem.
8. **Levels.** As print-lower-c (`levels.json:39-41`). Tall letters (l, t, k, f) are 280 px at L1.
9. **Too hard for a 3 to 4 year old?** L1 no for l, i, t: these are the easiest small letters. L3 as print-lower-c.
10. **Praise.** As print-upper-lines. Finish: "Your banner is full of small letters! They all start with a line down."
11. **Verdict: `judge`.**
   - A. Check the down line is straight (L, shared).
   - B and C (S each).

## print-lower-humps

Rules `src/core/activities/writing/tracing.ts:296-348` (set `hnmrbp`, `tracing.ts:185`). View `src/scenes/activities/writing/PrintLettersView.ts`. Levels `content/writing/levels.json:44-46`. Registered `src/core/worlds.ts:1122`.

1. **Ask.** "These small letters have humps. Go down, then back up and over the hump." (`writing.print-lower-humps.intro`), then each letter's stroke line. Trace each stroke.
2. **Answers on screen.** One letter. 3 / 4 / 2 letters a game (`levels.json:44-46`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 5-7 / 7-9 / 5-7 junk lines. Easy and Hard: never with junk. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** Measured on small n. Ovals, a zigzag across and a line through the middle are refused at every level. Scribble along each stroke accepted traced, refused with no model. Wobbly careful: traced 20 of 20 at 10 to 15 px (19 of 20 at L3 with 20 to 25 px); no model 20 of 20 at 10 to 15 px but 4 of 20 at 20 to 25 px. **Play accepts anything.** *What a corner judge would need:* no corner inside any stroke. The hump is a second stroke that starts on the stem: the judge would need "stroke 2 starts on stroke 1" and that the hump is a curve, not a point (an n drawn as an upside-down v is the common wrong form). b and p have a closed bowl as stroke 2.
8. **Levels.** As print-lower-c (`levels.json:44-46`).
9. **Too hard for a 3 to 4 year old?** L1 borderline: m is 3 strokes on a 140 px letter. L3 as print-lower-c.
10. **Praise.** As print-upper-lines. Finish: "Your banner is full of small letters! They go down, then over a hump."
11. **Verdict: `judge`.**
   - Corridor as a share of the letter's size (M, shared; see print-lower-c).
   - B and C (S each).

## print-lower-rest

Rules `src/core/activities/writing/tracing.ts:296-348` (set `esvwxz`, `tracing.ts:186`). View `src/scenes/activities/writing/PrintLettersView.ts`. Levels `content/writing/levels.json:49-51`. Registered `src/core/worlds.ts:1132`.

1. **Ask.** "These small letters are all different. Start at the green dot and follow the numbers." (`writing.print-lower-rest.intro`), then each letter's stroke line. Trace each stroke.
2. **Answers on screen.** One letter. 3 / 4 / 2 letters a game (`levels.json:49-51`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 4-5 / 5-7 / 4-6 junk lines. **Easy and Hard: this is the game where a blind scribble gets furthest.** Measured: a zigzag across the whole letter box is accepted as small z at every level; an oval is accepted as small v at every level; one straight line from the dot through the middle is accepted as small z at L1. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** Measured on v and z. These are the small letters with corners (v 1, w 3, z 2) and they are 140 px tall inside a band of 48 / 42 / 34 px each side, so the band covers nearly the whole letter. v with its corner rounded by a quarter: accepted. An oval: accepted as v at L1, L2 and L3. z: a zigzag across the box accepted at every level. With no model all of these are refused, and careful wobbly letters at 20 to 25 px are mostly refused too (v 10 of 20, z 6 of 20). Wobbly careful at 10 to 15 px: 20 of 20 traced and with no model. **Play accepts anything.** *What a corner judge would need:* v 1 sharp turn (126 degrees), w 3 (135, 127, 135), z 2 (129, 129), all inside one stroke with straight sides between. e has 1 (93, where its bar turns into the curve); s and x have none. This is the set where counting sharp turns would change the most verdicts.
8. **Levels.** As print-lower-c (`levels.json:49-51`).
9. **Too hard for a 3 to 4 year old?** L1 borderline: e and s are hard shapes; v, x, z are fine. L3 as print-lower-c.
10. **Praise.** As print-upper-lines. Finish: "Your banner is full of small letters! Each one is a little different."
11. **Verdict: `judge`.**
   - A. Count the sharp turns of v, w, z: today an oval is a v and a blind zigzag is a z (M for this set, part of the shared L).
   - Corridor as a share of the letter's size (M, shared).
   - B (S).

## letter-partners

Rules `src/core/activities/writing/tracing.ts:405-435`. View `src/scenes/activities/writing/LetterPartnersView.ts`. Levels `content/writing/levels.json:54-56`. Registered `src/core/worlds.ts:1142`.

1. **Ask.** "Every big letter has a small partner. Trace the big letter, then its small one." (`writing.letter-partners.intro`), then each letter's stroke line (`LetterPartnersView.ts:66-70`). The capital stays on the page while the small letter is written beside it (`LetterPartnersView.ts:73-79`).
2. **Answers on screen.** One pair at a time, from all 26 capitals (`tracing.ts:415`). 2 pairs at L1, 3 at L2 and L3 (`levels.json:54-56`).
3. **After a wrong try.** Shared 6 and 9; on no-model turns Shared 7.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 4-10 / 6-12 / 6 junk lines. Easy and Hard: never with junk (200 lines), and no `tries` number, so a child who cannot write the small letter from memory at L2 is held on it. (c) Pen not held.
5. **Listening.** Intro and each letter's line spoken; not held for the pen. L1 pictures both letters. L2 hides the small letter and L3 hides both: the child must know which small letter goes with the capital, and at L3 the capital too, from its spoken stroke line alone.
6. **Help.** Traced: Shared 6. No model: Shared 7, the model draws itself after every "not yet", which shows the answer but not why the try failed.
7. **Judging.** The same two judges as the print games; the letters are smaller here (scale 3.2: capitals 224 px, small letters 112 px, `levels.json:54-56`) with the same corridor of 48 / 42 / 34 px, so traced small letters are judged more loosely than anywhere else and no-model ones more strictly. Not measured separately at this scale; the small-letter sample in the Appendix is at scale 4. **Play accepts anything.** *What a corner judge would need:* the same facts as the capital and small-letter sets, at 0.8 of their size.
8. **Levels.** L1 both traced, 2 pairs; L2 capital traced, small letter with no model, 3 pairs; L3 both with no model (`levels.json:54-56`). Up and down as Shared 11.
9. **Too hard for a 3 to 4 year old?** L1 borderline (2 pairs, up to 10 strokes). L2 and L3 yes: recalling and writing a small letter from memory, with no way on.
10. **Praise.** Each finished pair fills a heart with one of four lines (`LetterPartnersView.ts:96-110`). Finish: "Two hearts full of letter partners! Big and small letters go together."
11. **Verdict: `judge`.**
   - E. L2 and L3 have no way on: give it the `tries` rule the other no-model games have (S).
   - D. The no-model "not yet" says why (S).
   - A and B as the letter games (shared).

## free-letters

Rules `src/core/activities/writing/tracing.ts:467-502`. View `src/scenes/activities/writing/FreeLettersView.ts`. Levels `content/writing/levels.json:59-61`. Registered `src/core/worlds.ts:1235`.

1. **Ask.** "Here you write letters with no gray line to trace. Write on the lines." (`writing.free-letters.intro`, `FreeLettersView.ts:54`), then "Can you write the big letter" or "the small letter" plus the letter's name (`FreeLettersView.ts:58-61`). The child writes the named letter on empty lines.
2. **Answers on screen.** None: empty lines. At L1 a tiny model sits in the corner (`FreeLettersView.ts:64-71`) with "Peek at the little letter in the corner if you like." 3 letters at L1, 4 at L2 and L3 (`levels.json:59-61`).
3. **After a wrong try.** Shared 7. The third "not yet" counts as done: "Here is how it goes. Watch it write itself. That one counts!" (`writing.free-letters.model`, `tracing.ts:493-501`).
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 3 / 4 / 4 junk lines. **Easy and Hard: 9 / 12 / 12 junk lines**, three scribbles a letter, each followed by the model drawing itself. Measured at L2: try 1 wrong, try 2 wrong, try 3 right. (c) Pen not held, but each try waits 1.2 s after the last line before it is judged (`kit.ts:246`, `kit.ts:400`).
5. **Listening.** The letter is named aloud. It is not pictured at L2 and L3: the child has to know the letter from its name. Not held for the pen.
6. **Help.** Try 1 and 2: "Let's look at how it goes. Watch, then have another go." and the model draws itself. Try 3: it counts. A worked example every time, which teaches; but the same line whether the shape, the stroke count or the order was the fault.
7. **Judging.** The no-model judge (Shared 2), radius 0.14 of the letter's size and 80% fit (`levels.json:59-61`). From the samples: wrong shapes are refused; a good letter in another stroke order is refused as "shape"; a half-size letter is accepted; careful wobbly small letters at 20 to 25 px are mostly refused (o 6 of 20, a 2 of 20). So it is strict about stroke order and small wobble and blind to corners (rounded L, M, V, Z all accepted). **Play accepts anything.** *What a corner judge would need:* the same facts as the capital and small-letter sets. With no model there is no place to look for a corner, so it needs corners counted along the child's own line and compared with the model's count.
8. **Levels.** L1 letters the child has traced before, with the corner model; L2 the same pool, no corner model; L3 any of the 52 letters (`levels.json:59-61`, `tracing.ts:480`). Up and down as Shared 11.
9. **Too hard for a 3 to 4 year old?** Yes at every level: it needs letter names and letter shapes from memory. It sits in the Paper Porch zone after the tracing games (`src/core/worlds.ts:1222`).
10. **Praise.** "Look at that! You wrote it all by yourself!" (`writing.free-letters.shine`, `FreeLettersView.ts:48`). Finish: "Your pencil is proud! You wrote letters all by yourself." The finish line is said even when all letters were counted on the third scribble.
11. **Verdict: `judge`.**
   - A scribble three times earns the letter and the "all by yourself" finish: a counted third try should not get the same praise, and should need some likeness (M).
   - D. Say why: another stroke order is refused as "shape" with no reason given (S).
   - The allowance refuses careful wobbly small letters: loosen the radius for small letters (S, level table).

## cursive-warm-up

Rules `src/core/activities/writing/warmup.ts`. View `src/scenes/activities/writing/WarmUpLinesView.ts` (opened as `cursive-warm-up`, `ActivityScene.ts:272`). Levels `content/writing/levels.json:64-66`. Registered `src/core/worlds.ts:1169`.

1. **Ask.** "Fly the kite to its cloud! Trace with one smooth line, without lifting your finger." (`writing.cursive-warm-up.intro`). The child drags a kite along a curved path to a cloud. Three paths a game.
2. **Answers on screen.** One path, one kite.
3. **After a wrong try.** As warm-up-lines: the only wrong try is a finger put down away from the kite; the kite keeps its place.
4. **Know-nothing finish.** (a) No. (b) and (d) Measured: a scribble along the path gets home on all 9 paths; a zigzag across the box gets home on none (6% to 54%); a straight swipe from start to home gets 1% to 25%. So the path has to be followed. (c) Pen not held (Shared 8).
5. **Listening.** Intro spoken once; later paths say a short line naming the move (ids `writing.cursive-move.*`, `WarmUpLinesView.ts:32-35`, `WarmUpLinesView.ts:107`). The path is drawn. "Without lifting your finger" is said but not judged: lifting and picking up again is allowed.
6. **Help.** "Pick up where the kite is waiting, and keep going." (`writing.cursive-warm-up.again`); from the second time the kite glows.
7. **Judging.** As warm-up-lines: home is 97% of the path, corridor 56 / 46 / 36 px (`levels.json:64-66`). Measured: exact and careful wobbly drags get home 20 of 20 on every path at both wobble sizes. The paths with sharp turns (swings 2, arches 1, swing-row 4, arch-row 3, loop-row 4) are finished with the turns cut by a quarter and by half. **Play is the same as Easy and Hard.** *What a corner judge would need:* nothing. These turns are where a swing meets the next swing; joined-up writing wants them smooth, so a corner judge should leave this game alone.
8. **Levels.** L1 one undercurve, overcurve or loop; L2 two in a row; L3 a row of them (`levels.json:64-66`).
9. **Too hard for a 3 to 4 year old?** L1 no as judged (one curve, a 56 px band). It belongs to the joined-up writing zone (`src/core/worlds.ts:1156`), which is not for that age.
10. **Praise.** As warm-up-lines. Finish: "Swing up, over, loop! Those are the moves of joined-up writing."
11. **Verdict: `good`.**
   - C. The drag can start before the guide finishes (S).

## cursive-lower-1

Rules `src/core/activities/writing/tracing.ts:296-348` (set `ituwelbhfkrsjp`, `tracing.ts:195`). View `src/scenes/activities/writing/PrintLettersView.ts` (`ActivityScene.ts:273`). Levels `content/writing/levels.json:69-71`. Registered `src/core/worlds.ts:1179`.

1. **Ask.** "Joined-up letters start on the bottom line and swing up. Start at the green dot." (`writing.cursive-lower-1.intro`), then each letter's stroke line (ids `writing.cursive.*`). Trace one joined-up small letter, usually in one stroke.
2. **Answers on screen.** One letter. 3 / 4 / 2 letters a game, picked from 14; no word is spelled (`tracing.ts:310-314`, `levels.json:69-71`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 3-5 / 4-7 / 4-5 junk lines. Easy and Hard: never with junk over 30 deals, but measured on single letters, a zigzag across the box is accepted as cursive e at L1. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** Measured on cursive l and e. Ovals, a line through the middle, half size and wrong way round are refused. Scribble along the stroke accepted. A zigzag across the box: accepted as e at L1, refused at L2 and L3. Wobbly careful: traced 20 of 20 at both sizes; no model e 19 of 20 at 10 to 15 px and 6 of 20 at 20 to 25 px. **Play accepts anything.** *What a corner judge would need:* a different rule from print. Almost every sharp turn in these letters is the pen going back down its own line (i 173 degrees, u 173 and 179, h 179, f 173, p 173 and 180). Real corners are few (r 124 and 106, s 135 and 119, k 135). A corner judge must skip turn-backs, or be left off for cursive.
8. **Levels.** As print-lower-c (`levels.json:69-71`).
9. **Too hard for a 3 to 4 year old?** Yes: joined-up letters are for children who already print.
10. **Praise.** As print-upper-lines. Finish: "Your banner is full! Those letters all swing up to start."
11. **Verdict: `judge`.**
   - B. Play finishes on 3 marks (S).
   - The L1 corridor (48 px on a 140 px letter) takes a blind zigzag as e: size the corridor from the letter (M, shared with the small print letters).
   - C (S).

## cursive-lower-2

Rules `src/core/activities/writing/tracing.ts:296-348` (set `acdgoqmnvxyz`, `tracing.ts:196`). View `src/scenes/activities/writing/PrintLettersView.ts` (`ActivityScene.ts:274`). Levels `content/writing/levels.json:74-76`. Registered `src/core/worlds.ts:1189`.

1. **Ask.** "These joined-up letters swing up, then go over and around. Start at the green dot." (`writing.cursive-lower-2.intro`), then each letter's stroke line. Trace one joined-up small letter.
2. **Answers on screen.** One letter. 3 / 4 / 2 letters a game, from 12 (`levels.json:74-76`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 3-4 / 4-5 / 4-5 junk lines. Easy and Hard: never over 30 deals, but measured, a zigzag across the box is accepted as cursive a at L1 and as cursive m at L1 and L2. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** Measured on cursive a and m. Ovals, a line through the middle, half size, wrong way round: refused. Scribble along: accepted. Zigzag across the box: a at L1, m at L1 and L2. Wobbly careful: traced 20 of 20; no model a 17 of 20 at 10 to 15 px and 13 of 20 at 20 to 25 px. **Play accepts anything.** *What a corner judge would need:* as cursive-lower-1. These letters fold back on themselves (a has 5 turns over 30 degrees, d 5, q 4, m 4, two of them turn-backs of 178), so turn counts are unsafe here. v, x, z keep their print corners (z 117 and 117).
8. **Levels.** As print-lower-c (`levels.json:74-76`).
9. **Too hard for a 3 to 4 year old?** Yes.
10. **Praise.** As print-upper-lines. Finish: "Your banner is full! Over and around, like a c and an o."
11. **Verdict: `judge`.**
   - Corridor sized from the letter: m takes a blind zigzag at L1 and L2 (M, shared).
   - B and C (S each).

## cursive-upper

Rules `src/core/activities/writing/tracing.ts:296-348` (all 26 capitals, `tracing.ts:197`). View `src/scenes/activities/writing/PrintLettersView.ts` (`ActivityScene.ts:275`). Levels `content/writing/levels.json:79-81`. Registered `src/core/worlds.ts:1199`.

1. **Ask.** "These are joined-up big letters. Start at the green dot and follow the numbers." (`writing.cursive-upper.intro`), then each letter's stroke line. Trace each stroke of a joined-up capital.
2. **Answers on screen.** One letter. 5 / 5 / 3 letters a game (`levels.json:79-81`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 5-9 / 5-9 / 6-10 junk lines. Easy and Hard: never over 30 deals; measured on single letters, a zigzag across the box is accepted as cursive capital S at every level. (c) Pen not held.
5. **Listening.** As print-upper-lines.
6. **Help.** Shared 6.
7. **Judging.** Measured on cursive capitals B and S. Ovals, a line through the middle, half size, wrong way round: refused. Scribble along: accepted. Zigzag across the box: S at L1, L2 and L3. Wobbly careful: 20 of 20 traced and with no model at both sizes. **Play accepts anything.** *What a corner judge would need:* mostly nothing. Cursive capitals are loops and flourishes (M has 10 turns over 30 degrees, N 7, W 7). The few true corners: Z (119, 115), D (99, 99, and it is closed), G (92), K (125).
8. **Levels.** L1 solid, corridor 48 px, a leading star, 5 letters; L2 42 px, 5 letters; L3 dotted, 34 px, 3 letters each traced then written with no model (`levels.json:79-81`).
9. **Too hard for a 3 to 4 year old?** Yes. Five ornate capitals is also the longest game in the family at L1.
10. **Praise.** As print-upper-lines. Finish: "Your banner is full of fancy big letters!"
11. **Verdict: `judge`.**
   - S is passed by a blind zigzag at every level: check the line follows the stroke in order, or raise `cover` for long winding strokes (M).
   - B and C (S each).

## cursive-joins

Rules `src/core/activities/writing/tracing.ts:513-541`. View `src/scenes/activities/writing/CursiveJoinsView.ts`. Levels `content/writing/levels.json:84-86`. Registered `src/core/worlds.ts:1209`.

1. **Ask.** "Now we join the letters! Trace the whole word in one line, then add any dots." (`writing.cursive-joins.intro`), then "Join the letters" plus the word (`CursiveJoinsView.ts:44-52`). The child traces a whole joined word in one long stroke, then its dots and crosses.
2. **Answers on screen.** One word. L1 "in", "it"; L2 "on", "ow", "we"; L3 two of "the", "and", "cat", "sun", "win", each traced then written with no model (`levels.json:84-86`).
3. **After a wrong try.** Shared 6 and 9.
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 5 / 3 / 4-6 junk lines. Easy and Hard: never with junk (200 lines); L3's no-model turn has no `tries`, so it holds a child who cannot do it. (c) Pen not held.
5. **Listening.** Intro and the word are spoken; the word is drawn as the model. Not held for the pen.
6. **Help.** Shared 6 traced, Shared 7 with no model.
7. **Judging.** Measured on "in", "on", "the". Ovals, zigzags across, a line through the middle, half size: refused (but a zigzag across the box is accepted as the long joined stroke of "in" at L1). Scribble along: accepted. Wrong way round: refused. Wobbly careful: 20 of 20 at 10 to 15 px except "the" at L3 (18 of 20); at 20 to 25 px "the" passes 13 / 19 / 14 of 20. So the longest words are where a careful child is most likely to be refused. **Play accepts anything.** *What a corner judge would need:* nothing. A joined word is one stroke with 3 to 12 turns over 30 degrees ("and" has 12), most of them turn-backs near 180. The thing worth judging here is that the word was written in one line without lifting; today that is asked for but a lift simply fails the stroke as "short".
8. **Levels.** L1 two-letter words joined on the bottom line, 2 words; L2 joins from the middle line, 3 words; L3 three-letter words, traced then with no model (`levels.json:84-86`).
9. **Too hard for a 3 to 4 year old?** Yes.
10. **Praise.** Each word grows a caterpillar by one segment a letter, with one of four lines (`CursiveJoinsView.ts:76-91`). Finish: "Your caterpillar is so long! You joined your letters into words."
11. **Verdict: `judge`.**
   - E. L3 no-model turn has no way on: give it the `tries` rule (S).
   - Long words refuse careful wobbly lines (18 of 20 on "the"): let the corridor grow a little with the length of the stroke (S, level table, then re-measure).
   - B (S).

## write-words

Rules `src/core/activities/writing/words.ts:79-112`. View `src/scenes/activities/writing/WriteWordsView.ts`. Levels `content/writing/levels.json:89-91`. Registered `src/core/worlds.ts:1245`.

1. **Ask.** "Let's write whole words! Listen to the word, look at the picture, then write it." (`writing.write-words.intro`, `WriteWordsView.ts:45`), then "Let's write the word" plus the word (`WriteWordsView.ts:49-54`), then "Trace each letter. Start at the green dot." or "Now write it again, all by yourself, on the lines."
2. **Answers on screen.** One word, 2 words a game. L1 a three-letter word traced; L2 traced, then written again with no model; L3 a four-letter word with no model (`levels.json:89-91`).
3. **After a wrong try.** Traced: Shared 6 and 9. No model: Shared 7, and the third "not yet" counts (`words.ts:48-58`).
4. **Know-nothing finish.** (a) No. (b) and (d) Play: 9-13 / 11-15 / 2 junk lines (at L3 one mark a word). Easy and Hard: never at L1 and L2; **6 junk lines at L3**, three scribbles a word. So the hardest level is the quickest to finish knowing nothing. (c) Pen not held.
5. **Listening.** The word is said aloud. The picture is shown with the word at L1 and L2; at L3 it is hidden behind an ear sign until the word is written (`WriteWordsView.ts:57-74`, `words.ts:109-111`) and the intro is "Listen to the word, then write it. The picture shows up when you are done." (`writing.write-words.intro-hear`), so the child spells a four-letter word from its sound alone. Not held for the pen.
6. **Help.** Traced: Shared 6. No model: "Let's look at how it goes. Watch, then have another go." and the word writes itself; on the third try "Here is how it goes. Watch it write itself. That one counts!" A worked example each time.
7. **Judging.** Traced letters use the trace judge at scale 3.2 (small letters 112 px tall inside a 48 / 42 px band, `levels.json:89-90`): looser than the letter games. The no-model word is judged as one drawing with every letter's strokes in order (Shared 2); not measured with right or wobbly whole words, only with junk. **Play accepts anything.** *What a corner judge would need:* the same facts as the small-letter sets, at 0.8 of their size; and for the no-model word, where each letter starts and ends.
8. **Levels.** L1 trace, L2 trace then write, L3 write a longer word from its sound (`levels.json:89-91`). Up and down as Shared 11.
9. **Too hard for a 3 to 4 year old?** L1 borderline: tracing a three-letter word is 9 to 13 strokes. L2 and L3 yes: spelling from memory.
10. **Praise.** The word's picture "comes to life": "You wrote the word! Look, the picture came to life!" (`writing.write-words.shine`, `WriteWordsView.ts:77-96`). Finish: "You wrote whole words! Letters side by side make words."
11. **Verdict: `judge`.**
   - L3 finishes on 6 scribbles (Easy and Hard) or 2 marks (Play): the counted third try should need some likeness, and should not move the level up (M).
   - B. Play at L3 (S).
   - The traced letters at scale 3.2 need the size-based corridor (M, shared).

## my-name

Rules `src/core/activities/writing/words.ts:156-215`. View `src/scenes/activities/writing/MyNameView.ts`. Levels `content/writing/levels.json:94-96`. Registered `src/core/worlds.ts:1255`.

1. **Ask.** "This is your name! Let's write it." (`writing.my-name.intro`, `MyNameView.ts:59-62`). L1: "Which letter does your name start with? Tap it." with the name shown at the top and 3 letter cards (`MyNameView.ts:86-104`), then trace that first letter. L2: trace every letter of the name. L3: "Write your name, all by yourself. The big letter goes first."
2. **Answers on screen.** L1: 3 letter cards for the first letter (`words.ts:179-186`, `levels.json:94`). L2 and L3: no choice.
3. **After a wrong try.** L1 cards: the wrong card stays and stays tappable; the hint is "Look at the first letter of your name, at the top." (`writing.my-name.find-again`, `MyNameView.ts:106-129`). With 3 cards the answer is reached by trying each. Nothing is lost. Tracing: Shared 6. No model (L3): Shared 7 and the third try counts.
4. **Know-nothing finish.** (a) No: the same wrong card stays wrong. (b) Cards: measured over 2,000 plays, random taps that take the glowing card once it shows find the letter in 2.1 taps on average, 3 at most. (d) Play, name "Sam": 1 / 6 / 3 junk lines after the pick. Easy and Hard: never at L1 and L2; 9 junk lines at L3. (c) The cards are buttons and are held while the guide speaks; the pen is not (Shared 8).
5. **Listening.** Each step's line is spoken. The name is written at the top, so the card question can be answered by matching shapes; the hint says exactly that. Cards held, pen not.
6. **Help.** Cards: 1st wrong the "look at the top" line, 2nd the line and the right card glows (`rules.ts:44`, `tracing.ts:73`; measured: the glow showed in 886 of 2,000 random plays, which is two wrong taps in a row). That first hint teaches: it tells the child where to look. Tracing: Shared 6. L3: the name writes itself.
7. **Judging.** As write-words: trace judge for traced letters, no-model judge for the whole name at L3 with the third try counted. Not measured with a rightly written name. **Play accepts anything** for the writing; the card pick is judged the same in every mode (measured). *What a corner judge would need:* the facts for whatever letters are in the child's name; nothing special to this game.
8. **Levels.** L1 find the first letter among 3 and trace it; L2 trace the whole name; L3 write the whole name with no model (`levels.json:94-96`). Up and down as Shared 11; L1 is one traced letter a game, so a move up takes several games.
9. **Too hard for a 3 to 4 year old?** L1 no: one letter, their own, matched by shape and traced with a wide band. L2 depends on the length of the name. L3 yes.
10. **Praise.** The name goes up on a door sign (`MyNameView.ts:151-165`). Finish: "You wrote your name! Now everyone knows whose it is."
11. **Verdict: `judge`.**
   - B. In Play, L1 is one tap on a card and one mark anywhere (S).
   - L3: nine scribbles earn "You wrote your name!"; as write-words (M, shared).
   - C. Pen waits for the guide (S).

## greeting-card

Rules `src/core/activities/writing/words.ts:239-315`. View `src/scenes/activities/writing/GreetingCardView.ts`. Levels `content/writing/levels.json:99-101`. Registered `src/core/worlds.ts:1265`.

1. **Ask.** "Let's make a card! Pick the front you like best." (`writing.greeting-card.intro`, `GreetingCardView.ts:69-71`), then "What should your card say? Pick a word." (4 word buttons: love, joy, hi, the child's name, `GreetingCardView.ts:138-158`), then trace or write it, then add up to 6 stickers and keep the card (`GreetingCardView.ts:209-300`).
2. **Answers on screen.** 6 card fronts and 4 words (`words.ts:220-226`); none is wrong. Then one word to write.
3. **After a wrong try.** Only the writing can be wrong. L1 traced: Shared 6. L2 and L3 no model: Shared 7 and the third try counts (`words.ts:48-58`).
4. **Know-nothing finish.** (a) No for the writing. (b) and (d) With the word "love": Play 4 / 1 / 1 junk lines; Easy and Hard never at L1, **3 junk lines at L2 and L3**. The picks cannot be wrong. (c) The buttons are held while the guide speaks; the pen is not.
5. **Listening.** Every step is spoken. The four word buttons show only the written word, with no picture, and a tap picks the word at once and then says it (`GreetingCardView.ts:142-156`, `GreetingCardView.ts:161-177`): a child who cannot read picks blind and hears what the card will say afterwards. At L2 a small model of the word sits in the corner (`words.ts:261-264`, `GreetingCardView.ts:176`); at L3 nothing is shown (`levels.json:100-101`).
6. **Help.** Writing: as write-words.
7. **Judging.** As write-words at scale 3.2. Not measured with a rightly written word. **Play accepts anything** for the writing. *What a corner judge would need:* v in "love" (1 sharp turn), y in "joy", and the letters of the child's name.
8. **Levels.** L1 trace the word; L2 write it with a corner model; L3 write it with nothing shown (`levels.json:99-101`).
9. **Too hard for a 3 to 4 year old?** L1 no for "hi" (2 letters); "love" is 4 letters to trace. Picking a front and the stickers are right for the age; picking the word needs reading (row 5). L2 and L3 yes for the writing, but the third try lets the card be finished.
10. **Praise.** The card is the praise: it is finished, decorated and saved to My pictures: "Your card is saved in My pictures. A grown-up can print it for you." (`writing.greeting-card.saved`). Finish: "You made a card and wrote on it yourself! Who will you give it to?"
11. **Verdict: `judge`.**
   - The word buttons cannot be read by the child: say each word before it is picked (a first tap says it, a second picks it) (S).
   - "…and wrote on it yourself!" is said after three scribbles: use another closing line when the word was counted, not written (S).
   - B. Play (S).
   - Not checked: what the saved card shows when the writing was a scribble (the child's lines or the model).

## free-draw

Rules `src/core/activities/calm/draw.ts`. View `src/scenes/activities/calm/FreeDrawView.ts`. Levels `content/calm/levels.json:8-10`. Registered `src/core/worlds.ts:891`. No right answer: rows 1, 9, 10 and a verdict.

1. **Ask.** "Draw anything you like! Pick a brush and a color, and tap the check when you finish." (`calm.free-draw.intro`, `FreeDrawView.ts:36`). Free play: 3 brush sizes, 10 colours, stamps, a clean-page button that asks first ("Start a clean page? Tap the clean page to clear it, or your drawing to keep it.") (`draw.ts:19-21`, `draw.ts:125`, `FreeDrawView.ts:46-56`). The star comes once there is any mark and the check is tapped (`draw.ts:145-150`); with an empty page the check says "Draw something first, then tap the check." (`FreeDrawView.ts:275-285`).
9. **Too hard for a 3 to 4 year old?** No. One finger, no reading; the buttons are pictures. The paper is an ordinary touch area, so it does wait while the guide speaks (`FreeDrawView.ts:59-63`). The page holds 300 marks (`content/calm/levels.json:8`); then "Your paper is full! Tap the check to keep your drawing."
10. **Praise.** "What a great drawing! You made something new." (`calm.free-draw.done`) and the drawing is saved to My pictures (`src/scenes/activities/calm/kit.ts:156-168`). The same line every time.
11. **Verdict: `good`.** No changes asked for.

## dot-to-dot

Rules `src/core/activities/calm/dots.ts:128-178`. View `src/scenes/activities/calm/DotToDotView.ts`. Levels `content/calm/levels.json:33-35`. Registered `src/core/worlds.ts:911`.

1. **Ask.** "Tap the dots in order to make a picture. Start with the first one!" (`calm.dot-to-dot.intro`, `DotToDotView.ts:38`). The child taps numbered dots in counting order; a line joins them and the finished outline fills with colour. Two pictures a game, from 9 (`dots.ts:43-61`).
2. **Answers on screen.** Every dot not yet joined is a choice. The level table says 10 dots, 20 dots, then 10 counted by twos and 26 letters (`content/calm/levels.json:33-35`). **As wired the child gets 10, 10, 20**: the view passes the panel's level 0, 1, 2 to a loader that counts from 1 (`DotToDotView.ts:29`, `src/core/activities/calm/levels.ts:15`). Measured: level numbers 0 and 1 both pick the first row, 2 picks the second, and the top row (twos and letters) is never reached.
3. **After a wrong try.** The wrong dot shakes and stays tappable; joined dots are ignored (`dots.ts:164-165`, `DotToDotView.ts:126`). Nothing is lost. The count of wrong tries is kept for the whole picture, not for each dot (`dots.ts:165`, `rules.ts:83-88`). Measured: three wrong taps on dot 1 give say, say, show; after that every wrong tap anywhere in the picture lights the next dot at once.
4. **Know-nothing finish.** (a) No: measured, tapping dot 1 sixty times joins 1 of 10. (b) Measured, random taps on unjoined dots, taking the lit dot when it shows: 37.8 taps on average for the 20 dots of a game (42 at most), against 20 for a child who knows the order; 76.8 (82 at most) for 40 dots. In words: three wrong taps, then "tap anything, then tap the lit one" to the end. (c) The dots are buttons and wait while the opening line is said (`DotToDotView.ts:71`); the second picture's line is not held (`ActivityScene.ts:793-796`), which matters little as the page is locked while it is built (`DotToDotView.ts:140-152`).
5. **Listening.** The opening line is spoken and held. Each right tap says the dot's number or letter (`DotToDotView.ts:132-137`): the count is heard as it is made. The dots carry their numerals, so the ask is pictured.
6. **Help.** 1st and 2nd wrong tap: "Which dot comes next? Look at the last one you joined." (`calm.dot-to-dot.again`, `DotToDotView.ts:120`). 3rd: the same line and the next dot glows (`DotToDotView.ts:121-124`). The line points at the right place to look but never says the number ("after three comes four"). After the third wrong tap in a picture the glow comes on every wrong tap, so from then on it is only the answer lit up.
7. **Judging.** Tap, not drawn: the next dot in order is right, any other unjoined dot is wrong (`dots.ts:162-169`). Target sizes 96 / 80 / 64 px (`content/calm/levels.json:33-35`). **Play is the same as Easy and Hard**: the rules have no Play branch (read; `src/core/activities/calm/levels.ts:15`). No drawing is judged, so a corner judge does not apply.
8. **Levels.** Written: 10 dots twice; 20 dots twice; then 10 dots counted by twos and 26 letters a to z. As wired: 10, 10, 20, and the twos and letters lines (`calm.dot-to-dot.twos`, `calm.dot-to-dot.letters`) are never heard. Up and down as Shared 11, but the first move up changes nothing. Read: the colouring, maze and memory games pass their level the same way (they belong to another family's audit).
9. **Too hard for a 3 to 4 year old?** The first row no, with help: numerals 1 to 10 in order, big dots, each number said aloud. The 20-dot row yes for most 3 year olds (numerals 11 to 20). No reading of words is needed.
10. **Praise.** Each right tap: a pop, a line drawn, the number said. A finished picture fills with colour: "A picture! Here comes another one." (`calm.dot-to-dot.next`). Finish: "You joined every dot in order! Counting makes pictures." (`calm.dot-to-dot.done`). Said even when most dots were lit first.
11. **Verdict: `choices`.**
   - The level is off by one: pass level + 1 so the three rows are 10, 20, twos and letters (S; add a test that the top row is reachable).
   - Count wrong tries for each dot, not for the whole picture, so the glow has to be earned again (S).
   - The hint says the number that comes next ("You joined three. What comes after three?") before any dot is lit (M: it needs the spoken numbers stitched into the line).

---

## Appendix: every measured verdict

Copied whole from the probe's output file. Each verdict is what the game's own rule classes returned. One run, one test file, 1 test passed; no other tests, no build and no browser were run.

Things these tables do not show: nothing was measured with a real finger; `letter-partners`, `write-words`, `my-name` and `greeting-card` were measured with junk lines only, not with right or wobbly writing at their own letter size; the "junk" child repeats one line, so a child who mixes lines is not covered.

Written by tests/unit/zz-writing-drawing-probe.test.ts (a throwaway). Every verdict is what the game's own rules returned.

### Shapes (trace-shapes)

Trace cells: strokes of the model that took the line / strokes in the model, then the reason for the first refusal (start, direction, order, off, short).
Easy and Hard gave the same verdict at every level in every row (checked below), so they share a column. "free" is the item drawn with no model, scored (Easy/Hard).
A level in brackets is one where the game does not ask for this item; its tolerance was measured all the same.

| model | drawing | L1 easy/hard | L2 easy/hard | L3 easy/hard | Play L1/L2/L3 | free, scored | free, Play |
|---|---|---|---|---|---|---|---|
| shape circle | oval over the model, with the arrows | 1/1 | (1/1) | 1/1 | 1/1 | ok | ok |
| shape circle | oval over the model, against the arrows | 0/1 direction | (0/1 direction) | 0/1 direction | 1/1 | ok | ok |
| shape circle | oval, 80% of the size, with the arrows | 1/1 | (1/1) | 1/1 | 1/1 | ok | ok |
| shape circle | oval, 80% of the size, against the arrows | 0/1 direction | (0/1 direction) | 0/1 direction | 1/1 | ok | ok |
| shape circle | scribble to and fro along each stroke | 1/1 | (1/1) | 1/1 | 1/1 | ok | ok |
| shape circle | scribble across the whole box, one line from the dot | 0/1 off | (0/1 off) | 0/1 off | 1/1 | shape | ok |
| shape circle | one straight line across the middle | 0/1 start | (0/1 start) | 0/1 start | 1/1 | shape | ok |
| shape circle | one straight line from the dot through the middle | 0/1 off | (0/1 off) | 0/1 off | 1/1 | shape | ok |
| shape circle | right shape, half size, begun on the dot | 0/1 off | (0/1 off) | 0/1 off | 1/1 | ok | ok |
| shape circle | right shape, half size, in the middle | 0/1 start | (0/1 start) | 0/1 start | 1/1 | ok | ok |
| shape circle | right shape, every stroke the wrong way round | 0/1 direction | (0/1 direction) | 0/1 direction | 1/1 | ok | ok |
| shape circle | mirror image (flipped left to right) | 0/1 direction | (0/1 direction) | 0/1 direction | 1/1 | ok | ok |
| shape circle | closed shape left open (3/4 drawn) | 0/1 short | (0/1 short) | 0/1 short | 1/1 | ok | ok |
| shape circle | closed shape left open (9/10 drawn) | 1/1 | (1/1) | 1/1 | 1/1 | ok | ok |
| shape circle | RIGHT: the model itself | 20/20 whole | (20/20 whole) | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape circle | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | (20/20 whole) | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape circle | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | (20/20 whole) | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape cross | oval over the model, with the arrows | 0/2 off | (0/2 off) | 0/2 off | 2/2 | shape | ok |
| shape cross | oval over the model, against the arrows | 0/2 off | (0/2 off) | 0/2 off | 2/2 | shape | ok |
| shape cross | oval, 80% of the size, with the arrows | 0/2 off | (0/2 off) | 0/2 off | 2/2 | shape | ok |
| shape cross | oval, 80% of the size, against the arrows | 0/2 off | (0/2 off) | 0/2 off | 2/2 | shape | ok |
| shape cross | scribble to and fro along each stroke | 2/2 | (2/2) | 2/2 | 2/2 | ok | ok |
| shape cross | scribble across the whole box, one line from the dot | 0/2 off | (0/2 off) | 0/2 off | 2/2 | shape | ok |
| shape cross | one straight line across the middle | 1/2 order | (1/2 order) | 1/2 order | 2/2 | shape | ok |
| shape cross | one straight line from the dot through the middle | 1/2 start | (1/2 start) | 1/2 start | 2/2 | shape | ok |
| shape cross | right shape, half size, begun on the dot | 0/2 short | (0/2 short) | 0/2 short | 2/2 | ok | ok |
| shape cross | right shape, half size, in the middle | 0/2 start | (0/2 start) | 0/2 start | 2/2 | ok | ok |
| shape cross | right shape, every stroke the wrong way round | 0/2 direction | (0/2 direction) | 0/2 direction | 2/2 | ok | ok |
| shape cross | right shape, strokes in the opposite order | 0/2 order | (0/2 order) | 0/2 order | 2/2 | ok | ok |
| shape cross | mirror image (flipped left to right) | 1/2 direction | (1/2 direction) | 1/2 direction | 2/2 | ok | ok |
| shape cross | RIGHT: the model itself | 20/20 whole | (20/20 whole) | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape cross | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | (20/20 whole) | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape cross | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | (20/20 whole) | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape square | oval over the model, with the arrows | (1/1) | 1/1 | 0/1 short | 1/1 | ok | ok |
| shape square | oval over the model, against the arrows | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | ok | ok |
| shape square | oval, 80% of the size, with the arrows | (0/1 off) | 0/1 off | 0/1 off | 1/1 | ok | ok |
| shape square | oval, 80% of the size, against the arrows | (0/1 off) | 0/1 off | 0/1 off | 1/1 | ok | ok |
| shape square | corners rounded (cut 1/4 of the side) | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| shape square | corners rounded right off (cut 1/2 of the side) | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| shape square | scribble to and fro along each stroke | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| shape square | scribble across the whole box, one line from the dot | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| shape square | one straight line across the middle | (0/1 start) | 0/1 start | 0/1 start | 1/1 | shape | ok |
| shape square | one straight line from the dot through the middle | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| shape square | right shape, half size, begun on the dot | (0/1 off) | 0/1 off | 0/1 off | 1/1 | ok | ok |
| shape square | right shape, half size, in the middle | (0/1 start) | 0/1 start | 0/1 start | 1/1 | ok | ok |
| shape square | right shape, every stroke the wrong way round | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | ok | ok |
| shape square | mirror image (flipped left to right) | (0/1 start) | 0/1 start | 0/1 start | 1/1 | ok | ok |
| shape square | closed shape left open (3/4 drawn) | (0/1 short) | 0/1 short | 0/1 short | 1/1 | ok | ok |
| shape square | closed shape left open (9/10 drawn) | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| shape square | RIGHT: the model itself | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape square | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape square | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape triangle | oval over the model, with the arrows | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| shape triangle | oval over the model, against the arrows | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| shape triangle | oval, 80% of the size, with the arrows | (1/1) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| shape triangle | oval, 80% of the size, against the arrows | (0/1 direction) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| shape triangle | corners rounded (cut 1/4 of the side) | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| shape triangle | corners rounded right off (cut 1/2 of the side) | (1/1) | 1/1 | 1/1 | 1/1 | shape | ok |
| shape triangle | scribble to and fro along each stroke | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| shape triangle | scribble across the whole box, one line from the dot | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| shape triangle | one straight line across the middle | (0/1 start) | 0/1 start | 0/1 start | 1/1 | shape | ok |
| shape triangle | one straight line from the dot through the middle | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| shape triangle | right shape, half size, begun on the dot | (0/1 short) | 0/1 short | 0/1 short | 1/1 | ok | ok |
| shape triangle | right shape, half size, in the middle | (0/1 start) | 0/1 start | 0/1 start | 1/1 | ok | ok |
| shape triangle | right shape, every stroke the wrong way round | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | ok | ok |
| shape triangle | mirror image (flipped left to right) | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | ok | ok |
| shape triangle | closed shape left open (3/4 drawn) | (0/1 short) | 0/1 short | 0/1 short | 1/1 | ok | ok |
| shape triangle | closed shape left open (9/10 drawn) | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| shape triangle | RIGHT: the model itself | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape triangle | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| shape triangle | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |

Rows where Easy and Hard differed at the same level: 0.

### Capitals with corners (print-upper-lines: E, L; print-upper-slants: A, M, V, Z)

Trace cells: strokes of the model that took the line / strokes in the model, then the reason for the first refusal (start, direction, order, off, short).
Easy and Hard gave the same verdict at every level in every row (checked below), so they share a column. "free" is the item drawn with no model, scored (Easy/Hard).
A level in brackets is one where the game does not ask for this item; its tolerance was measured all the same.

| model | drawing | L1 easy/hard | L2 easy/hard | L3 easy/hard | Play L1/L2/L3 | free, scored | free, Play |
|---|---|---|---|---|---|---|---|
| print capital A | oval over the model, with the arrows | 0/3 off | 0/3 off | 0/3 off | 3/3 | shape | ok |
| print capital A | oval over the model, against the arrows | 0/3 off | 0/3 off | 0/3 off | 3/3 | shape | ok |
| print capital A | oval, 80% of the size, with the arrows | 0/3 off | 0/3 off | 0/3 off | 3/3 | shape | ok |
| print capital A | oval, 80% of the size, against the arrows | 0/3 off | 0/3 off | 0/3 off | 3/3 | shape | ok |
| print capital A | scribble to and fro along each stroke | 3/3 | 3/3 | 3/3 | 3/3 | ok | ok |
| print capital A | scribble across the whole box, one line from the dot | 0/3 off | 0/3 off | 0/3 off | 3/3 | shape | ok |
| print capital A | one straight line across the middle | 0/3 start | 0/3 start | 0/3 start | 3/3 | shape | ok |
| print capital A | one straight line from the dot through the middle | 0/3 off | 0/3 off | 0/3 off | 3/3 | shape | ok |
| print capital A | right shape, half size, begun on the dot | 0/3 short | 0/3 short | 0/3 short | 3/3 | ok | ok |
| print capital A | right shape, half size, in the middle | 0/3 start | 0/3 start | 0/3 start | 3/3 | ok | ok |
| print capital A | right shape, every stroke the wrong way round | 0/3 direction | 0/3 direction | 0/3 direction | 3/3 | direction | ok |
| print capital A | right shape, strokes in the opposite order | 1/3 order | 1/3 order | 1/3 order | 3/3 | shape | ok |
| print capital A | mirror image (flipped left to right) | 0/3 order | 0/3 order | 0/3 order | 3/3 | shape | ok |
| print capital A | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital A | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital A | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 19/20 whole | 18/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital E | oval over the model, with the arrows | 0/4 off | 0/4 off | 0/4 off | 4/4 | shape | ok |
| print capital E | oval over the model, against the arrows | 0/4 off | 0/4 off | 0/4 off | 4/4 | shape | ok |
| print capital E | oval, 80% of the size, with the arrows | 0/4 off | 0/4 off | 0/4 off | 4/4 | shape | ok |
| print capital E | oval, 80% of the size, against the arrows | 0/4 off | 0/4 off | 0/4 off | 4/4 | shape | ok |
| print capital E | scribble to and fro along each stroke | 4/4 | 4/4 | 4/4 | 4/4 | ok | ok |
| print capital E | scribble across the whole box, one line from the dot | 0/4 off | 0/4 off | 0/4 off | 4/4 | shape | ok |
| print capital E | one straight line across the middle | 1/4 order | 1/4 order | 1/4 order | 4/4 | shape | ok |
| print capital E | one straight line from the dot through the middle | 0/4 off | 0/4 off | 0/4 off | 4/4 | shape | ok |
| print capital E | right shape, half size, begun on the dot | 0/4 short | 0/4 short | 0/4 short | 4/4 | ok | ok |
| print capital E | right shape, half size, in the middle | 1/4 start | 0/4 start | 0/4 start | 4/4 | ok | ok |
| print capital E | right shape, every stroke the wrong way round | 0/4 direction | 0/4 direction | 0/4 direction | 4/4 | direction | ok |
| print capital E | right shape, strokes in the opposite order | 0/4 order | 0/4 order | 0/4 order | 4/4 | shape | ok |
| print capital E | mirror image (flipped left to right) | 0/4 start | 0/4 start | 0/4 start | 4/4 | shape | ok |
| print capital E | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital E | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital E | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 13/20 whole | 16/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital L | oval over the model, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital L | oval over the model, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital L | oval, 80% of the size, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital L | oval, 80% of the size, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital L | corners rounded (cut 1/4 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital L | corners rounded right off (cut 1/2 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital L | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital L | scribble across the whole box, one line from the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital L | one straight line across the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital L | one straight line from the dot through the middle | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital L | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| print capital L | right shape, half size, in the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | ok | ok |
| print capital L | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital L | mirror image (flipped left to right) | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital L | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital L | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital L | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital M | oval over the model, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital M | oval over the model, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital M | oval, 80% of the size, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital M | oval, 80% of the size, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital M | corners rounded (cut 1/4 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital M | corners rounded right off (cut 1/2 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital M | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital M | scribble across the whole box, one line from the dot | 0/1 short | 0/1 short | 0/1 off | 1/1 | shape | ok |
| print capital M | one straight line across the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital M | one straight line from the dot through the middle | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print capital M | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 off | 1/1 | ok | ok |
| print capital M | right shape, half size, in the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | ok | ok |
| print capital M | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital M | mirror image (flipped left to right) | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital M | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital M | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital M | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital V | oval over the model, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital V | oval over the model, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital V | oval, 80% of the size, with the arrows | 1/1 | 1/1 | 0/1 off | 1/1 | shape | ok |
| print capital V | oval, 80% of the size, against the arrows | 0/1 short | 0/1 short | 0/1 off | 1/1 | shape | ok |
| print capital V | corners rounded (cut 1/4 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital V | corners rounded right off (cut 1/2 of the side) | 1/1 | 1/1 | 0/1 short | 1/1 | ok | ok |
| print capital V | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital V | scribble across the whole box, one line from the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital V | one straight line across the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital V | one straight line from the dot through the middle | 0/1 off | 0/1 short | 0/1 off | 1/1 | shape | ok |
| print capital V | right shape, half size, begun on the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | ok | ok |
| print capital V | right shape, half size, in the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | ok | ok |
| print capital V | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital V | mirror image (flipped left to right) | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital V | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital V | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital V | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital Z | oval over the model, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital Z | oval over the model, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital Z | oval, 80% of the size, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital Z | oval, 80% of the size, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital Z | corners rounded (cut 1/4 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital Z | corners rounded right off (cut 1/2 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital Z | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital Z | scribble across the whole box, one line from the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital Z | one straight line across the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital Z | one straight line from the dot through the middle | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital Z | right shape, half size, begun on the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | ok | ok |
| print capital Z | right shape, half size, in the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | ok | ok |
| print capital Z | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital Z | mirror image (flipped left to right) | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital Z | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital Z | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital Z | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |

Rows where Easy and Hard differed at the same level: 0.

### Round capitals (print-upper-curves: C, O, S)

Trace cells: strokes of the model that took the line / strokes in the model, then the reason for the first refusal (start, direction, order, off, short).
Easy and Hard gave the same verdict at every level in every row (checked below), so they share a column. "free" is the item drawn with no model, scored (Easy/Hard).
A level in brackets is one where the game does not ask for this item; its tolerance was measured all the same.

| model | drawing | L1 easy/hard | L2 easy/hard | L3 easy/hard | Play L1/L2/L3 | free, scored | free, Play |
|---|---|---|---|---|---|---|---|
| print capital C | oval over the model, with the arrows | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| print capital C | oval over the model, against the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print capital C | oval, 80% of the size, with the arrows | 1/1 | 1/1 | 0/1 off | 1/1 | shape | ok |
| print capital C | oval, 80% of the size, against the arrows | 0/1 short | 0/1 short | 0/1 off | 1/1 | shape | ok |
| print capital C | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital C | scribble across the whole box, one line from the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital C | one straight line across the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital C | one straight line from the dot through the middle | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital C | right shape, half size, begun on the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | ok | ok |
| print capital C | right shape, half size, in the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | ok | ok |
| print capital C | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital C | mirror image (flipped left to right) | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital C | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital C | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital C | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital O | oval over the model, with the arrows | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital O | oval over the model, against the arrows | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital O | oval, 80% of the size, with the arrows | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital O | oval, 80% of the size, against the arrows | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital O | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital O | scribble across the whole box, one line from the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital O | one straight line across the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital O | one straight line from the dot through the middle | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital O | right shape, half size, begun on the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | ok | ok |
| print capital O | right shape, half size, in the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | ok | ok |
| print capital O | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital O | mirror image (flipped left to right) | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital O | closed shape left open (3/4 drawn) | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print capital O | closed shape left open (9/10 drawn) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital O | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital O | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital O | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital S | oval over the model, with the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print capital S | oval over the model, against the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print capital S | oval, 80% of the size, with the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print capital S | oval, 80% of the size, against the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print capital S | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print capital S | scribble across the whole box, one line from the dot | 1/1 | 1/1 | 0/1 off | 1/1 | shape | ok |
| print capital S | one straight line across the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital S | one straight line from the dot through the middle | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print capital S | right shape, half size, begun on the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | ok | ok |
| print capital S | right shape, half size, in the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | ok | ok |
| print capital S | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print capital S | mirror image (flipped left to right) | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| print capital S | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital S | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print capital S | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |

Rows where Easy and Hard differed at the same level: 0.

### Numerals (trace-numbers: 1, 4, 7, 8)

Trace cells: strokes of the model that took the line / strokes in the model, then the reason for the first refusal (start, direction, order, off, short).
Easy and Hard gave the same verdict at every level in every row (checked below), so they share a column. "free" is the item drawn with no model, scored (Easy/Hard).
A level in brackets is one where the game does not ask for this item; its tolerance was measured all the same.

| model | drawing | L1 easy/hard | L2 easy/hard | L3 easy/hard | Play L1/L2/L3 | free, scored | free, Play |
|---|---|---|---|---|---|---|---|
| numeral 1 | oval over the model, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 1 | oval over the model, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 1 | oval, 80% of the size, with the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 1 | oval, 80% of the size, against the arrows | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 1 | corners rounded (cut 1/4 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| numeral 1 | corners rounded right off (cut 1/2 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| numeral 1 | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| numeral 1 | scribble across the whole box, one line from the dot | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 1 | one straight line across the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| numeral 1 | one straight line from the dot through the middle | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| numeral 1 | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| numeral 1 | right shape, half size, in the middle | 0/1 start | 0/1 start | 0/1 start | 1/1 | ok | ok |
| numeral 1 | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| numeral 1 | mirror image (flipped left to right) | 0/1 start | 0/1 start | 0/1 start | 1/1 | shape | ok |
| numeral 1 | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 1 | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 1 | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 4 | oval over the model, with the arrows | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| numeral 4 | oval over the model, against the arrows | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| numeral 4 | oval, 80% of the size, with the arrows | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| numeral 4 | oval, 80% of the size, against the arrows | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| numeral 4 | corners rounded (cut 1/4 of the side) | 2/2 | 2/2 | 2/2 | 2/2 | ok | ok |
| numeral 4 | corners rounded right off (cut 1/2 of the side) | 2/2 | 2/2 | 2/2 | 2/2 | ok | ok |
| numeral 4 | scribble to and fro along each stroke | 2/2 | 2/2 | 2/2 | 2/2 | ok | ok |
| numeral 4 | scribble across the whole box, one line from the dot | 0/2 off | 0/2 off | 0/2 off | 2/2 | count | ok |
| numeral 4 | one straight line across the middle | 0/2 start | 0/2 start | 0/2 start | 2/2 | shape | ok |
| numeral 4 | one straight line from the dot through the middle | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| numeral 4 | right shape, half size, begun on the dot | 0/2 short | 0/2 short | 0/2 off | 2/2 | ok | ok |
| numeral 4 | right shape, half size, in the middle | 0/2 start | 0/2 start | 0/2 start | 2/2 | ok | ok |
| numeral 4 | right shape, every stroke the wrong way round | 0/2 direction | 0/2 direction | 0/2 direction | 2/2 | direction | ok |
| numeral 4 | right shape, strokes in the opposite order | 0/2 order | 0/2 order | 0/2 order | 2/2 | shape | ok |
| numeral 4 | mirror image (flipped left to right) | 0/2 short | 0/2 short | 0/2 off | 2/2 | shape | ok |
| numeral 4 | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 4 | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 4 | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 7 | oval over the model, with the arrows | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 7 | oval over the model, against the arrows | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 7 | oval, 80% of the size, with the arrows | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 7 | oval, 80% of the size, against the arrows | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 7 | corners rounded (cut 1/4 of the side) | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| numeral 7 | corners rounded right off (cut 1/2 of the side) | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| numeral 7 | scribble to and fro along each stroke | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| numeral 7 | scribble across the whole box, one line from the dot | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 7 | one straight line across the middle | (0/1 start) | 0/1 start | 0/1 start | 1/1 | shape | ok |
| numeral 7 | one straight line from the dot through the middle | (0/1 off) | 0/1 off | 0/1 off | 1/1 | shape | ok |
| numeral 7 | right shape, half size, begun on the dot | (0/1 off) | 0/1 off | 0/1 off | 1/1 | ok | ok |
| numeral 7 | right shape, half size, in the middle | (0/1 start) | 0/1 start | 0/1 start | 1/1 | ok | ok |
| numeral 7 | right shape, every stroke the wrong way round | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| numeral 7 | mirror image (flipped left to right) | (0/1 start) | 0/1 start | 0/1 start | 1/1 | shape | ok |
| numeral 7 | RIGHT: the model itself | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 7 | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 7 | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 8 | oval over the model, with the arrows | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | shape | ok |
| numeral 8 | oval over the model, against the arrows | (0/1 short) | 0/1 short | 0/1 short | 1/1 | shape | ok |
| numeral 8 | oval, 80% of the size, with the arrows | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | shape | ok |
| numeral 8 | oval, 80% of the size, against the arrows | (0/1 short) | 0/1 short | 0/1 short | 1/1 | shape | ok |
| numeral 8 | scribble to and fro along each stroke | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| numeral 8 | scribble across the whole box, one line from the dot | (0/1 direction) | 0/1 short | 0/1 short | 1/1 | shape | ok |
| numeral 8 | one straight line across the middle | (0/1 start) | 0/1 start | 0/1 start | 1/1 | shape | ok |
| numeral 8 | one straight line from the dot through the middle | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | shape | ok |
| numeral 8 | right shape, half size, begun on the dot | (0/1 short) | 0/1 short | 0/1 short | 1/1 | ok | ok |
| numeral 8 | right shape, half size, in the middle | (0/1 start) | 0/1 start | 0/1 start | 1/1 | ok | ok |
| numeral 8 | right shape, every stroke the wrong way round | (0/1 direction) | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| numeral 8 | mirror image (flipped left to right) | (0/1 start) | 0/1 start | 0/1 start | 1/1 | direction | ok |
| numeral 8 | closed shape left open (3/4 drawn) | (0/1 short) | 0/1 short | 0/1 short | 1/1 | shape | ok |
| numeral 8 | closed shape left open (9/10 drawn) | (1/1) | 1/1 | 1/1 | 1/1 | ok | ok |
| numeral 8 | RIGHT: the model itself | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 8 | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| numeral 8 | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | (20/20 whole) | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |

Rows where Easy and Hard differed at the same level: 0.

### Small print letters, a sample (o, a, n, v, z, i)

Trace cells: strokes of the model that took the line / strokes in the model, then the reason for the first refusal (start, direction, order, off, short).
Easy and Hard gave the same verdict at every level in every row (checked below), so they share a column. "free" is the item drawn with no model, scored (Easy/Hard).
A level in brackets is one where the game does not ask for this item; its tolerance was measured all the same.

| model | drawing | L1 easy/hard | L2 easy/hard | L3 easy/hard | Play L1/L2/L3 | free, scored | free, Play |
|---|---|---|---|---|---|---|---|
| print small o | oval over the model, with the arrows | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print small o | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| print small o | scribble across the whole box, one line from the dot | 0/1 direction | 0/1 direction | 0/1 short | 1/1 | shape | ok |
| print small o | one straight line from the dot through the middle | 0/1 off | 0/1 off | 0/1 off | 1/1 | shape | ok |
| print small o | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| print small o | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print small o | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small o | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small o | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 6/20 ok | 20/20 ok |
| print small a | oval over the model, with the arrows | 1/2 start | 1/2 start | 1/2 start | 2/2 | count | ok |
| print small a | scribble to and fro along each stroke | 2/2 | 2/2 | 2/2 | 2/2 | shape | ok |
| print small a | scribble across the whole box, one line from the dot | 1/2 start | 1/2 start | 0/2 short | 2/2 | shape | ok |
| print small a | one straight line from the dot through the middle | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| print small a | right shape, half size, begun on the dot | 0/2 short | 0/2 short | 0/2 off | 2/2 | ok | ok |
| print small a | right shape, every stroke the wrong way round | 0/2 direction | 0/2 direction | 0/2 direction | 2/2 | direction | ok |
| print small a | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small a | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 19/20 ok | 20/20 ok |
| print small a | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 18/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 2/20 ok | 20/20 ok |
| print small n | oval over the model, with the arrows | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| print small n | scribble to and fro along each stroke | 2/2 | 2/2 | 2/2 | 2/2 | shape | ok |
| print small n | scribble across the whole box, one line from the dot | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| print small n | one straight line from the dot through the middle | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| print small n | right shape, half size, begun on the dot | 0/2 short | 0/2 short | 0/2 short | 2/2 | ok | ok |
| print small n | right shape, every stroke the wrong way round | 0/2 direction | 0/2 direction | 0/2 direction | 2/2 | direction | ok |
| print small n | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small n | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small n | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 19/20 whole | 20 ; 20 ; 20 of 20 | 4/20 ok | 20/20 ok |
| print small v | oval over the model, with the arrows | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| print small v | corners rounded (cut 1/4 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print small v | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| print small v | scribble across the whole box, one line from the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print small v | one straight line from the dot through the middle | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print small v | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| print small v | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print small v | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small v | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small v | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 10/20 ok | 20/20 ok |
| print small z | oval over the model, with the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print small z | corners rounded (cut 1/4 of the side) | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| print small z | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| print small z | scribble across the whole box, one line from the dot | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| print small z | one straight line from the dot through the middle | 1/1 | 0/1 short | 0/1 short | 1/1 | shape | ok |
| print small z | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| print small z | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| print small z | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small z | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small z | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 6/20 ok | 20/20 ok |
| print small i | oval over the model, with the arrows | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| print small i | scribble to and fro along each stroke | 2/2 | 2/2 | 2/2 | 2/2 | ok | ok |
| print small i | scribble across the whole box, one line from the dot | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| print small i | one straight line from the dot through the middle | 0/2 short | 0/2 short | 0/2 short | 2/2 | count | ok |
| print small i | right shape, half size, begun on the dot | 1/2 short | 1/2 short | 1/2 short | 2/2 | ok | ok |
| print small i | right shape, every stroke the wrong way round | 1/2 direction | 1/2 direction | 1/2 direction | 2/2 | direction | ok |
| print small i | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small i | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| print small i | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 19/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |

Rows where Easy and Hard differed at the same level: 0.

### Cursive, a sample (small l, e, a, m; capitals B, S; joined in, on, the)

Trace cells: strokes of the model that took the line / strokes in the model, then the reason for the first refusal (start, direction, order, off, short).
Easy and Hard gave the same verdict at every level in every row (checked below), so they share a column. "free" is the item drawn with no model, scored (Easy/Hard).
A level in brackets is one where the game does not ask for this item; its tolerance was measured all the same.

| model | drawing | L1 easy/hard | L2 easy/hard | L3 easy/hard | Play L1/L2/L3 | free, scored | free, Play |
|---|---|---|---|---|---|---|---|
| cursive small l | oval over the model, with the arrows | 0/1 short | 0/1 off | 0/1 off | 1/1 | shape | ok |
| cursive small l | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| cursive small l | scribble across the whole box, one line from the dot | 0/1 short | 0/1 off | 0/1 off | 1/1 | shape | ok |
| cursive small l | one straight line from the dot through the middle | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small l | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| cursive small l | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| cursive small l | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive small l | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive small l | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive small e | oval over the model, with the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small e | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| cursive small e | scribble across the whole box, one line from the dot | 1/1 | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small e | one straight line from the dot through the middle | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small e | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| cursive small e | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| cursive small e | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive small e | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 19/20 ok | 20/20 ok |
| cursive small e | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 6/20 ok | 20/20 ok |
| cursive small a | oval over the model, with the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small a | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| cursive small a | scribble across the whole box, one line from the dot | 1/1 | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small a | one straight line from the dot through the middle | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small a | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| cursive small a | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| cursive small a | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive small a | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 17/20 ok | 20/20 ok |
| cursive small a | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 13/20 ok | 20/20 ok |
| cursive small m | oval over the model, with the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small m | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| cursive small m | scribble across the whole box, one line from the dot | 1/1 | 1/1 | 0/1 short | 1/1 | shape | ok |
| cursive small m | one straight line from the dot through the middle | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive small m | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| cursive small m | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| cursive small m | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive small m | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive small m | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive capital B | oval over the model, with the arrows | 0/2 off | 0/2 off | 0/2 off | 2/2 | count | ok |
| cursive capital B | scribble to and fro along each stroke | 2/2 | 2/2 | 2/2 | 2/2 | ok | ok |
| cursive capital B | scribble across the whole box, one line from the dot | 1/2 order | 1/2 order | 0/2 off | 2/2 | count | ok |
| cursive capital B | one straight line from the dot through the middle | 0/2 off | 0/2 off | 0/2 off | 2/2 | shape | ok |
| cursive capital B | right shape, half size, begun on the dot | 0/2 short | 0/2 short | 0/2 short | 2/2 | ok | ok |
| cursive capital B | right shape, every stroke the wrong way round | 0/2 direction | 0/2 direction | 0/2 direction | 2/2 | direction | ok |
| cursive capital B | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive capital B | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive capital B | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive capital S | oval over the model, with the arrows | 0/1 short | 0/1 short | 0/1 short | 1/1 | direction | ok |
| cursive capital S | scribble to and fro along each stroke | 1/1 | 1/1 | 1/1 | 1/1 | ok | ok |
| cursive capital S | scribble across the whole box, one line from the dot | 1/1 | 1/1 | 1/1 | 1/1 | shape | ok |
| cursive capital S | one straight line from the dot through the middle | 0/1 short | 0/1 short | 0/1 short | 1/1 | shape | ok |
| cursive capital S | right shape, half size, begun on the dot | 0/1 short | 0/1 short | 0/1 short | 1/1 | ok | ok |
| cursive capital S | right shape, every stroke the wrong way round | 0/1 direction | 0/1 direction | 0/1 direction | 1/1 | direction | ok |
| cursive capital S | RIGHT: the model itself | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive capital S | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| cursive capital S | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | 20/20 whole | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word in | oval over the model, with the arrows | 0/2 short | (0/2 short) | (0/2 off) | 2/2 | shape | ok |
| joined word in | scribble to and fro along each stroke | 2/2 | (2/2) | (2/2) | 2/2 | ok | ok |
| joined word in | scribble across the whole box, one line from the dot | 1/2 start | (0/2 short) | (0/2 off) | 2/2 | shape | ok |
| joined word in | one straight line from the dot through the middle | 0/2 short | (0/2 short) | (0/2 short) | 2/2 | shape | ok |
| joined word in | right shape, half size, begun on the dot | 0/2 short | (0/2 short) | (0/2 short) | 1/2 ignored | ok | ok |
| joined word in | right shape, every stroke the wrong way round | 1/2 direction | (1/2 direction) | (1/2 direction) | 2/2 | direction | ok |
| joined word in | RIGHT: the model itself | 20/20 whole | (20/20 whole) | (20/20 whole) | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word in | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | 20/20 whole | (20/20 whole) | (20/20 whole) | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word in | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | 20/20 whole | (20/20 whole) | (20/20 whole) | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word on | oval over the model, with the arrows | (0/1 short) | 0/1 short | (0/1 short) | 1/1 | shape | ok |
| joined word on | scribble to and fro along each stroke | (1/1) | 1/1 | (1/1) | 1/1 | ok | ok |
| joined word on | scribble across the whole box, one line from the dot | (0/1 short) | 0/1 short | (0/1 short) | 1/1 | shape | ok |
| joined word on | one straight line from the dot through the middle | (0/1 short) | 0/1 short | (0/1 short) | 1/1 | shape | ok |
| joined word on | right shape, half size, begun on the dot | (0/1 short) | 0/1 short | (0/1 short) | 1/1 | ok | ok |
| joined word on | right shape, every stroke the wrong way round | (0/1 direction) | 0/1 direction | (0/1 direction) | 1/1 | direction | ok |
| joined word on | RIGHT: the model itself | (20/20 whole) | 20/20 whole | (20/20 whole) | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word on | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | (20/20 whole) | 20/20 whole | (20/20 whole) | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word on | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | (20/20 whole) | 20/20 whole | (20/20 whole) | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word the | oval over the model, with the arrows | (0/2 short) | (0/2 short) | 0/2 off | 2/2 | shape | ok |
| joined word the | scribble to and fro along each stroke | (2/2) | (2/2) | 2/2 | 2/2 | ok | ok |
| joined word the | scribble across the whole box, one line from the dot | (0/2 short) | (0/2 short) | 0/2 off | 2/2 | count | ok |
| joined word the | one straight line from the dot through the middle | (0/2 off) | (0/2 off) | 0/2 off | 2/2 | shape | ok |
| joined word the | right shape, half size, begun on the dot | (0/2 short) | (0/2 short) | 0/2 short | 2/2 | ok | ok |
| joined word the | right shape, every stroke the wrong way round | (0/2 direction) | (0/2 direction) | 0/2 direction | 2/2 | direction | ok |
| joined word the | RIGHT: the model itself | (20/20 whole) | (20/20 whole) | 20/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word the | RIGHT: careful but wobbly, points pushed 10 to 15 px (20 tries) | (20/20 whole) | (20/20 whole) | 18/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |
| joined word the | RIGHT: careful but wobbly, points pushed 20 to 25 px (20 tries) | (13/20 whole) | (19/20 whole) | 14/20 whole | 20 ; 20 ; 20 of 20 | 20/20 ok | 20/20 ok |

Rows where Easy and Hard differed at the same level: 0.

### The help ladder, try by try

- Traced capital E (4 strokes), Easy L1: stroke 1, line far away: wrong (start, help "say"); stroke 1, again: wrong (start, help "show"); stroke 1, a third time: wrong (start, help "show"); stroke 1, right: right; stroke 2, line far away: wrong (start, help "show"); stroke 2, backwards: wrong (direction, help "show"). The count of wrong tries runs for the whole letter, not for each stroke.
- free-letters L2 (tries 3), a scribble each time: try 1: wrong (shape, help "say"); try 2: wrong (shape, help "show"); try 3: right (counted after the model drew itself).
- print-upper-lines L3, the no-model turn, a scribble each time: try 1: wrong (shape, help "say"); try 2: wrong (shape, help "show"); try 3: wrong (shape, help "show"); try 4: wrong (shape, help "show"); try 5: wrong (shape, help "show").
- trace-shapes L3, "draw it again", a scribble each time: try 1: wrong (shape, help "say"); try 2: wrong (shape, help "show"); try 3: wrong (shape, help "show"); try 4: wrong (shape, help "show"); try 5: wrong (shape, help "show").

### How much rounding is taken (single-stroke cornered models)

The corner cut as a share of the shorter side: 0 = sharp, 0.5 = the sides are all curve. Trace cells k/n as above; free is the no-model verdict.

| model | cut | L1 | L2 | L3 | free |
|---|---|---|---|---|---|
| shape square | 0.1 | 1/1 | 1/1 | 1/1 | ok |
| shape square | 0.25 | 1/1 | 1/1 | 1/1 | ok |
| shape square | 0.4 | 1/1 | 1/1 | 1/1 | ok |
| shape square | 0.5 | 1/1 | 1/1 | 1/1 | ok |
| shape triangle | 0.1 | 1/1 | 1/1 | 1/1 | ok |
| shape triangle | 0.25 | 1/1 | 1/1 | 1/1 | ok |
| shape triangle | 0.4 | 1/1 | 1/1 | 1/1 | ok |
| shape triangle | 0.5 | 1/1 | 1/1 | 1/1 | shape |
| print capital L | 0.1 | 1/1 | 1/1 | 1/1 | ok |
| print capital L | 0.25 | 1/1 | 1/1 | 1/1 | ok |
| print capital L | 0.4 | 1/1 | 1/1 | 1/1 | ok |
| print capital L | 0.5 | 1/1 | 1/1 | 1/1 | ok |
| print capital V | 0.1 | 1/1 | 1/1 | 1/1 | ok |
| print capital V | 0.25 | 1/1 | 1/1 | 1/1 | ok |
| print capital V | 0.4 | 1/1 | 1/1 | 1/1 | ok |
| print capital V | 0.5 | 1/1 | 1/1 | 0/1 short | ok |
| print capital M | 0.1 | 1/1 | 1/1 | 1/1 | ok |
| print capital M | 0.25 | 1/1 | 1/1 | 1/1 | ok |
| print capital M | 0.4 | 1/1 | 1/1 | 1/1 | ok |
| print capital M | 0.5 | 1/1 | 1/1 | 1/1 | ok |
| print capital Z | 0.1 | 1/1 | 1/1 | 1/1 | ok |
| print capital Z | 0.25 | 1/1 | 1/1 | 1/1 | ok |
| print capital Z | 0.4 | 1/1 | 1/1 | 1/1 | ok |
| print capital Z | 0.5 | 1/1 | 1/1 | 1/1 | ok |
| numeral 7 | 0.1 | 1/1 | 1/1 | 1/1 | ok |
| numeral 7 | 0.25 | 1/1 | 1/1 | 1/1 | ok |
| numeral 7 | 0.4 | 1/1 | 1/1 | 1/1 | ok |
| numeral 7 | 0.5 | 1/1 | 1/1 | 1/1 | ok |
| numeral 1 | 0.1 | 1/1 | 1/1 | 1/1 | ok |
| numeral 1 | 0.25 | 1/1 | 1/1 | 1/1 | ok |
| numeral 1 | 0.4 | 1/1 | 1/1 | 1/1 | ok |
| numeral 1 | 0.5 | 1/1 | 1/1 | 1/1 | ok |

#### A circle where the triangle or the square is asked for (the founder's example)

A true circle centred where the shape's own inner circle is (the biggest circle that fits inside it). Size 1 just touches every side from inside; bigger sizes bulge out past the sides and cut the corners off. Traced, the finger starts on the green dot and then goes round, with / against the arrows. With no model the circle alone is drawn.

| model | circle size | L1 trace | L2 trace | L3 trace | L3 no model | Play, any level |
|---|---|---|---|---|---|---|
| shape triangle | 0.8 | (0/1 short / 0/1 direction) | 0/1 short / 0/1 direction | 0/1 off / 0/1 off | shape | 1/1 / 1/1 |
| shape triangle | 0.9 | (1/1 / 0/1 direction) | 0/1 short / 0/1 direction | 0/1 short / 0/1 direction | shape | 1/1 / 1/1 |
| shape triangle | 1 | (1/1 / 0/1 direction) | 0/1 short / 0/1 direction | 0/1 short / 0/1 direction | shape | 1/1 / 1/1 |
| shape triangle | 1.1 | (1/1 / 0/1 direction) | 1/1 / 0/1 direction | 0/1 short / 0/1 direction | shape | 1/1 / 1/1 |
| shape triangle | 1.2 | (1/1 / 0/1 direction) | 1/1 / 0/1 direction | 1/1 / 0/1 direction | shape | 1/1 / 1/1 |
| shape triangle | 1.3 | (1/1 / 0/1 direction) | 1/1 / 0/1 direction | 1/1 / 0/1 direction | shape | 1/1 / 1/1 |
| shape triangle | 1.4 | (1/1 / 0/1 direction) | 1/1 / 0/1 direction | 1/1 / 0/1 direction | shape | 1/1 / 1/1 |
| shape triangle | 1.5 | (1/1 / 0/1 direction) | 1/1 / 0/1 direction | 0/1 off / 0/1 off | shape | 1/1 / 1/1 |
| shape triangle | 1.7 | (0/1 off / 0/1 off) | 0/1 off / 0/1 off | 0/1 off / 0/1 off | shape | 1/1 / 1/1 |
| shape square | 0.8 | (0/1 off / 0/1 off) | 0/1 off / 0/1 off | 0/1 off / 0/1 off | ok | 1/1 / 1/1 |
| shape square | 0.9 | (1/1 / 0/1 direction) | 0/1 short / 0/1 direction | 0/1 off / 0/1 off | ok | 1/1 / 1/1 |
| shape square | 1 | (1/1 / 0/1 direction) | 1/1 / 0/1 direction | 0/1 short / 0/1 direction | ok | 1/1 / 1/1 |
| shape square | 1.1 | (1/1 / 0/1 direction) | 1/1 / 0/1 direction | 1/1 / 0/1 direction | ok | 1/1 / 1/1 |
| shape square | 1.2 | (1/1 / 0/1 direction) | 1/1 / 0/1 direction | 1/1 / 0/1 direction | ok | 1/1 / 1/1 |
| shape square | 1.3 | (1/1 / 0/1 direction) | 0/1 short / 0/1 direction | 0/1 off / 0/1 off | ok | 1/1 / 1/1 |
| shape square | 1.4 | (0/1 off / 0/1 off) | 0/1 off / 0/1 off | 0/1 off / 0/1 off | ok | 1/1 / 1/1 |
| shape square | 1.5 | (0/1 off / 0/1 off) | 0/1 off / 0/1 off | 0/1 off / 0/1 off | ok | 1/1 / 1/1 |
| shape square | 1.7 | (0/1 off / 0/1 off) | 0/1 off / 0/1 off | 0/1 off / 0/1 off | ok | 1/1 / 1/1 |

#### One clean shape drawn where another is asked for, no model (trace-shapes L3 "draw it again")

| asked | drawn | verdict |
|---|---|---|
| circle | circle | ok |
| circle | cross | shape |
| circle | square | ok |
| circle | triangle | shape |
| cross | circle | shape |
| cross | cross | ok |
| cross | square | shape |
| cross | triangle | shape |
| square | circle | ok |
| square | cross | shape |
| square | square | ok |
| square | triangle | shape |
| triangle | circle | shape |
| triangle | cross | shape |
| triangle | square | shape |
| triangle | triangle | ok |

### Warm-ups (warm-up-lines, cursive-warm-up): does the flier get home?

HOME = the round is finished by this one drag. A percentage = how far along the path the flier got. Easy, Hard and Play are the same code here; all three were run.

| game | level | path | exact | wobbly 10-15 px (20) | wobbly 20-25 px (20) | corners cut 1/4 | corners cut 1/2 | straight line start to home | scribble along | scribble across the box | finger starts on the home, drags back to the bug | modes agree |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| warm-up-lines | L1 | straight | HOME | 20/20 | 20/20 | - | - | HOME | HOME | HOME | 20% (start hint) | yes |
| warm-up-lines | L1 | slope-down | HOME | 20/20 | 20/20 | - | - | HOME | HOME | HOME | 20% (start hint) | yes |
| warm-up-lines | L1 | slope-up | HOME | 20/20 | 20/20 | - | - | HOME | HOME | 46% | 20% (start hint) | yes |
| warm-up-lines | L2 | hill | HOME | 20/20 | 20/20 | - | - | 5% | HOME | 18% | 14% (start hint) | yes |
| warm-up-lines | L2 | wave | HOME | 20/20 | 20/20 | - | - | 3% | HOME | 57% | 12% (start hint) | yes |
| warm-up-lines | L2 | slant | HOME | 20/20 | 20/20 | HOME | HOME | 15% | HOME | HOME | 15% (start hint) | yes |
| warm-up-lines | L2 | valley | HOME | 20/20 | 20/20 | - | - | 5% | HOME | 67% | 14% (start hint) | yes |
| warm-up-lines | L3 | zigzag | HOME | 20/20 | 20/20 | HOME | HOME | 2% | HOME | 37% | 7% (start hint) | yes |
| warm-up-lines | L3 | loops | HOME | 20/20 | 20/20 | - | - | 0% | HOME | 22% | 5% (start hint) | yes |
| warm-up-lines | L3 | spring | HOME | 20/20 | 20/20 | HOME | HOME | 1% | HOME | 22% | 5% (start hint) | yes |
| warm-up-lines | L3 | loop-wave | HOME | 20/20 | 20/20 | - | - | 0% | HOME | 34% | 7% (start hint) | yes |
| cursive-warm-up | L1 | undercurve | HOME | 20/20 | 20/20 | - | - | 25% | HOME | 54% | 19% (start hint) | yes |
| cursive-warm-up | L1 | overcurve | HOME | 20/20 | 20/20 | - | - | 5% | HOME | 22% | 16% (start hint) | yes |
| cursive-warm-up | L1 | loop | HOME | 20/20 | 20/20 | - | - | 25% | HOME | 25% | 12% (start hint) | yes |
| cursive-warm-up | L2 | swings | HOME | 20/20 | 20/20 | HOME | HOME | 5% | HOME | 10% | 10% (start hint) | yes |
| cursive-warm-up | L2 | arches | HOME | 20/20 | 20/20 | HOME | HOME | 2% | HOME | 16% | 10% (start hint) | yes |
| cursive-warm-up | L2 | loop-loop | HOME | 20/20 | 20/20 | - | - | 10% | HOME | 10% | 8% (start hint) | yes |
| cursive-warm-up | L3 | swing-row | HOME | 20/20 | 20/20 | HOME | HOME | 1% | HOME | 8% | 5% (start hint) | yes |
| cursive-warm-up | L3 | arch-row | HOME | 20/20 | 20/20 | HOME | HOME | 1% | HOME | 27% | 5% (start hint) | yes |
| cursive-warm-up | L3 | loop-row | HOME | 20/20 | 20/20 | HOME | HOME | 3% | HOME | 6% | 4% (start hint) | yes |

### Finishing with junk lines

The same junk line is fed for every stroke and every no-model attempt until the star, over 30 deals of each game. "dash" is a 14 px mark in an empty corner; "mess" is a big zigzag in the middle. A range is fewest to most lines over the deals; "stuck" means 200 lines did not finish it.

| game | level | Play, dash | Play, mess | Easy, mess | Hard, mess |
|---|---|---|---|---|---|
| trace-shapes | L1 | 3 | 3 | stuck | stuck |
| trace-shapes | L2 | 2 | 2 | stuck | stuck |
| trace-shapes | L3 | 4-5 | 4-5 | stuck | stuck |
| print-upper-lines | L1 | 7-9 | 7-9 | stuck | stuck |
| print-upper-lines | L2 | 9-12 | 9-12 | stuck | stuck |
| print-upper-lines | L3 | 5-9 | 5-9 | stuck | stuck |
| print-upper-slants | L1 | 3-8 | 3-8 | stuck | stuck |
| print-upper-slants | L2 | 7-12 | 7-12 | stuck | stuck |
| print-upper-slants | L3 | 4-7 | 4-7 | stuck | stuck |
| print-upper-curves | L1 | 3-9 | 3-9 | stuck | stuck |
| print-upper-curves | L2 | 5-11 | 5-11 | stuck | stuck |
| print-upper-curves | L3 | 4-9 | 4-9 | stuck | stuck |
| print-lower-c | L1 | 4-6 | 4-6 | stuck | stuck |
| print-lower-c | L2 | 6-8 | 6-8 | stuck | stuck |
| print-lower-c | L3 | 5-6 | 5-6 | stuck | stuck |
| print-lower-down | L1 | 5-7 | 5-7 | stuck | stuck |
| print-lower-down | L2 | 6-9 | 6-9 | stuck | stuck |
| print-lower-down | L3 | 5-7 | 5-7 | stuck | stuck |
| print-lower-humps | L1 | 5-7 | 5-7 | stuck | stuck |
| print-lower-humps | L2 | 7-9 | 7-9 | stuck | stuck |
| print-lower-humps | L3 | 5-7 | 5-7 | stuck | stuck |
| print-lower-rest | L1 | 4-5 | 4-5 | stuck | stuck |
| print-lower-rest | L2 | 5-7 | 5-7 | stuck | stuck |
| print-lower-rest | L3 | 4-6 | 4-6 | stuck | stuck |
| trace-numbers | L1 | 3-5 | 3-5 | stuck | stuck |
| trace-numbers | L2 | 4-6 | 4-6 | stuck | stuck |
| trace-numbers | L3 | 4-5 | 4-5 | stuck | stuck |
| letter-partners | L1 | 4-10 | 4-10 | stuck | stuck |
| letter-partners | L2 | 6-12 | 6-12 | stuck | stuck |
| letter-partners | L3 | 6 | 6 | stuck | stuck |
| free-letters | L1 | 3 | 3 | 9 | 9 |
| free-letters | L2 | 4 | 4 | 12 | 12 |
| free-letters | L3 | 4 | 4 | 12 | 12 |
| cursive-lower-1 | L1 | 3-5 | 3-5 | stuck | stuck |
| cursive-lower-1 | L2 | 4-7 | 4-7 | stuck | stuck |
| cursive-lower-1 | L3 | 4-5 | 4-5 | stuck | stuck |
| cursive-lower-2 | L1 | 3-4 | 3-4 | stuck | stuck |
| cursive-lower-2 | L2 | 4-5 | 4-5 | stuck | stuck |
| cursive-lower-2 | L3 | 4-5 | 4-5 | stuck | stuck |
| cursive-upper | L1 | 5-9 | 5-9 | stuck | stuck |
| cursive-upper | L2 | 5-9 | 5-9 | stuck | stuck |
| cursive-upper | L3 | 6-10 | 6-10 | stuck | stuck |
| cursive-joins | L1 | 5 | 5 | stuck | stuck |
| cursive-joins | L2 | 3 | 3 | stuck | stuck |
| cursive-joins | L3 | 4-6 | 4-6 | stuck | stuck |
| write-words | L1 | 9-13 | 9-13 | stuck | stuck |
| write-words | L2 | 11-15 | 11-15 | stuck | stuck |
| write-words | L3 | 2 | 2 | 6 | 6 |
| my-name (name "Sam", after the L1 letter pick) | L1 | 1 | 1 | stuck | stuck |
| my-name (name "Sam", after the L1 letter pick) | L2 | 6 | 6 | stuck | stuck |
| my-name (name "Sam", after the L1 letter pick) | L3 | 3 | 3 | 9 | 9 |
| greeting-card (front and word "love" picked) | L1 | 4 | 4 | stuck | stuck |
| greeting-card (front and word "love" picked) | L2 | 1 | 1 | 3 | 3 |
| greeting-card (front and word "love" picked) | L3 | 1 | 1 | 3 | 3 |

#### my-name L1: finding the first letter among three

- easy: 3 cards; random taps (a wrong card stays), following the glow once it shows: mean 2.10 taps, most 3; glow shown in 886 of 2000 plays.
- hard: 3 cards; random taps (a wrong card stays), following the glow once it shows: mean 2.10 taps, most 3; glow shown in 886 of 2000 plays.
- play: 3 cards; random taps (a wrong card stays), following the glow once it shows: mean 2.10 taps, most 3; glow shown in 886 of 2000 plays.

#### dot-to-dot

Which table each level number picks (the view passes the scene level 0, 1, 2 straight in: src/scenes/activities/calm/DotToDotView.ts:29):
- scene level 0 (shown to the child as level 1): target 96 px, rounds [{"labels":"ones","dots":10},{"labels":"ones","dots":10}]
- scene level 1 (shown to the child as level 2): target 96 px, rounds [{"labels":"ones","dots":10},{"labels":"ones","dots":10}]
- scene level 2 (shown to the child as level 3): target 80 px, rounds [{"labels":"ones","dots":20},{"labels":"ones","dots":20}]
- the top table (target 64 px, rounds [{"labels":"twos","dots":10},{"labels":"letters","dots":26}]) is picked only by level number 3 or by no level number.

| level number passed | dots | taps if every dot is known | random taps on dots not yet joined, taking the glowing dot when it shows: mean | most | wrong taps before the first glow | glows per game (mean) |
|---|---|---|---|---|---|---|
| 1 | 10 + 10 | 20 | 37.8 | 42 | 3.0 | 13.8 |
| 2 | 20 + 20 | 40 | 76.8 | 82 | 3.0 | 32.8 |
| 3 | 10 + 26 | 36 | 69.0 | 74 | 3.0 | 29.0 |

Three wrong taps on dot 1 give hints say, say, show; after dot 1 is then joined, the very next wrong tap gives "show" (the count of wrong tries is kept for the whole picture, not per dot).
Tapping dot 1 sixty times: joined 1 of 10, done false.

### The models: sharp turns, closed strokes

A sharp turn is more than 30 degrees at one point of a stroke (a turn near 180 is the pen going back over its own line, not a corner to look at). A closed stroke ends where it began. "Where two strokes meet" counts stroke ends that touch: corners a one-stroke check cannot see. Sizes at level 2.

| model | strokes | sharp turns inside each stroke (angle turned) | closed strokes | corners made where two strokes meet | box at L2 (px) |
|---|---|---|---|---|---|
| shape circle | 1 | 0 | stroke 1 | 0 | 300 x 300 |
| shape cross | 2 | 0 ; 0 | none | 0 | 300 x 300 |
| shape square | 1 | 4 (90, 90, 90, 90) | stroke 1 | 0 | 300 x 300 |
| shape triangle | 1 | 3 (122, 119, 119) | stroke 1 | 0 | 300 x 270 |
| print capital L | 1 | 1 (90) | none | 0 | 120 x 280 |
| print capital T | 2 | 0 ; 0 | none | 0 | 176 x 280 |
| print capital I | 3 | 0 ; 0 ; 0 | none | 0 | 96 x 280 |
| print capital E | 4 | 0 ; 0 ; 0 ; 0 | none | 2 | 128 x 280 |
| print capital F | 3 | 0 ; 0 ; 0 | none | 1 | 128 x 280 |
| print capital H | 3 | 0 ; 0 ; 0 | none | 0 | 144 x 280 |
| print capital A | 3 | 0 ; 0 ; 0 | none | 1 | 192 x 280 |
| print capital K | 3 | 0 ; 0 ; 0 | none | 0 | 152 x 280 |
| print capital M | 1 | 3 (152, 125, 152) | none | 0 | 192 x 280 |
| print capital N | 1 | 2 (153, 153) | none | 0 | 144 x 280 |
| print capital V | 1 | 1 (142) | none | 0 | 192 x 280 |
| print capital W | 1 | 3 (147, 140, 147) | none | 0 | 272 x 280 |
| print capital X | 2 | 0 ; 0 | none | 0 | 160 x 280 |
| print capital Y | 2 | 0 ; 0 | none | 0 | 160 x 280 |
| print capital Z | 1 | 2 (120, 120) | none | 0 | 160 x 280 |
| print capital B | 3 | 0 ; 0 ; 0 | none | 3 | 158 x 280 |
| print capital C | 1 | 0 | none | 0 | 169 x 280 |
| print capital D | 2 | 0 ; 0 | none | 2 | 144 x 280 |
| print capital G | 1 | 1 (92) | none | 0 | 192 x 280 |
| print capital J | 1 | 0 | none | 0 | 112 x 280 |
| print capital O | 1 | 0 | stroke 1 | 0 | 200 x 280 |
| print capital P | 2 | 0 ; 0 | none | 1 | 144 x 280 |
| print capital Q | 2 | 0 ; 0 | stroke 1 | 0 | 204 x 296 |
| print capital R | 3 | 0 ; 0 ; 0 | none | 1 | 152 x 280 |
| print capital S | 1 | 0 | none | 0 | 144 x 280 |
| print capital U | 1 | 0 | none | 0 | 144 x 280 |
| numeral 0 | 1 | 0 | stroke 1 | 0 | 144 x 280 |
| numeral 1 | 1 | 1 (131) | none | 0 | 56 x 280 |
| numeral 2 | 1 | 1 (127) | none | 0 | 152 x 280 |
| numeral 3 | 1 | 1 (174) | none | 0 | 140 x 280 |
| numeral 4 | 2 | 1 (116) ; 0 | none | 0 | 160 x 280 |
| numeral 5 | 2 | 1 (141) ; 0 | none | 1 | 128 x 280 |
| numeral 6 | 1 | 0 | none | 0 | 152 x 280 |
| numeral 7 | 1 | 1 (110) | none | 0 | 152 x 280 |
| numeral 8 | 1 | 0 | stroke 1 | 0 | 144 x 280 |
| numeral 9 | 1 | 1 (177) | none | 0 | 144 x 280 |
| print small c | 1 | 0 | none | 0 | 113 x 140 |
| print small a | 2 | 0 ; 0 | none | 0 | 128 x 140 |
| print small d | 2 | 0 ; 0 | stroke 1 | 0 | 128 x 280 |
| print small g | 2 | 0 ; 0 | stroke 1 | 0 | 128 x 212 |
| print small o | 1 | 0 | stroke 1 | 0 | 128 x 140 |
| print small q | 2 | 0 ; 0 | stroke 1 | 0 | 128 x 212 |
| print small l | 1 | 0 | none | 0 | 0 x 280 |
| print small i | 2 | 0 ; 0 | none | 0 | 0 x 200 |
| print small t | 2 | 0 ; 0 | none | 0 | 96 x 240 |
| print small j | 2 | 0 ; 0 | none | 0 | 75 x 272 |
| print small u | 2 | 0 ; 0 | none | 1 | 112 x 140 |
| print small y | 2 | 0 ; 0 | none | 0 | 144 x 212 |
| print small k | 3 | 0 ; 0 ; 0 | none | 0 | 120 x 280 |
| print small f | 2 | 0 ; 0 | none | 0 | 118 x 272 |
| print small h | 2 | 0 ; 0 | none | 0 | 120 x 280 |
| print small n | 2 | 0 ; 0 | none | 0 | 120 x 140 |
| print small m | 3 | 0 ; 0 ; 0 | none | 0 | 192 x 140 |
| print small r | 2 | 0 ; 0 | none | 0 | 84 x 140 |
| print small b | 2 | 0 ; 0 | stroke 2 | 0 | 128 x 280 |
| print small p | 2 | 0 ; 0 | stroke 2 | 0 | 128 x 212 |
| print small e | 1 | 1 (93) | none | 0 | 128 x 140 |
| print small s | 1 | 0 | none | 0 | 104 x 140 |
| print small v | 1 | 1 (126) | none | 0 | 144 x 140 |
| print small w | 1 | 3 (135, 127, 135) | none | 0 | 208 x 140 |
| print small x | 2 | 0 ; 0 | none | 0 | 112 x 140 |
| print small z | 1 | 2 (129, 129) | none | 0 | 112 x 140 |
| cursive small i | 2 | 1 (173) ; 0 | none | 0 | 112 x 200 |
| cursive small t | 2 | 3 (172, 33, 32) ; 0 | none | 0 | 120 x 256 |
| cursive small u | 1 | 3 (173, 179, 33) | none | 0 | 160 x 140 |
| cursive small w | 1 | 2 (174, 179) | none | 0 | 176 x 142 |
| cursive small e | 1 | 0 | none | 0 | 136 x 141 |
| cursive small l | 1 | 1 (31) | none | 0 | 120 x 273 |
| cursive small b | 1 | 2 (33, 168) | none | 0 | 144 x 273 |
| cursive small h | 1 | 1 (179) | none | 0 | 160 x 273 |
| cursive small f | 1 | 1 (173) | none | 0 | 128 x 341 |
| cursive small k | 1 | 2 (179, 135) | none | 0 | 160 x 273 |
| cursive small r | 1 | 2 (124, 106) | none | 0 | 152 x 152 |
| cursive small s | 1 | 2 (135, 119) | none | 0 | 136 x 152 |
| cursive small j | 2 | 1 (172) ; 0 | none | 0 | 128 x 273 |
| cursive small p | 1 | 3 (173, 180, 168) | none | 0 | 152 x 224 |
| cursive small a | 1 | 5 (67, 104, 115, 31, 36) | none | 0 | 160 x 140 |
| cursive small c | 1 | 1 (58) | none | 0 | 144 x 140 |
| cursive small d | 1 | 5 (67, 46, 173, 33, 52) | none | 0 | 160 x 280 |
| cursive small g | 1 | 3 (67, 104, 115) | none | 0 | 152 x 210 |
| cursive small o | 1 | 2 (83, 123) | none | 0 | 144 x 140 |
| cursive small q | 1 | 4 (67, 104, 115, 173) | none | 0 | 160 x 204 |
| cursive small m | 1 | 4 (50, 178, 48, 178) | none | 0 | 232 x 140 |
| cursive small n | 1 | 2 (50, 178) | none | 0 | 168 x 140 |
| cursive small v | 1 | 3 (90, 30, 37) | none | 0 | 152 x 141 |
| cursive small x | 2 | 1 (53) ; 0 | none | 0 | 152 x 140 |
| cursive small y | 1 | 2 (103, 179) | none | 0 | 152 x 213 |
| cursive small z | 1 | 2 (117, 117) | none | 0 | 152 x 140 |
| cursive capital A | 1 | 4 (107, 109, 33, 52) | none | 0 | 168 x 280 |
| cursive capital B | 2 | 0 ; 1 (159) | none | 2 | 97 x 281 |
| cursive capital C | 1 | 0 | none | 0 | 152 x 280 |
| cursive capital D | 1 | 2 (99, 99) | stroke 1 | 0 | 114 x 280 |
| cursive capital E | 1 | 1 (169) | none | 0 | 136 x 275 |
| cursive capital F | 3 | 0 ; 1 (30) ; 0 | none | 0 | 144 x 282 |
| cursive capital G | 1 | 1 (92) | none | 0 | 136 x 280 |
| cursive capital H | 3 | 0 ; 2 (33, 38) ; 0 | none | 0 | 176 x 280 |
| cursive capital I | 1 | 3 (52, 53, 35) | none | 0 | 97 x 273 |
| cursive capital J | 1 | 2 (53, 47) | none | 0 | 104 x 336 |
| cursive capital K | 2 | 0 ; 1 (125) | none | 0 | 152 x 274 |
| cursive capital L | 1 | 0 | none | 0 | 158 x 270 |
| cursive capital M | 1 | 10 (32, 47, 32, 179, 46, 32, 179, 46, 31, 69) | none | 0 | 240 x 280 |
| cursive capital N | 1 | 7 (32, 47, 32, 179, 46, 31, 69) | none | 0 | 168 x 280 |
| cursive capital O | 1 | 1 (48) | none | 0 | 144 x 280 |
| cursive capital P | 2 | 0 ; 0 | none | 1 | 99 x 280 |
| cursive capital Q | 1 | 0 | none | 0 | 154 x 253 |
| cursive capital R | 2 | 0 ; 2 (158, 55) | none | 1 | 136 x 280 |
| cursive capital S | 1 | 1 (159) | none | 0 | 109 x 280 |
| cursive capital T | 2 | 0 ; 0 | none | 0 | 160 x 282 |
| cursive capital U | 1 | 3 (180, 33, 38) | none | 0 | 184 x 280 |
| cursive capital V | 1 | 3 (31, 60, 38) | none | 0 | 184 x 275 |
| cursive capital W | 1 | 7 (31, 56, 31, 169, 31, 60, 42) | none | 0 | 224 x 275 |
| cursive capital X | 2 | 0 ; 0 | none | 0 | 160 x 280 |
| cursive capital Y | 1 | 1 (179) | none | 0 | 176 x 352 |
| cursive capital Z | 1 | 2 (119, 115) | none | 0 | 160 x 272 |
| joined word in | 2 | 3 (173, 65, 178) ; 0 | none | 0 | 288 x 200 |
| joined word it | 3 | 4 (173, 171, 33, 32) ; 0 ; 0 | none | 0 | 240 x 256 |
| joined word on | 1 | 4 (83, 123, 58, 178) | none | 0 | 320 x 140 |
| joined word ow | 1 | 4 (83, 123, 163, 179) | none | 0 | 328 x 142 |
| joined word we | 1 | 4 (174, 179, 34, 35) | none | 0 | 320 x 142 |
| joined word the | 2 | 5 (172, 33, 32, 179, 30) ; 0 | none | 0 | 432 x 273 |
| joined word and | 1 | 12 (67, 104, 115, 31, 36, 65, 178, 78, 46, 173, 33, 52) | none | 0 | 504 x 280 |
| joined word cat | 2 | 9 (58, 77, 104, 115, 31, 36, 170, 33, 32) ; 0 | none | 0 | 440 x 256 |
| joined word sun | 1 | 7 (135, 119, 168, 179, 33, 65, 178) | none | 0 | 480 x 152 |
| joined word win | 2 | 5 (174, 179, 162, 65, 178) ; 0 | none | 0 | 472 x 200 |

Warm-up paths (the same count):

| game | level | path | sharp turns (angle turned) |
|---|---|---|---|
| warm-up-lines | L1 | straight | 0 |
| warm-up-lines | L1 | slope-down | 0 |
| warm-up-lines | L1 | slope-up | 0 |
| warm-up-lines | L2 | hill | 0 |
| warm-up-lines | L2 | wave | 0 |
| warm-up-lines | L2 | slant | 1 (42) |
| warm-up-lines | L2 | valley | 0 |
| warm-up-lines | L3 | zigzag | 5 (114, 114, 114, 114, 114) |
| warm-up-lines | L3 | loops | 0 |
| warm-up-lines | L3 | spring | 9 (137, 137, 137, 137, 137, 137, 137, 137, 137) |
| warm-up-lines | L3 | loop-wave | 0 |
| cursive-warm-up | L1 | undercurve | 0 |
| cursive-warm-up | L1 | overcurve | 0 |
| cursive-warm-up | L1 | loop | 0 |
| cursive-warm-up | L2 | swings | 2 (128, 128) |
| cursive-warm-up | L2 | arches | 1 (128) |
| cursive-warm-up | L2 | loop-loop | 0 |
| cursive-warm-up | L3 | swing-row | 4 (155, 155, 155, 155) |
| cursive-warm-up | L3 | arch-row | 3 (153, 153, 153) |
| cursive-warm-up | L3 | loop-row | 4 (34, 34, 34, 34) |

---

## Games covered

All 22 ids in the list were found in `src/core/worlds.ts` and are covered above:

cursive-joins, cursive-lower-1, cursive-lower-2, cursive-upper, cursive-warm-up, free-draw, free-letters, greeting-card, letter-partners, my-name, print-lower-c, print-lower-down, print-lower-humps, print-lower-rest, print-upper-curves, print-upper-lines, print-upper-slants, trace-numbers, trace-shapes, warm-up-lines, write-words, dot-to-dot.

Not found: none.
