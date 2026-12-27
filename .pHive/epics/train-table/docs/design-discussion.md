# Train table redo: design discussion

Backlog t-108. **Draft 3**, 2026-12-26. Epic `train-table`.

Two independent reads shaped this draft: `grill-record-1.md` (35 findings on draft 1) and `grill-record-2.md` (27 new findings on draft 2, and 14 of the first 35 still partly open). Section 9 answers every one.

**What changed from draft 2, in one paragraph.** Draft 2 had too many rules that met at the same square, and more work than the days allow. Draft 3 cuts rules instead of adding them. There is no turn mark, no timer on anything in her hand, no palm rule, no shed, no train that starts by itself, no new save and no migration. Turning is a tool in the rack. Every finger is its own finger. The redo is built on a branch of its own and reaches `dev` only when it is whole and the founder has said yes, so the January release never waits on it.

Two pieces of work are done and are not planned again here:

- **First aid** (branch `feat/train-first-aid`, reviewed, in the release queue): today's table with track that fits itself, a train that runs on the longest track, a table that fits above the rack, words under the buttons, and Undo for a sweep. It goes out in fix release 1.1.4. The redo starts from its rules.
- **Finding it** (t-110, branch `feat/find-the-train`): the table reachable from the map and the grown-ups' Jump list.

## 0. Earlier decisions this keeps or changes

| Decision | Where | Kept or changed |
|---|---|---|
| The table is flat squares, three-stripe rails and emoji | `docs/plan/train-table.md` 14 to 25 | **Changed.** A wooden railway on a felt mat, seen from above (3.7). That file is rewritten in story 8. |
| "A three-year-old never has to rotate" | `docs/plan/train-table.md` | **Kept.** First aid made it true; the redo keeps its fit. |
| In Calm Mode the train does not slide; it jumps to where it ends | `docs/plan/train-table.md` 22 to 23; `src/ui/train.ts` | **Kept**, as a few quiet fades from stop to stop (3.4). |
| The table opens on lesson 1 until both lessons are done | `src/core/lantern/train.ts` | **Changed.** It opens on her railway (3.5). Both lessons stay, whole. On the founder's list (3.8). |
| A studio records nothing | `content/lines/games.json` | Kept at the floor. Changed later, by the goals game (3.9). |
| Bar buttons act on a tap, never on the press alone | `docs/decisions.md` 137, 184 | **Kept.** Only squares of the table act when the finger lands. |
| Clear asks first (free draw) | `docs/dev.md` 58 | **Not followed here**, as first aid already decided: Undo sits beside the broom, and the last sweep can always be taken back during the visit (3.3). |
| After a wrong answer: a short lock-out, a teaching hint, then the answer on the third wrong try | founder 2026-12-25; `docs/decisions.md` 164 | Kept, and applied to the lessons for the first time (3.5). |
| Instructions are heard in full the first time | founder 2026-12-25; story gdd-05 | Kept, with the games' own hold (3.6). |
| A line said outside the games is in the first download | `docs/dev.md` 384; `tests/unit/lineLevels.test.ts` | Kept for new words. The one reworded line goes in the first download (3.6, 5). |
| The 55 MB first-download limit | `scripts/budget.mjs` | Kept. The floor may use at most 0.10 MB of the 0.28 MB spare (5). |
| New spoken lines are the recorded narrator, never device speech | `docs/decisions.md` | Kept. |
| Cleanup means improve, not remove | founder 2026-12-25; `docs/decisions.md` 168 | Kept. Nine things move or merge; they are listed for his yes in 3.8. |
| The train's save is one field of the child's progress | `src/core/progress.ts` | **Kept exactly.** Same field, same form (3.7). |

## 1. What are we doing?

His daughter loves trains. She opened the table and covered it in track, and no train ran on it. Her father could not work the buttons. The deep dive's 30 made-up players scored the table 4.71 on average, on a scale where the highest score anyone gave was 7. The lowest group was the craft critics (4.43), then the children who cannot read (4.53). The lowest measure was access (3.90).

First aid fixes the worst of that on today's table. The redo makes one promise: **a three-year-old who covers the table in track sees a train run on it, and nothing she presses is a mystery or a mistake.**

- **The floor**: a finger that lays a line, a train that stands on the table and keeps going, buttons that say what they are, sounds in place of sentences, the two lessons made to follow the house rules, a look that belongs to the game, and a check that plays the table the way a small child does. Eight stories.
- **After the floor**, in a fixed order: the shared bar for the other open studios; new guided goals as a real game; a phone design; painted pictures.

**The dates.** The founder said "second week of January". The work is done by agents every day, weekends too.

| Date | What must be true |
|---|---|
| Mon 2027-01-04 | The floor is whole on its branch, every gate in section 7 passed, and the review page with a playable link is with the founder. |
| Fri 2027-01-08 | The founder has said yes to the look and to the nine moves. The floor merges into `dev`. |
| Week of 2027-01-11 | The release. |

**If a date is missed**, nothing of the redo ships and nothing is lost: the release carries first aid's table, which is already live by then, and the redo follows as its own small release. A floor with only some of its stories done never reaches `dev`. If the founder says the look is not the game, the look is restyled on the branch (it is one code file) and shown again.

## 2. What I found, and the working terms

The facts are in `findings.md` and the five research reports beside it. The stills of the look are made (`tools/look/`, branch `feat/train-look-stills`).

**The picture.** A tablet at 1180 by 820, for a right-handed child. Sizes are CSS pixels.

```
+--------------------------------------------------------------------------+
| [Back][Say again][Cards][Friends][Whistle]       [Undo][New table][  GO  ]|  bar: 88 high
|                                                                           |
| +-----------------------------------------------------------+  +-------+ |
| | sq | sq | sq | ~~ | sq | sq | sq | sq |                    |  |Trk|Swi| |  rack: 2 columns
| |----+----+----+----+----+----+----+----|  table: 8 squares  |  |Brg|Tun| |  of 4, on her
| | sq | sq | sq | ~~ | sq | sq | sq | sq |  wide, 5 high      |  |Chi|Cot| |  hand side;
| |----+----+----+----+----+----+----+----|  square: 120       |  |Trn|Rub| |  each item 88
| |(en)| sq | sq | ~~ | sq | sq | sq | sq |                    |  +-------+ |
| |----+----+----+----+----+----+----+----|  ~~ river          |            |
| | sq | sq | sq | ~~ | sq | sq | sq | sq |  /\ hill           |            |
| |----+----+----+----+----+----+----+----|  (en) the engine   |            |
| | /\ | /\ | sq | ~~ | sq | sq | sq | sq |   on its home mark |            |
| +-----------------------------------------------------------+            |
|   [ caption: the words being said, when captions are on ]                 |
+--------------------------------------------------------------------------+
```

| Thing | What it is | 1180 by 820 | 1024 by 768 | 960 by 600 |
|---|---|---|---|---|
| Dialog | fills the window; margin 12, or the device's safe-area inset if larger; height follows the browser's bars (`100dvh`) | 1156 by 796 | 1000 by 744 | 936 by 576 |
| Bar | one row; buttons 88 by 88, GO 120 by 88, gaps 8; needs 792 wide | 88 high | 88 high | 88 high |
| Bar button | a picture 56 high with its word (16 px) under it inside the 88; with words off, the picture is 64 | 88 | 88 | 88 |
| Rack | two columns of four items, gaps 8, on her hand side, 8 from the table | 184 by 376 | 184 by 376 | 184 by 376 |
| Square | one cell, one piece | **120** | **100** | **92** |
| Table | 8 by 5 squares on the mat | 960 by 600 | 800 by 500 | 736 by 460 |
| Lesson square | a lesson's mat is 6 by 4, as today | 140 | 134 | 114 |
| Engine, wagon | one square each; a friend is about two fifths of a square | 120 | 100 | 92 |
| Card | a picture card in the card tray | 220 by 160 | 220 by 160 | 200 by 150 |
| Caption | a strip 48 high under the table, text only, never pressed | under the table | under the table | laid over the mat's bottom edge while a line is said; presses pass through it |

**The sums.** Square = the smaller of (width − 24 − 184 − 8) ÷ 8 and (height − 24 − 88 − 8) ÷ 5, rounded down to an even number. That gives 120, 100 and 92; with browser bars on a 1024-wide tablet (about 700 high) it is still 100, because the width is the tight side. The rack needs 376 of the 480 or more beside the table. Squares stay at 88 or more down to a window 920 wide and 600 high.

**The small form.** A window under 600 high or under 920 wide (a phone on its side, 844 by 390) gets the same screen with a 56 px bar, 56 px rack items and squares of 60. Every square can be reached; none is 88. The check reports the small form and does not fail on it. The phone's own design comes after the floor (3.9).

**Terms**

- **Piece**: one thing on one square. **Track**: the plain rail piece. In free play it is one rack item and the game gives it its shape (a straight or a curve). In the save it is a straight or a curve with a turn, as today.
- **Special piece**: switch, bridge, tunnel, chime, cottage. **Tool**: Turn and Rubber. **In her hand**: the rack item that will be used next; it has a ring round it in the rack.
- **Join**: two track ends that meet. **Loose end**: an end with nothing joined. **Loose piece**: a piece with no join at all. **Her track**: the joined run of track that holds the square she changed last.
- **Loop**: track that comes back to where it began. **Line**: track with two loose ends.
- **Home mark**: a round mark printed on the mat at column 1, row 3, where the engine stands when there is no track to stand on. It is not a piece; track can be laid on it.
- **Ride**: the engine moving along joined track. **Finger-drawing**: sliding a finger across squares so that track appears under it.
- **Lesson**: one of today's two guided puzzles. **Free play**: her own railway. **Card tray**: what the Cards button opens. At the floor it holds three cards: My railway, Lesson 1, Lesson 2. **Goal**: a new guided task; goals come after the floor and are not on any button at the floor.
- **The check**: the child-at-the-table check (3.1), with a rules part, a dialog part and a finger part.
- **Code-drawn look** and **painted look**: the two looks of 3.7.

**The ten findings**, most blocking first: (1) the train does not run on what a child builds; (2) the rack covers the bottom row; (3) one tap means five things and turning is hidden; (4) seven wordless buttons, a rainbow with two jobs, Clear with no way back; (5) speech on every tap; (6) the lessons break the house rules and stand before free play; (7) many presses get no answer; (8) no child's way to lay a line, no home or Go, no end that turns back, no loop that keeps going; (9) flat tiles and a sliding emoji; (10) nothing checks the table the way a child plays, and it teaches and records nothing.

First aid answers 1 and 2, and parts of 3 and 4, on today's screen. The floor answers 3 to 10.

**Limits.** Nobody ran the leading apps. No real child has played any of this. The panel is made up and read a walk-through; it pressed nothing. What a held press, a sliding finger and a resting hand really send to the page has not been measured; story 1 measures it before anything is built on it.

## 3. Proposed approach

### 3.1 The check comes first

Story 1 builds the child-at-the-table check in this repository as `tools/table/`, as `research/toddler-sim-cover.md` section 6 lays out.

| Part | Runs in | Time | Plays |
|---|---|---|---|
| Rules | Node | seconds | 300 seeded children on the rules: the table tapper, the row layer, the coverer, the blind child |
| Dialog | the unit tests' bare page | under a second | the same children by clicks with a fake clock: what is said, how often |
| Finger | a real browser at 1180 by 820 and 1024 by 768; the small form at 844 by 390 as a report | minutes | real touches: a one-frame tap, held presses of 30, 150 and 800 ms, slides of 20, 60 and 300 px, a double tap, two fingers at once |

It carries the research report's 27 rules, with these rewritten **before** the first list is taken, because the design decides them:

| Rule | As written | In the check |
|---|---|---|
| 2 | one press of Back closes the table | kept; Back always closes, from a lesson too |
| 4 | the middle of a square belongs to that square | kept, with one named exception: the square the engine is standing on is the engine |
| 12 | a 600 ms press does what a tap does | kept, and an 800 ms press too |
| 14 | a second finger still works | kept; every finger is its own |
| 16 | eight pieces tapped along any row join | kept; no fixed piece stands on the mat |
| 21, 24 | need a reader's judgement | reports, not rules |
| new | every thing that can be pressed has a name a screen reader says; the arrow keys reach every square | added to the dialog part |

The first run writes the exact list of known failures from the table as it stands on `dev` (first aid's table). Each later story removes lines. A new failure fails the check, and so does a listed line that now passes.

The held press comes from the held-press sweep (story gdd-02b). If that has not merged, story 1 copies its one helper. The game gives the check three test-only things, the same for every studio: a speech log, a hook to open a studio, and state written on the dialog. The parts that know nothing of this game sit in `tools/table/core/` with no imports from `src/`, so t-109 can lift them into the shared tools repository.

### 3.2 What a press does in free play

A press on the table acts when the finger lands. What it does depends on what is in her hand and what is on the square, and on nothing else. There are no timers.

| On the square | Track in hand | A special piece in hand | Turn in hand | Rubber in hand |
|---|---|---|---|---|
| Nothing | lays track | lays the piece | the Turn picture blinks at her finger; the Track item hops | the Rubber picture blinks; the Track item hops |
| Plain track | it wobbles; nothing changes | the piece takes its place (a cottage does not: the track wobbles) | a quarter turn | lifts it |
| A special piece | its own answer | the same kind: its own answer. Another kind: takes its place | a quarter turn (a cottage: its own answer) | lifts it |
| The engine, standing | the train goes | the train goes | the train goes | the train goes |

- **Own answers.** A switch flips, and its lever moves. A chime rings. A cottage's door opens and shuts. A bridge and a tunnel wobble.
- **The moving engine is not a button.** A press on a square does what the table above says, even if the engine is passing. The Whistle button is how she toots.
- **In her hand.** Track is in her hand when the table opens. What is in her hand changes only when she picks something from the rack. A rack item is picked by a tap on it.
- **The game gives track its shape**, by first aid's rule as reviewed: a new piece joins the track ends beside it; a real join beats a loose neighbour; a loose piece beside it turns to meet it; a piece with two joins is never changed. A piece she turned herself is left alone by the game for the rest of the visit. So a tapped row is a line and a tapped corner is a curve.
- **Finger-drawing.** Any finger that lands on the table and slides lays track on each empty square it enters, joined along its path. A square counts as entered when the finger is a quarter of a square inside it. Squares that already hold something are passed over unchanged. It works with Track in hand; with Rubber in hand the same slide lifts each piece it enters; with anything else a slide does nothing after the landing. So a finger that lands on the end of her line and slides on carries the line on.
- **Every finger is its own finger.** Two fingers can lay at once. A hand that rests on the table has done one press where it landed, and then does nothing until it moves. Nothing is switched off by a resting hand. Story 1 reports what a palm sends on the emulator; no rule depends on it.
- **Dragging from the rack** stays: a piece dragged from the rack and let go inside a square is laid there. Let go anywhere else, nothing happens. Tools are not dragged.
- **The ground refuses nothing.** The mat keeps today's river (column 4) and hill (two squares, bottom left). Any track may lie on them. On the river the rail is drawn on a plank deck; on the hill it runs under a stone arch. They are still plain track in every rule. The Bridge and Tunnel stay in the rack for a child who wants one on the grass.
- **A straight special piece on a curve** takes the square and keeps the join that is a real join first; the neighbour left loose turns to meet it if it can.

### 3.3 Taking things away

- **The Rubber** lifts a piece when the finger lands, and along a slide. Each lift is a pop. The square the moving engine is on cannot be lifted; it wobbles.
- **Undo** takes back the last thing done: one press, one drawn line, one rubbed line, one turn, one flip or one sweep is one step. It keeps 20 steps. The last sweep is never pushed off the list, so a swept table can be brought back at any time before she leaves the table, however much she has done since: pieces laid since stay where the old table had an empty square (first aid's rule).
- **New table** sweeps her pieces off with a broom sound, and the engine goes back to its home mark. No question is asked.
- **The list is not saved.** When she leaves the table it is gone, and the table is saved as it lies. This is a known limit: a parent who finds a swept table later cannot bring it back.

### 3.4 The train and the buttons

**The train**

- **It stands on the table from the start**, on its home mark, in sight.
- **It comes to her track.** As soon as her track is two squares long, the standing engine is lifted over to it (a hand moving a toy: up, across, down, with a shadow) and set on the end farther from her finger. It moves again only when she starts building a different track. When the table opens on a saved railway, it stands on the longest track.
- **GO starts it and stops it.** GO is the biggest button in the bar: a green triangle that becomes a red square while the train runs. A press on the standing engine also starts it.
- **GO always finds a train to run.** If no track on the table is two squares long but there are pieces, the loose pieces click together first (each turns to meet a neighbour, in reading order), and then the train runs on the longest track. This is what makes a table of unjoined pieces, saved by an older build, run. If the table has fewer than two pieces, GO shakes its head, the Track item hops and the home mark shows a ring.
- **On a line** it runs to the end ahead, then back to the other end, and parks there. At each loose end there is one soft knock and the end glows for two seconds. Nothing is said.
- **On a loop** it laps until GO is pressed, then stops at the next square.
- **It reads the table as it goes.** A piece laid ahead joins in; a piece lifted ahead makes a loose end; a switch flipped ahead changes the way. The length of a track is counted through a switch the way the switch is set.
- **At a cottage** beside the track it stops for a moment: a bell, the door opens, the friends wave.
- **So she finds GO.** GO shows a ring that grows and fades whenever a train could run and has stood still for five seconds. The train never starts by itself.
- **It looks like a train.** It faces the way it goes, follows the rail round a curve, slows to a stop and pulls a wagon. It goes under the arch and comes out; the plank deck rumbles under it.
- **Calm Mode** (the child's switch, or the device asking for less motion): the engine does not slide. It fades from stop to stop (each bend, special piece and end), makes one pass and parks; a loop is one lap. No sound for each square. The lift between tracks is a fade. Wobbles become a ring that shows and goes. GO's ring is steady. Friends do not wave.

**The bar**

| Button | Picture | Does | Today |
|---|---|---|---|
| Back | the game's own back arrow | closes the table, always | Back |
| Say again | the narrator's face | says the instruction again and shows the move on the real table; it does not make the move | Repeat and Help, merged |
| Cards | a small stack of cards | opens the card tray: My railway, Lesson 1, Lesson 2 | the mode button (the rainbow) |
| Friends | a plush friend | the next friend gets into the wagon, up to four, then all out, as today | Passenger |
| Whistle | a whistle | toots | Whistle (today it also sends the train) |
| Undo | an arrow curling back | takes back the last thing | first aid's Undo |
| New table | a broom | sweeps the table | Clear |
| GO | a green triangle | starts and stops the train | the engine button |

- Each button is a plain picture with its word under it. The word shows when the child's "Words on signs" switch is on.
- Bar buttons act on a tap: press and lift on the same button; a slide off cancels. The lift of the press that opened the table is swallowed.
- The bar is the same for both hands. Only the rack changes side, from the child's `hand` setting.
- Undo sits beside New table. Back and GO are the two top corners; nothing a child can press is on the bottom edge or in a bottom corner.
- In a lesson the bar shows Back, Say again, Cards, Whistle and GO; Friends, Undo and New table are hidden, as their fellows are today.
- The bar is built as a shared piece, `src/ui/studioBar.ts`. Only the train uses it at the floor.

### 3.5 Free play and the lessons

- **The table opens on her railway.** A first visit opens on the empty mat with the engine on its home mark, Track in her hand, and the free-play line said once. The Cards button shows a dot until she has opened the tray once.
- **The two lessons keep their rules**: their mats, their pieces, their seven steps, their spoken cues, the glow on the right rack piece and on the gap, their order (Lesson 2's card opens when Lesson 1 is done, as today), their finish, and where a half-done lesson is kept today.
- **What a lesson looks like now.** The engine stands at the lesson's first stop from the start. The rack shows that lesson's pieces, straight and curve as two pieces, because the cues name them; no tools. Nothing is in her hand until she picks, as today. A press on a square that is not the gap does that square's own answer and lays nothing. The bakery, the cabin and the shore are drawn as three small block-built stops, each with its own sign picture; no emoji.
- **The wrong-try ladder, for the first time.** A wrong piece on the gap:
  1. The piece hops back to the rack, taps wait about a second, and the cue is said again.
  2. The teaching hint: the right piece lifts out of the rack, glides to the gap and glides back, once, while the cue is said. On the switch step, which has no rack piece, the lever is ringed and rocks once.
  3. The right piece lays itself (the switch flips itself) and the lesson goes on.
  No new lines are needed.
- **Say again in a lesson** says the step's cue and shows the same glide as rung 2. It does not lay the piece. Today's Help lays it; that move is on the founder's list.
- **A tap on the glowing gap that fills it** stays for the steps that have it today, until the founder says otherwise (question 4).
- **Friends** ride in the wagon, up to four, where they can be seen. `rider` is said the first time a friend gets in during a visit.
- **The finish of a lesson**: the train runs the finished track and the friends wave. No confetti.

### 3.6 Sound and speech

- **Small actions are sounds**, made by code (no files): lay, lift, turn, switch, the nothing-here tick, GO's chuff, GO's head-shake, a soft click for each square of a ride, stop, the knock at a loose end, the deck's rumble, the arch's whoosh, the cottage's bell, the chime, the whistle, the broom. The same thing always makes the same sound. The only toot is the Whistle. Fast taps go through the game's guard against stacked notes.
- **Every sound has something to see with it**, so the table works with the sound off.

**Today's eighteen lines**

| Line | What happens to it |
|---|---|
| `straight`, `curve`, `bridge`, `tunnel`, `cabin`, `switch`, `shore` | Kept, word for word. `straight` still opens with its welcome; it is now heard when Lesson 1 opens. |
| `loop`, `route` | Kept. |
| `rider` | Kept; said once a visit. |
| `free` | **Reworded**, because it tells her to blow the whistle to send the train: "Build your own railway! Lay some track, then press Go." Recorded with the narrator's voice. |
| `help` | Retired; it describes the old turn. Say again takes its place. |
| `whistle` | Retired. GO's chuff and the moving train. |
| `stuck` | Retired. The knock, the glowing end, the train rolling back. |
| `empty` | Retired. GO's head-shake, the hopping Track item, the ring on the home mark. |
| `flip` | Retired. The clack and the lever. |
| `lift` | Retired. The pop. |
| `clear` | Retired. The broom and the pieces sliding off. |

- **Say again in free play** says `free` and shows a ghost finger laying three squares, then GO's ring.
- **A first instruction is heard to its end.** The first time this child hears `free` or a lesson cue, presses on the table wait until it ends: the square shows a ring and the narrator's face bobs, and nothing is laid. The bar still works. The wait is the clip's length, 10 seconds at most; the longest clip today is 7.9 seconds, and `free` is about 4. With the sound off the wait is one second. Later hearings can be cut by a press. This uses the games' own hold (`Hold` in `src/core/listen.ts`) and their per-child "heard" mark (`src/core/progress.ts`), both from story gdd-05, which must merge first.
- **Captions** move into the dialog (the game's bubble is a page layer behind it and cannot be seen over the table today). They follow the child's captions switch.

### 3.7 The look, the layout and the save

- **One canvas for the picture, real buttons for the fingers.** The mat, rails and train are drawn by code on one canvas. Over it lies one invisible button for each square, so taps, screen readers and the test tools have real things to find. The engine's square is named as the engine while it stands there.
- **The code-drawn look** (the floor): wooden rails with sleepers and round joints on a felt-green mat, a wooden toy engine and wagon, block-built stops. No emoji. No pictures to download. The renderer exists (`tools/look/trainLook.ts`, about 40 KB) and moves into `src/ui/` in story 5, without the shed and the turn mark, with the home mark and the arch.
- **The painted look** (after the floor): painted pictures for the things that stand up, the engine first. It needs the founder's yes to the look and room for about 0.66 MB (questions 1 and 3).
- **He sees it before it ships.** The stills are made; the review page shows today, the code-drawn table and the game's painted props side by side. The maker's own judgement: a large step up, the same palette and light, but it still looks drawn beside the painted props; the engine at a slant and the small standing things are the weakest.
- **Access.** Each square's button is named by what is there ("row 2, column 3: track, left to right"). The table is one tab stop moved with the arrow keys; Enter or Space is a press. A spoken region announces each ride event. The glow is a double ring, light and dark, so it shows on any ground. This is in stories 5 and 6 and in the check.
- **The save is not touched.** The table is saved in the same field and the same form as today: pieces by kind and turn. Nothing new is saved except the "heard" marks, which are the games' own. So there is no migration, an older build reads a table the new build saved, and the grown-ups' copy and the tablet backup carry it as they do now. A piece she turned by hand is remembered only for the visit.
- **One screen for every window.** `src/ui/train.ts` is rewritten as a small folder of parts (bar, rack, table, train, lessons) so later stories can work side by side. The tablet layout and the small form are the same code.

### 3.8 What moves, for the founder's yes

Nothing a child can do today is taken away, but nine things move, merge or change. The floor is built this way; each can be put back as it was.

| # | Today | After | Why |
|---|---|---|---|
| 1 | The table opens on Lesson 1, with the welcome, until both lessons are done | It opens on her railway; the lessons are two cards behind the Cards button | she came to build |
| 2 | The Whistle sends the train | GO sends and stops the train; the Whistle only toots | "firing the train off" |
| 3 | Help has its own flying-hand demo and lays the answer | Say again says the line and shows the move on the real table, and does not lay it | his rules: how-to help is the real game; a hint before the answer |
| 4 | A mode button flips between lessons and free play | Cards opens three cards | the rainbow he could not read |
| 5 | Straight and curve are two rack pieces in free play | One Track piece that takes its shape (both stay in the lessons) | "a three-year-old never has to rotate" |
| 6 | A second tap on a piece turns it (first aid: a tap on a turn mark) | Turn is a tool in the rack, with a round arrow; it turns any piece | nothing told him a tap turns; a second tap can no longer break her line |
| 7 | Track laid on another piece takes its place | Track on a piece gives that piece's own answer; to change it, lift it first. A special piece still takes a track's place | so Track in her hand can flip a switch and cannot wipe out her cottage |
| 8 | Seven spoken lines for small actions | A sound and a thing to see for each (table in 3.6) | "Every time you touch, like absolutely asinine" |
| 9 | Riders shown as text beside the engine | Friends sitting in a wagon, up to four as today | they pushed the engine off its rail |

Kept exactly: every rack piece, a picked piece staying picked, dragging from the rack, a special piece laid over track, turning any piece, the whistle's toot, the cottage, both lessons and their order, Back closing from anywhere, Calm Mode's quiet train.

### 3.9 After the floor, in this order

Each is its own story or small design. They are dropped from the date in reverse order.

1. **The shared bar for the four other open studios** (band, greenhouse, folding bench, lantern workshop). Their mode buttons get a plain picture of what they switch. The closed studios are left for their hands-on rebuilds.
2. **New goals, as a game.** A short design of its own, grilled, written after his daughter has played the floor. Direction, from `research/learning-value.md`: goal cards judged by the train's ride; more than one right answer from the fifth; registered in `content/lines/games.json`; `planning` as its skill and `position` beside it; free play never records. This is also the second of the "three or four train games" the founder asked for; the train place and train songs are t-111.
3. **The phone's own design**, in place of the small form.
4. **The painted look**, when the founder has answered questions 1 and 3.
5. **Riding the train** (backlog t-113; founder, 2026-12-26: "view and ride the train as if we're kind of going through it in a 3D-ish along the way ... see our stuff as we took the train along our path"). In free play, once the train runs, she can change the view: from the front of the train or the conductor's seat; from above the train, following it; and the whole table as now. It wants things to decorate with beside the track. He said it can wait; it gets its own design after the floor.

## 4. What could go wrong

| Risk | How bad | What holds it |
|---|---|---|
| Finger-drawing lays track she did not mean | High | Story 1 measures real slides and resting hands before the screen is built. The quarter-square number is tuned from that. One Undo takes back a whole drawn line. |
| Acting when the finger lands makes stray pieces | Medium | Only squares do; Undo; the bar and rack act on a tap. |
| She is left holding Turn or the Rubber and thinks the table is broken | Medium | Every press with a tool on an empty square blinks the tool at her finger and hops the Track item. The check counts presses with no answer. |
| A train that keeps going is noise | Medium | A line parks after one there-and-back; only loops keep going; no toot but hers; the click for each square is soft and off in Calm Mode; the sound switch and lock. |
| The engine hopping to her track is too busy | Medium | It moves only when she starts a different track; in Calm Mode it fades. Judged on the review page. |
| A wobble tapped again and again grows or sticks | Medium | One small helper for the dialog on the rule of `src/scenes/steady.ts` (start from rest, end at rest), with a unit test; the check fails if anything is off its rest place two seconds after the last press. |
| One canvas loses access | High | Real buttons, names, arrow keys, a spoken region, a two-tone glow; rules in the check. |
| The code-drawn look reads as drawn | Medium | He sees it first; it is one file to restyle; the engine is the first thing to paint. |
| The floor is too much for the dates | Medium | The floor lives on its own branch and the release does not wait for it (section 1). |
| The scores are from made-up players who pressed nothing | Known | The panel is a report, not a gate (7). |

## 5. Dependencies and constraints

- **Order of merging.** First aid and the findable train merge into `dev` first. Story gdd-05 (the hold and the "heard" mark) must be in `dev` before story 7.
- **Branches.** Stories 1 and 2 change nothing a player sees and go into `dev`. Stories 3 to 8 go into the epic branch `feat/train-table-floor`, which is cut from `dev` and takes `dev` in again before each story starts. Each story's pull request runs types, lint, unit tests, the build and its size, the train's browser tests, the check and an independent review. The whole browser suite, the motion sweep, the preview check and the emulator run once, when the epic branch goes into `dev`.
- **Room.** The first download is 54.72 MB of 55.00 with first aid and the two locks in. Story gdd-05 adds 0.02. The floor adds one clip (about 25 KB; today's `free` clip is 26,284 bytes) and code (the renderer is about 40 KB; the screen it replaces is about 15 KB). The floor may add 0.10 MB at most; each pull request prints the size, and a story that takes the total over 54.90 MB stops and is cut down. Nothing else may claim room until the founder has answered t-104.
- **The later download shrinks**: the seven retired clips (85,129 bytes) leave `content/voice-later.json` and its kept list, which may only get shorter.
- **Voice**: one line to record with the narrator's voice through `tools/voice`.
- **Standing rules**: nothing a child does leaves the device; no accounts, links, ads or analytics; the game is never run uncapped; per-child settings (hand, captions, words on signs, calm) are honoured; saves, lessons done and "heard" are per child.
- **Tests this makes untrue**, rewritten in the story that changes the thing: `tests/unit/train.test.ts` (stories 3 and 4 add beside it), `tests/unit/trainUi.test.ts` and `tests/e2e/train.spec.ts` (story 5), `tools/dive/train.dive.ts` (story 8).

## 6. Open questions

For the founder. None stops the work; each has a default.

1. **The look.** The stills: does the code-drawn table read as the same game? Rails with sleepers, or plain planks with two grooves? *Default: code-drawn with sleepers; it does not reach `dev` without his yes.*
2. **The nine moves in 3.8.** *Default: as written.*
3. **Room for the painted look** (about 0.66 MB). The same question as t-104. *Default: no painted pictures. My recommendation is still to raise the limit from 55 to 58 MB.*
4. **A tap on a glowing gap that fills it** in the lessons: is that a win by a coin flip? I think not, since there is one gap and nothing to choose between, but it is his rule. *Default: kept as today.*
5. **The phone.** *Default: the small form at release (60 px squares, all reachable); its own design after the floor.*

Settled by measuring in story 1 and story 5, not by asking: the quarter-square rule for drawing; the train's speed (start: 2 squares a second); the five seconds before GO's ring.

## 7. Verification strategy

**Gates for each story** (it does not merge into the epic branch without them): unit tests written before the code, for every cell of the press table and every rule of 3.3 and 3.4; types, lint, all unit tests; the build and its size; the train's browser tests; the check, with a known list that only shrinks; an independent review of the diff.

**Gates for the floor** (the epic branch does not merge into `dev` without them):

- The check's known list is empty at 1180 by 820 and 1024 by 768.
- The whole browser suite once, the motion sweep, the preview deploy check.
- **The Android emulator, with real touch events**, on a build of the epic branch, read from the page's own state: a tap lays a piece; an 800 ms press lays exactly one piece; a slide across four squares lays four joined pieces; GO runs the train over them and it comes back; New table then Undo brings them back. Two fingers and a flat hand are run and reported.
- The founder's yes to the look and the nine moves.

**Reports** (shown, not gates):

- **The walk-through** (`tools/dive/train.dive.ts`) run again on the finished floor; its pictures go on the review page beside the old ones.
- **The panel**, asked again against the new walk-through: each cohort's mean beside its old one.
- **By ear**: every new sound and the new line as play buttons on the review page, with what to listen for.
- The small form at 844 by 390.

**The real test** is the founder and his daughter on the branch's playable link. The review page asks him three things: could she lay a line; did the train run on it; was any button a mystery.

## 8. Scale assessment

**Medium, at its top**, planned with `--lite`: no separate horizontal and vertical plans, and no team review round. What stands in for them: the deep dive (five research reports and thirty players), two rounds of an independent grill, and this document's own order of stories.

| # | Story | Carries | Goes to |
|---|---|---|---|
| 1 | The check | `tools/table/`, the rewritten rules, the three test hooks, the first known list, a report of what real fingers send | `dev` |
| 2 | The look stills | `tools/look/`, the stills and comparisons (built; needs its pull request) | `dev` |
| 3 | Rules for laying | the press table as a plain function, laying along a path, the Turn and Rubber rules, the ground, Undo's list with the kept sweep, the click-together | epic branch |
| 4 | Rules for the ride | her track, where the engine stands, the ride as steps with events, lines and loops, the live table, the cottage stop, the friends' count, Calm's stops | epic branch |
| 5 | The screen | the layout and the small form, the canvas and the look, real buttons and names and keys, the shared bar, the rack, presses and slides from every finger, Undo and New table, the laying sounds, captions in the dialog, the card tray, both lessons on the new screen with their stops drawn, the left hand; today's train tests rewritten | epic branch |
| 6 | The train on the table | the engine and wagon drawn and moving, GO and its ring, the hop to her track, friends, the whistle, the ride's sounds and effects, the spoken region, Calm's forms, the steady helper | epic branch |
| 7 | Lessons and speech | the wrong-try ladder, Say again's shown move in lessons and free play, the first-hearing hold, the reworded line recorded, seven clips retired | epic branch |
| 8 | The proof | the known list emptied, the emulator gate, the walk-through and the panel again, the review page with clips, `docs/plan/train-table.md` and `docs/decisions.md` rewritten, the merge into `dev` | epic branch, then `dev` |

Stories 1, 3 and 4 run side by side (3 and 4 add new files beside today's rules and leave today's screen working). Story 5 follows 3. Stories 6 and 7 follow 5 and run side by side, each in its own part of the screen. After every story the epic branch has a table a child can play.

After the floor come the things in 3.9: the shared bar for four studios, the goals design and the goals game, the phone, the painted set when it is unblocked, and riding the train.

## 9. Answers to the grills

### Round 2

| Finding | Answer |
|---|---|
| V1 river-made bridge: plain or special? | Plain track in every rule; only its picture changes (3.2). |
| V2 names that do not match | The button is Cards and opens the card tray; Goal means only the later tasks; there is no station piece, the cottage is the stop; nothing is "pinned"; table sizes and the picture corrected; "four more" (2, 8). |
| H1 the migration pins her old railway | No migration and no pins on load. GO clicks loose pieces together when nothing can run (3.4, 3.7). |
| H2 the clips are in the later download | Said plainly: one new clip joins the first download, seven leave the later one (3.6, 5). |
| H3 a "new key" does not fit the save | The save is not touched (3.7). Undo is not saved (3.3). "Heard" is the games' own mark (3.6). |
| H4 the rack and the window height | Two columns of four; every sum shown, with browser bars and safe areas; the bar is the same for both hands (2, 3.4). |
| H5 the palm rule | Dropped. Every finger is its own; story 1 reports what a palm sends (3.2). |
| H6 lessons under the new rules | Stated: where the engine stands, her hand, the bar, a press off the gap, the stops' pictures (3.4, 3.5). |
| H7 the studio hold | The games' hold and mark from gdd-05; a waiting press gets a ring and a bob; 10 seconds at most (3.6). |
| H8 the caption cannot be seen | Captions move into the dialog, in story 5; a strip under the table (2, 3.6). |
| T1 the end of her line | No mark, no rest rule; a slide from any square lays on the empty squares it enters (3.2). |
| T2 which track gets the train | One rule and one number: her track, once it is two squares long (3.4). |
| T3 special pieces lose their turn | The Turn tool turns any piece; the cottage is not laid over track; a straight piece on a curve is said (3.2). |
| T4 slow repeat taps turn a piece | A tap never turns anything; only the Turn tool does (3.2). |
| T5 the rubber drops by a timer | No timers; a tool on an empty square blinks at her finger and the Track item hops (3.2). |
| T6 smears from the rack | Rack items are picked by a tap; a drag counts only when let go inside a square; tools are not dragged (3.2). |
| T7 the first free run | Dropped. The train never starts by itself (3.4). |
| T8 one toot, five causes; GO with no track | The only toot is the Whistle; the loose end is a knock; GO with nothing to run is said (3.4, 3.6). |
| T9 the saved undo | Not saved; the last sweep stays on the list all visit; the limit is stated (3.3). |
| T10 Back has two jobs | Back always closes; My railway is a card (3.4). |
| C1 the list is not whole | Nine moves listed; four friends, a picked piece staying picked, Calm's quiet train and Back are kept (3.8). |
| C2 the ladder shows nothing new | Each rung adds something to see: the hop back, the glide, the answer; Say again shows and does not lay (3.5). |
| C3 kept lines and the new words | A table of all eighteen; the new line's words are given; `help` is retired (3.6). |
| P1 the date | Three dated conditions and what ships if each is missed (1). |
| P2 gates that cannot be checked | The rules are rewritten first; the emulator gate has a pass rule (3.1, 7). |
| P3 work with no story | The table in section 8 names where each thing lives. |
| P4 the phone | One screen; the small form, stated as under 88 px, reported (2, 3.7). |

### Round 1 findings that round 2 found partly open

| Finding | Answer |
|---|---|
| V2 sizes | Friend, lesson square and card are in the table; nothing grows when held, it gets a ring (2). |
| H1 the square | Words, rim and rack are in the sums (2). |
| H3 bytes | Itemised, with a ceiling and an order of claims (5). The 54.90 stop is checked by hand on each pull request. |
| H7 first aid unread | Read. It adds no save field and changes no line; the redo starts from its rules (top, 3.2). |
| H8 old saves | The save is not touched (3.7). |
| H10 access | In stories 5 and 6 and in the check (3.1, 3.7, 8). |
| T2, T3 the press table | Covers lessons and special pieces (3.2, 3.5). |
| T5 Calm | Each form is named, and the earlier decision is kept (0, 3.4). |
| T7 the ground | The ground refuses nothing (3.2). |
| T10 corners and edges | Nothing on the bottom edge; the rubber is not in a corner; no rule rests on a palm's width (3.2, 3.4). |
| C1 the list | 3.8. |
| C2 landing or tap | Squares act on landing; the bar and rack act on a tap (3.2, 3.4). |
| C6 the goals game priced | Not priced here; its own design does that (3.9). |
| C7 the bar for other studios | Four open studios, after the floor; the count of files is settled in that story (3.9). |
| P2 the date | Section 1. |

## 10. The fourteen choices, decided

| # | Choice | Decision | Where |
|---|---|---|---|
| 1 | How a piece is laid | A press that counts on landing; a sliding finger lays a line; the rack by tap or drag | 3.2 |
| 2 | Whether turning exists | The game fits track; turning is a tool | 3.2 |
| 3 | What a tap on a laid piece means | Its own answer, never a change | 3.2 |
| 4 | The buttons | Eight plain pictures with words, a shared bar | 3.4 |
| 5 | How the train starts, and where | GO and the standing engine; it stands on her track | 3.4 |
| 6 | Loose ends and loops | A knock, a glow, back once; loops keep going | 3.4 |
| 7 | Clear, rubber, undo | Undo of 20 with the last sweep kept, for the visit | 3.3 |
| 8 | Lessons and free play | Her railway first; both lessons kept, with the house ladder. New goals: the later design | 3.5, 3.9 |
| 9 | Speech and sound | Sounds for actions; ten lines kept, one reworded, seven retired | 3.6 |
| 10 | Layout | Rack of two columns on her hand side; squares of 120, 100 and 92; a small form for phones | 2 |
| 11 | The look and delivery | Code-drawn now; painted when he has said yes and there is room | 3.7 |
| 12 | Stations, riders, ground | The cottage as a stop; friends in a wagon; the ground refuses nothing | 3.2, 3.4, 3.5 |
| 13 | The learning graph | Not at the floor; through the goals game | 3.9 |
| 14 | Tests and how wide | The check first; the shared bar for the train, then four studios | 3.1, 3.9 |

## 11. Rulings made while the first stories were built (2026-12-26)

These settle places where the stories' builders found the text open. Where one differs from a table above, this section wins.

| # | Question | Ruling | Why |
|---|---|---|---|
| R1 | A train arrives at a switch from the branch the switch is not set to (story 4 made it a loose end: knock and turn back) | It runs through to the trunk, as today. Coming back from the trunk it takes the branch the switch is set to (see R8 for how a track is counted) | Today's table lets it through; changing that would be a tenth move the founder was not shown. A train that bounces off her own switch reads as broken |
| R2 | She taps along a row, then taps below its last piece (story 3: the last piece stays straight and the new piece lies alone) | The end of a line may bend. A plain piece with exactly one real join, not turned by hand, may change between straight and curve, keeping its join, to meet a piece laid beside it. For a tap and for a drawn line. A piece with two joins is never changed; special pieces never bend | "Along, then down" is how a small child makes a corner. Without it only a corner tapped last, or a drawn line, joins |
| R3 | A cottage pressed onto a bridge or other special piece (the press table: it takes the piece's place and cuts her line) | A cottage is laid only on an empty square. On any piece with track on it the piece wobbles and nothing changes; on a cottage the door answers | The rule for plain track exists so a cottage cannot cut her line; a bridge is part of her line too |
| R4 | Click-together and loose special pieces | It turns loose special pieces too (a bridge, a tunnel, a chime, a switch), not only plain track | An old row with a bridge in it should become one line |
| R5 | A loose piece lying on a drawn path | It is turned to meet the line and never replaced | A line drawn across an old upright piece would break there |
| R6 | The wagon on the home mark | The engine stands alone on the home mark; the wagon joins when the engine is on track | The mark is in the first column; there is no room behind an engine that faces into the table |
| R7 | Calm Mode's "one pass" on a line | There and back, the same ride as without Calm, shown as fades | One rule for a line's ride |
| R8 | With R1, "a track is counted the way the switch is set" (3.4) no longer says where a train can go, and every flip of a switch moved the standing engine across the table | A track is everything joined together, through all three legs of a switch, however it is set. Only a plain ring (no switch, every square with two joins) is a loop. A ride is a walk along the rails: it parks at its second knock, and a ride that meets no loose end laps until GO. A flip never changes which track is hers | One meaning of "track" for the engine's standing place and for the ride; a tap on a switch should flip it and nothing else |
| R9 | The wagon needs a square behind the engine, and an engine on the end of a line facing in has none | The standing train is the engine on the second square from the end, facing away from it, with the wagon on the end square. A two-square track holds exactly the train. On a ring the wagon is on the square behind | Friends sit in the wagon where they can be seen, also while it stands |
| R10 | How the wagon follows, and what happens at a loose end | The wagon is drawn one square behind the engine along the path the engine ran. At a turn-back the path folds on itself, so the wagon runs on to the end while the engine comes back: the screen shows the two swapping places with a small hop | The engine always faces the way it goes, and the rules need no second moving thing |
| R11 | The Turn tool on the square under a moving engine | It wobbles and nothing changes, the same as the Rubber | A piece turned under the engine sent it across the sleepers |
| R12 | One cottage beside a bend or inside a small ring touches several track squares | A cottage stops the train once each pass (once a lap), however many squares of track it touches | A ring of eight with a cottage in the middle stood still for six seconds of every ten |
| R13 | When the train halts after GO is pressed to stop it | At the middle of the next square it enters, never the one it is in, and it slows into it | Room to slow down; one rule wherever the press lands |
| R14 | GO when there are two or more pieces and none of them can meet (two cottages; two pieces far apart) | GO shakes its head, as with fewer than two pieces | 3.4 named only "fewer than two" |
| R15 | A drawn line: what it may change | While the finger moves, only pieces on the path change. An empty square gets track; a loose plain piece is reshaped to carry the line; a loose special piece is turned; an end (R2) may bend; a piece with two joins, a hand-turned piece and a cottage are unchanged and the line breaks there. The first square is laid as a press lays it. When the finger lifts, the line's last piece meets what is beside it as a tap would | A tip that bent pieces beside it would leave a trail of bent ends; a line drawn toward a lone piece should join it, as a tap does |
| R16 | Click-together and Undo | Click-together is an Undo step of its own, and it says why it did nothing (a train can already run; too few pieces; none can meet). It may use the R2 bend | Three columns of flat pieces became three upright lines and she could not take it back |
| R17 | What the rules tell the screen | Every change names each square with its piece before and after and how it changed (laid, lifted, turned, bent, flipped, replaced) | A turn, a bend and a lift are drawn differently |
| R18 | A finger that moves fast or on a slant | One function turns any list of squares from a finger into a path that can be walked: a slant gets the corner square that is free; a jump is filled with a stepped line | A slant laid five flat pieces, none joined |
| R19 | A tap that joins a gap and then slips a square before it lifts | The landing piece of a line follows the finger only while it has fewer than two real joins, and then only by a shape that keeps the join it has, toward a square that can take the line. With two joins it is unchanged and the line starts from it or breaks there | A slipped tap in a gap cut the row in two; a slipped closing tap opened the ring |
| R20 | The lift of a drawn line beside other track | At the lift the last piece may only take a shape that keeps its join to the square the finger came from; its other end meets what is beside it as a tap would (R2's rank). If no such shape meets anything it is unchanged | A line drawn up into a gap in a row let go of its own line to lie flat in the row |
| R21 | Undo while the train is moving | An Undo step that would change the square under the moving engine is refused whole: Undo wobbles, nothing changes and the step stays on the list. New table is not refused: it ends the ride and the engine goes home (3.3) | Undo turned or lifted the piece the engine was on |
| R22 | A switch under the moving engine (R11 names only the Turn tool and the Rubber) | A tap that flips the switch under the engine is allowed, as the ride rules have it: the flip changes no rail the engine is on. The laying rules and the ride's `canChange` must agree, and a test holds that | The laying rules refused the flip and the ride rules allowed it |
| R23 | A ring two squares high, tapped square by square | Left as it is. Tapped round, the first four squares of such a ring are themselves a ring of four, and the game closes that; the rest lie as a short line beside it. A drawn line closes every ring. The check's numbers for this are printed, not asserted, so a change is seen | Tapped round, a 5 by 2 ring closed 94 times in 200; the taps do not say which ring she meant |
| R24 | A row tapped last between two rows that are separate lines (found when the check's rules seat first played story 3's rules: rule 16 was short on 4, 15, 8, 19 and 15 of 300 row-layers on seeds 1 to 5, always rows 5, 1, 2, 3, then 4) | Left as it is. Its first piece stands upright and joins the two rows' ends (R2: two at most); with two joins it is never changed, so the row has 6 joins of 7 and lies as a line from its second square on, hooking on at its far end. The three rows are then one track of 24. The check's rule 16 asks such a row, when it is short of a join, what this promises instead: no piece of it joins nothing, and every piece is on one track with the rows above and below. How many such rows had all 7 joins is printed, not asserted | The taps do not say whether she meant a row or the link between two rows. At that tap the table looks the same as the mid-side tap of a ring tapped in scrambled order: a first piece that joins only one end kept the row whole and left 62 of 200 such rings open. Changing the piece at the second tap would break R2. More joined track is the better outcome for a small child than three rows side by side |
| R25 | A table covered column by column in a bridge, a tunnel or a chime | A whole line there is a column (5 squares), and the check's rule 17 asks for that. Covered in any other way, or in any other piece, it asks for 8 as before | These pieces only run straight. Laid down a column they stand upright, and nothing joins one column to the next, so no ride can be longer; a piece that bent by itself would no longer be the bridge she chose |

R2 in full: an end is a plain piece with exactly one real join, not turned by hand; it may take any plain shape that keeps that join (straight or either curve). When the game shapes a new piece it looks, in this order, for an end already pointing at the square, an end that can bend, a loose piece that can turn; two at most. The last tap of a ring bends both ends beside it. A second row tapped under a first hooks on at both ends.

