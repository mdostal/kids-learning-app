# Train table redo: design discussion

Backlog t-108. **Draft 2**, 2026-12-26. Epic `train-table`. Draft 1 was read by an independent reader who returned 34 findings (`grill-record.md`). This draft answers each one; section 9 says where.

It decides the fourteen open choices that `findings.md` left for a designer, and says what is built, in what order, for the January release.

Two pieces of work are already under way and are not planned again here:

- **First aid** (branch `feat/train-first-aid`): eleven small fixes to today's table for the next small release. Its branch is not merged yet, so everything this plan says about it is what its brief asked for, not what has been checked. Story 1 starts by reading what it really left.
- **Finding it** (t-110, branch `feat/find-the-train`): the table reachable from the map and the grown-ups' Jump list.

## 0. Earlier decisions this keeps or changes

| Decision | Where | Kept or changed |
|---|---|---|
| The table is flat squares, three-stripe rails and emoji | `docs/plan/train-table.md` 14 to 25 | **Changed.** A wooden railway on a felt mat, seen from above (3.7). That file is rewritten in story 7. |
| "A three-year-old never has to rotate" | `docs/plan/train-table.md` | **Kept, and made true** in free play (3.2). |
| The table opens on lesson 1 until both lessons are done | `src/core/lantern/train.ts` 319 | **Changed.** It opens on her railway (3.5). The two lessons stay, whole. |
| A studio records nothing | `content/lines/games.json` | Kept at the floor. Changed later, by the goals game (3.9). |
| Bar buttons act on a tap, never on the press alone | `docs/decisions.md` 137, 184 | **Kept** (3.4). Only squares of the table act when the finger lands. |
| Clear asks first (free draw) | `docs/dev.md` 58 | **Changed for this table**: an undo that survives leaving, in place of a question (3.3). Recorded in `docs/decisions.md` by story 5. |
| After a wrong answer: a short lock-out, a teaching hint, then the answer; the answer on the third wrong try | founder 2026-12-25; `docs/decisions.md` 164 | Kept, and applied to the lessons for the first time (3.5). |
| Instructions are heard in full the first time | founder 2026-12-25 | Kept (3.6). |
| A help a child sees today is not taken away without the founder's yes | games-deep-dive design, standing rules | Kept. All seven lesson steps keep their glow. |
| A line said outside the games is in the first download | `docs/dev.md` 384; `tests/unit/lineLevels.test.ts` | Kept. The floor records two lines again and retires six (3.6). |
| The 55 MB first-download limit | `scripts/budget.mjs` | Kept. The floor is planned to shrink the download a little (5). |
| New spoken lines are the recorded narrator, never device speech | `docs/decisions.md` | Kept. |
| Cleanup means improve, not remove | founder 2026-12-25; `docs/decisions.md` 168 | Kept. Nothing a child can do today is taken away. Four things move; they are listed for him in 3.8. |

## 1. What are we doing?

His daughter loves trains. She opened the table and covered it in track, and no train ran on it. Her father could not work the buttons. The deep dive's 30 made-up players scored the table 4.71 on average, on a scale where the highest score anyone gave was 7. The lowest group was the craft critics (4.43), then the children who cannot read (4.53). The lowest measure was access (3.90).

The redo makes one promise: **a three-year-old who covers the table in track sees a train run on it, and nothing she presses is a mystery or a mistake.**

It is built in two parts.

- **The floor**, for the January release: laying track that joins itself, a finger that can draw a line, a train that lives on the table and keeps going, the two lessons made to follow the house rules, buttons that say what they are, sounds in place of sentences, a look that belongs to the game, and a check that plays the table the way a small child does.
- **After the floor**, in a fixed order that is also the order things are dropped if the date presses: the shared bar for the other open studios; new guided goals as a real game that feeds the learning graph; a phone layout; painted pictures.

The research said to build five new things, watch a child use them, and only then choose the next (`research/art-and-neat-things.md` section 4). The floor is those five and finger-drawing. The watch step is the founder's daughter on the dev build.

**The date.** The founder said "second week of January". The floor is planned to be on dev by Friday 2027-01-08, so the release can go in the week of 2027-01-11.

## 2. What I found

All of this is from `findings.md` and the five research reports beside it.

**Working terms.** Sizes are CSS pixels. The picture is a tablet at 1180 by 820, for a right-handed child.

```
+-------------------------------------------------------------------------+
| [Back][Say again][Goals][Friends][Whistle]        [Undo][New table][ GO ]|  bar: 88 high
| +---------------------------------------------------------------+ +----+ |
| | sq | sq | sq | ~~ | sq | sq | sq | sq |                        | |Trck| |
| |----+----+----+-~~-+----+----+----+----|   table: 8 squares     | |Swch| |  rack: one column,
| | sq |SHED== == =\ ~~ | sq | sq | sq    |   wide, 5 high         | |Brdg| |  104 wide, on the
| |----+----+----+-||-+----+----+----+----|   square: 130          | |Tunl| |  child's hand side;
| | sq | sq | sq | || | sq | sq | sq | sq |   ~~ river  /\ hill    | |Chim| |  each item 88 high
| | /\ | /\ | sq | ~~ | sq | sq | sq | sq |                        | |Cott| |
| +---------------------------------------------------------------+ |Rubr| |
+-------------------------------------------------------------------------+
```

| Thing | What it is | Size at 1180 by 820 | at 1024 by 768 |
|---|---|---|---|
| Dialog | fills the window, 12 px margin | 1156 by 796 | 1000 by 744 |
| Bar | one row of buttons, each 88 by 88 (GO is 120 by 88), an 8 px gap below | 88 high | 88 high |
| Rack | one column of seven items on the hand side, 8 px gap beside it | 104 wide | 104 wide |
| Table | 8 by 5 squares on the mat | 1044 by 700 | 888 by 648 |
| Square | one cell, one piece | **130** | **110** |
| Engine | the train's front; its press area is its square | 130 | 110 |
| Wagon | pulled behind; shows a friend; not pressed | 130 | 110 |
| Turn mark | a round arrow drawn over a piece; a button | 88 | 88 |
| Goal card | a picture card in the Goals tray | 220 by 160 | 200 by 150 |
| Caption | the game's own caption bubble, floating over the mat's lower edge; takes no row | as today | as today |

The sum for the square: height (window − 24 margin − 88 bar − 8 gap) ÷ 5; width (window − 24 margin − 104 rack − 8 gap) ÷ 8; the smaller wins. That is min(140, 130) = 130 and min(129, 111) = 110. Both clear the 88 px rule with room.

- **Piece**: one thing on one square. **Track**: the plain rail piece; in free play it is one piece and the game gives it its shape.
- **Loose end**: a track end with nothing joined. **Loop**: track that comes back to where it began.
- **Shed**: the engine's home square, on the mat from the start. **Ride**: the engine moving along joined track.
- **Finger-drawing**: sliding a finger across squares so that track appears under it.
- **Held tool**: the rack item that will be laid next. It is raised and ringed in the rack.
- **Lesson**: one of today's two guided puzzles. **Free play**: her own railway. **Goal**: a new guided task; these come after the floor.
- **The check**: the child-at-the-table check (3.1). Its three parts are called the rules part, the dialog part and the finger part.
- **Code-drawn look** and **painted look**: the two looks of 3.7.

**The ten findings**, most blocking first: (1) the train does not run on what a child builds; (2) the rack covers the bottom row; (3) one tap means five things and turning is hidden; (4) seven wordless buttons, a rainbow with two jobs, Clear with no way back; (5) speech on every tap; (6) the lessons break the house rules and stand before free play; (7) many presses get no answer; (8) no child's way to lay a line, no home or Go, no end that turns back, no loop that keeps going; (9) flat tiles and a sliding emoji; (10) nothing checks the table the way a child plays, and it teaches and records nothing.

**What the code can carry.** `src/core/lantern/train.ts` keeps its join logic, loose ends, the switch and loop finding. These change shape, and their tests are rewritten: the piece table (a shed; a station in free play), the fit, the start, the ride (it must turn back and read the table as it goes), and reading a save. The two lessons stay as data with their exact squares. The screen, `src/ui/train.ts`, is one 245-line function and is rewritten.

**Limits.** Nobody ran the leading apps. No real child has played any of this. The panel is made up and read a walk-through; it pressed nothing. Three guesses about real fingers (a held press, a sliding finger, a resting hand) have not been run; story 1 runs them first.

## 3. Proposed approach

### 3.1 The check comes first

Story 1 builds the child-at-the-table check in this repository as `tools/table/`, as `research/toddler-sim-cover.md` section 6 lays out.

| Part | Runs in | Time | Plays |
|---|---|---|---|
| Rules | Node | seconds | 300 seeded children on the rules: the table tapper, the row layer, the coverer, the blind child |
| Dialog | the unit tests' bare page | under a second | the same children by clicks with a fake clock: what is said, how often |
| Finger | a real browser at 1180 by 820 and 1024 by 768, and at 844 by 390 as a report | minutes | real touches: a one-frame tap, held presses of 30, 150 and 600 ms, slides of 20, 60 and 300 px, a double tap, two fingers, a palm |

It carries that report's 27 rules and an exact list of known failures. The first run writes the list from the build as it stands, with or without first aid. Each later story removes lines. A new failure fails the check, and so does a listed line that now passes.

The held press comes from the held-press sweep (story gdd-02b of the games epic, in build on its own branch). If that has not merged, story 1 copies its one helper.

The game gives the check three test-only things, the same for every studio: a speech log, a hook to open a studio, and state written on the dialog. The parts that know nothing of this game sit in `tools/table/core/` with no imports from `src/`, so t-109 can lift them into the shared tools repository.

### 3.2 Laying track in free play (choices 1, 2, 3)

**What a press on the table does** is one table, by what she holds and what is under her finger. It acts when the finger lands.

| Under the finger | Holding Track | Holding a special piece | Holding the rubber |
|---|---|---|---|
| An empty square | lays track | lays the piece | a soft puff, nothing else |
| Plain track | it wobbles and its turn mark shows | the piece takes the track's place and direction | lifts it |
| A special piece | it does its one job | the same kind: its job. Another kind: takes its place | lifts it |
| The engine, standing | the train goes | the train goes | the train goes |
| The engine, moving | it toots | it toots | it toots |
| The shed | the engine toots | the engine toots | nothing; the shed cannot be lifted |

The one job of each special piece: a switch flips (its lever is drawn on it); a chime rings; a cottage's door opens and shuts. Bridge and tunnel have no job; a tap wobbles them.

- **The held tool.** Track is held when the table opens. After a special piece is laid, the hand goes back to Track. The rubber stays held until she picks something else or six seconds pass with no rub. The held item is raised, ringed and a little bigger in the rack.
- **The game gives track its shape.** A new piece joins the loose ends beside it. If a neighbour has a loose end facing away, that neighbour re-fits to join. A piece with two joins is never changed. So a tapped row is a line and a tapped corner is a curve.
- **Finger-drawing.** With Track held, a finger that lands on an empty square or on plain track and then travels at least half a square into the next square lays track there, and on each square it enters after that, joined along its path. A drift of a few pixels over an edge lays nothing. Drawing never starts from a special piece, the engine or the shed, and it passes over laid pieces without changing them. Special pieces are never drawn: one press, one piece.
- **Dragging from the rack** still works as today: a piece dragged onto a square is laid there.
- **Turning stays for every piece, at any time.** A tap on plain track shows its turn mark for four seconds. A tap on the mark turns the piece and shows a faint line where the rail will lead. A piece she has turned is pinned: re-fitting never changes it again. The mark cannot show sooner than 600 ms after the piece was laid, and a second tap inside 400 ms of the first is swallowed, so a double tap cannot turn anything.
- **Ground.** The free mat keeps today's river (one column) and hill (two squares). Track laid on a river square becomes a bridge that crosses the river. Track laid on a hill square becomes a tunnel, pointing the way its neighbour joins. Both are straight pieces, as today; no new shapes. The bridge and tunnel stay in the rack for a child who wants one on the grass.
- **Palms and resting fingers.** A contact wider than a finger (start: 35 px) is ignored. A finger that stays still for 600 ms is "resting" and is ignored from then on, so another finger can play. While one finger is drawing, a second finger does nothing.

### 3.3 Taking things away (choice 7)

- **The rubber** lifts a piece when the finger lands and wipes along a slide, by the same half-square rule. Each lift is a pop.
- **Undo** takes back the last thing done, up to 20. One drawn line is one step. One wipe is one step. New table is one step.
- **New table** sweeps her pieces off; the shed stays. No question is asked. The undo list is saved with the railway, so a table swept by accident can still be brought back after she leaves and returns, until she has done 20 more things.

### 3.4 The train and the buttons (choices 4, 5, 6)

**The train**

- **It lives on the table.** The engine stands in its shed from the start and is always in sight.
- **GO starts it and stops it.** GO is the biggest button in the bar, a green triangle that becomes a red square while the train runs. Pressing the standing engine also starts it. Pressing the moving engine only toots, so a miss on a moving target costs nothing. Presses within half a square of the moving engine count as the engine.
- **Which track it runs on.** If the track under the engine leads at least three squares, it runs there. If not, it goes to the longest joined track on the table (on a tie, the one touched last): it is lifted with a shadow, the way a hand moves a toy, and set down. It parks where it stops. New table sends it home to the shed.
- **It keeps going.** On a loop it laps until GO is pressed. At a loose end it toots once, the end glows, and it rolls back the way it came. On a line shorter than four squares it goes there and back once and parks. It reads the table as it goes, so a piece laid, a switch flipped or a piece lifted ahead of it changes the ride.
- **No telling-off.** Nothing is said at a loose end. The glow marks it.
- **So she finds GO.** The first time in a visit that three joined pieces lie on the table, the engine toots and makes one run by itself. After that, GO pulses whenever there is joined track and the train has stood still for five seconds. The train does not run by itself beyond that first run: starting it is hers, and a quiet house stays quiet.
- **It looks like a train.** It turns to face the way it goes, follows the rail round a curve, slows to a stop and pulls a wagon. It goes into the tunnel and comes out; the bridge rumbles under it.

**The bar.** Each button is a plain picture. A word sits under it when the child's "Words on signs" switch is on. Bar buttons act on a tap (press and lift on the same button; a slide off cancels), as `docs/decisions.md` requires. The lift of the press that opened the table is swallowed.

| Button | Picture | Does | Today |
|---|---|---|---|
| Back | the game's own back arrow | leaves the table; in a lesson, goes back to her railway | Back, same picture |
| Say again | the narrator's face | says the instruction again and plays the how-to on the real table | Repeat and Help, merged |
| Goals | a signpost | opens the cards: My railway, Lesson 1, Lesson 2 | the mode button (the rainbow) |
| Friends | a plush friend | the next friend hops into the wagon, or out | Passenger |
| Whistle | a whistle | toots | Whistle |
| Undo | an arrow curling back over a piece | takes back the last thing | new (first aid adds it) |
| New table | a broom | sweeps the table | Clear |
| GO | a green triangle | starts and stops the train | the engine button |

Undo sits beside New table, so the cure is next to the accident. Neither is in a corner. The rack and GO swap sides for a left-handed child, from the child's `hand` setting.

The bar is built as a shared piece, `src/ui/studioBar.ts`. Only the train uses it at the floor.

### 3.5 Free play and the lessons (choices 8, 12)

- **The table opens on her railway.** A first visit opens on the empty mat with the shed, the river and the hill, Track in hand, and the free-play line said once.
- **The two lessons stay as they are**: their pieces, their seven steps, their spoken cues, their glow on every step, their finish. They are cards behind Goals. In a lesson the rack shows the lesson's pieces as today, straight and curve as two pieces, because the cues name them. A half-done lesson waits. Lessons done stay done.
- **The wrong-try ladder, for the first time.** A wrong piece on a lesson's gap: first, taps wait while the cue is said again. Second, the right piece in the rack glows and the cue is said. Third, the piece lays itself and the lesson goes on. No new lines are needed.
- **A tap on the glowing gap that fills it** stays for the steps that have it today, until the founder says otherwise (question 4).
- **The cottage** stays in the rack. In free play the train now stops at a cottage with a bell; a friend in the wagon gets out, or one waiting gets in.
- **Friends** ride in the wagon where they can be seen, not as text beside the engine.
- **The finish of a lesson**: the train laps the finished track and the friends wave. No confetti.

### 3.6 Sound and speech (choice 9)

- **Small actions are sounds**: lay (a wooden click), lift (a pop), turn, switch (a clack), go (a chuff), each square of a ride (a soft click-clack), stop (two falling tones), bridge (a hollow rumble), cottage (a bell), loose end (a toot). The same thing always makes the same sound. A toot at a loose end sounds at most once in ten seconds. Fast taps go through the game's guard against stacked notes.
- **Today's eighteen lines.** Kept: the seven lesson cues, the two finish lines, `rider`. Rewritten and recorded again, because they are no longer true: `free` and `help`. Retired, each replaced by a sound and a thing to see: `whistle`, `stuck`, `empty`, `flip`, `lift`, `clear`. Their clips leave the first download.
- **A first instruction cannot be cut.** The first time a cue or the free-play line is said to this child, taps on the table wait until it ends; the bar still works. Later hearings can be cut by a tap. The games' hold (`src/core/listen.ts`) serves games only, so story 5 builds a small hold for studios beside the shared bar, on the same idea. About half a day.
- **Captions** use the game's own caption bubble and the child's captions switch. Every sound has something to see with it, so the table works with the sound off.

### 3.7 The look and the layout (choices 10, 11)

- **One canvas for the picture, real buttons for the fingers.** The mat, rails and train are drawn by code on one canvas. Over it lies one invisible button for each square, the engine and each turn mark, so taps, screen readers and the test tools have real things to find.
- **The code-drawn look** (the floor): wooden rails with drawn sleepers and round joints on a felt-green mat, a wooden toy engine and wagon, a block-built shed and cottage. No emoji. No pictures to download.
- **The painted look** (after the floor): painted pictures for the things that stand up. It needs the founder's yes to the look and room for about 0.66 MB (questions 1 and 2).
- **He sees the look before it ships.** Story 2 makes two stills now: the code-drawn table, and a painted mock beside the game's painted props. They go on the review page. The new look does not go to main without his yes. If he says the code-drawn look is not the game, the look is restyled before release; it is code, so that is days, not a repaint.
- **Layout**: as the picture in section 2. Nothing a child can press is on the bottom edge. The rack is on her hand side, so her arm does not cross the table.
- **The save.** The new table is saved under a new key with a version and a column-and-row form. The first time, it is made from the old save: straight and curve become pinned track of the same shape; everything else is kept where it is. The old key is left alone, so an older build in the field still reads its own table. If a piece lies on the shed's square, the shed takes the nearest empty square; on a full table it takes that square and the piece goes onto the undo list.
- **The phone** is not in the floor. A phone in landscape (844 by 390) cannot show five rows of 88 px squares at all. It keeps the layout it has, the check reports its lines without failing, and the phone gets its own small design after the floor (3.9, question 5).

### 3.8 What moves, for the founder's yes

Nothing a child can do today is taken away. These four things move or merge. The floor is built this way; any of them can be put back as it was.

| Today | After | Why |
|---|---|---|
| A Help button with its own flying-hand demo | Say again says the line and plays the how-to on the real table | his rule that how-to help is the real game; one button fewer |
| A mode button that flips between lessons and free play | Goals opens three cards | the rainbow he could not read |
| Straight and curve as two rack pieces in free play | one Track piece that takes its shape (both stay in the lessons) | "a three-year-old never has to rotate" |
| Riders shown as text beside the engine | friends sitting in a wagon | they pushed the engine off its rail |

Kept exactly: every other rack piece, dragging from the rack, laying one piece over another, turning any piece at any time, the picture on the Say-again card, the whistle, the cottage, both lessons.

### 3.9 After the floor, in this order

Each is its own story or small design, and each is dropped from the date in reverse order.

1. **The shared bar for the four other open studios** (band, greenhouse, folding bench, lantern workshop). Their mode buttons get a plain picture of what they switch. The nine closed studios are left for their hands-on rebuilds.
2. **New goals, as a game** (choices 8 and 13 in full). A short design of its own, grilled, written after his daughter has played the floor. Direction, from `research/learning-value.md`: goal cards judged by the train's ride; more than one right answer from the fifth; registered in `content/lines/games.json` with its name, picture, place, levels and a how-to that is the real game; `planning` as its skill and `position` beside it; free play never records. As a game its lines above the first level may come in the later download; a card whose lines have not arrived is not offered. This is also the second of the "three or four train games" the founder asked for; the train place and train songs are t-111.
3. **The phone layout.**
4. **The painted look**, when the founder has answered questions 1 and 2.

## 4. What could go wrong

| Risk | How bad | What holds it |
|---|---|---|
| Finger-drawing or a palm lays track she did not mean | High | The finger part of the check runs slides, palms and resting fingers before the screen is built and after. The half-square, 35 px and 600 ms numbers are tuned from those runs. |
| Acting when the finger lands makes stray pieces | Medium | Only squares do; one Undo takes any of them back; the bar acts on a tap. |
| A train that keeps going is noise | Medium | One toot in ten seconds at most; short lines park; Calm Mode (below); the sound switch and lock. |
| Calm Mode and reduced motion | Medium | The train runs at half speed, makes one lap or one there-and-back, and parks. The lift between tracks is a fade. Wobbles become a ring that shows and goes. The pulse on GO is a steady ring. Friends do not wave. |
| A wobble tapped again and again grows or sticks | Medium | One small helper for the dialog on the rule of `src/scenes/steady.ts` (a wobble always starts from rest and ends at rest), with a unit test; the check fails if anything is off its rest place two seconds after the last press. |
| The redo breaks saved railways | High | A new key; the old save is never written; a unit test loads every shape the old table could save, with and without first aid's fields. |
| One canvas loses access | High | Real buttons over it, named by what is there ("row 2, column 3: track, left to right"); the table is one tab stop moved with the arrow keys; a spoken region announces each ride event; the glow is a double ring, light and dark, so it shows on any ground; GO is a real button. |
| The code-drawn look reads as drawn | Medium | He sees the stills first; restyle before release. |
| The floor is too much for the date | Medium | The cut order in 3.9 and, inside the floor: the cottage stop, the tunnel and bridge effects and the first free run can each ship a release later. |
| The scores are from made-up players who pressed nothing | Known | The panel is a report, not a gate (7). |

## 5. Dependencies and constraints

- **First aid**: story 1 reads what it left (the save's fields, the buttons, the lines). If it has not merged when story 1 starts, the check's first list is simply longer.
- **Room.** 0.30 MB is spare, and the games epic is already owed more than that (`docs/decisions.md` 175). This epic's floor asks for none: it retires six spoken clips (about 60 KB) and adds two (about 20 KB), ships no pictures, and replaces one screen's code with another. Nobody has measured the new code; each story's pull request prints the first-download size, and a story that would take it over 54.90 MB stops and is cut down.
- **Voice**: two lines to record with the narrator's voice through `tools/voice`.
- **Standing rules**: nothing a child does leaves the device; no accounts, links, ads or analytics; the game is never run uncapped; per-child settings (hand, captions, words on signs, calm) are honoured; saves, lessons done and "heard" are per child.
- **Tests this makes untrue**, rewritten in the story that changes the thing: `tests/unit/train.test.ts` (stories 3 and 4), `tests/unit/trainUi.test.ts` and `tests/e2e/train.spec.ts` (story 5), `tools/dive/train.dive.ts` (story 6).

## 6. Open questions

For the founder. None stops the work; each has a default.

1. **The look.** Two stills: the code-drawn table, and a painted mock. Does the code-drawn one read as the same game? *Default: build the floor code-drawn; it does not go to main without his yes.*
2. **Room for the painted look** (about 0.66 MB). The same question as t-104. *Default: no painted pictures. My recommendation is still to raise the limit from 55 to 58 MB.*
3. **The four moves in 3.8.** *Default: as written.*
4. **A tap on a glowing gap that fills it** in the lessons: is that a win by a coin flip? I think not, since there is one gap and nothing to choose between, but it is his rule. *Default: kept as today.*
5. **The phone.** *Default: tablet first; the phone keeps today's layout until its own design.*

Settled by measuring in story 1 and story 5, not by asking: the half-square rule for drawing; the 35 px palm; the 600 ms rest; the four seconds of the turn mark; the train's speed (start: 2 squares a second).

## 7. Verification strategy

**Gates** (a story does not merge without them):

- **The check** on every pull request: the rules and dialog parts in the unit tests, the finger part in the browser suite at both tablet sizes. The known list only shrinks; at the end of the floor it is empty for the tablet.
- **Unit tests** for every row of the press table in 3.2 and every rule in 3.3 and 3.4, written before the code.
- **The usual**: types, lint, unit tests, the build and its size, the full browser suite once, the motion sweep, an independent review of the diff, a look at the preview.
- **Real touch events** on the Android emulator in stories 5 and 6, not only at the end.

**Reports** (shown, not gates):

- **The walk-through** (`tools/dive/train.dive.ts`) run again after stories 5 and 6; its pictures go on the review page.
- **The panel**, asked again against the new walk-through: each cohort's mean, beside its old one. It cannot judge a finger, so it gates nothing.
- **By ear**: every new sound and both new lines as play buttons on the review page, with what to listen for.

**The real test** is the founder and his daughter on the dev build, before main. The review page asks him three things: could she lay a line; did the train run on it; was any button a mystery.

## 8. Scale assessment

**Medium, at its top**, planned with `--lite`: no separate horizontal and vertical plans, and no team review round. What stands in for them: the deep dive (five research reports and thirty players), this document's own order of stories, and two rounds of an independent grill. The goals game and the phone each get their own short design and grill before they are built.

Seven stories make the floor: the check; the look stills; the rules for laying; the rules for the ride; the screen; the train on the table; the proof. Five more come after it (3.9). Every story leaves a table a child can play.

## 9. Answers to the first grill

| Finding | Answer |
|---|---|
| V1 goal numbers | "Goal" now means only the new tasks after the floor. Today's seven steps are "lesson steps" and all keep their glow (3.5). |
| V2 terms without sizes | Table in section 2. No painted grain in the code-drawn look. The two looks and the check's three parts have names, not letters. |
| H1 the 126 px square | Recomputed with the sum shown: 130 and 110 (section 2). The caption takes no row. |
| H2 the phone | Out of the floor, with its own design later (3.7, 3.9). |
| H3 bytes | No claim on room; clips retired exceed clips added; size printed on every pull request (5). |
| H4 finding Go | A GO button, one free first run, and a pulse (3.4). |
| H5 "the rules are sound" | Restated: what keeps, what changes shape (2). |
| H6 dependencies | The held press is copied if not merged; the studio hold is built in story 5 (3.1, 3.6). |
| H7 first aid unread | Said plainly at the top; story 1 reads it (5). |
| H8 old saves | A new key, the old one untouched; each case named (3.7). |
| H9 learning records | Nothing records at the floor; the goals game design decides it (3.9). |
| H10 access | Real buttons, names, one tab stop, a spoken region, a two-tone glow (4). |
| T1 down, slide, draw | The half-square rule and what each landing does (3.2); measured in story 1. |
| T2 one rule, ten meanings | The press table (3.2). |
| T3 turn mark and double tap | 600 ms before the mark, 400 ms swallow, pinned pieces, turning at any time (3.2). |
| T4 the engine as Go, Stop and whistle | GO is a bar button; the moving engine only toots (3.4). |
| T5 noise and Calm | One toot in ten seconds; short lines park; each Calm form named (4). |
| T6 the hop | The longest track wins when the engine's own is under three squares (3.4). |
| T7 ground and goals 6, 11 | Straight bridges and tunnels only; those goals belong to the later design (3.2, 3.9). |
| T8 from a goal back to her railway | Back in a lesson returns to her railway; My railway is a card; undo is saved (3.3, 3.4). |
| T9 the glow | All seven steps keep it. Free play has no answer to point at (3.5). |
| T10 bottom edge and corners | Rack on the hand side; nothing on the bottom edge; Undo and New table out of the corners; bar acts on a tap; palms ignored (3.2, 3.4, 3.7). |
| C1 improve, not remove | 3.8 lists the four moves for his yes; everything else is kept by name. |
| C2 finger-down on the bar | The bar acts on a tap (3.4). |
| C3 later download | The floor's lines are all first-download; later lines only inside the goals game (3.6, 3.9). |
| C4 the ladder and its lines | The house ladder, third try shows the answer, no new lines (3.5). |
| C5 per-child settings | Words, captions and hand follow the child's switches (3.4, 3.6). |
| C6 becoming a game | Priced and moved to the goals game's own design (3.9). |
| C7 the bar for 16 studios | Four open studios only, after the floor; Back keeps its picture; Undo and Goals get other pictures (3.4, 3.9). |
| P1 lite for a redo | What stands in for the skipped steps (8). |
| P2 the date | Floor on dev by 2027-01-08; the cut order (1, 3.9, 4). |
| P3 no new pictures, look unseen | Stills first; nothing to main without his yes (3.7). |
| P4 what the proof can show | Gates and reports separated; the scale stated; the real test named (1, 7). |
| P5 too many new things; his wider ask | Floor is the five and finger-drawing; goals are the second train game; the rest is t-111 (1, 3.9). His words are added to `brief.md`. |
| P6 tests and wobbles | Tests named by story (5); a steady helper for the dialog (4). |

## 10. The fourteen choices, decided

| # | Choice | Decision | Where |
|---|---|---|---|
| 1 | How a piece is laid | A press that counts on landing; finger-drawing for track; the rack and drag for the rest | 3.2 |
| 2 | Whether turning exists | The game fits track; turning stays for any piece behind a visible mark | 3.2 |
| 3 | What a tap on a laid piece means | The press table | 3.2 |
| 4 | The buttons | Eight plain pictures, words by the child's switch, a shared bar | 3.4 |
| 5 | How the train starts, and where | GO and the standing engine; a shed; the longest track | 3.4 |
| 6 | Loose ends and loops | A toot, a glow, roll back; loops keep going | 3.4 |
| 7 | Clear, rubber, undo | A saved undo of 20; no question | 3.3 |
| 8 | Lessons and free play | Her railway first; both lessons kept with the house ladder. New goals: the later design | 3.5, 3.9 |
| 9 | Speech and sound | Sounds for actions; ten lines kept, two re-recorded, six retired | 3.6 |
| 10 | Layout | Rack on the hand side, squares of 130 and 110; left hand mirrored. The phone: later | 2, 3.7 |
| 11 | The look and delivery | Code-drawn now; painted when he has said yes and there is room | 3.7 |
| 12 | Stations, riders, ground | The cottage as a stop; friends in a wagon; river and hill do the work | 3.2, 3.5 |
| 13 | The learning graph | Not at the floor; through the goals game | 3.9 |
| 14 | Tests and how wide | The check first; shared bar for the train, then four studios | 3.1, 3.9 |
