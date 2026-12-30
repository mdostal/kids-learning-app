# Train table deep dive: findings

Backlog t-108. Written 2026-12-26. This closes the deep dive of the Meadow Overlook train table. It puts the panel and the five research reports together and ranks what they found. It ends with the choices a designer must make next. It does not contain the design.

## What this rests on

| Short name | What it is | Where |
|---|---|---|
| Brief | The founder's words, the confirmed faults, the rules a redo must keep | `brief.md` |
| Walk | The game as played: 36 steps, a picture and the spoken words for each | `/pantheon/scratch/kids-learning-app/train-dive/walk/steps.md` |
| Panel | 30 made-up players in six cohorts. 30 of 30 answered. | `panel/scorecard.md` |
| Audit | A read of the code: each fault, its file and line, and the size of a fix | `research/code-audit.md` |
| Track | How other track-building toys and apps for ages 3 to 7 work | `research/track-building-games.md` |
| Learn | What track building can teach, and how | `research/learning-value.md` |
| Art | The pictures, the download, the "neat things" | `research/art-and-neat-things.md` |
| Sim | Whether the play-like-a-child tools can see the table | `research/toddler-sim-cover.md` |

Limits to keep in mind:

- Nothing was run for this dive. The Audit and Sim read the code. The Panel read the Walk. The Track research read store pages and papers and played none of the apps.
- "UI" below means `src/ui/train.ts`. "Rules" means `src/core/lantern/train.ts`. Audit codes such as T2 or L3 are that report's own numbers.
- Panel figures are "personas who raised it, of 30" and "severity, of a possible 90". The scorecard says how they were counted.

## Working terms

```
+--------------------------------------------------------------+
| [Back][ Repeat (wide) ][Mode][Help][Whistle][Passenger][Clear]|  bar: 88 px high
|  +--------------------------------------------------------+  |
|  | sq | sq | sq | sq | sq | sq | sq | sq |                 |  |  table: 8 squares wide, 5 high
|  |----+----+----+----+----+----+----+----|                 |  |         in free play (6 by 4 in a lesson)
|  | sq | == | =\ | sq |   == straight   =\ curve            |  |  square: one cell, one piece.
|  |----+----+-||-+----+                                     |  |         About 122 px today in free play.
|  | sq | sq | || | sq |   loose end: a track end with       |  |
|  |                        nothing joined to it             |  |
|  +-----[ rack: 7 pieces and the rubber ]-------------------+  |  rack: 88 to 100 px high
+--------------------------------------------------------------+
                       tablet: 1180 by 820 px
```

- **Table, square, piece, rack, bar**: as drawn.
- **Loose end**: a track end that leads nowhere. **Loop**: track that comes back to where it began.
- **Tap-tap**: tap a piece in the rack, then tap a square. **Drag**: hold a piece and slide it to a square. **Finger-drawing**: slide a finger across squares and track appears under it.
- **Auto-turn**: the game turns a new piece to join its neighbours when it is laid.
- **Lesson**: guided play, one of two fixed puzzles. **Free play**: the open table.

## The founder's own five complaints

Marked where they appear below.

| Mark | His words | Where it lands |
|---|---|---|
| **[Founder 1]** | "Voiceover for just like the erase being lifted off the table ... Every time you touch" | A5 |
| **[Founder 2]** | "there is nothing on there that lets you know that tapping again will turn the piece" | A3 |
| **[Founder 3]** | "firing the train off and everything else" | A1, B2 |
| **[Founder 4]** | "I have absolutely no clue what the freaking rainbow is supposed to be" | A4 |
| **[Founder 5]** | "I am an adult and I'm having trouble playing this game" | A3, A4, and the sum of group A |

Two more marks:

- **[Brief 5]** The rack over the bottom row. It is the fifth confirmed fault in the brief. He did not say it himself. The panel ranks it first.
- **[His daughter]** "My little one just covered the thing in train tracks. She really wants to build trains." This is the play the game must reward. Today it does not (A1, B1).

## The ten top findings, in order

Ranked by how much each blocks a three-year-old from building a railway and seeing a train run on it, then by how many sources agree.

1. **The train does not run on what a child builds.** A row of track comes out as a fence of unjoined pieces, a plain line never moves the train, and every ride that is not a loop ends in a spoken telling-off. (A1) **[Founder 3] [His daughter]**
2. **The rack lies over the bottom row of the free table**, and the table cannot fit a phone. (A2) **[Brief 5]**
3. **One tap means five things and turning is hidden.** A double tap undoes the game's own auto-turn. (A3) **[Founder 2] [Founder 5]**
4. **The buttons are seven wordless pictures.** The rainbow has two jobs. One tap on Clear wipes the railway for good. (A4) **[Founder 4] [Founder 5]**
5. **Speech is in the wrong places.** A sentence on every tap, lines that cut each other, long lines for children who hold two steps, and nothing to see with the sound off. (A5) **[Founder 1]**
6. **The lessons break the founder's rules and stand in front of free play.** A wrong piece only repeats the cue. The answer glows before any try. A returning child lands on lesson 1, not her railway. (A6)
7. **Many presses get no answer.** Silent laying, a dead first tap, seven seconds of ignored taps, and a finger that must lift cleanly to count. (A7)
8. **What a track builder needs is not there.** No child's way to lay a line, no home or Go for the train, no end that turns back, no loop that keeps going, nowhere to go and nobody to carry. (B1 to B5)
9. **The pictures and the train are flat.** Tiles and emoji inside a painted game, an engine that slides and never turns, three beeps for sound, and 0.30 MB of room for anything new. (C1 to C5)
10. **Nothing checks the table the way a child plays it, and it teaches and records nothing.** No play-like-a-child tool looks inside any of the 17 dialogs. Two tests hold faults in place. The table feeds no skill. (E1, E2, D1)

---

## A. Faults that make it hard to use today

### A1. The train does not run on what a child builds **[Founder 3] [His daughter]**

**What is wrong**

- **A row does not make a line.** A straight piece tapped along a row from the left edge is laid upright eight times, side by side, none joined. The auto-turn scores each piece alone. It turns a piece away from the table edge and away from a neighbour that does not already match.
- **A plain line never moves the train.** The train starts on the first piece in reading order (top row first, then left). It leaves by that piece's first listed end. For a straight, bridge, tunnel or chime that end points left or up, where no joined piece can be. The train moves only when the top-left piece is a curve or switch that happens to face right or down. A closed loop does this, which is why the lessons work.
- **Only one track ever gets a train.** A stray piece up and left of a good loop takes the train, which then sits still.
- **Every ride that is not a loop ends in a telling-off.** "The train stopped where the track ends. Add more track to keep it going." Free play has no end piece, so more track never cures it unless the track becomes a loop.
- **With 37 pieces on the table the train moved two squares.**
- **Nothing marks where the train will start.** The engine is hidden until it runs.
- **The button is an engine, is named Whistle, and both toots and sends the train.** Every press starts the ride again from the start. A switch flipped or a piece lifted during a ride is ignored.

**Evidence**

- Panel: 22 of 30, severity 47, steps 21, 27, 33. All five early readers and four of five pre-readers. Eight wished for a train that always goes. "Why it stop? I want it go round and round and round."
- Walk: steps 19 to 22, 27, 28, 33. Pictures 19 (the fence), 21 (37 pieces, the train on its third square), 28 (the train sitting on its first piece).
- Audit: L3 (`fit`, Rules 89 to 110, scoring at 100 to 101). T1 (`depot`, Rules 151 to 156; UI 250). T2 (`ride` leaves by `edges(first)[0]`, Rules 134; the `heading` argument has no caller). T3. T4 (UI 268; the end kinds are lesson-only, Rules 12 and 15). T6 (path worked out once, UI 252, 264 to 272). T7 (UI 300 to 304). F3 (UI 147).
- Sim: section 5, findings 6, 7 and 8. Its rules 16 to 19 would all fail today.
- Tests: no test runs a line of track in free play. The only free ride tested is a four-curve loop, the one shape that works (Audit part 4).

**What good games do instead**

- The child says where and the game works out the shape. "Just indicate where you want to build and Tracks does all the hard work for you" (Track S11).
- The train runs "along everything that connects" from one clear GO (TrackSprouts, Track S9), or never stops at all and follows the track as it is made (Train Kit Junior, Track S7).
- Go and the whistle are separate things: a lever and a cord (Toca Train, Track S20, S22).
- At a gap "the train stops with a friendly toot and heads back", and "the train shows what connects: watch it run, spot the gap, fix the track" (Track S9). No sentence.
- A full table of one piece is a normal early building stage, not misuse. "The game should make a full table do something good" (Learn section 3).

### A2. The rack lies over the bottom row of the free table **[Brief 5]**

**What is wrong**

- In free play the table is bigger than the room left for it. At 1180 by 820 it is 1010 by 631 px in a space 544 px high. The bottom 87 px lies under the rack, which is drawn on top and takes the taps.
- A tap aimed at the bottom row changes the chosen piece with no word. The next taps then lay the wrong piece or rub out.
- A smeary tap on the rack can count as a drag and lay or rub out a piece on the hidden square beneath.
- It does not show in a lesson, where the table is 6 by 4. So a check that only looks at the table as it opens misses it.
- On a phone in landscape (844 by 390) about 128 px is left between the bar and the rack. Five rows cannot fit.

**Evidence**

- Panel: 29 of 30, severity 72. The top fault. Fifteen gave it 3. 24 wished for the rack to move. Step 20.
- Walk: step 20, pictures 15 and 20.
- Audit: S1 (each square's canvas is 120 px by nature, UI 19, 174 to 175; `src/ui/train.css` 39, 45, 46, 63). S3. S4 (`src/ui/studioRack.ts` 74 to 84). P6 (about 60 px of each bottom square shows, under the 88 px rule). S2 (the phone; worked from the CSS, not run).
- Tests: the size check passes at 1024 by 768 because it asks "big and on screen", not "can a tap reach it" (`tests/e2e/train.spec.ts` 85 to 88; Sim finding 17).

**What good games do instead**

- Keep active controls off the bottom edge and off the play area. Children rest their wrists on the bottom edge and "are likely to accidentally touch" icons there (Track S34, page 11).
- A phone screen is too small for small fingers to lay track in the best-known app of this kind (Track S4). It is a known hard case, not one this game alone has.

**Size of a fix.** Small on a tablet: the squares would come out near 100 px at 1180 by 820 and near 90 px at 1024 by 768 (Audit S1). The phone needs a new layout (Audit S2).

### A3. One tap means five things, and turning is hidden **[Founder 2] [Founder 5]**

**What is wrong**

- In free play a tap on a square does one of five things: nothing, lay, turn, replace with no warning, or flip a switch. Which one depends on the piece chosen in the rack and the piece under the finger. Nothing on screen says which.
- Turning is a second tap on a laid piece with the same piece still chosen. Only the last third of the Help line says so. The Help line says it in the lessons, where every laid piece is locked and cannot be turned. In free play, where turning works, the first half of the same line is false: nothing glows.
- **A double tap undoes the auto-turn.** The first tap lays the piece turned to fit. The second turns it away. Small children tap twice.
- A piece laid early stays wrong when its neighbour arrives. A lone curve always faces up and right. Fixing it takes up to three taps.
- Turning is silent and makes the same sound as laying. A cottage "turns" four ways with nothing to see.
- A drag and a tap disagree. A piece dragged onto a switch replaces it. The same piece tapped onto a switch flips it.
- The rubber stays chosen. After rubbing out, taps meant to build rub out more.

**Evidence**

- Panel: 27 of 30, severity 54, step 17. Raised by every early reader, grown-up, Access and Tablet persona. Seven wished for the turn to be shown. Four wished for turning not to be needed.
- Walk: steps 16, 17, 18.
- Audit: L1 (UI 218 to 224, 232 to 245; Rules 382 to 390; the switch rule at UI 220). L2 (UI 176; Rules 382 to 386). F2 (the Help line, `content/lines/train.json` 13). F2b (Rules 363, 368; UI 330 to 331). L4 (`fit` runs once, Rules 387). L5 (UI 242; Rules 384). L6 (UI 185, 220). L8 (UI 183, 235).
- Sim: finding 9, rule 15.

**What good games do instead**

- The best-known wooden-railway app has the same tap-to-turn rule and documents it only in a 2016 release note (Track S1). A hidden rule is the fault, not the rule.
- Two apps have no turning at all. Each direction is its own piece (Track S6, S9).
- One works out the shape for the child (Track S11).
- "Children ... tend to think the app is unresponsive when a double tap is required" and they tap "too hard, long, or multiple times" (Track S34, pages 7 and 14).
- No app for this age that the research read uses a separate turn tool that must be chosen first (Track section 2).
- Turning to fit is a named skill at 4 to 5 and at 6 to 7. Hiding all turning from everyone throws that away (Learn section 7).

**A correction.** Six personas and the Walk's note on step 20 say the game turned laid pieces as neighbours arrived. It did not. The code turns only the tapped square, once (Rules 360 to 391). The pieces in picture 19 were laid upright (Audit L3; Sim section 2.8).

### A4. The buttons: seven wordless pictures, a rainbow with two jobs, and a Clear with no way back **[Founder 4] [Founder 5]**

**What is wrong**

- In a lesson the third button shows a rainbow and means "go to free play". In free play it shows a clipboard and means "go to the lessons". So the button shows where it leads, not where the player is.
- In free play the wide second button also shows a rainbow. There it means "say the instruction again". One picture, two jobs. The wide button looks like a title bar.
- The engine picture is on the Whistle button, on the train, and for a moment on the Repeat button.
- The widest button is the least important one.
- One tap on the broom wipes the table and saves the empty table at once. It sits one button from the teddy, in the top right corner. Back sits in the top left corner.
- The teddy always shows one teddy. The fifth press empties the train and says nothing.
- The sponge lifts one piece here and empties the whole dish in the kitchen studio.

**Evidence**

- Panel, the buttons: 23 of 30, severity 51, steps 15, 31, 34. The parent, the grandparent and the teacher all gave it 3. Sixteen wished for bigger, fewer buttons that say what they do. "I have no idea which one wipes my kid's railway."
- Panel, the stray press: 11 of 30, severity 28, steps 15 and 32. All five Tablet and hands personas. Ten wished for an ask or an undo.
- Panel, grown-ups: clarity 4.20, recommend 4.00.
- Walk: steps 15, 31, 32, 34, 35.
- Audit: F4 (UI 192 to 193, 196; `src/ui/train.css` 31). L9 (UI 320 to 326; Rules 411 to 413). T9 (UI 305 to 309). The rainbow and clipboard pair is written by hand in 17 studio files (Audit part 5).

**What good games do instead**

- "Embellished symbols are more challenging than minimal ones." The hardest are "both embellished and unrelated to their referents". A rainbow that means "say it again" is exactly that (Track S35).
- Under three, symbols do not work at all. By four they do (Track S35).
- Let the thing itself be the control. The paper's own example is a train: show the passengers in the train's windows, not as icons on a bar (Track S35, section 6.3).
- "The more fundamental the action, the more eye-catching the interactive element should be" (Track S34, page 8).
- "Require confirmation when a major program consequence will result", with a tick and a cross (Track S34, page 14). An undo button is the thing a reviewer praised in a chain-building app (Track S10). The best-known app added an area eraser nine years after launch (Track S1).
- A cartoon hand that shows what to do was understood by only half the children tested, and by almost no two-year-olds (Track S35). Seven personas wished for a pointing hand. The research does not back it as the only teacher.

### A5. Speech is in the wrong places **[Founder 1]**

**What is wrong**

- **A sentence on every tap.** "Lifted off the table." on every tap of the rubber. Eight taps, eight times. The rubber is the only action with speech and no sound of its own. The switch, the teddy and the engine each say their line on every press too.
- **Every line cuts the one before.** There is no queue. No instruction is safe from a tap, the first one included.
- **The game cuts its own lines.** "Toot toot! Here comes the train!" is cut by "Lay some track first" in the same instant, or by the "stopped" line 0.45 s a square later.
- **A celebration is longer than its timer.** The lesson 2 finish is 7.93 s. The next cue starts at 7.0 s.
- **The welcome is said again on every mistake**, because the welcome and the first instruction are one line.
- **The lines are long.** The opening line is 18 words in three sentences. The free play line holds three steps. A three-year-old holds about two.
- **With the sound off, nothing teaches.** The table is a modal dialog. The game's caption bubble is behind it.
- **The toot sound and the spoken "Toot toot!" play together.**

**Evidence**

- Panel, a sentence on every tap: 10 of 30, severity 17, steps 23, 25, 26. The sound-sensitive four-year-old and the parent who wants quiet gave it 3.
- Panel, long lines: 12 of 30, severity 24. All five pre-readers.
- Panel, voice only: 6 of 30, severity 16. All six frictions of the hard-of-hearing child.
- Panel, speech as a whole: 26 of 30 raised at least one of these or the wrong-piece repeat (A6).
- Walk: steps 2, 3, 21, 23, 25, 26, 27, 31, 33, 35.
- Audit: F1 (UI 235; `src/core/lines.ts` 222). F1b (UI 230, 302, 308). V1 to V9 (UI 16, 126 to 129, 241, 244, 251, 269 to 272, 297, 353; `content/lines/train.json` 3). Clip lengths were measured: lift 1.13 s, whistle 1.93 s, route 7.93 s.
- Sim: findings 1, 11, 12. Its rules 6 to 10 would fail today.

**What good games do instead**

- "Children expect immediate feedback from their touch. Sound effects are an effective way to communicate input registration." Children "become impatient with the uninterruptible audio prompts" (Track S34, page 13).
- "Children typically do not pay attention to audio instructions alone." Put the action at the end of the sentence (Track S34, pages 12 and 13).
- Pieces land "with a woody clack" (Track S9). Every sound is made to be "heard a number of times without becoming fatiguing"; "parents shouldn't need to mute the app in a restaurant" (Track S27).
- One line when a goal starts, eight words or fewer, one idea. No words for routine touches (Learn section 6.2). These are starting numbers for play tests, not findings.
- Five of the eighteen lines (`lift`, `flip`, `clear`, `rider`, `whistle`) could each be a sound (Track, house rules section).
- A shared helper that waits for the end of a line already exists and this table does not use it (`studioVoice`, `src/ui/studioRack.ts` 25 to 53; Audit V1).

**A tension to hold.** Twelve personas listed the warm, short voice as a thing to keep. Two listed quiet free play as a thing to keep. The complaint is where and how often the voice speaks, not the voice.

### A6. The lessons break the founder's rules and stand in front of free play

**What is wrong**

- **A wrong piece only repeats the cue.** No lock-out, no teaching hint, no change on screen. There is no hint line at all in the spoken lines.
- **The answer is shown before any try.** The right square and the right rack piece glow from the first moment.
- **A lesson can be finished without choosing anything.** A tap on the glowing square lays the right piece by itself. Four taps finish lesson 1.
- **Help gives the answer outright.** It picks the right piece and flies it to the square.
- **A first instruction can be cut by any tap** (A5).
- **A right piece and a wrong piece sound the same** in a step with two gaps. Both restart the cue.
- **The next lesson, and then free play, start by themselves.** No "again", no pause to look at the finished loop.
- **A returning child lands on lesson 1.** Until both lessons are done, every visit opens there, even if she built a railway in free play last time.

**Evidence**

- Panel, the wrong piece: 21 of 30, severity 50, step 3. Eight gave it 3. Twelve wished for a wobble and a short hint. "Is it broken? Mummy, come see!"
- Panel, the flat finish: 5 of 30, severity 10, steps 8, 9, 13, 14.
- Walk: steps 2 to 5, 9 to 11, 14, 15, 34.
- Audit: R1 (UI 204, 211). R2 (UI 221; held in place by `tests/unit/trainUi.test.ts` 46 to 47). R3 (UI 241). R4 (UI 328 to 341). V5 (UI 241, 244). R7 (UI 287 to 294). D1 (`this.free = this.done >= 2`, Rules 319).
- Brief: "an instruction is heard in full the first time; a wrong answer locks out briefly and is followed by a teaching hint before any answer is shown".
- Sim: finding 12, rule 21. Whether a lesson a child can finish without picking a piece counts as "won by a coin flip" is the founder's call.

**What good games do instead**

- A three-step ladder for a wrong try: say it is not right; then restate the goal with a hint; then restate, hint and highlight the answer (Track S34, page 4). This is the founder's rule in three steps.
- A sister studio already holds the glow back until a miss (`src/ui/kitchen.ts` 71 to 72, 210 to 211).
- Gates before the fun are a top complaint about track apps: locked pieces "test the patience of toddlers who want every piece available immediately" (Track S4). Two lessons before free play is a gate of the same kind.
- A build that does not work is not a wrong answer. The train stops, the loose end glows, and that is the teaching hint (Learn section 5).

### A7. Many presses get no answer

**What is wrong**

- The first taps on the empty free table do nothing: no sound, no word, no glow. A piece must be chosen first.
- Laying and turning make one small beep and nothing else. The rubber on an empty square does nothing at all.
- For seven seconds after a lesson is finished, squares and the engine button ignore taps with nothing to show it. A tap on a square in that time says the free play welcome over the celebration.
- A press does nothing until the finger lifts. If the finger slides off the square first, nothing happens. There is no pressed look.
- A finger dragged across the table lays nothing.
- With a second finger or a resting hand on the screen, the rack goes dead.
- A drop from the rack can land on the square above the one aimed at.
- The teddy pressed with no train on the table only speaks. With the sound off it is a dead press.
- The target glow is a thin cream outline on green. The chosen piece's ring is thin.

**Evidence**

- Panel, no answer: 14 of 30, severity 29, steps 15, 16, 17, 24. Eleven wished for a sound and a small movement on every tap.
- Panel, bare free table: 3 of 30, severity 8. Panel, faint glow: 7 of 30, severity 16.
- Walk: steps 16, 17, 19, 20, 24 each show "(nothing)" said.
- Audit: L7 (UI 221 to 223, 239, 316). L8. V4 (UI 223, 226, 233). P1 (squares act on `click`, UI 176; no `:active` rule in `src/ui/train.css`). P2. P3 (`src/ui/studioRack.ts` 75 to 84). P4 (`src/ui/studioRack.ts` 59).
- Sim: findings 10, 13, 15, 16. P1, P2 and P4 are read from the code and how browsers behave. A ten-minute browser run would settle them.

**What good games do instead**

- "We recommend programming input registration upon touch rather than on lift" (Track S34, page 14). This is also the house rule: a press is a finger staying down.
- Children "use multi-touch ... unintentionally" (Track S34, page 7).
- "Items that are 'hot' need to look active and touchable", with "a strong visual highlight (typically yellow)" (Track S34, page 12).
- After 6 to 8 seconds without a touch, give "a concise suggestion for what to do next", as a glow on the next thing to touch (Track S34, pages 4 and 9).

### A8. Access is the lowest score

**What is wrong**

- **Sight.** The glow is faint. The track is tan on light green with thin brown lines. The stops and the train are emoji of the same size.
- **Hearing.** Goals, wrong tries, wins and stops are told by voice only (A5).
- **Screen reader.** Squares are named "grass 3 1". No word for which way a piece points or how a switch is set. Laying, turning and lifting say nothing. The glowing goal is not named. Forty squares are forty tab stops.
- **Calm Mode removes the ride.** The train jumps to the end of its path. Every chime rings in the same instant. The glow still pulses unless the device itself asks for less motion.
- **Hands.** A left hand covers the target on a drag. A palm rests on the corners where Back and Clear are.

**Evidence**

- Panel: access is the lowest of the six scores, 3.90. Eleven of thirty gave it 3 or less. The blind helper's average, 2.83, is the lowest on the panel.
- Audit: A1 to A7 (UI 144, 157, 204, 210, 211). C1 to C4 (UI 261 to 265, 297; `src/ui/train.css` 73; the kitchen does it right, `src/ui/kitchen.ts` 324). V9.
- Brief: "Calm Mode and reduced motion must still work"; "cleanup means improve, not remove".

**What good games do instead**

- A sister studio already names things in plain words for a screen reader: "pot 1, sunflower sprout" (`src/ui/greenhouse.ts` 105).
- A slow, even ride is calm. Soft sounds, slow motion, nothing that tires on the hundredth hearing (Track S27; Audit C1).

---

## B. What is missing for it to be a good track builder

### B1. A child's way to lay a line **[His daughter]**

**What is missing**

- **Track that joins itself as a line grows.** The auto-turn looks at one piece, once. It has no idea of the line being built and never re-fits a neighbour.
- **Drawing with a finger.** Squares hear a click only. A slide lays nothing.
- **A drag that still lands** when the finger lifts early. Today the piece goes back to the rack unless the finger is within 36 px of a square.

**Evidence**

- Founder: "My little one just covered the thing in train tracks."
- Panel: the seven-year-old gave it severity 3 ("I have to tap every square"). Four wished for pieces that land or join by themselves. Six listed tap-tap as a thing to keep. Two found a drag hard.
- Walk: steps 19 and 20 took one tap for each square.
- Audit: L3, L4, P2. Part 3: the piece table is enough to lay by path (a straight if the two sides are opposite, a curve if not), but "no such function exists". `touch-action: none` is already set (`src/ui/train.css` 28).
- Track sections 1 and 2.

**What good games do instead**

- "Tap is the most intuitive and foundational touch interaction for children." Children "love to trace and draw on screen, but sometimes have a hard time not lifting their finger. We suggest supporting partial completion" (Track S34, page 6).
- One old app turns the lines a child draws into track. A parent: "My 2/3 year old loves it. Draw your own track and watch the train go!!!" (Track S28). It is the only small-child app found that works this way.
- A puzzle game for older players lays track as the finger crosses squares. Its maker is reported to have dropped plain drag-to-place for complicated junctions (Track S29, seen as a summary only). So finger-drawing suits lines and loops and is weak for switches.
- Drag from a rack is the most common way in the apps read (Track section 1).

### B2. A home, a Go, and a train the child controls **[Founder 3]**

**What is missing**

- A place on the table where the train lives and waits. Today it is hidden until it runs.
- A Go that is not the whistle. A whistle that only toots.
- A way to choose where the train starts, to stop it, or to change its speed. The speed is fixed at 0.45 s a square.
- A ride that reads the table as it goes. Today the whole path is worked out first, so a switch thrown during a ride does nothing.

**Evidence**

- Audit: T1, T5, T6, T7, T11 (UI 14, 252, 261).
- Panel: the parent, the grandparent and the careful four-year-old could not tell which button makes the train go.
- Learn section 7: a hidden start means nothing can be predicted, and predicting the path is a skill.

**What good games do instead**

- A GO button (Track S9). A lever, with the whistle on its own cord (Track S20, S22). Hold the train to drive it (Track S23). Push the engine to start it, a hand on top to stop it (Track S33, summary only). Buttons on the engine for forward, backward and stop (Track S31).
- A reviewer's complaint where there is no control: "being able to start, stop, and change speeds of this train would be nice" (Track S10).
- Dropping a train onto the track by hand is hard for children (Track S1). A fixed home avoids it.
- "There's something about the train coming to life that just absolutely engaged them" (Track S31).

### B3. Ends that turn back, loops that keep going, loose ends that show

**What is missing**

- At a dead end the train stops and a sentence is spoken. It does not come back. Nothing points at the end.
- On a loop the train makes one lap and parks.
- The game can already count loose ends. The screen never uses it.

**Evidence**

- Audit: T4, T5, T10 (`looseEnds`, Rules 77 to 83, has no caller in `src/ui`).
- Panel: four wished to be shown where and why the train stopped. Seven wished for a real finish when the loop closes. Twelve list the train going round the closed loop as a thing to keep, eight of them children.

**What good games do instead**

- "Reach a gap and the train stops with a friendly toot and heads back." "A gentle glow hints where the track is open, a helping hand, never the answer." "Close the loop and the train goes round and round" (Track S9).
- Trains circle for as long as the child likes while she keeps building (Track S5).
- The physical toys have buffer stops, and bricks on the track that stop the train or send it back (Track S30, S33).

### B4. Places to go, friends to carry, pieces that do something

**What is missing**

- **Stations in free play.** The bakery, the cabin and the shore are lesson-only kinds. They are not on the rack, and a save drops them.
- **Riders who ride.** The riders are emoji in one line of text with the engine. Two riders push the engine a square off its place. They are forgotten when the table closes. Nobody gets on or off.
- **Wagons and cargo.** A ride is a list of squares with no distance, heading or events, so nothing can follow the engine or happen on the way.
- **Pieces that do something.** The chime rings. The cottage, the tunnel and the bridge do nothing.
- **Ground that matters.** In free play any piece goes on any ground. Track lies on the river with no bridge. The lessons teach "bridge over water, tunnel through the hill" and free play forgets it.

**Evidence**

- Panel: riders 3 of 30, severity 7. Nowhere to go 3 of 30, severity 7. Wishes: places to go (4), wagons and friends who get on and off (3). "But where did they get off? I wanted them to go to the bakery."
- Audit: T8 (UI 213; `src/ui/train.css` 64 to 71). T9. L10 (Rules 382 to 390). Part 3, "what blocks richer play" (Rules 12 to 16, 46 to 48, 121 to 148, 294).
- Art section 1: the plush cast already has seated pictures in the first download. Passengers need no new picture.

**What good games do instead**

- "Selecting the passengers, and deciding when to have them disembark, seems to be my kids' favorite part" (Track S20). Testers "enjoyed fitting as many characters as possible on the train" (Track S23).
- Cargo and cranes (Track S1, S21). Bricks and tunnels on the line that sound a horn, stop the train or send it back (Track S31, S33). Bells, level crossings, animals on the rails "for a big surprise" (Track S11, S12, S18).
- "Nothing to do but go round" is the complaint about a train app with no building and few stops (Track S19, S21).
- Block building with a goal inside a story improved spatial skills in kindergarten (Learn, Casey 2008).

### B5. Removal that cannot hurt, and work that is waiting for her

**What is missing**

- An undo. A way to wipe a row in one move. A Clear that can be taken back.
- A table she comes back to. Until both lessons are done she lands on lesson 1 (A6).
- More than one saved railway.

**Evidence**

- Audit: L8, L9, D1. Part 3 (one free table for each child, Rules 277 to 281). D3: a piece is saved as one number tied to 8 columns, with no version, so a bigger table would move every saved piece.
- Panel: 12 keep the gentle undo. 11 fear the broom. 3 found the rubber slow or sticky.

**What good games do instead**

- "Tap a piece to pop it off. No wrong moves, anything can be rebuilt." "Your child's track is saved automatically, so their railway is always waiting" (Track S9).
- Lay over a piece to replace it (Track S7). The table already does this (Walk step 18). Keep it.
- "I appreciate the undo button" (Track S10). An area eraser, added nine years after launch (Track S1). Lost worlds and one-layout limits are standing complaints (Track S1, S6).

### B6. What the rules engine can carry

**Keep** (Audit part 3; all in `src/core/lantern/train.ts`, all tested): the piece table (38 to 50), joins and loose ends (60 to 83), the switch (113 to 119), loop finding (129 to 148), save checking (283 to 303), lessons as data (160 to 240), two boards side by side (314 to 332).

**Replace or add**: the start rule, the auto-turn's scoring, and the "work it all out first" ride. A path with distance and heading. Events along it. A "lay by path" function. Open goals judged by `ride` and `looseEnds` in place of exact squares.

**The screen is a redo either way.** `src/ui/train.ts` is one 245-line function with five loose flags. It keeps its own copies of three shared helpers (Audit, small things).

---

## C. Pictures, motion and sound

The founder: "We're gonna have to re-generate some of the imaging and make it work where it does some neat things."

### C1. Flat tiles and emoji inside a painted game

**What is wrong**

- The table is flat colour squares, three-stripe rails and emoji. Its own plan asked for that. The rest of the game is soft painted toys with wood, felt and warm light.
- Every rail is cut at every square's edge, because each square is its own canvas with a 2 px gap and round corners.
- The tunnel reads as a green face with two eyes. The bridge is a flat band. The stations are a croissant, books and a shell lying on the track. Straight, bridge and chime look alike in the rack.
- The sign that opens the table is two emoji on a board.

**Evidence**

- Panel: 4 of 30, severity 10. The art director gave it 3 three times. Craft critics score craft 4.40 where every other cohort scores it 5.80 to 6.40.
- Panel, the other side: 22 of 30 list the big, clear, friendly pieces as a thing to keep. Children and parents like what is there. The critics want material and one style.
- Audit: S5, S6, R5 (UI 12, 21, 50 to 110; `src/scenes/lantern/WorldScene.ts` 265 to 289; `docs/plan/train-table.md` 24 to 25).
- Art sections 1 and 2.1 (`docs/lantern/style-bible.md` 5 to 10; `src/ui/train.css` 52 to 53, 59).

**What the research says to do instead**

- A wooden railway on a felt meadow mat, seen from above, in the materials and light of the props the game already has. The game already owns two painted toy trains to match (Art section 1).
- Rails drawn by code on one canvas with a small painted wood grain. Painted pictures only for things that stand up. Joins cannot show a seam this way and the rails cost nothing to download (Art section 2.3).
- A gate before anything else is painted: one still of code rails beside the painted props. If the rails read as drawn, fall back to two painted rail pictures (Art section 2.3).

### C2. The train is an emoji that slides **[Founder 3]**

**What is wrong**

- The engine never turns to face the way it goes. On a curve it runs to the middle of the square and turns a sharp corner, off the drawn rail.
- Riders are text beside the engine and push it off the track.
- No steam, no speed change, no braking.

**Evidence**

- Panel: 2 of 30, severity 5. The motion and sound designer gave it severity 3 and scored craft 3, the joint lowest. "The train is just sliding like a sticker, and it's looking the wrong way!"
- Walk: pictures 9, 14, 22, 28.
- Audit: T5 (UI 23 to 28, 152, 213, 263). T8.
- Art section 2.4: an engine and a wagon painted in five views on one sheet, three mirrored for the left.

### C3. Three beeps

**What is wrong**

- The table uses three sounds: one tap tone for every lay and switch, a toot, a chime. A lift has no sound. A turn sounds like a lay. The switch "clack" is a spoken sentence.
- It does not use the game's guard against notes stacking up when a child taps fast.

**Evidence**

- Panel: no answer to a press, 14 of 30 (A7). Eleven wished for a sound on every tap. "Where does the piece go click?"
- Art section 5: `src/ui/train.ts` 228, 242, 253, 265. Most sounds needed already exist in `src/core/sound.ts` and `src/core/lantern/foleyToys.ts`. Three are new: a chuff, a click-clack, a splash. `VoiceBudget` (`foleyToys.ts` 113 to 165) is not used by the table.
- A real steam hiss is not possible today: the game's sound has oscillators only, no noise source (Art section 5).

**What good games do instead**

- The same thing always makes the same sound, and every sound can be heard many times (Track S27).

### C4. The finish is flat, and the table does nothing by itself

**What is wrong**

- When the loop closes there is a spoken line over a still table. Then the next lesson starts.
- Nothing on the table answers a touch or a passing train except the chime.

**Evidence**

- Panel: 5 of 30, severity 10. Seven wished for a real finish.
- Art section 4 lists 24 "neat things" with a size for each. It says to build five first: pieces click together; the engine lives on the table and always comes back; a turn handle with a ghost preview; the tunnel and bridge do something; friends ride in wagons.

**A tension to hold.** One app celebrates a closed loop with confetti (Track S9). The learning research marks down "distracting extras: rewards, effects and sounds unrelated to the task" (Learn, Meyer 2021) and says the train's ride should be the reward. The Art list keeps to that: the loop lights up and the train laps. It also warns against building too many neat things at once.

### C5. There is no room in the first download

**What is wrong**

- The first download is 54.70 MB of a 55.00 MB limit. The 0.30 MB left is shared by code, pictures and every new recorded line (about 10 KB a clip).
- The new pictures come to about 0.66 MB in eight files. A first slice for the five first neat things is about 0.42 MB. Neither fits.
- **The brief is wrong on one point.** It says new pictures can be "fetched after install the way the painted places are". The painted places are in the first download: 11.06 MB of it. The only loading after install that exists today carries voice clips.

**Evidence**

- Art section 2.5 (`scripts/budget.mjs` 19 to 22, 38; `docs/dev.md` 392; `vite.config.ts` 119, 125; `public/sw-update.js` 178 to 260; `docs/lantern/README.md` 57). Byte figures for new pictures are estimates from files of the same kind.

**Ways through, from the research**

- Carry the train pictures on the voice clips' after-install path. About 60 lines in the service worker, plus tests. A fault there reaches every device. Until the pictures arrive the table shows a drawn version, which must be playable and must not be emoji.
- Or re-save the 26 place pictures as WebP. Two samples went from 453 KB to 169 KB and from 337 KB to 116 KB. If the rest shrink alike, 6 to 7 MB of room opens and the train pictures can simply ship. Nobody has looked at the re-saved pictures for quality.
- The store apps carry the whole build and are not affected.

---

## D. Learning

The founder: "look into how to build some train tracks, what skill sets we need, what we could do that are useful and usable on this."

### D1. The table feeds no skill and keeps no record

**What is missing**

- The table is a studio, not one of the game's 118 game kinds. It saves the child's table and nothing else. Its plan said to keep "the learning graph unchanged".
- A parent or teacher cannot see what was practised or what comes next.

**Evidence**

- Learn section 8.1 (`src/core/skills.ts` 141 to 262; UI 217; `docs/plan/train-table.md` 3 to 4).
- Panel: the home-schooling parent gave it 3 twice. The teacher: "I can't tell the parents what it teaches."

**What the research says**

- Four existing skills fit well: `planning` ("Plans a path"), `position` ("Follows position words"), `spatial` ("Fits pieces together"), `directions`. `count`, `compare` and `measure` fit in a lighter way. No game has `position` as its main skill today (Learn section 8.2).
- The suggestion is `planning` first and `position` second, because what the game can observe is whether the train got there (Learn section 8.3).
- Free play should never record a round (Learn section 5).
- A game registered as a build or puzzle kind does not show in the Math trails (Learn section 8.4).

### D2. Two fixed lessons, each with one right answer, before play

**What is wrong**

- A lesson step is a list of exact squares and exact pieces. The child never chooses which piece or why.
- There are two lessons, always the same. Then they are over.
- They must both be done before free play first opens by itself.

**Evidence**

- Audit: R6 (Rules 160 to 170, 186 to 242). Learn section 7 (`docs/plan/train-table.md` 14 to 16).
- Panel: the learning designer ("this is following instructions, not a choice"), the home-schooling parent ("after two lessons I'm in an empty sandbox").
- Panel, the other side: 12 list the lessons as a thing to keep. One clear goal at a time, in a sound order. Four of five grown-ups.

**What the research says**

- Guided play means a clear goal, real choice for the child, and light help. It beat free play on spatial words and beat direct teaching on early maths and shape knowledge (Learn section 2.2, Skene 2022; the authors urge caution, few studies).
- English early years guidance names the toy: "Provide complex train tracks, with loops and bridges" (Learn section 2.1).
- A ladder of twelve short goals is set out, from "Fill the gap" at three to "Visit every stop and come home" at six and up. From the fifth rung there is more than one right answer. The train's ride is the only marking. Rungs 1 to 4 and the switch already exist in today's lessons (Learn section 5).
- Free building first and always, with goals offered inside it (Learn section 1).

### D3. The right words at the wrong moments

**What is wrong**

- **Nothing is said during the ride.** The moment the train goes over the bridge or through the tunnel is the best moment for a position word. Walk steps 9, 14, 22 and 28 all show "(nothing)".
- **Left and right for every age, with no arrow.** "Here the track turns right." "Tap the switch so the track turns left." Children name left and right reliably at about seven.
- **Praise about the child** in place of a comment about the track: "You are a real track builder!"
- **Nothing is counted.**

**Evidence**

- Learn sections 6.1 and 9 (`content/lines/train.json` 4, 9, 11). Panel: the teacher and the learning designer, 2 of 30, severity 6. Three wished for position words, counting and a ladder.

**What the research says**

- Children who hear and use more spatial words do better on spatial tasks later (Learn, Pruden 2011). With three-year-olds, spatial word feedback on a tablet improved shape identification as well as real objects did; transfer to general maths was weak (Learn, Bower 2025).
- Say the word with the event: "over" as the wheels reach the bridge. One position word for each ride event, and not the same word twice in a row (Learn section 6).
- Feedback that explains is rare in preschool apps. Praise is common (Learn, Callaghan 2018).
- Do not count every piece in free play. It becomes the same noise as "Lifted off the table" (Learn section 7).

### D4. The switch is a repair, not a choice

**What is wrong**

- Lesson 2 brings in the switch as "Uh oh, dead end, tap the switch". There is no second place to choose.
- A tap on a switch flips it, unless the switch is the chosen piece, when the tap turns it. Two meanings for one tap on one piece.

**Evidence**

- Panel: the learning designer gave it 3. The rule tester lists the switch as the one real rule taught.
- Audit: UI 220, 225 to 231. T6.
- Track section 3: trains that take the wrong way at switches are a standing complaint about the best-known app (Track S1).

**What the research says**

- A Y-shaped track is an "if, then" choice in early coding lessons (Learn section 2.1).
- A single switch has two positions. Flipping one must never be scored as an answer. It is discovery. Scoring starts where the child has three or more options, or has to build (Learn section 5; the founder's rule on coin flips).

### D5. How far the claim goes

- No study found tests toy train play itself against a maths outcome. The case rests on block play, puzzle play and spatial training, which are close but not the same (Learn section 10).
- The honest claim is "builds spatial words and route thinking", not "improves maths".
- What to keep, because it is already right: no fail screen, no timer, no stars or coins, free play not scored, auto-turn for the youngest, the table saved (Learn sections 7 and 9).

---

## E. Testing and tools

### E1. No tool that plays like a child looks inside the table

**What is wrong**

- The tap sweep taps the sign that opens the table, sees that something happened, and leaves. It reports one working tap.
- The guess sweep, the scribble sweep, the motion sweep, the layout sweep, the how-to sweep and the tester walk know only the canvas games. The table is a page dialog.
- The same is true of all 17 page dialogs. Nine of them share the tap-or-drag rack. No tool presses it.
- The deep dive that made the guess and scribble sweeps left the studios out on purpose.

**Evidence**

- Sim sections 2 and 3 (`tools/taps/screens.mjs` 251 to 306; `tools/taps/sweep.mjs` 136, 466 to 468; `.pHive/epics/games-deep-dive/docs/design-discussion.md` 52).

### E2. The tests pass while the faults stand

**What is wrong**

- The tests follow the right path with one-frame taps. None taps as a child does.
- Not tested: the train moving on a line of track; the auto-turn at the table edge or along a row; whether a tap can reach a square; how many times a line is said; a clip's length against its timer; taps during the celebration; a held press, a slide, two fingers, a double tap; Calm Mode as its own case; the founder's rules.
- **Two tests hold faults in place** and will need changing: `tests/unit/trainUi.test.ts` 46 to 47 (a tap on the glowing gap lays the answer) and 65 (the whistle on one piece ends in the "stuck" line).
- The dialog test forces Calm Mode, so the ride with motion on is never run.

**Evidence**

- Audit part 4. Sim finding 17.

### E3. The table gives a tool nothing to read

**What is missing**

- A log of which line was spoken, when it began and when it ended. Today tools count sound starts by kind, or keep the text with no time. This is the main gap for the founder's first complaint.
- State on the dialog: the mode, the chosen piece, the turn of each piece, the side of each switch, the ride's path and end, the seven-second lock.
- A way to open the table in a chosen state (lesson 1, lesson 2, free and empty, free and full). There is no hook for studios like the one for games.
- A trap for the tap sweep: the table sets every square's attributes again on every draw, so any tap that redraws would read as "something changed" (read from the code, not run).

**Evidence**

- Sim sections 4 and 7 (`src/main.ts` 175 to 190, 593; `src/core/lines.ts` 259 to 268; UI 203 to 212; `tools/taps/probe.mjs` 27 to 77).

### E4. A child-at-the-table check would have caught all five

**What the research proposes**

- Three layers, cheapest first: the rules alone in Node (seconds), the dialog in a bare page (under a second), a real finger in a browser at three window sizes (minutes).
- Twelve made-up children, among them one who covers the table, one who lays rows, one who taps twice, one who mashes a button, one who slides, one who rests a hand.
- Twenty-seven rules with a pass and a fail each. By the code and the Walk, sixteen are marked as failing today and two more as probably failing.
- Each of the founder's faults is caught by at least one rule. Seven rules need no browser and could run on every pull request.
- An exact list of known failures, as the guess and scribble sweeps keep. The redo removes them line by line.

**Evidence**

- Sim section 6. The numbers in its rules are first guesses to tune.

### E5. The same faults sit in the sister studios

**What is wrong**

- The rainbow and clipboard pair is in 17 studio files, each written by hand. There is no shared bar.
- A spoken line on every tap, lines that cut each other, a wrong answer that only repeats the cue, a Clear with no way back, and presses that act on lift are in all four studios read (train, greenhouse, band jam, kitchen).
- Two studios ask questions with two answers, so a guess wins half the time. The train table does not.
- The rack's drop rule picks by side-to-side distance only. It is harmless in a single row and bites here, the only grid.

**Evidence**

- Audit part 5. Only four of the 17 studios were read in full.

**What follows.** A fix for the rainbow, the voice rules and the press rule belongs in one shared helper, not in this table alone. The sisters also do things right that this table should take: lines that wait for the end of the line before, the glow held until a miss, a `calm` class on the dialog, plain names for a screen reader.

### E6. Most of the tool code can be shared

- Of about 8,200 lines of tool code, about 3,100 are general, about 1,200 know the game engine but not this game, and about 3,900 are this game's own (Sim section 8, a rough count).
- The proposed order: build the table check in this repository first, because the redo needs it now. Then move the general files out with no change in behaviour. Then split the mixed files. Write the skill last (Sim section 8.5).
- This matches the founder's standing rule to pull repeated work into documented tools.

### E7. Corrections to earlier notes

- **Walk step 20** says the game turned laid pieces as neighbours arrived. It did not (A3).
- **The brief** says painted places are fetched after install. They are in the first download (C5).
- **A held-press sweep does not exist.** There is one helper, `holdDesign` (`tests/e2e/helpers.ts` 14 to 28), and no tool or story file. It is backlog t-105, not built (Sim section 1).
- **The Track report** repeats the walk-through's "turned by the game" note and says it did not run the game to check. The Audit and the Sim both read the code and agree the note is wrong.

---

## Open choices for the designer

Each gives the options and what the evidence favours. None is decided here.

### 1. How a piece is laid

| Option | For | Against |
|---|---|---|
| Tap-tap, as today | Every three-year-old can tap. Six personas list it as a keep. | One tap a square. Nothing happens until a piece is chosen. |
| Tap-tap with a piece already chosen | Removes the dead first tap (Audit L7). Small. | Still one tap a square. |
| Drag from the rack | The most common way in the apps read. | Many two-year-olds and some three-year-olds struggle. Two personas found it hard. Must land when the finger lifts early. |
| Finger-drawing across squares | It is what the founder's daughter was trying to do. A parent of a two-to-three-year-old praised it. Lays curves by itself. | Weak for switches and special pieces. Needs a "lay by path" rule that does not exist. |
| Tap to extend the line | One app does it. No aiming. | No free placement. |

**The evidence favours** tap as the floor, counted when the finger lands, with finger-drawing as a second way for plain track and the rack for special pieces. Whatever is chosen, a tap on a square needs one meaning (choice 3).

### 2. Whether turning exists at all

| Option | For | Against |
|---|---|---|
| Keep tap-again, and show it | "Cleanup means improve, not remove." Turning is a named skill from four up. | Tap-again collides with a double tap. Seven wished for the turn to be shown. |
| No turning: each direction is its own piece | Two apps do it. No hidden rule. | Six pieces in the rack where two were. A reviewer's complaint: "you have to select the particular shape you need". Removes a feature. |
| The game picks the shape and re-fits neighbours | One app does it. The plan promised "a three-year-old never has to rotate". The rule is nearly there. | Older children lose the turning skill unless it stays visible. |
| A turn handle on the piece just laid | Art neat thing 4, sized small. The mark is the cue. | No source found an app for this age that has one. |
| By age: auto for the youngest, a visible turn for five and up | Fits both the plan and the learning research. | Two behaviours to build and test. |

**The evidence favours** making turning rarely needed (auto-turn that follows the line and re-fits loose neighbours) and showing it where it remains. It is against a separate turn tool that must be chosen first, and against any rule a double tap can trip.

### 3. What one tap on a laid piece means

Today it can turn, replace or flip. One app uses the tap to pop the piece off, so it cannot also turn. A switch needs a tap to flip.

**The evidence favours** one meaning for each thing: the lever is what flips a switch, and it always flips. Whether a tap on plain track turns it, lifts it or does nothing is open, and depends on choices 2 and 7.

### 4. What the buttons are

- **Which exist.** Today: Back, Repeat, Mode, Help, Whistle, Passenger, Clear. The research would move some onto the table itself: press the engine to go, riders waiting at a station, the narrator or a small speaker for "say it again", a glow after a pause in place of a Help button, and no mode button for the child.
- **What they show.** Plain pictures of the thing itself with no decoration. The most basic action the biggest.
- **Words under the pictures.** Sixteen personas asked for labels or bigger, clearer buttons. Words may be added. Nothing may depend on reading. This is the Track report's own suggestion, not something a source says.
- **Where Clear and Back sit.** Away from corners and from each other, or guarded.
- **This table or all 17.** The rainbow pair is in 17 studios. A shared bar fixes it once.

**The evidence favours** fewer controls, the thing itself as the control where it can be, and one shared bar for the studios. The symbols study is against a decorated picture for an abstract idea and against a cartoon hand as the only teacher.

### 5. How the train starts, and where

| Option | For | Against |
|---|---|---|
| One Go button | Standard, clear. | A control apart from the train. |
| Press the engine where it stands | How the physical toys work. The control and the thing are one. | The engine must be on the table and big enough to press. |
| Both | Covers the grown-up and the child. | Two ways to do one thing. |
| The train never stops: it follows the track as it is made | One app for younger children does it. Eight personas wished for it, four of five pre-readers. | Nothing to "send". Needs a ride that reads the table as it goes. |

Where it starts: a shed that is always on the table; the last piece laid; a piece the child taps; or the train dropped by hand (hard for children).

**The evidence favours** a home on the table the child can see, a Go that is separate from the whistle, and a whistle that only toots. Whether the train also runs by itself as she builds is the open part.

### 6. What happens at a loose end, and on a loop

- Loose end: stop with a sentence (today); toot, pause, roll back home, and glow the end; shuttle back and forth; a buffer piece she can lay.
- Loop: one lap and park (today); keep going until she stops it or builds something new.

**The evidence favours** the train turning back with a toot, the loose end glowing, and a loop that keeps going. No spoken line after the first time.

### 7. Clear, the rubber, and undo

- Clear: an undo that brings the table back; a picture confirm with a tick and a cross; a held press; move it away.
- The rubber: keep it one tap a piece; let it wipe along a slide; tap or drag a piece off with no tool at all.

**The evidence favours** an undo over a question, since a three-year-old may not understand a question. It favours a sound, not a sentence, for every removal. Ten personas asked for an ask or an undo.

### 8. Lessons and free play: which comes first, and how a wrong try is met

- Order: lessons first (today); free play first with goals offered inside it; lessons as picture cards she can pick.
- A returning child: open on her railway whenever the table holds pieces, or on the last mode used.
- A wrong try: the founder's rule is fixed (a short lock-out, then a teaching hint, then the answer). What the hint is for each step is open. Each needs a recorded line.
- The glow: shown from the start (today) or held until a miss, as the kitchen does.
- A tap on the glowing square that lays the answer by itself: keep or drop. Whether that counts as "won by a coin flip" is the founder's call.
- How many goals: today's two, or a ladder of twelve with open answers from the fifth.

**The evidence favours** free building first and always, goals inside it, the train's ride as the only marking, and the glow held until a miss. The lessons stay: twelve personas value them.

### 9. What is spoken and what is a sound

- Which of the eighteen lines stay as speech. The research would make five of them sounds.
- Whether the game says a position word during the ride ("over", "through"), and how often.
- Whether left and right are said at all below rung 10, and with what arrow.
- How a first instruction is protected from a tap, and when a line may be cut after that.
- Whether the words also show on screen inside the dialog.
- Every new line must be recorded in the narrator's voice. Each clip is about 10 KB of a first download with 0.30 MB to spare.

**The evidence favours** sounds for small actions, about twenty short lines for goals, one word for each ride event, and a first instruction that cannot be cut. A parent who wants quiet and a child who needs spatial words pull opposite ways here. The numbers need a play test.

### 10. The layout

- Where the rack goes: below a table that ends above it; down one side; on its own strip.
- How big the table is. With the small fix, 8 by 5 gives squares near 100 px at 1180 by 820 and near 90 px at 1024 by 768. The rule is 88 px.
- The phone in landscape: a side rack, a table that pans, a smaller table, or both.
- Left and right swapped for a left hand (one persona).
- Before any change of table size, the save needs a version or a column-and-row form (Audit D3).

**The evidence favours** nothing active on the bottom edge or over the play area. The phone has no easy answer in the research.

### 11. The look, and how the pictures reach the device

- Rails: drawn by code with a painted grain; one painted picture for each piece and turn; a painted sheet turned by code.
- The engine: five painted views, or three with a hop at each quarter turn.
- Delivery: an after-install path built on the voice clips' path; re-saving the place pictures as WebP to make room; raising the 55 MB limit, which only the founder can do.
- Whether buildings and trees stand up and overlap the square behind, and how taps pass through them.

**The evidence favours** code rails with a painted skin and painted things on top, proved by one still before more is painted. The look key is the founder's gate. Delivery is not settled: one route changes the service worker for every device, the other has not been looked at for quality.

### 12. Stations, riders and the ground in free play

- Stations: pieces on the rack; fixed on the table from the start; lesson-only as today.
- Riders: on the engine as today; in wagons; waiting at a station and seen aboard. The seated plush pictures already ship.
- Cargo: sized large. Later.
- Ground: it matters (a straight laid on water becomes a bridge by itself) or the free table has no river.
- Which neat things first. The Art report names five and warns against more at once.

**The evidence favours** passengers the child chooses and sees aboard, since parents report that as the favourite part, and a table where the tunnel and bridge do something.

### 13. Whether the table joins the learning graph

- Stay a studio that records nothing, or register as a game kind with skills.
- If it joins: `planning` first and `position` second, or the ladder split into two or three kinds so `spatial` and `directions` can be listed too.
- What counts as a round. Free play never does.

**The evidence favours** recording the guided goals only, with `planning` as the main skill. It is clear that the honest claim is spatial words and route thinking.

### 14. What gets tested, and how wide the fix goes

- Build the child-at-the-table check before the redo, with it, or after.
- Add the test-only hooks to the game (a speech log, a studio hook, state on the dialog) or keep the tools outside.
- Fix the shared faults (the rainbow, speech on every tap, press on lift, Clear with no way back) for this table alone or in a shared helper for all 17 studios.
- When to move the general tool code to a shared repository.

**The evidence favours** building the check first in this repository with an exact list of today's failures, so the redo can be seen to remove them. It favours shared helpers for the shared faults.

---

## What is still not known

- Whether a held press, a sliding finger and a resting hand fail as the code suggests. A ten-minute browser run would settle it (Audit P1, P2, P4; Sim rules 12 to 14).
- How the leading apps really place and turn a piece, and whether any shows a ghost preview or a turn handle. About an hour of hands-on play with three apps would settle it (Track, "What is still unknown").
- Whether code-drawn rails read as painted beside the game's props. One still would show it (Art section 2.3).
- Whether the WebP copies of the place pictures are good enough to ship (Art section 2.5).
- How long a small child's press lasts on this game and how far it slides. Nobody has measured a real child on this tablet (Sim section 9).
- The speech limits (eight words, one word a ride event) are starting points for play tests, not findings (Learn section 10).
- No real child has played any of this. The panel is made up, and the founder's daughter is one child.
