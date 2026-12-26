# Grill Record — train-table

**round_number:** 1
**unresolved_count:** 34

## Summary

The draft answers the three-year-old's main fault (a row joins, a train runs), but section 0 says "Kept" for improve-not-remove while about a dozen things a child can see or do today go away, and none is put to the founder.
Its sizes (126 px, 97 px) only hold with no dialog chrome; with today's chrome the squares are about 100 px and 90 px, and the phone's side strips cannot hold 88 px buttons.
Several rules collide as written: finger-down taps against the 40 px slide, the turn mark against the double tap, automatic bridges against goals 6 and 11, and the later download against the line-level test.
Four of the fourteen choices are only partly decided (8, 9, 10, 11).
Two dependencies do not exist as described (gdd-02b, and gdd-05 for studios), the 54.90 MB guard is not in the build, and the 0.30 MB of room is already owed elsewhere.
All paths are relative to `/pantheon/code/worktrees/kids-learning-app/train-dive`; "draft" is `.pHive/epics/train-table/docs/design-discussion.md`. Nothing was run or changed.

## Vocabulary mismatches

**V1. "Goal" means three things, and the count of today's steps is wrong.**
- Draft 3.5 (line 140): "The three steps that exist today (goals 1 to 3) keep the glow they have." Question 4 (line 189) says "goals 1 to 4".
- Evidence: today has seven steps in two lessons (`src/core/lantern/train.ts` 204–209, 229–239), and all seven glow (`src/ui/train.ts` 204, 211). In the code `goal` is the next gap (`train.ts` 340). Findings line 560 says "Rungs 1 to 4 and the switch already exist".
- Why it matters: every glow, record and download rule in the draft is keyed by goal number. A builder cannot tell which of today's steps keep their help.
- Which of today's seven steps is each of goals 1 to 12, and which number range does each rule use?

**V2. The working-terms picture leaves out the things the rules turn on.**
- Draft section 2 (lines 41–61) gives sizes for bar, rack and square only.
- Evidence: the draft later uses, with no picture or size, the turn "mark" (98), the whistle "cord" (105), "wagon", "friend"/"rider", "card", "caption strip" (130), "window" (150) and "hop" (106). "Layer A/B/C" (79–81) and "Stage A/B" (149) reuse the same letters.
- Evidence: 3.6 line 147 says rails have "a painted grain" and "cost nothing to download". The Art report's grain is a painted 8 KB picture marked "later" (`research/art-and-neat-things.md` section 3, row 2).
- Why it matters: the founder's rule is terms defined once with a picture and sizes. The 88 px question (T4) cannot be judged without them.
- How big are the mark, engine, cord, friend, card and caption strip at each of the three window sizes, and does Stage A's rail have a grain picture or not?

## Hidden assumptions

**H1. The 126 px square assumes a dialog with no chrome.**
- Draft section 2 (line 47) and 3.6 (line 150): "On a tablet the squares come out near 126 px."
- Evidence: (820 − 88 − 100) / 5 = 126.4, the full window height. With today's dialog (`src/ui/train.css` 3, 7, 9, 14, 48–53) the stage is 544 px and squares are about 100 px at 1180×820 and about 90 px at 1024×768. Findings 133 and 790 give the same two figures.
- Evidence: the caption strip (130), the "word under each" button (111) and any mat rim are in no sum. At 1024×768 a strip taller than about 9 px takes squares under 88.
- Why it matters: 1024×768 is a named target ("1180 by 820 and smaller"), and the 88 px rule fails there first.
- What is the full height sum (bar, words, caption strip, rim, rack, gaps) at 1180×820 and 1024×768, and what is the square?

**H2. The phone layout cannot hold its own numbers.**
- Draft 3.6 (line 150): "the bar and the rack move to the two sides and the table shows 6 by 4 squares at 97 px ... reached by a two-finger slide."
- Evidence: 390 / 4 = 97.5 uses the whole height. The side strips are (844 − 585) / 2 = about 130 px wide. Five bar buttons need 440 px of the 390, and seven rack items need 616 px, at 88 px each.
- Evidence: a two-finger pan collides with "a second finger never draws" (161), with the check's rule 14 (`research/toddler-sim-cover.md` 262), and with "children use multi-touch unintentionally" (findings 282). The free table's hill is in row 5 (`train.ts` 256), outside a 4-row window. "It is always in sight" (104) is false when the shed is off-window.
- Why it matters: the brief says it "must also fit a phone in landscape", and the check runs at 844×390 with "no known failures" as the done test.
- Where do five bar buttons and seven rack items go at 88 px on 844×390, and what does a resting second finger do there?

**H3. "Under 0.10 MB" and "0.30 MB spare" are not grounded.**
- Draft section 5 (line 177) and risk row (168): "Stage A is planned to need under 0.10 MB"; "the build fails over 54.90 MB".
- Evidence: `scripts/budget.mjs` 19–22 fails only at 55 MiB; there is no 54.90 guard in this checkout. `docs/decisions.md` 175 says the sister epic's later stories "are owed" 1.96 MB that does not exist. The Art report calls its 15–25 KB for drawing code "my guess ... not measured" (section 6, risk 5).
- Evidence: not counted anywhere: first aid's bytes, t-110's bytes, the redo's code (rules, finger-drawing, goals, shared bar, hooks, Stage A's drawn engine and buildings), twelve goal-card pictures, bar pictures, hint and answer lines, and name/ask/do lines if it becomes a game (C6).
- Why it matters: the limit is the founder's alone; a story that lands over it stops the release.
- What is the itemised byte list for Stage A, and whose claim on the 0.30 MB comes first, this epic or games-deep-dive?

**H4. The promise depends on a three-year-old finding that the engine is the Go.**
- Draft section 1 (line 29) and 3.3 (line 105): "sees a train run on it"; "Press the engine and it goes ... There is no separate Go button to learn."
- Evidence: findings 745 and 749 leave "whether the train also runs by itself as she builds" as the open part; eight personas, four of five pre-readers, wished for it. The track report suggests the engine "plus one big green play-triangle button" (`research/track-building-games.md` 256).
- Evidence: the idle help fires only "with nothing built" (121). Speech is for goals (128), so nothing in free play points at the engine.
- Why it matters: his daughter covered the table and never sent a train; that could repeat exactly.
- What tells a child who has built track and is not in a goal to press the engine, and why was the self-running train turned down?

**H5. "The rules are sound" does not hold for what the draft builds.**
- Draft section 2 (line 65): "The rules ... are sound and tested: the piece table, joins and loose ends, the switch, loop finding, save checking, lessons as data."
- Evidence, piece table: `straight` and `curve` are separate kinds and bridge and tunnel are straight only (`train.ts` 12, 38–50), so there is no curved bridge or tunnel, no shed, and stations are lesson-only with one end (15, 46–48).
- Evidence, the rest: `parseTrain` drops any kind not on the rack and is bound to 8×5 (290–294). `ride` has no turning back (129–148). Lessons are exact squares (160–170).
- Why it matters: the "rules" story is sized as a few replacements, but four of the six kept parts change shape, and so do their tests.
- Which exported functions and tests in `src/core/lantern/train.ts` survive unchanged?

**H6. Two named dependencies are not what the draft says.**
- Draft section 5 (lines 175–176): "Story gdd-05 ... gives the hold"; "Story gdd-02b (the held-press sweep) lands before the check's finger layer."
- Evidence: no gdd-02b file exists under `.pHive/epics/games-deep-dive/stories/`. Findings 689 says "A held-press sweep does not exist ... backlog t-105, not built."
- Evidence: gdd-05 is `status: pending`, `complexity: high` (`gdd-05-question-heard.yaml` 4–5). Its hold lives in `src/core/listen.ts`, used only by `ActivityScene` and two Phaser views. The sister epic lists "the studios" as not in scope (`.pHive/epics/games-deep-dive/docs/design-discussion.md` 52).
- Why it matters: the finger layer and the first-instruction hold both sit on work nobody has planned.
- Who builds the held press and the studio hold, in which story, and how many days?

**H7. The plan leans on a first-aid branch nobody can read here.**
- Draft opening (line 7), 3.1 (83), risk row (164), section 5 (174).
- It leans on first aid for: the check's first known-failures list; "every saved shape first aid can write"; the table above the rack; the turn mark; the double-tap guard; Clear with an undo; the returning child.
- Evidence: `feat/train-first-aid` is not in this checkout, so each of these is a claim. "Version 1" is undefined: today's save has no version (`train.ts` 277–281) and first aid may add fields.
- Why it matters: if first aid slips or changes shape, the baseline, the save reader and the layout numbers all move.
- What exact save shape and which of the 27 rules does first aid leave, and what is the plan if it is not merged by the first story?

**H8. Old saves and old builds are not reconciled with the new table.**
- Draft 3.6 (line 151) and risk row (164): "Save version 2 reads version 1."
- Evidence: saved tables can hold `cottage`, `curve` and `straight` by kind, plain track on river squares, and a piece on whatever square the shed takes (`train.ts` 271–276, 256). `done` is 0, 1 or 2 lessons (278–279); the draft never maps it to the twelve goals.
- Evidence: a grown-up's progress copy moves between the web and the store apps (`docs/decisions.md` 157), and store builds lag the web. An older build's `parseTrain` would drop or misread a version 2 table.
- Why it matters: "her railway is waiting" is the promise most at risk, and it would break silently.
- What happens to each of these on load, including a version 2 save opened by a build still in the field: a cottage, a piece under the shed, track along the river, `done` = 1?

**H9. The learning records claim skills the child did not show.**
- Draft 3.5 (lines 138, 143): "`spatial` for goals 1 to 4 ... A goal reached with no help is 'first'; after the spoken hint, 'hint'; after the glow, 'glow'."
- Evidence: in goals 1 to 3 the game picks the shape (93), the ground picks bridge or tunnel (96), and the square glows from the start (140). `spatial` is "Fits pieces together" (`src/core/skills.ts` 103), and nothing is left for the child to fit.
- Evidence: goals 1 to 3 glow from the start, so "first" and "glow" both apply. No spoken hint exists for a build ("a toot and a glow", 108), so "hint" can never be written.
- Evidence: Learn's rung 7 is "Not scored" (`research/learning-value.md` 196, 185); the draft does not exempt it, so one switch flip can score.
- Evidence: findings 819 and 822 favour `planning` then `position`; the draft drops `position` without a reason.
- Why it matters: a parent's report would show "Puzzles: right first time" for taps on a glowing square, and a coin flip could move her up.
- What does each of the twelve goals write, under which skill, and what did the child have to choose to earn it?

**H10. Access is given a target and no design.**
- Draft risk row (165) and section 7 (198): "Invisible buttons stay over each square for access"; "access at 6 or more (it is 3.90)".
- Evidence: findings A8 (286–294) lists faint glow, tan on green, squares named "grass 3 1", no word for direction or switch side, no live region, forty tab stops. The draft answers none of them.
- Evidence: the engine, cord, turn mark, friend and lever are not squares. With "no separate Go button", a screen reader has no Go. A caption strip (130) does not help a child who cannot read and cannot hear.
- Why it matters: access is the lowest score and the stated gate; one canvas makes it harder, not easier.
- What does a screen-reader user press to send the train, and what does a deaf three-year-old see when a goal starts?

## Unresolved tensions

**T1. A tap counts on finger-down, but a slide under 40 px is a tap, and a slide draws.**
- Draft 3.2 (lines 91, 94): "A tap counts when the finger lands, not when it lifts"; "A slide of under 40 px on one square is a tap."
- Evidence: at landing the game cannot know which it is. A held press that drifts (the brief: "a finger staying down ... drags by accident") lays track on the neighbours.
- Evidence: unsaid: a finger that lands on a switch, flips it, then slides; a slide that crosses a laid piece, the engine or a station; a slide with Switch held; whether the rubber's slide-wipe is one Undo step.
- Evidence: the three ten-minute browser runs are still not done (draft line 69; findings 837, 841), and no story runs them.
- Why it matters: this is the main gesture for the child the redo is for, and the risk table rates it High.
- What happens, step by step, when a finger lands on each kind of thing and then moves 20, 60 and 300 px?

**T2. "One rule for a tap" sits beside about ten meanings.**
- Draft 3.2 (lines 91–99), 3.3 (105), 3.5 (142).
- Evidence: a tap can lay, replace track with a special piece, flip, ring, wave, wobble, turn (on the mark), lift, board a friend, start or stop the train, or toot. Today's fault was five meanings (findings 139).
- Evidence: "A special piece is never swapped for another by a tap" (95) drops the lay-over replace that findings 414 says to "Keep".
- Evidence: the rubber staying held (findings 145) is not answered, and the draft never says how she sees what she holds or when the hold returns to Track.
- Why it matters: the founder's "I am an adult and I'm having trouble" was this.
- With each tool held, what does a tap on each kind of thing do, and what on screen shows which tool is held?

**T3. The turn mark collides with the double tap and with re-fitting.**
- Draft 3.2 (lines 93, 97–98): "Two taps on an empty square are one tap"; the mark sits on "the piece just laid"; "a piece that already has two joins is never changed."
- Evidence: the second tap of a double tap lands on the square that now carries the mark. The check's rule 15 fails if "the second tap changes it" (`toddler-sim-cover.md` 263). Findings 720 is against "any rule a double tap can trip". With Switch held, a double tap lays a switch and then flips it.
- Evidence: a piece she turned on purpose still has a loose end, so the next neighbour re-fits it and undoes her choice.
- Evidence: the mark lasts about 4 s (192) and then "plain track ... does not change" (97). Today any laid piece can be turned at any time (`train.ts` 382–386).
- Why it matters: the founder's second complaint was turning; this may hide it again after four seconds.
- How does a six-year-old turn a piece laid a minute ago, and what stops a toddler's second tap from turning the one she just laid?

**T4. The engine is the Go, the Stop, a moving target, and carries the whistle.**
- Draft 3.3 (lines 105, 107): "press it again and it stops"; "The whistle is its own small cord on the engine's roof."
- Evidence: at 2 squares a second (192) the engine moves about 200 to 250 px a second. A missed press hits the square beneath and lays, replaces, or lifts with the rubber. A "small cord" inside a square of about 100 px cannot be 88 px with the engine also 88 px.
- Evidence: toot and go on one object a few pixels apart is the brief's confirmed fault 4 again.
- Why it matters: stopping the train is the only way to end the noise, and a three-year-old cannot hit a moving target.
- What are the press areas of engine and cord in CSS px at each window size, and what does a press that misses the moving engine do?

**T5. A train that never stops against Calm Mode and a quiet house.**
- Draft 3.3 (line 107), 3.4 (127), risk row (162): "At a loose end it toots ... and it rolls back"; "The same thing always makes the same sound"; "Calm Mode runs one lap or one there-and-back and parks. The chuff ... fades after ten seconds."
- Evidence: on a three-piece line that is a toot every 1.5 s for ever. The fade contradicts "same sound". Calm Mode is stated only in a risk row.
- Evidence: three sources give three Calm behaviours: jump to the end (`docs/plan/train-table.md` 22–23), end state at 0.6 volume (Art section 4), a slow even ride (Audit C1).
- Evidence: the wobble, hop, broom, finger picture, loop lights and waving riders have no Calm form.
- Why it matters: the brief names the sound-sensitive four-year-old and "Calm Mode ... must still work".
- What does each moving and sounding thing do in Calm Mode and with reduced motion, and how often can a toot repeat?

**T6. The hop against the shed as home.**
- Draft 3.3 (lines 104, 106): "It stands in its shed ... always in sight"; "If nothing is joined to the shed ... the engine hops over to the track she touched last."
- Evidence: one piece joined to the shed stops the hop, so the train shuttles on two squares while her big railway elsewhere gets nothing. That is findings 89, "Only one track ever gets a train".
- Evidence: unsaid: where the engine lives after a hop; what "touched last" means while it runs; whether the shed can be rubbed out, covered, or swept by New table. The risk table itself says the hop "reads as a fault".
- Why it matters: "she builds far from the shed" is the likely case for a child who covers the table.
- Which track gets the train when the shed has one piece and another line has twenty, and when does the engine go home?

**T7. "Ground does the work" breaks goals 6 and 11 and has no pieces for corners.**
- Draft 3.2 (line 96): "Track laid across the river becomes a bridge; track laid across the hill becomes a tunnel." Line 98: "Goal 6 teaches it [turning]."
- Evidence: Learn's rung 6 is "blocked by water with no bridge on the rack" and rung 11 is "The bridge is out" with a piece limit (`learning-value.md` 195, 200). An automatic bridge and unlimited drawn track defeat both. Goal 6 needs no turning when the game picks the shape.
- Evidence: the free river is all of column 4 and the hill is the bottom-left corner (`train.ts` 256). Track along the river, or a turn on the corner hill, needs a curved bridge or tunnel that the piece table does not have (38–50).
- Why it matters: goals 1 to 7 are the minimum release (risk row 169), and goal 6 is in it.
- What does track become on a river square when it runs along the river or curves, and how are goals 6 and 11 still puzzles?

**T8. A goal card "sets the mat" and her railway is "safe", with no way named between them.**
- Draft 3.5 (line 137) and the bar (113–119).
- Evidence: the bar has Back ("leaves the table"), Say again, Goals, Undo, New table. Nothing returns from a goal to her railway.
- Evidence: unsaid: what Undo and New table do inside a goal; whether a half-done goal waits (Learn 183: "The rung waits"; today it restarts, Audit D2); what happens to the whole railway she builds in goal 12; whether the 20-step Undo survives Back.
- Evidence: if Undo does not survive Back, New table then Back loses her railway with "no question asked" (100). The house precedent in free draw is "clear asks first" (`docs/dev.md` 58).
- Why it matters: eleven personas "fear the broom"; this is her work.
- How does she get from a goal back to her railway, and is the swept table still recoverable after she leaves and comes back?

**T9. The glow rule is applied to three steps and broken on four, and the idle glow points at the answer.**
- Draft 3.5 (line 140) and 3.3 (line 121): "Every new goal holds the glow until the train has stopped once"; "after a pause of eight seconds ... the next useful square glows and a finger picture taps it once."
- Evidence: today the cabin, switch and shore steps glow too (`src/ui/train.ts` 204, 211). If they become goals 5, 7 and 10, their help is taken away. The rule the draft cites is "A help is not taken away by a story on its own" (sister design 226).
- Evidence: sister Rule 3 says "Nothing points at the answer while a child is quiet" (115–119).
- Evidence: findings 192 says a cartoon hand was understood by half the children and "almost no two-year-olds".
- Why it matters: this is the rule the draft itself quotes, applied to part of the game only.
- Which of today's glowing steps lose their glow, and is the idle glow inside a goal a hint, an answer, or neither for the record?

**T10. The rack stays on the bottom edge, and Back and New table go to the corners.**
- Draft 3.6 (line 150) and 3.3 (line 121): "The rack sits on its own strip under a table"; "Back and New table sit at opposite ends."
- Evidence: findings 130 and 795: children rest their wrists on the bottom edge; "The evidence favours nothing active on the bottom edge." Findings 294: "A palm rests on the corners where Back and Clear are." Findings 733: "Away from corners and from each other, or guarded."
- Evidence: with finger-down presses (123), a resting wrist changes what she holds with no sound, and "what she holds goes where she taps".
- Why it matters: this is the panel's top fault (29 of 30) moved down by 100 px, not removed.
- What does a wrist resting on the bottom strip, or a palm on a top corner, do in this layout?

## Convention violations

**C1. "Cleanup means improve, not remove" is marked Kept while about a dozen things go, with no question to the founder.**
- Draft section 0 (line 23): "Kept. Every piece, the turning, the lessons, the whistle and the riders stay; some move." Section 6 asks him nothing about removals.
- Evidence of what a child has today and loses, hidden or conditional:
  - the Help button and its fly-to-the-gap demo (`src/ui/train.ts` 146, 328–341);
  - the mode button (145);
  - the Passenger button (148); riders now need a station laid and a train stopped at it (draft 142);
  - the curve as a rack piece and the cottage (156; `train.ts` 12); the draft's rack is Track, Switch, Bridge, Tunnel, Chime, Station, Rubber;
  - drag from the rack (`src/ui/studioRack.ts` 56–88), which the draft never mentions;
  - laying over a piece to replace it;
  - turning any laid piece at any time;
  - the goal picture on the Repeat card (196–202);
  - the spoken free-play welcome.
- Evidence: the panel's keeps include "cottage" (22 of 30) and "The teddy and bunny riding along" (`panel/scorecard.md` keep list). "Station" is one rack slot for three lesson stations.
- Why it matters: the founder took back a switch-off on 2026-12-25 for exactly this (`docs/decisions.md` 168).
- For each item above: kept, moved to where, or removed, and where is the list for the founder's yes?

**C2. Bar buttons act on finger-down, against two written decisions.**
- Draft 3.3 (line 123): "press on finger-down" for the shared bar, Back included.
- Evidence: `docs/decisions.md` 137: the picture map "acts on a tap ... not on the press alone", because the lift "landed on whatever lay under it". Line 184: the name card closed the moment it opened for the same reason.
- Evidence: Goals on finger-down opens cards under a finger that then lifts on one. Back on finger-down closes the dialog over the map. The track report says a double tap is right "to prevent ... accidental navigation (leaving an activity)" (`track-building-games.md` 204).
- Why it matters: this fault shipped twice and was found by the founder's daughter's kind of press.
- Which bar buttons act on the press, which on the lift, and what does the lift land on after Goals and Back?

**C3. Sending goal lines to the later download breaks the line-level rule and its test.**
- Draft 3.4 (line 132) and section 0 (line 22): "Lines for goals 5 and up go in the later download, as the house rule says"; "never device speech".
- Evidence: `docs/dev.md` 384: a line "a first level, the opening, the map or a card can say is in the first download"; `tests/unit/lineLevels.test.ts` fails on a later clip said "outside the games"; the kept list "may only get shorter". The table is a studio, outside the games.
- Evidence: a later line not yet arrived is "spoken by the device" (`docs/decisions.md` 156). The later download finishes 63 to 66 s after first paint (175). The draft never says whether cards 5 to 12 can be picked on a first visit.
- Why it matters: a five-year-old who opens card 9 in the first minute hears the robotic voice the founder complained of.
- Are goal cards open from the start, and if so how do their lines pass `lineLevels.test.ts`?

**C4. The wrong-answer ladder is not the house ladder, and its lines are not counted.**
- Draft 3.5 (line 139) and 3.4 (line 128): "a short lock-out, a teaching hint, then the answer"; "about twenty short lines".
- Evidence: the house ladder shows the answer on the third wrong try (`docs/decisions.md` 164). The sister design has four steps with a card (Rule 2, lines 96–104) and "guessed right at most 1 time in 3" (Rule 4, line 123).
- Evidence: Learn's list of about 20 lines has no hint or answer lines (`learning-value.md` 259–277), and says "The track stops here", not the draft's "The track ends here." It also holds ride words and "Tap it again to turn it", both of which the draft contradicts (lines 128, 98). Findings 769: "Each needs a recorded line."
- Evidence: the number of answers in goals 5 and 9 is unsaid.
- Why it matters: lines unrecorded at release fall to device speech; a two-answer question is a coin flip.
- Which ladder do goals 5 and 9 follow, how many answers does each show, and what is the full list of lines with its download?

**C5. Per-child settings the house already has are ignored.**
- Draft 3.3 (line 111), 3.4 (line 130), 3.6: "one small word under" each picture; "a caption strip inside the dialog"; no word on hands.
- Evidence: "Words on signs" is a per-child switch, off by default (`docs/dev.md` 319). Captions are a per-child switch with their own bubble (`src/ui/captionBar.ts`). Each child has a `hand` setting used by other layouts (`docs/decisions.md` 48; `src/core/progress.ts` 189). Findings 792 lists the left-hand swap as part of choice 10.
- Why it matters: a grown-up who turned words off sees them come back in 17 studios; a left-handed child covers the table with her arm.
- Do the bar words and the caption strip follow the child's switches, and where do rack and bar go for a left hand?

**C6. Joining the learning graph means becoming a game, with rules the draft does not meet or price.**
- Draft section 0 (line 17) and 3.5 (line 143): "`content/games.json`"; "The goals register as a game kind. Skills: `planning` ... `spatial` ... `directions`."
- Evidence: the file is `content/lines/games.json`. A game has one `skill` and one `also` (`src/core/gameList.ts` 46–47; Learn 305, 329). "Game kind" is the family (`gameList.ts` 33), not a game.
- Evidence: `tests/unit/games.test.ts` (15–132) requires a name, ask, "what you do" line, picture and place for every game. `tests/unit/tutorials.test.ts` (30, 40) requires an explicit sample and a three-step tutorial. Levels, the band start level and the guess sweep come with it. The table is a DOM dialog, not an `ActivityScene` game.
- Why it matters: the founder's rule is that how-to help is the real game; a registered game without a real sample fails a test or ships a fake one.
- Is it one game with two skills or three games, what is its how-to, and which story carries the name, picture, place and level table?

**C7. The shared bar reworks 16 studios, eight of which are closed for a hands-on rebuild.**
- Draft 3.3 (line 123): "A following story moves the other 16 studios onto it, which removes the rainbow everywhere. Each studio keeps every button it has today."
- Evidence: eight are closed until "a hands-on revamp" (`src/core/lantern/studios.ts` 11; `docs/decisions.md` 158: "you have to use these buttons ... it's not fun"). Only four of the 17 were read (findings 675).
- Evidence: all 17 show the curved-arrow picture for Back today (for example `src/ui/kitchen.ts` 91); the draft gives that picture to Undo and a door to Back. The track report says of the bent arrow: "Fine. Standard. Keep." (252).
- Evidence: "a ticket" for Goals is the unrelated symbol findings 187 warns against. The rainbow is the mode button's picture; if every button stays, its new picture is unsaid.
- Why it matters: a returning child presses the curved arrow to leave and gets Undo instead; and bar work on closed studios is thrown away at their rebuild.
- Which studios move onto the bar in this release, what replaces the rainbow on their mode buttons, and why does the Back picture change meaning?

## Posture mismatches

**P1. "Medium" and `--lite` for a full redo.**
- Draft section 8 (line 206): "Medium, at the top of it ... about twelve stories and two and a half weeks. With `--lite` the plan goes from here to stories."
- Evidence: the scope is a three-layer test tool, new rules, a new screen, a new save version, a shared bar across 17 dialogs, a phone layout, sounds, recorded lines, a game registration and two art stages. The brief asks for "the full 30-agent deep dive".
- Why it matters: lite planning skips the steps that would catch the collisions listed above.
- What does `--lite` skip here, and which of T1 to T10 would it have caught?

**P2. The plan's own estimate misses the date, and names one cut.**
- Draft sections 5 and 8 (lines 180, 206) and risk row (169).
- Evidence: two and a half weeks from 2026-12-26 is about 12 or 13 January. The second week of January 2027 ends on the 10th by calendar week, or the 14th by date. First aid, the held press and the studio hold are not landed; lines must be recorded.
- Evidence: the only cut named is goals 8 to 12. The check, the shared bar, the phone, stations and the look have no cut order.
- Why it matters: the big release has the same date and shares the same people.
- What ships if only eight of the twelve stories are done on the date, in what order are the rest dropped?

**P3. The founder asked for new pictures; the default ships none, and he does not see the look first.**
- Draft 3.6 (line 149) and question 1 (line 186): "Stage A ships everything drawn by code ... block-shaped buildings"; "Default: stage A ships code-drawn; nothing is painted until he says yes."
- Evidence: the brief: "We're gonna have to re-generate some of the imaging and make it work where it does some neat things." Findings 451 and Art 2.3 put the one-still gate before anything else; the draft moves it to gate Stage B only. The risk row "code rails beside painted toys" (166) has no painted toys in Stage A.
- Why it matters: a second flat-looking release is the complaint the craft critics and the founder already made.
- Does the founder see a still of Stage A before it ships, and what is the answer if he says it is not the game?

**P4. The proof cannot show what the promise claims.**
- Draft section 1 (line 33) and section 7 (lines 198, 201): "the same 30-player panel ... mean of 7 or more with no cohort under 6; the founder can open it ... without being told how"; "a real tablet is the founder's."
- Evidence: the panel "read a walk-through. It could not press anything" (`panel/scorecard.md` 165–173), so it cannot judge finger-drawing, a held press, a moving target or the hop.
- Evidence: "4.71 out of 10" has no stated scale; the scorecard says the top is not restated and the highest score anyone gave is 7 (line 11). The lowest cohort is the craft critics at 4.43, not "the children who cannot read" (draft line 27).
- Evidence: the done test is an adult. No real child and no real touch screen appear before release; the emulator comes at "the last story".
- Why it matters: every fault the founder found, he found with his daughter's finger.
- What is the scale, who presses a real tablet before release, and what happens if the panel run "once at the end" scores under 7?

**P5. More new things at once than the research allowed, and the founder's wider ask is pushed out.**
- Draft sections 3.2 to 3.5 and 3.7 (line 155): "three or four train-specific games" ... "planned under t-111, not here."
- Evidence: Art names five neat things to build first and says "Build the five, watch a child use them, then choose the next" (section 4; section 6, risk 13). The draft adds finger-drawing, the hop, stations, the loop lights, the cord, the broom sweep, wagons and twelve goals in one release, with no watch step.
- Evidence: the quoted founder words are not in `brief.md` or any document in this checkout, and t-109, t-110 and t-111 have no record here.
- Why it matters: if the January release counts this one table as two of his "three or four" games, he should be told so.
- Where are the founder's words on the other train games recorded, and does this release claim to answer them?

**P6. Work the plan will cause is not listed.**
- Draft section 7 (lines 196–202).
- Evidence: tests made untrue: `tests/e2e/train.spec.ts` (27, 87), `tests/unit/trainUi.test.ts` (46–47, 65), `tests/unit/train.test.ts`, and the names they find squares by (Audit A7). `docs/plan/train-table.md` 14–25 becomes false.
- Evidence: bounces must go through `src/scenes/steady.ts` (draft line 179), but that helper is typed for Phaser (line 1) and the motion sweep does not look inside dialogs (findings 616).
- Why it matters: his daughter's "stone keeps growing" fault is exactly a wobble tapped twice, and the table will wobble on every tap.
- Which existing tests are rewritten in which story, and what holds a wobble steady in a DOM canvas?

## Notes

- **The 14 choices.** Decided: 1, 2, 3, 4, 5, 6, 7, 12, 13, 14. Partly decided:
  - 8: hint content and lines are open (C4).
  - 9: which of today's 18 lines stay, and ride words in goals, are unsaid.
  - 10: left hand and the phone (H2, C5).
  - 11: delivery, and how taps pass tall things, are open.
- **Decisions against the cited evidence**, with no reason given: no Go button (track report 256); `position` dropped (findings 822); rack on the bottom edge (findings 795); lay-over replace dropped (findings 414).
- **Wording.** Section 0 cites "Lessons come first" to `src/ui/train.ts`; the rule is `src/core/lantern/train.ts` 319.
- **Figures that check out.** First aid's list is eleven items. The 245-line function is right (`src/ui/train.ts` 112–357). The first download is 54.70 MB with 0.30 MB left (`docs/dev.md` 392). The train save is per child (`src/core/progress.ts` 159), so two children on one tablet each keep a railway; the draft does not say whether "heard", goal progress and Undo are per child too.
- **Sound.** "A hiss of brakes made from tones" agrees with findings 479 (no noise source).
- **Not verified.** Anything on `feat/train-first-aid` or `feat/find-the-train`; whether today's 18 train lines are first-download or later clips; iPhone safe-area insets at 844×390.

## Out of scope (this pass)

- Any redesign, scoring of the draft's quality, or choice between options.
- The correctness of the five research reports' outside sources (apps not played, papers not read).
- The sister epic's own open questions, t-104 (room) and t-111 (the train place).
- Running the build, tests, the check or a browser; byte figures here are from documents, not from a build.
