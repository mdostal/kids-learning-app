# Train table: code audit

Backlog t-108. Written 2026-12-26. This says why the Meadow Overlook train table is hard to use, where each fault sits in the code, and how big a fix is.

## How this was done

- Read only. No code was changed. No build, test, browser or dev server was run.
- Files read: `src/ui/train.ts`, `src/core/lantern/train.ts`, `src/ui/train.css`, `src/ui/studioRack.ts`, `content/lines/train.json`, `docs/plan/train-table.md`, `tests/e2e/train.spec.ts`, `tests/unit/train.test.ts`, `tests/unit/trainUi.test.ts`, `tools/dive/train.dive.ts`, `src/core/lines.ts`, `src/core/progress.ts`, `src/scenes/lantern/WorldScene.ts`, `src/ui/greenhouse.ts`, `src/ui/bandJam.ts`, `src/ui/kitchen.ts` and their CSS.
- Evidence used: the walk-through `/pantheon/scratch/kids-learning-app/train-dive/walk/steps.md` and its pictures (15, 19, 20, 21, 28 and 02 were measured).
- One read-only lookup was made: the length of each recorded line, read from the clip files in `public/audio/voice/leda/` with ffprobe. All 18 train lines have a recorded clip.
- All paths below are from the checkout root, `/pantheon/code/worktrees/kids-learning-app/train-dive`. "UI" means `src/ui/train.ts`. "Rules" means `src/core/lantern/train.ts`.

How sure each finding is:

- **seen**: it shows in a walk-through picture or in the spoken words recorded there.
- **read**: it follows from the code with no doubt, but no picture shows it.
- **likely**: it follows from the code plus how browsers behave. It was not run.

Fix sizes:

- **small**: under a day, one or two files, no new art, at most a changed line of speech.
- **medium**: a few days, new rules with tests, or new spoken lines, or several files.
- **redo**: that part needs a new design, not a patch.

## The short version

1. **The train almost never runs in free play.** It starts on the top-left-most piece and leaves by that piece's first listed end. For a straight piece that end points left or up, where nothing can be. A plain line of track never moves the train. Only a track whose top-left piece is a corner works. (T1, T2)
2. **Every track that is not a closed loop ends in a telling-off.** Free play has no station or buffer piece, so "The train stopped where the track ends. Add more track to keep it going." is said after every ride that is not a loop. On a fully covered table it is still said. (T4)
3. **One tap means five things.** Lay, turn, replace, flip a switch, or nothing. Which one depends on the tool chosen at the bottom and the piece under the finger. Nothing on screen shows which will happen. (F2, L1)
4. **A double tap undoes the auto-turn.** The first tap lays the piece turned to fit. A second tap on the same square turns it away again. Small children double tap. (L2)
5. **The auto-turn turns pieces away from the table edge and from pieces that do not match.** A row tapped from the left edge becomes a fence of upright pieces (pictures 19 and 20). (L3)
6. **Speech is one channel with no queue.** Every line cuts the one before. Four lines are said on every tap of their button. Two celebration lines are longer than the timer that guards them. (V1 to V7)
7. **The free table is bigger than its space.** It takes its size from the pictures' natural 120 px, not from the room left. It spills 87 px under the rack on the tablet. On a phone it cannot fit at all. (F5b, S1, S2)
8. **Free play is not where a returning child lands.** Until both lessons are done, every visit opens on lesson 1. The only way to her own track is the rainbow button. (D1)
9. **The lessons break three of the founder's rules.** The answer glows before any try. A wrong tap has no lock-out and no teaching hint, only the same cue again. A first instruction can be cut by any tap. (R1 to R4)
10. **The rules engine is sound and small.** Pieces, joins, the switch, the ride, loop finding and save checking are pure code with tests. What blocks richer play is listed in part 3.

One note in the walk-through is wrong. Step 20 says the pieces laid in step 19 "were turned by the game as their neighbours arrived". The code never turns a laid piece when a neighbour arrives (Rules 360 to 391 touch only the tapped square). Picture 19 shows the pieces already upright before any neighbour came. They were laid upright. See L3.

---

## 1 and 2. Faults a player meets, their cause, and the size of a fix

### The founder's five

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| F1 | "Lifted off the table." is spoken on every tap of the rubber. Eight taps, eight times (walk steps 23 and 25). The clip is 1.13 s, so fast taps stutter it. | UI 235: `if (game.lift(i)) { save(); draw(); say('lift'); }`. The `say` helper (UI 126 to 129) has no "once" memory and no rate limit. `lines.say` always stops the line in progress first (`src/core/lines.ts` 222). | seen | small. Drop the line, or say it once a visit, and give a soft sound instead. No lift sound exists today: the rubber is the only action with speech and no tone. |
| F1b | The same fault on three more buttons. The switch says "Click clack! The switch changed the way." on every tap in free play. The teddy says "All aboard! A friend is riding the train." on every tap. The engine says "Toot toot! Here comes the train!" on every tap. | UI 230 (`say('flip')`), UI 308 (`say('rider')`), UI 302 (`say('whistle')`). | seen (steps 26, 30, 21) | small. Same cure as F1. |
| F2 | Nothing shows that tapping a laid piece again turns it. | Turning lives in the rules at Rules 382 to 386: laying the same kind on a square that holds that kind adds a quarter turn. The UI draws no turn mark, no chosen-square state and no turn button (UI 207 to 212 only paints the tile and a lesson glow). The only words are the last third of the Help line (`content/lines/train.json` 13), a 6.5 s clip. | seen (step 17) | medium. It needs a visible handle and a simpler tap rule (see L1). |
| F2b | The Help line teaches turning where turning cannot be done. In a lesson every laid piece is locked, so "tap a piece on the table again to turn it" does nothing there. In free play, where turning works, the first half of the same line ("tap the glowing piece, then tap the glowing square") is false: nothing glows. | Rules 368 sets `fixed: true` on every lesson piece and Rules 363 refuses fixed squares. UI 330 says the one `help` line in both modes. In free play `goal` is undefined, so UI 331 returns after the line and shows nothing. | read | small. Two lines, one per mode. New lines must be recorded. |
| F3 | Sending the train. The button shows an engine, is named "Whistle", and the spoken cue says "blow the whistle". Nothing says where the train will start or why it stopped. | UI 147 and 300 to 304. The start and the stop are in T1 to T6 below. | seen | see T1 to T6. |
| F4 | The rainbow. In a lesson the third button shows a rainbow and means "go to free play". In free play it shows a clipboard and means "go to the lessons". In free play the wide second button also shows a rainbow, and there it means "say the instruction again". So one picture has two jobs, and the mode button shows where it leads, not where the player is. | UI 192 to 193 (mode label and picture), UI 196 (the card shows a rainbow in free play). The wide card is a button that looks like a title bar (`src/ui/train.css` 31). | seen (steps 15, 31, 34, 35) | small for this table. medium for all of them: the same pair is written by hand in 17 studio files (part 5). |
| F5 | An adult cannot work it. | The sum of F2, L1 to L6, T1 to T6, S1 and V1. Seven picture buttons with no words, a sticky tool, a tap with five meanings, a train whose start cannot be seen or chosen, and speech that is cut. | seen | redo of the way the table is worked. The rules engine can stay. |
| F5b | The rack lies over the bottom row of the free table. On the tablet the lower half of the bottom squares in columns 2 to 7 is under it. | See S1. | seen (pictures 15, 20) | small on a tablet. redo for a phone. |

### Laying and turning pieces

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| L1 | One tap on a square does one of five things in free play: nothing (no tool chosen); lay (empty square); turn (the square holds the chosen kind); replace with no warning (the square holds another kind, walk step 18); flip (the square holds a switch and the tool is any piece but the switch). | UI 218 to 224 and 232 to 245, with Rules 382 to 390. The switch rule is UI 220. | seen | redo of the tap model. |
| L2 | A double tap lays a piece and then turns it out of its join. A child sweeping the table who touches a square twice breaks her own track. | Each square is a plain button with `onclick` (UI 176). The second click calls `place` again, which turns (Rules 382 to 386). There is no guard against a second tap on the square just laid. | read | small as a patch (ignore a second tap on the same square for a short time). It goes away with L1. |
| L3 | The game turns pieces "the wrong way". A row of straight pieces tapped from the left edge comes out as a fence of upright pieces (pictures 19 and 20, row 2). | `fit` (Rules 89 to 110) scores each of the four turns: plus 10 for each join, minus 1 for each end that points off the table or at a piece with no matching end (Rules 100 to 101). A lone straight in column 1 scores minus 1 lying flat and 0 upright, so it is laid upright. The next straight beside it would point at a piece that does not match, so it also goes upright, and so on along the row. | seen | medium. The scoring has no idea of the line the child is building. It needs "carry on from the last piece laid" before the neighbour score. |
| L4 | A piece laid early stays wrong when its neighbour comes. A lone curve is always laid facing up and right. A piece put below it later cannot join it. The child must turn the curve by hand, up to three taps. | `fit` runs once, for the new piece only (Rules 387). Nothing re-fits neighbours. All four turns of a lone piece score 0, so the first one wins. | read | medium. Re-fit loose neighbours when a piece arrives, or draw track as a path (part 3). |
| L5 | Turning is silent and instant. Laying and turning make the same tap sound. A cottage "turns" four ways with no change on screen. A chime's bell does not turn. | UI 242 plays one tone for both results of `place`. Rules 384 gives a cottage four turns though it has no ends. `paintTile` draws the picture upright always (UI 103 to 109). | read | small. |
| L6 | Tapping and dragging disagree. A piece dragged onto a switch replaces it. The same piece tapped onto a switch flips it. A drag also leaves the old tool chosen, so the next tap lays a different piece from the one just dragged. | A drop calls `use(tool, i)` directly (UI 185) and skips the switch rule at UI 220. A drop does not set `selected` (UI 182 to 185). | read | small. |
| L7 | Taps on the empty free table do nothing at first: no sound, no words, no glow. A piece must be chosen first. | On entering free play `selected` is undefined (UI 239, 316). With no tool and no lesson goal, `tap` falls through (UI 221 to 223). | read | small. Start with the straight piece chosen. |
| L8 | The rubber stays chosen. After rubbing out, the next taps meant to build rub out more. The only sign is a yellow ring on the sponge at the far right of the rack. Tapping an empty square with the rubber gives nothing at all. | The tool is sticky by design (UI 183). `lift` returns false on an empty square and the UI is silent (UI 235). | seen (step 24) | small to medium. It is part of L1. |
| L9 | The broom wipes the whole table at one tap, with no way back. It sits one button from the teddy. | UI 320 to 326. `clear` empties the free table (Rules 411 to 413) and it is saved at once. | read | small. An undo, or a held press. |
| L10 | Any piece goes on any ground. Track lies on the river with no bridge (picture 20). A tunnel can sit on flat grass and a bridge on a hill. The lessons teach "bridge over water, tunnel through the hill" and free play forgets it. | In free play `place` never reads `board.ground` (Rules 382 to 390). Ground is paint only (UI 54 to 61). | seen | medium. Either the ground matters (turn a straight on water into a bridge by itself) or the free table has no river. |
| L11 | In a lesson the chosen piece is dropped after every try, right or wrong. The child must pick again for each square. | UI 239: `if (!game.free) selected = undefined;`. | read | small. |

### The train

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| T1 | The train starts where the code says, not where the child wants. The start is the first track piece in reading order: the top-most row, then the left-most square. Nothing marks it. | `depot` (Rules 151 to 156): a bakery if there is one (lessons only), else `findIndex` of the first track piece. UI 250. | seen (pictures 21, 28) | medium. An engine shed piece, or start at the piece the child taps, or at the last piece laid. |
| T2 | A plain line of track does not move the train. It appears on the first piece, sits still, and 0.45 s later the "stopped" line is said. | `ride` leaves the start by `edges(first)[0]`, the first listed end (Rules 134), and never tries the other. For a straight, bridge, tunnel or chime that end is west (or north when upright), per the table at Rules 38 to 50. The start piece is the top-left-most, so nothing can be to its west or north. The loop at Rules 136 never runs. The train moves only when the top-left-most piece is a curve or switch whose first end points east or south. A closed loop does this, which is why the lesson and the unit test pass. | read. Picture 28 shows it: the train sits on its first piece. | small in the rules (try the other end, or take a heading from the UI: `ride` already has a `heading` argument that no caller uses). Tests needed. |
| T3 | On a table with several separate tracks, only one ever gets a train: the one that holds the top-left-most piece. A stray piece up and left of a fine loop takes the train, which then sits still. The child must rub out everything above and to the left to run another track. | Same as T1. One `depot`, one `ride`. | seen (picture 21: the table is covered in track and the train runs 3 squares) | medium, with T1. |
| T4 | Every ride that is not a loop ends with "The train stopped where the track ends. Add more track to keep it going." More track never cures it unless the track becomes a loop. | UI 268: a ride is "stuck" unless it is a loop or ends on a shore, buffer or bakery. Those three are lesson-only kinds (Rules 15). They are not in `pieces` (Rules 12), so they are not on the rack and `parseTrain` drops them from a save (Rules 294). | seen (steps 21, 27) | medium. Give free play an end piece, or let the train turn back at a dead end, and drop the line. |
| T5 | The train makes one lap, stops, and stays parked on the table. It never faces the way it goes. On a curve it runs to the middle of the square and turns a sharp corner, off the drawn rail. | `ride` returns the path once round (Rules 143). UI 263 slides one span between square centres. The engine is an emoji in a span with no turn (UI 152, 213). The rail is drawn as a curve that does not pass through the centre (UI 23 to 28). `stop()` is only called by the next run, the broom or the mode button (UI 276 to 282). | seen | medium. |
| T6 | Changes during a ride are ignored. A switch flipped while the train runs does nothing. A piece rubbed out ahead of the train does not stop it. The piece under a parked train can be lifted and the train floats on grass. The "stopped" line still comes, worked out from the old track. | The whole path is worked out before the ride starts (UI 252) and the timers are set then (UI 264 to 272). `use` and `turnSwitch` do not call `stop()` (UI 225 to 245). | read | redo of the ride as a step-by-step run that reads the table as it goes. This is also what makes switches fun. |
| T7 | Every tap of the engine starts the ride again from the start, with the toot and the spoken line. A child who hammers the button never sees the train get far. | UI 300 to 304. `run` begins with `stop()` (UI 248). No guard while a ride is in progress. | read | small. |
| T8 | Passengers push the engine off the track. The engine and its riders are one line of text, centred on the path. With two riders the engine is drawn one square to the left of where it is (picture 28). With four the row is about 300 px wide and does not bend. | UI 213: `engine.textContent = '🚂' + riders.slice(0, aboard).join('')`. CSS `translate: -50% -50%` and `white-space: nowrap` (`src/ui/train.css` 64 to 71). | seen | medium. Riders and cars need their own place on the path. |
| T9 | The teddy button always shows one teddy. It adds a rider on each tap up to four, then the fifth tap empties the train with no word. Riders are forgotten when the table closes. | UI 305 to 309. `aboard` is not in the save (Rules 277 to 281). | seen (step 26) | small. |
| T10 | Nothing shows where the track is broken. The game can count loose ends but the screen never uses it. | `looseEnds` (Rules 77 to 83) has no caller in `src/ui`. | read | small to medium. Draw a mark at each loose end. |
| T11 | The speed is fixed at 0.45 s a square. A full loop of the lesson takes 6.75 s. | UI 14, 261. | read | small. |

### The table and its layout

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| S1 | The free table spills under the rack. At 1180 by 820 the table is 1010 by 631 px in a space 544 px high. The bottom 87 px lies under the rack, which is drawn on top and takes the taps. | Each square holds a canvas that is 120 px by nature (UI 19, 174 to 175) and is styled `width: 100%; height: 100%` (`src/ui/train.css` 63). The table's natural size is therefore 8 times 120 plus edges, 1010 px, and its shape rule gives 631 px (`src/ui/train.css` 45). `.stage` is a grid with one row of automatic height (`src/ui/train.css` 39). That row cannot be smaller than what is in it, so `height: 100%` on the table (line 46) resolves to 631, not 544. The lesson table is smaller by nature (766 by 511), so it stretches to fit and the fault only shows in free play. Picture 15 measures 1010 by 630; picture 02 measures 814 by 543. | seen. The cause is read, not run. | small on a tablet: let the stage row shrink (`grid-template-rows: minmax(0, 1fr)`) or take the canvases out of the size sum. The squares then come out near 100 px at 1180 by 820 and near 90 px at 1024 by 768. |
| S2 | It cannot fit a phone in landscape. On an 844 by 390 screen about 128 px is left between the two bars. Five rows would be near 17 px each. As written the table does not shrink, so it would be taller than the whole dialog. | The dialog is three stacked rows: an 88 px bar, the table, an 88 to 100 px rack (`src/ui/train.css` 14, 20 to 21). The sums are worked from the CSS, not run. | likely | redo of the layout. A side rack, or a table that pans, or both. |
| S3 | A tap aimed at the bottom row lands on the rack and changes the tool with no word. The child then lays the wrong piece, or rubs out, on her next taps. | S1, plus the sticky tool (UI 183). | read | goes with S1. |
| S4 | A smeary tap on a rack button lays a piece under the rack. If the finger slides 32 px or more, the tap counts as a drag, and the drop lands on the bottom-row square hidden beneath. With the rubber it rubs that square out and speaks. | `rackItem` treats under 32 px as a pick and anything more as a drop (`src/ui/studioRack.ts` 74). The drop takes any square within 36 px (lines 75 to 84). Under the rack there is always such a square (S1). | likely | goes with S1 and P3. |
| S5 | The eight rack pieces are small flat pictures. Straight, bridge and chime look alike at a glance. The switch has a pale second rail. | `paintTile` draws flat colours (UI 50 to 110). The rack shows each at about 94 px (`src/ui/train.css` 34 to 35). | seen | new pictures. Size depends on the art plan. |
| S6 | The look is flat tiles and emoji. The rest of the game is painted. The sign on the meadow is two emoji on a board. | UI 21, 50 to 110. `src/scenes/lantern/WorldScene.ts` 265 to 289. The plan asked for this (`docs/plan/train-table.md` 24 to 25). | seen | redo of the pictures. Tiles drawn by code cost no download. |

### Speech

Clip lengths, measured: welcome and first cue 6.57 s; curve 5.37; bridge 7.34; tunnel 4.13; loop 7.05; cabin 4.77; switch 4.26; shore 2.81; route 7.93; free 6.64; help 6.53; rider 2.41; whistle 1.93; stuck 4.21; empty 2.45; flip 2.57; lift 1.13; clear 2.06.

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| V1 | Any tap that speaks cuts the line in progress. No instruction is safe, the first one included. | `lines.say` stops the current line before it starts the new one (`src/core/lines.ts` 216 to 234, line 222). The table's `say` (UI 126 to 129) adds no queue and no "let the first one end". | read | medium. One shared voice for the studios with three rules: a first instruction is not cut by a tap; small action lines are dropped if something is being said; lines chain on the end of speech. `studioVoice` in `src/ui/studioRack.ts` 25 to 53 already does the last one and this table does not use it. |
| V2 | The "Toot toot! Here comes the train!" line is cut short most times. On an empty table it is cut in the same instant by "Lay some track first". On a short track it is cut by the "stopped" line. | UI 302 says `whistle`, then `run()` says `empty` at once (UI 251) or `stuck` after 0.45 s a square (UI 269 to 272). The whistle clip is 1.93 s, so any ride of four squares or fewer cuts it. | seen (steps 21, 33: both lines logged together) | small. |
| V3 | The second celebration is cut before it ends. "Bakery, Reading Cabin, Shell Shore! ... You are a real track builder!" is 7.93 s. The next cue starts at 7.0 s. The loop line is 7.05 s, so its last sound is at risk too. | `CHEER_MS = 7000` (UI 16). The comment says it is the longest celebration; it is not. The wait is a fixed timer, not the end of the line (UI 297). The device voice, used when clips cannot play, is slower still. | read | small. Wait for the line to end, with a timer as the fallback. |
| V4 | For those 7 seconds the table is locked, but a tap still talks. A tap on any square says the free play welcome over the celebration, even after lesson 1, when the next thing is lesson 2. The Repeat and Help buttons cut it too. | While `cheering` is set, `use` and `turnSwitch` return (UI 226, 233). But `tap` with no tool falls to `prompt()` (UI 223). At that moment the lesson step is past the end, so `game.lesson` is undefined and `prompt` says `free` (UI 216). `card.onclick` and `help.onclick` have no guard (UI 327 to 330). | read | small. |
| V5 | A right piece and a wrong piece sound the same in a step with two gaps. After the first of two straights in lesson 2 the whole cue starts again, just as it does after a mistake. | UI 244 calls `prompt()` after every good lay that does not finish the level. UI 241 calls it after a wrong one. | seen (steps 3, 11) | small. |
| V6 | The welcome is said again on every mistake in step 1, because the welcome and the first instruction are one line. A fast tapper hears "Welcome to... Welcome to...". | `content/lines/train.json` 3 holds both. UI 241 replays it. | seen (steps 2, 3) | small. Split the line. New clip. |
| V7 | The full free play instruction, 6.6 s, is said on every visit and on every switch of mode. | UI 355 and UI 318 call `prompt()`. Nothing remembers that it was heard. | seen (steps 15, 31, 35) | small. |
| V8 | The toot sound and the spoken "Toot toot!" play together. | UI 253 and 302. | read | small. |
| V9 | With sound off, nothing teaches. The words are not shown inside the table. The game's caption bubble is outside the dialog, and a modal dialog covers the page behind it. | The table is a `<dialog>` opened with `showModal()` (UI 353). The caption layer is a fixed layer of the page (`src/style.css` 662 to 672, `src/ui/captionBar.ts`). | likely | medium. Shared by every studio. |

### The lessons and the founder's rules

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| R1 | The answer is shown before any try. The right square glows and the right rack piece glows from the first moment. | UI 204 and 211 set the glow from `game.goal` on every draw. | seen (picture 02) | small. Hold the glow until a miss, as the kitchen does (`src/ui/kitchen.ts` 71 to 72, 210 to 211). |
| R2 | A lesson can be done without choosing anything. Tapping the glowing square lays the right piece by itself. Four taps finish lesson 1. | UI 221: with no tool chosen, the tool is the goal's piece. The unit test holds this in place (`tests/unit/trainUi.test.ts` 46 to 47). | read | small, but it is a design choice to make. |
| R3 | A wrong tap has no lock-out and no teaching hint. The same cue is said again from the start. | UI 241. There is no hint line in `content/lines/train.json`. | seen (step 3) | medium. A short lock, a hint line for each step (new clips), then the glow. |
| R4 | The Help button gives the answer outright: it picks the right piece and flies it to the square, twice. | UI 328 to 341. | seen (step 5) | goes with R3. |
| R5 | Lesson 2 names three places the child has only as small emoji: a croissant, books, a shell. | UI 12. `content/lines/train.json` 8 to 11. | seen | small with new pictures. |
| R6 | There are two lessons, always the same, each with one right answer for each square. Then the lessons are over. | `LEVELS` (Rules 186 to 242). A step is a list of exact squares and pieces (Rules 160 to 170). | read | medium to redo. See part 3. |
| R7 | The next lesson, and then free play, start by themselves. There is no "again" and no pause to look at the finished loop. | `wrap` (UI 287 to 294). | seen (steps 10, 15) | small. |

### Touch

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| P1 | A held press does nothing until the finger lifts. If the finger slides off the square first, nothing happens at all. There is no pressed look. | Squares and bar buttons act on `click` (UI 176, 300 to 342). `src/ui/train.css` has no `:active` rule. | likely | medium. Act on pointer down, with a pressed look. |
| P2 | A finger dragged across the table lays nothing. This is the move a child makes to "draw" track. | Squares have no pointer handlers, only `onclick` (UI 176). `touch-action: none` is already set (`src/ui/train.css` 28), so pointer events would work. | read | medium to redo. See part 3. |
| P3 | A drop from the rack can land on the square above the one aimed at. The top 36 px of a square counts for the square above. | `rackItem` takes any target within 36 px of the finger and picks by the side-to-side distance only (`src/ui/studioRack.ts` 75 to 84). Two squares in one column tie, and the upper one wins. The helper was written for one row of seats. This table is the only grid among the studios read. | read | small. Pick by true distance. |
| P4 | With a second finger or a resting hand on the screen, the game goes dead. | The rack ignores every pointer but the first (`src/ui/studioRack.ts` 59). Squares rely on `click`, which browsers send for single-finger taps. | likely | medium. Goes with P1. |
| P5 | The dragged piece is the rack button itself. It covers the square under the finger, and no square lights up as the target. | `src/ui/studioRack.ts` 63 to 67 moves the button. Nothing marks the target. | read | small to medium. |
| P6 | Bottom-row squares have about 60 px showing, under the 88 px rule. | S1. | seen | goes with S1. |

### Calm Mode

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| C1 | In Calm Mode there is no ride. The train appears at the end of its path. | UI 261 to 263: `ms = calm ? 0 : ...` and no animation. The plan asked for a jump (`docs/plan/train-table.md` 22 to 23). The founder's rule is to improve, not remove: a slow, even ride is calm. | read | small. |
| C2 | In Calm Mode every chime on the path rings in the same instant, and the "stopped" line cuts the whistle line at once. | UI 265 sets every chime timer to 0. UI 269 to 272 fires at 0. | read | small. |
| C3 | In Calm Mode the lesson still locks for 7 seconds after a finish, with nothing moving. | UI 297: `Math.max(ms, CHEER_MS)`. | read | small. Goes with V3. |
| C4 | The glow still pulses when Calm Mode is set in the game. It stops only when the device itself asks for less motion. | The only rule is a media query (`src/ui/train.css` 73). The dialog is never given a `calm` class. The kitchen does this right (`src/ui/kitchen.ts` 324, `src/ui/kitchen.css` 147). | read | small. |
| C5 | Calm Mode is read once, when the table opens. | UI 114. | read | fine as it is. |

### Saving

| # | What the player meets | Cause in the code | Sure | Fix |
|---|---|---|---|---|
| D1 | Until both lessons are finished, every visit opens on lesson 1 with the welcome line. A child who went to free play by the rainbow button and built a railway comes back to the lesson, not to her railway. | `this.free = this.done >= 2` (Rules 319). The mode is not saved (Rules 277 to 281). | read | small. Save the mode, or open on free play whenever the table holds pieces. |
| D2 | A lesson left half done starts again. | Only `done` and the free table are saved (Rules 348 to 357). The UI saves in free play and at the end of a level (UI 243, 290). | read | fine for seven steps. |
| D3 | A bigger table would move every saved piece. A piece is saved as one number, row times 8 plus column. The save has no version. | Rules 271 to 276, 290 to 293. | read | small now, costly later. Save column and row, or add a version, before any table size changes. |
| D4 | Every tap in free play writes the whole progress file to the device. | UI 243 calls `progress.setTrain`, which calls `changed()` and `save()` (`src/core/progress.ts` 1091 to 1096, 1689 to 1697). | read | fine at this size. Worth a delay if drawing by finger lays many pieces a second. |
| D5 | What is saved is sound. One table for each child, checked on the way in and out, cleared by a progress reset. | Rules 283 to 303. `src/core/progress.ts` 472 to 473, 626, 1656. | read | keep. |

### What a screen reader hears

| # | What is heard | Cause in the code | Fix |
|---|---|---|---|
| A1 | Squares: "grass 3 1", "river 4 3", "straight 3 1", "switch 5 2", "buffer 6 2". No "column" or "row". No word for which way a piece points. No word for which way a switch is set. Once a piece is laid the ground is dropped, so a bridge over the river is just "bridge 4 3". | UI 210. | small. |
| A2 | Rack: "straight", "curve", "bridge", "tunnel", "chime", "switch", "cottage", "rubber". These are the code's own names, in lower case. "Rubber" is the British word; the picture is a sponge. | UI 157 passes the tool id as the name. | small. |
| A3 | The glowing goal is not named. The glow is a CSS class only. The wide card is always "Repeat", though its picture is the piece wanted. | UI 204, 211, 144. | small. |
| A4 | The mode button's name is where it leads ("Free play" while in a lesson). The engine button is "Whistle", not "Send the train". The teddy is "Passenger" whatever the count. | UI 192, 147, 148. | small. |
| A5 | Nothing is said when a piece is laid, turned or lifted, or when the train moves. There is no live region. The engine is a bare emoji. | UI 152, 213. | medium. |
| A6 | Forty squares are forty tab stops, row by row. | UI 171 to 179. | medium. |
| A7 | The tests find squares by these names, so a rename must also change `tests/e2e/train.spec.ts` 40 to 104, `tests/unit/trainUi.test.ts` 40 to 91 and `tools/dive/train.dive.ts`. | | part of any rename. |

### Small things in the code

- `icons` holds seven empty strings and one sponge (UI 9 to 11).
- `fit` takes a `prefer` argument that no caller passes (Rules 89, 367, 387).
- `ride` takes a `heading` argument that no caller passes (Rules 129; UI 252).
- `looseEnds` is tested but not used by the screen (Rules 77).
- The table defines its own `add`, `control` and `say` (UI 126 to 141) though `src/ui/studioRack.ts` 5 to 53 exports all three.
- All 40 squares are repainted on every tap (UI 207 to 212). Fine at 40.
- The whole screen is one 245-line function with five loose flags (`selected`, `cheering`, `onTable`, `timers`, `aboard`; UI 118 to 124).

---

## 3. The rules engine: what to keep, and what blocks richer play

### Sound and worth keeping

All of this is in `src/core/lantern/train.ts`. It has no screen code in it and it is tested.

- **The piece table** (lines 38 to 50). Each kind lists its open ends. A turn is a number from 0 to 3. `edges` (56 to 58) turns the ends. Adding a kind is one row.
- **Joins** (`neighbour` 60 to 65, `joined` 68 to 74, `looseEnds` 77 to 83). Short, correct, and enough to draw "this end is loose" marks.
- **The switch** (`exits` 113 to 119). Into the trunk, the train takes the set branch. From a branch, it leaves by the trunk. This is how a real wooden switch works.
- **The ride and loop finding** (`ride` 129 to 148). It walks join by join and stops a loop with a set of (square, side entered). It cannot run for ever.
- **Save checking** (`parseTrain` 283 to 303). Bounded, one piece a square, unknown kinds dropped, switch state kept.
- **Lessons as data** (`Level`, `Step`, `Gap`, 160 to 240). A new fixed lesson is a table, not code.
- **Two boards side by side** (`guided` and `sandbox`, 314 to 332). Switching mode loses nothing.
- **Wrong tries cost nothing** (364 to 378). A wrong piece is refused and the board is unchanged.

### What blocks richer play

| Wish | What is in the way | Where |
|---|---|---|
| A train that goes where the child expects | The start is the first piece in reading order. The heading is the first listed end. There is no engine shed, no "start here", no turning back at a dead end. | Rules 134, 151 to 156 |
| Longer trains, cars, passengers that ride | A ride is a list of squares. It has no distance along the rail, no heading at each step, no curve shape. The curve is drawn only in the painter (UI 23 to 36). Cars need a point on a continuous path and an angle. | Rules 121 to 148 |
| Cargo, and stations that do things | Stations are lesson-only kinds with fixed ends. They are not on the rack and a save drops them. A ride carries no state and reports no events. The UI finds chimes by looking each square up again (UI 264 to 266). There is no "arrived at", "loaded" or "waited". | Rules 12 to 16, 46 to 48, 294 |
| Switches that matter while the train runs | The ride is worked out once, before it starts, on a frozen table. | UI 252, 264 to 272 |
| Crossings and track beside scenery | One piece a square. A piece with four ends would break `exits`, which takes "the other end" for anything that is not a switch. A cottage fills a whole square. | Rules 113 to 119 |
| Ground that matters | In free play nothing reads the ground. | Rules 382 to 390 |
| A bigger or scrolling table | The size is two constants, also used as the save's bounds. A piece is saved as one number tied to 8 columns. The lesson helper is tied to 6 columns. The screen is one button and one canvas for each square, all repainted on every tap, laid out to fit one screen. The rack's drop targets are the squares' own boxes. | Rules 179 to 180, 254 to 256, 290 to 293; UI 166 to 187, 207 to 212 |
| Drawing track with a finger | Squares hear `click` only. The auto-turn knows nothing of the path being drawn. The piece table is enough to do it right: given the square before, this square and the next, the piece is a straight if the two sides are opposite and a curve if they are not, and the turn follows. No such function exists. | UI 176; Rules 89 to 110 |
| Open goals ("join the bakery to the shore any way you like") | A step lists exact squares and exact pieces. `ride` and `looseEnds` could judge an open goal, but nothing asks them to. | Rules 160 to 170, 360 to 381 |
| More than one saved railway | One free table for each child. | Rules 277 to 281 |

In short: keep the piece table, joins, the switch, loop finding and save checking. Replace the start rule, the auto-turn's scoring and the "work it all out first" ride. Add a path with distance and heading, events along it, and a "lay by path" function. The screen (`src/ui/train.ts`) is a redo either way.

---

## 4. What is tested and what is not

### Tested

`tests/unit/train.test.ts` (rules, 11 tests):

- Ends turn with the piece; a switch keeps its trunk first (16 to 22).
- `fit` in three open-table cases (24 to 32).
- Lesson 1 in order, wrong tries refused, the loop found, 15 squares long (36 to 63).
- Lesson pieces cannot be moved (65 to 69).
- Lesson 2: the switch waits its turn, the route passes the cabin and ends at the shore (73 to 100).
- Free play: lay, turn, lift, flip, clear, both boards kept, save and reload (104 to 140).
- A straight has two ways round (142 to 149).
- A lone piece gives a ride of one square; an empty table has no start (151 to 156).
- `parseTrain` drops bad pieces (160 to 183).
- The save is kept for each child and cleared by a reset (185 to 197).
- Both lessons done opens free play next time (199 to 210).

`tests/unit/trainUi.test.ts` (the dialog in a bare page, Calm Mode always on, 3 tests):

- The whole flow through both lessons into free play, by the order of lines said (36 to 69).
- Closing during a celebration still counts the lesson (71 to 81).
- The rubber and the broom are hidden in a lesson (83 to 92).

`tests/e2e/train.spec.ts` (one browser test at 1024 by 768):

- The happy path through both lessons, with one wrong piece, one Help, one drag (27 to 82).
- Every button is at least 88 px and on screen (85 to 88).
- One chime laid, one passenger, one whistle, close, reload, the chime is still there (89 to 104).

`tests/e2e/studios-hidden.spec.ts` 17 and 34: the sign is on the meadow and the table is switched on.

### Not tested

- **The train moving in free play.** The only free ride in the rules test is a four-curve loop, the one shape that works. No test runs a line of track. T2 and T3 are untested.
- **The auto-turn at the table edge, next to a piece that does not match, or along a row.** L3 and L4 are untested.
- **Covered squares.** The size check passes while the bottom row is under the rack. It asks "big and on screen", not "can be reached". There is no check at 1180 by 820 and none at a phone size.
- **How many times a line is said.** Nothing counts "lift", "flip", "rider" or "whistle". The dialog test's speech is a list with no idea of one line cutting another.
- **Line lengths against the timers.** Nothing compares a clip's length with `CHEER_MS`.
- **Taps during the celebration.** V4 is untested.
- **Turning by tap in the dialog, replace by tap, the switch rule at UI 220, drag against tap.**
- **The ride with motion on.** The dialog test forces Calm Mode. The engine's slide, the chime timing and changes during a ride are untested.
- **Calm Mode as its own case.** No test says what it should do.
- **Held presses, sliding off a square, two fingers, double taps.** The browser test taps in one frame.
- **The drop rule in `src/ui/studioRack.ts`** on a grid.
- **Opening on the lesson when free play holds a railway** (D1).
- **Screen reader names**, except as handles for finding buttons.
- **The founder's rules**: full first instruction, lock-out, hint before answer. No test.

Two tests hold faults in place and will need changing: `tests/unit/trainUi.test.ts` 46 to 47 (a tap on the glowing gap lays the answer) and 65 (the whistle on one piece ends in the "stuck" line).

---

## 5. Faults the sister studios share

Read: `src/ui/greenhouse.ts`, `src/ui/bandJam.ts`, `src/ui/kitchen.ts`.

| Fault | Train | Greenhouse | Band jam | Kitchen |
|---|---|---|---|---|
| Rainbow and clipboard on the mode button; the button shows where it leads | UI 192 to 193 | 114 to 115 | 122 to 123 | 177 to 178 |
| Rainbow on the wide Repeat card in free play | UI 196 | 135 | 130 (rainbow and notes) | no: a lunchbox (20, 179) |
| A spoken line on every tap in free play | lift, flip, rider, whistle | every tool pick (192, 196) and every pot tap (207 to 224) | every instrument pick (216), play and stop (268, 275), tempo (291) | every stir (283), every wrong add (242) |
| Any line cuts the one before; a first instruction can be cut | yes | yes, though lines chain on the end of speech (44) | yes | yes |
| Fixed timers stand in for the end of speech | 7 s cheer (UI 16, 297) | no | 2.4 s, 1.6 s, 1.5 s, 3.8 s (179, 196, 204, 333) | 6 s cheer, 3 s served (23, 25, 270, 274) |
| A wrong answer only repeats the cue; no lock-out, no teaching hint | UI 241 | 156 | 202, 227 | 241 |
| The answer glows before any try | UI 204, 211 | the pot, in growing steps (121) | the right answer button and instrument (137, 146 to 147) | no for choosing food: it waits for a miss (71 to 72, 210 to 211) |
| A question with two answers, so a guess wins half the time | no | sunny or shady, wet or dry (83 to 86, 231 to 238) | high or low, fast or slow (13, 103 to 107), and the right one glows | not found |
| Clear with one tap and no way back | UI 320 to 326 | 252 to 258 | 293 | 294 to 299 |
| Acts on `click`: a held or sliding press does nothing; a second finger stops play | yes | yes | yes | yes |
| The rack drop picks by side-to-side distance only | bites here: a grid | one row, harmless | one row each, harmless | no rack drag |
| Calm Mode in the game does not stop CSS motion | glow pulses (css 37, 73) | rainbow flower still cycles (css 53, 89 to 90) | plush still bob (css 41 to 44) | done right (324, css 147) |
| Own copies of `add`, `control`, `say` | UI 126 to 141 | no: uses the shared ones | 35 to 55 | 74 to 89 |
| Opens on the lessons until both are done | Rules 319 | not checked | free play after the first set (24) | same rule (`src/core/lantern/kitchen.ts` 224) |
| Words hidden behind the dialog when sound is off | likely | likely | likely | likely |

Three more things across the studios:

- **The rainbow and clipboard pair is in 17 studio files**, not four: train, greenhouse, bandJam, kitchen, jeweler, picnic, kites, mailroom, lanternCraft, weather, toymaker, clay, clinic, quilt, salon, origami and theater (search `'📋' : '🌈'` in `src/ui`). Each writes it by hand. There is no shared bar. A fix belongs in one shared helper.
- **The sponge means two things.** At the train table it lifts one piece (UI 10). In the kitchen it empties the whole dish (`src/ui/kitchen.ts` 156). The train's "empty it all" is a broom.
- **Band jam talks over itself by timer.** The listening sound plays 2.4 s after a cue starts (179), but the cues are 3.8 to 4.9 s long. The next cue starts 1.6 s after "Yes! The band wiggles with joy." (196), which is 2.37 s long.

Things the sisters do well that the train table should take:

- Lines that wait for the end of the line before (`studioVoice`, `src/ui/studioRack.ts` 25 to 53, used by the greenhouse).
- The glow held back until a miss (`src/ui/kitchen.ts` 71 to 72, 210 to 211).
- A `calm` class on the dialog (`src/ui/kitchen.ts` 324).
- Names in plain words for a screen reader: "pot 1, sunflower sprout" (`src/ui/greenhouse.ts` 105), "watering can" (18).
- A guard so a second click cannot answer the next question (`src/ui/greenhouse.ts` 73 to 75).

---

## What was not checked

- Nothing was run in a browser. S1's cause, S2, S4, P1, P4 and V9 rest on reading the CSS and on how browsers behave. S1's effect is in the pictures; its cause matches the pictures to within a few pixels.
- The device voice (used where clips cannot play) was not timed. It is slower than the clips, which makes V2 and V3 worse.
- The kitchen's celebration lines have no clip in the Leda voice list, so their length against its 6 s timer is not known.
- Only three of the 16 sister studios were read in full. The rest were searched for the rainbow pair and the shared rack only.
