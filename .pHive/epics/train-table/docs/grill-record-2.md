# Grill Record — train-table

**round_number:** 2
**unresolved_count:** 41

## Summary

- Draft 2 answers 21 of round 1's findings and partly answers 14; none is left wholly unanswered. Round 1 holds 35 numbered findings (V1 to P6), not 34; all 35 are judged.
- Part B has 27 new findings. Six of the "partly" lines are carried in full by a new finding (listed in Notes), so the distinct open items are 35.
- **Her old railway.** The save migration pins every old piece, so the one saved table we know of (the founder's daughter's fence of unjoined track) can never be re-fitted.
- **Room.** All 18 train clips are in the later download today, so retiring six frees nothing in the first download and the two new clips add to it.
- **The save.** The "new key" does not fit a save that is one JSON value which older builds rewrite from the fields they know.
- **The press table.** It collides with itself at the end of her line, on special pieces, and on which track gets the train.
- **Lessons.** They are said to "stay as they are", but they have no shed, no stated hand, and stops drawn only as emoji.
- **Gates.** Several of the 27 rules contradict the design as written, and the emulator gate has no pass rule.
- **Method.** "Draft" is `.pHive/epics/train-table/docs/design-discussion.md`; paths are relative to the checkout. Nothing was changed, built or tested. One read-only script hashed the 18 lines' words against the two later-clip lists.

## Round 1 findings: status

- V1: answered.
- V2: partly — the shed (square, exit side), a friend, the held item ("a little bigger") and a lesson square have no size; the caption's "as today" is not inside the dialog today.
- H1: partly — squares recomputed correctly; the words under buttons, any mat rim and the rack column are in no sum (new H4).
- H2: answered (moved out of the floor with question 5; see new P4).
- H3: partly — no itemised list; the new code is unmeasured; whose claim on the 0.30 MB comes first is unsaid; the 54.90 MB stop is not in `scripts/budget.mjs` (line 20 is 55 MiB only).
- H4: answered.
- H5: answered.
- H6: answered (see new H7 on the half day).
- H7: partly — the plan-if-unmerged is given, but the save shape and the rules it leaves are deferred to story 1 although `feat/train-first-aid` now holds a readable commit (8ca7852b). That commit adds no save field and changes no line in `train.json`. It makes Undo the Clear button for eight seconds and always shows a word under each button. The draft's "first aid's fields" and "Undo: new (first aid adds it)" do not match it.
- H8: partly — each load case is named; where "lessons done" lives is unsaid; the older-build claim does not hold against `src/core/progress.ts` (new H3).
- H9: answered (nothing records at the floor).
- H10: partly — the design sits in one risk row; no story and no gate carries it; none of the 27 rules checks a screen reader or keys.
- T1: answered.
- T2: partly — the table covers free play only; a press in a lesson is unsaid (new H6).
- T3: partly — answered for plain track; special pieces have no turn in the table (new T3).
- T4: answered.
- T5: partly — unsaid for Calm Mode: the first free run, the faint turn line, the sweep, the door. A line of four or more squares still shuttles until GO with a click-clack on every square; only the loose-end toot is limited. The change to Calm's jump (`docs/plan/train-table.md` 22–23) is not in section 0.
- T6: answered (see new T2 for the reverse case).
- T7: partly — track along the river or turning on it is still unsaid. The section 2 picture itself draws a curve and an upright piece in the river column (draft lines 57–59). Corner hill square 32 can only hold a tunnel with one end off the table (`train.ts` 41, 256).
- T8: answered (see new T10).
- T9: answered.
- T10: partly — Back and GO sit in the two top corners; the rubber is the bottom rack item, in the hand-side bottom corner; the table's bottom row acts on landing 25 to 49 px above the dialog's edge; palms are ignored only if the device reports a width (new H5).
- C1: partly — the list exists and is not whole (new C1).
- C2: answered for the bar; whether the rack and the turn mark act on landing or on a tap is unsaid.
- C3: answered (goal lines moved out; the claim about the floor's lines is new H2).
- C4: answered (goals moved out; the ladder as now applied to the lessons is new C2).
- C5: answered.
- C6: answered by deferral; section 9 says "priced" and no days or bytes are given.
- C7: partly — 17 files carry the rainbow pair (`research/code-audit.md` 294). Four, nine and the train make 14; picnic, clinic and salon are in neither list. `CLOSED_STUDIOS` holds eight (`src/core/lantern/studios.ts` 11). The mode button's new picture is not named.
- P1: answered.
- P2: partly — a date and a cut order after the floor are given; what ships if the seven floor stories are not done on 2027-01-08 is unsaid (new P1).
- P3: answered.
- P4: answered.
- P5: answered (see new P1 on "the five").
- P6: answered.

## Vocabulary mismatches

**V1. Is a bridge the river made "plain track" or "a special piece"?**
- Draft 3.2: the press table has rows "Plain track" and "A special piece"; "Track laid on a river square becomes a bridge"; "Drawing never starts from a special piece."
- Evidence: the terms list defines Track as "the plain rail piece" and lists Bridge among rack items with "no job; a tap wobbles them". The river is all of column 4 and the hill two squares (`src/core/lantern/train.ts` 256).
- Why it matters: every row she draws crosses the river. If the result is a special piece, it shows no turn mark and no line can be drawn on from it.
- Which row of the press table does a river-made bridge or hill-made tunnel fall in?

**V2. Names that no longer match what is built.**
- Draft 3.4: a "Goals" button opens "My railway, Lesson 1, Lesson 2". Section 2: "Goal: a new guided task; these come after the floor", with a "Goal card" sized in the table.
- Section 2 says the piece table gains "a station in free play"; the rack has no station and 3.5 makes "the cottage" the stop.
- "Pinned" is used in 3.2 and 3.7 with no picture; nothing on screen shows a pin.
- The Table row gives 1044 by 700 and 888 by 648; eight by five squares of 130 and 110 are 1040 by 650 and 880 by 550. The picture draws four rows.
- Section 8 says "Five more come after it (3.9)"; 3.9 lists four.
- Why it matters: the founder's rule is terms defined once with a picture and sizes.
- What is on the Goals button at the floor, is there a station piece, and what does a pinned piece look like?

## Hidden assumptions

**H1. The migration pins her whole old railway.**
- Draft 3.7: "straight and curve become pinned track of the same shape". 3.2: "A piece she has turned is pinned: re-fitting never changes it again."
- Evidence: an old row is eight upright pieces, none joined; with 37 pieces the train moved two squares (`findings.md` 87, 91). Pieces are saved by kind and turn (`train.ts` 348–356).
- Evidence: first aid's `settle` turns loose pieces to join a newcomer (branch commit 8ca7852b). The redo would not.
- Evidence: on a full table there is no empty square; a press on track only wobbles it; the free run needs "three joined pieces".
- Why it matters: his daughter is the one child with a saved table, and it is that fence. The redo's promise fails for her on the first open.
- After the first load of an old table, which pieces may the game re-fit, and what does GO do on a full table of unjoined pinned pieces?

**H2. The train's clips are not in the first download, so the room sums are wrong.**
- Draft 3.6: "Their clips leave the first download." Section 5: "retires six spoken clips (about 60 KB) and adds two (about 20 KB)". Section 9, C3: "The floor's lines are all first-download."
- Evidence: all 18 lines' clips are in `content/voice-later.json` and on `content/voice-later-kept.json`. The hash is of the line's words (`src/core/voicePack.ts` 82–91); for example `free` is d54537fc (26,284 bytes) and `help` is 53b1c8d4 (25,728 bytes). The six retired total 59,401 bytes of the later download.
- Evidence: the kept list "may only get shorter" and a studio line counts as level 0 (`docs/dev.md` 384; `tests/unit/lineLevels.test.ts` 198–206). Two rewritten lines have new words, so new clips, and those must go in the first download.
- Why it matters: the floor adds to a first download with 0.30 MB spare and already owed. The ten kept lines are still spoken by the device in a fresh install's first minute.
- Where do the two new clips go, how many bytes do they add to the first download, and what shrinks to pay for them?

**H3. A "new key" does not fit how the save is kept.**
- Draft 3.7: "saved under a new key ... The old key is left alone, so an older build in the field still reads its own table." Section 4: "the old save is never written".
- Evidence: the train save is one field of a child inside the single value `kla.progress` (`src/core/progress.ts` 53, 159). `parseChild` rebuilds a child from the fields it knows (446–473), so an older build drops an unknown field at its next save.
- Evidence: a storage key of its own is not in the grown-ups' copy or the tablet backup (`src/core/progressCopy.ts`, `COPY_KEYS`; `src/core/backupMirror.ts` 38).
- Evidence: unsaid: what "the first time" means once the field has been dropped and comes back; which build's table wins when she plays on both; where "lessons done" and the 20-step undo are kept; how the undo list is bounded (`docs/plan/train-table.md` 17).
- Why it matters: "her railway is waiting" breaks silently, and the copy between web and store apps is how a family moves it (`docs/decisions.md` 157).
- Is the new key a field of the child or its own storage key, and what does she see after a day on an older store build and a return to the web?

**H4. The rack column and the window height are in no sum.**
- Draft section 2: "Rack: one column of seven items ... each item 88 high"; "Both clear the 88 px rule with room."
- Evidence: seven items are 616 px. At 1024 by 768 the column has 648 px: 32 px for six gaps and for the held item to be "raised, ringed and a little bigger". Today's gap is 10 px and the raise 6 px plus a 6 px ring (`src/ui/train.css` 15, 36).
- Evidence: the column needs a window at least 736 px high. Today's dialog uses `98dvh` because the height moves with browser bars (`train.css` 3). No sum allows for browser bars or safe-area insets.
- Evidence: GO is 120 wide over a 104 px rack and sits in the hand-side top corner. For a left hand "the rack and GO swap sides", which puts GO beside Back unless the whole bar mirrors.
- Evidence: the words under the pictures are inside an 88 px bar with 88 px buttons, in no sum.
- Why it matters: the brief's target is "1180 by 820 and smaller", and the rack fails before the squares do.
- What is the rack's height sum at 1024 by 768 and in a browser with its bars showing, and where does each bar button sit for a left hand?

**H5. The palm rule rests on a number no device has been shown to give.**
- Draft 3.2: "A contact wider than a finger (start: 35 px) is ignored." Section 6: settled "by measuring in story 1".
- Evidence: the finger part runs in "a real browser" at set window sizes (3.1), where the test itself sets a touch's size. The research names a palm only as a made-up child (`research/toddler-sim-cover.md` 221) and has no line on contact width.
- Evidence: "A finger that stays still for 600 ms is 'resting' and is ignored from then on" also drops a child who lands, looks, then drags. The check's own held press is 600 ms.
- Why it matters: where no width is reported, every palm is a finger, and squares act on landing.
- Which target tablets report a contact's width to the page, what does a palm do on one that does not, and does the 600 ms rest apply to the bar and the rack?

**H6. "The two lessons stay as they are" is not possible under the new rules.**
- Draft 3.5: "their pieces, their seven steps, their spoken cues, their glow". 3.4: "The engine stands in its shed from the start." 3.7: "No emoji ... a block-built shed and cottage."
- Evidence: lesson mats are 6 by 4 with no shed; the train starts at the bakery (`train.ts` 151–153, 186–240).
- Evidence: today nothing is in hand in a lesson and the hand is emptied after each lay (`src/ui/train.ts` 118, 239). 3.2 is titled "in free play" and the lesson rack has no Track.
- Evidence: Passenger, Clear and the rubber are hidden in lessons (`src/ui/train.ts` 194); the new bar shows Friends, Undo, New table and GO with no lesson rule.
- Evidence: the bakery, cabin, shore and bell are emoji (`src/ui/train.ts` 12). No story draws them.
- Why it matters: lesson 2's finish line names three stops she must be able to see.
- In a lesson, where does the engine stand, what is in her hand, what do GO, Friends, Undo and New table do, what does a press on a square that is not the gap do, and what do the three stops look like?

**H7. The studio hold is priced at half a day with nowhere to keep "heard".**
- Draft 3.6: "taps on the table wait until it ends ... About half a day." Section 5: "'heard' are per child".
- Evidence: the games' holding is done by `ActivityScene` (`src/core/listen.ts` 15). `progress.ts` has no field for lines heard, only `seenTutorials` (243).
- Evidence: an 18-word cue is capped at 10.1 s by `sayingTime` (`listen.ts` 38–41). The check's rules 3 and 11 want an answer to every press within 1 s (`toddler-sim-cover.md` 236, 257). The draft does not say what a waiting press does.
- Why it matters: on her first visit, the table she came to cover ignores her for the length of a sentence.
- Where is "heard" kept, what does a press do while it waits, and how long is the longest wait?

**H8. The caption bubble cannot be seen over the table today.**
- Draft 3.6 and section 2: "Captions use the game's own caption bubble"; "floating over the mat's lower edge ... as today".
- Evidence: the bubble is a page layer behind the modal dialog (`research/code-audit.md` 114; `findings.md` 204). Its box is the top bar's middle, 16 to 120 px down (`src/core/captions.ts` 29).
- Why it matters: "the table works with the sound off" depends on it; over the mat's lower edge it covers the bottom row while a line is said.
- Which story moves the bubble into the dialog, and what does it cover?

## Unresolved tensions

**T1. The end of her line is the place she presses most, and four rules take the press.**
- Draft 3.2: plain track "wobbles and its turn mark shows"; drawing starts when a finger "lands on an empty square or on plain track". 3.4: "It parks where it stops"; the standing engine: "the train goes".
- Evidence, all from the draft's own rules:
  - the mark is an 88 px button over a 110 px square for four seconds, so a second go at the same piece lands on the mark and no draw starts;
  - a parked engine's "press area is its square", and drawing never starts from the engine;
  - a river-made bridge may be a special piece (V1);
  - a 600 ms pause makes the finger "resting".
- Why it matters: going on from where the line stopped is how a child covers a table.
- What happens when her finger lands on the last piece and slides on, in each of the four cases?

**T2. The longest-track rule against the track she is looking at.**
- Draft 3.4: "If the track under the engine leads at least three squares, it runs there. If not, it goes to the longest joined track."
- Evidence: four thresholds are in play: "three joined pieces", "at least three squares", "shorter than four squares", and "under three squares" (section 9).
- Evidence: an engine parked on a four-square line never leaves for a new twelve-square loop; that is "Only one track ever gets a train" (`findings.md` 89). Only New table moves it; the shed only toots.
- Evidence: "Presses within half a square of the moving engine count as the engine", so round a small loop a band two squares wide toots instead of laying, while 3.4 says she can lay ahead of it.
- Evidence: unsaid: what the engine does when its own square is lifted or undone, and how length is counted through a switch.
- Why it matters: the promise is that the train runs on what she just built.
- With the engine on a four-square line and a new loop beside it, what does GO do, and how does she move the train without sweeping the table?

**T3. Special pieces lose their turn, and one cell lays a straight piece on a curve.**
- Draft 3.2: holding a special piece on plain track, "the piece takes the track's place and direction"; on the same kind, "its job". "Turning stays for every piece, at any time." 3.8: "Kept exactly: ... laying one piece over another, turning any piece".
- Evidence: bridge, tunnel and chime are straight only and a cottage has no ends (`train.ts` 39–49); the draft adds "no new shapes".
- Evidence: today a same-piece tap turns any piece and Track over a special piece replaces it (`train.ts` 382–390). In the table no special piece ever shows a mark, and Track on a special piece "does its one job".
- Why it matters: turning was the founder's second complaint; a cottage pressed onto her line cuts it.
- How is a switch, bridge or chime turned, what does a bridge pressed onto a curve become, and what does a cottage on track do to the line?

**T4. Slow repeat taps still turn a piece and pin it.**
- Draft 3.2: the mark "cannot show sooner than 600 ms"; "a second tap inside 400 ms of the first is swallowed".
- Evidence: with taps at 0, 500, 1000 and 1500 ms, the third shows the mark and the fourth lands on it (64% of a 110 px square) and turns the piece. The check's rule 15 covers 400 ms only (`toddler-sim-cover.md` 263). Children tap "multiple times" (`findings.md` 159).
- Evidence: unsaid: whether the swallow is per square (if not, a fast row loses every other piece), whether Undo of a turn unpins, and how a pin is undone.
- Why it matters: "nothing she presses is ... a mistake".
- What do taps three and four on one square do, and is the 400 ms swallow per square?

**T5. The rubber drops out of her hand by a timer.**
- Draft 3.2: "The rubber stays held until ... six seconds pass with no rub."
- Evidence: a tool that changes with no press is today's fault (`findings.md` 116, 145). After six seconds her rub lays track; within six her lay "puffs".
- Why it matters: the only sign is a ring in the rack, away from where she is looking.
- What on the table shows the hand changed back?

**T6. "Dragging from the rack still works as today" beside a table 8 px away.**
- Draft 3.2 and section 2.
- Evidence: a press that moves 32 px is a drag, and a drop counts up to 36 px outside a square (`src/ui/studioRack.ts` 74–85). A smeared press on a rack item, lifted in its table-side 28 px, lays that item in the last column. For the Rubber, it lifts a piece. `findings.md` 117 and 267 name both faults today.
- Why it matters: this is the rack-over-the-table fault moved to the side.
- What does a 40 px smear on the Rubber do?

**T7. The first free run against "starting it is hers".**
- Draft 3.4: "The first time in a visit that three joined pieces lie on the table, the engine toots and makes one run by itself ... a quiet house stays quiet."
- Evidence: a returning child's railway has three joined pieces as the table opens, so it runs on every visit, at once. Section 4's Calm row gives it no form. It can start while her finger is drawing.
- Why it matters: the brief names the sound-sensitive child and Calm Mode.
- Does the free run happen on every visit, in Calm Mode, and under a drawing finger?

**T8. One toot, five causes; and GO with no track.**
- Draft 3.2, 3.4 and 3.6: the Whistle, the moving engine, the shed, a loose end and the free run all toot.
- Evidence: at a loose end the toot replaces "Add more track to keep it going" (`content/lines/train.json` 16) and may sound once in ten seconds.
- Evidence: `empty` ("Lay some track first", line 17) and `clear` are "replaced by a sound and a thing to see", but 3.6's ten sounds name none for either, and 3.4 does not say what GO does with no track.
- Why it matters: two of today's only instructions go, with nothing named in their place.
- What does GO do and show with no track, and how does she tell a loose-end toot from her own?

**T9. The saved undo guards the sweep for 20 presses.**
- Draft 3.3: "until she has done 20 more things"; "No question is asked."
- Evidence: each tapped piece is a step, so a child who covers a table passes 20 in under a minute. Eleven personas fear the broom (`panel/scorecard.md` 204). The house precedent asks first (`docs/dev.md` 58).
- Evidence: unsaid: whether a flip, a turn or a friend is a "thing"; what Undo does in a lesson; and what Undo does with the piece the shed displaced (3.7).
- Why it matters: a parent who finds the table swept cannot bring it back.
- How many presses after a sweep can it still be undone, and by whom?

**T10. Back has two jobs on one picture.**
- Draft 3.4: "leaves the table; in a lesson, goes back to her railway".
- Evidence: today Back always closes (`src/ui/train.ts` 342). The check's rule 2 is "one press of Back closes the table" and rule 22 is one picture, one job (`toddler-sim-cover.md` 235, 278).
- Why it matters: a child who wants out lands on another screen.
- How many presses leave the table from a lesson?

## Convention violations

**C1. The list for the founder's yes is not whole.**
- Draft 3.8: "Nothing a child can do today is taken away. These four things move or merge."
- Evidence of what a child has today that is in neither list:
  - the lessons open first, with the welcome (`train.ts` 319; `train.json` 3);
  - the Whistle button sends the train (`src/ui/train.ts` 300–304);
  - up to four friends ride at once (13, 306);
  - a chosen special piece stays chosen, so five taps lay five cottages (239);
  - a same-piece tap turns a bridge, chime or cottage (`train.ts` 382–386);
  - Track over a special piece replaces it (387–390);
  - six spoken lines, among them "Toot toot! Here comes the train!" (`train.json` 15–20);
  - Calm Mode's jump (`docs/plan/train-table.md` 22–23);
  - Back closes from a lesson (342).
- Why it matters: `docs/decisions.md` 168; removing what players see needs his explicit yes.
- Which of these nine go on his list, and which are put back?

**C2. The lesson ladder's hint shows nothing new, and Say again gives the answer.**
- Draft 3.5: "Second, the right piece in the rack glows and the cue is said ... No new lines are needed."
- Evidence: the right rack piece and the gap glow from the start today, and 3.5 keeps that (`src/ui/train.ts` 204, 211). The cue said again is today's whole response (241; `findings.md` 232).
- Evidence: the switch step has no rack piece (`train.ts` 237). `straight` said again is the welcome again (`findings.md` 202).
- Evidence: Say again "plays the how-to on the real table"; today's Help "gives the answer outright" (`findings.md` 235).
- Why it matters: the founder's rule is a lock-out, then a teaching hint, then the answer.
- On each of the seven steps, what does she see or hear at the second wrong try that she did not at the first, and does Say again lay the answer?

**C3. Kept lines are not re-read against the new table, and the two new lines have no words.**
- Draft 3.6: "Kept: the seven lesson cues, the two finish lines, `rider`. Rewritten ...: `free` and `help`."
- Evidence: `straight` opens "Welcome to the Meadow Overlook train table!", now heard only from a card after she is already there. `cabin` opens "Now the train goes to work", but Lesson 2 can be picked first.
- Evidence: `rider` says "A friend is riding the train"; when it is said, and whether at a cottage where a friend gets out, is unsaid.
- Evidence: the 18-word opening is kept (`findings.md` 203) and now cannot be cut.
- Evidence: the new `free` and `help` words appear nowhere in the draft; they set the hold's length and what GO and turning are called.
- Why it matters: new lines are the recorded narrator, and a recording needs words.
- What are the words of the two new lines, and when is `rider` said?

## Posture mismatches

**P1. The date holds only if nothing is asked of the founder after 2027-01-08.**
- Draft section 1: "on dev by Friday 2027-01-08, so the release can go in the week of 2027-01-11". 3.7: "does not go to main without his yes ... days, not a repaint."
- Evidence: nine working days remain (28 to 31 December, 4 to 8 January). There are no story files; the seven stories are one phrase each (section 8).
- Evidence: the research sizes the first five neat things alone at five to eleven days (`research/art-and-neat-things.md` 267, 273–280). The floor adds things outside the five: the shed's GO and lift, the free run, the cottage stop (the report's item 9), a saved undo, cards, the ladder, the hold, a canvas screen and a save migration.
- Evidence: his look at the stills, his daughter's play and any restyle all fall after the 8th. `feat/train-look-stills` has no commit of its own.
- Why it matters: the big release shares the date.
- What must be true on 2027-01-08, what ships if his answer on the look is no, and what ships if only five of the seven stories are done?

**P2. Two gates cannot be checked as written.**
- Draft 3.1 and section 7: "It carries that report's 27 rules"; "at the end of the floor it is empty for the tablet"; "Real touch events on the Android emulator in stories 5 and 6".
- Evidence: the design contradicts rules as written (`toddler-sim-cover.md` 235–282):
  - rule 2 (one Back closes) against T10;
  - rule 4 (a square's middle is its own) against the mark and the engine's button;
  - rule 12 (a 600 ms press equals a tap) against the 600 ms rest;
  - rule 14 (a second finger still works) against "a second finger does nothing";
  - rule 16 (eight pieces join on every row) against a shed in one row.
- Evidence: rules 21 and 24 are reports, and 24 needs an outside reader.
- Evidence: the emulator gate names no pass rule, and the emulator needs an Android build of each branch (`docs/dev.md` 468).
- Why it matters: a gate nobody can pass or fail gates nothing.
- Which rules are rewritten before the first list is taken, and what must be seen on the emulator for a story to merge?

**P3. Work the draft promises that no named story holds.**
- Draft section 8: the check; the look stills; the rules for laying; the rules for the ride; the screen; the train on the table; the proof.
- Evidence of promises with no home:
  - the save migration and the saved undo;
  - the Goals cards and a half-done lesson that waits;
  - the lesson ladder;
  - about ten new sounds;
  - recording two lines, and removing six clips from the later list and its kept list (`lineLevels.test.ts` 208–215);
  - the access design (names, arrow keys, a spoken region);
  - captions in the dialog;
  - the left-hand mirror;
  - the Calm forms;
  - the lesson stops' pictures;
  - the review page, the walk-through re-run and the panel re-run.
- Evidence: stories 3 and 4 change the rules under a screen that story 5 rewrites, against "Every story leaves a table a child can play."
- Why it matters: unnamed work is what moves a date.
- Which story carries each?

**P4. "The phone keeps the layout it has" while its screen is rewritten.**
- Draft 3.7 and section 2: "`src/ui/train.ts` ... is rewritten."
- Evidence: the new sum at 844 by 390 gives 54 px squares; the old layout is the old screen. The brief says it "must also fit a phone" (`brief.md` 34), and the site is public.
- Why it matters: a phone visitor in release week gets either two screens to keep working or squares under 88 px.
- On release day, what does a phone in landscape open?

## Notes

- **Count.** Round 1's header says 34; it numbers 35 (V1–V2, H1–H10, T1–T10, C1–C7, P1–P6), and section 9 has 35 rows. The draft cites `grill-record.md`; the file is `grill-record-1.md`.
- **Overlaps.** Round-1 H1, H8, T2, T3, C1 and P2 are carried in full by new H4, H3, H6, T3, C1 and P1. Counted once, the open items are 35.
- **Checks out.**
  - Square sums are 130 and 110.
  - The bar's eight buttons need 792 px of 1000 at 8 px gaps.
  - The rack is seven items in free play and in a lesson (`src/ui/train.ts` 156, 194).
  - Ten kept, two rewritten and six retired lines make 18.
  - The founder's later words are in `brief.md` 36–43.
  - The lowest cohort is the craft critics at 4.43.
  - The new sounds are oscillator code, so they cost no download to speak of (`research/art-and-neat-things.md` 308–334).
- **Read beyond the listed files.** `feat/train-first-aid` (git, read-only); `content/voice-later.json` and `voice-later-kept.json`; `src/core/voicePack.ts`, `progressCopy.ts`, `backupMirror.ts`, `captions.ts`, `lantern/studios.ts`.
- **Not verified.** Whether any target tablet reports contact width; real clip lengths; anything by running the game.

## Out of scope (this pass)

- Any redesign, scoring of quality, or choice between options.
- The goals game, the phone layout and the painted look beyond what the floor promises about them.
- The research reports' outside sources; t-104, t-109, t-110 and t-111.
- Running the build, tests, the check, a browser or the emulator.
