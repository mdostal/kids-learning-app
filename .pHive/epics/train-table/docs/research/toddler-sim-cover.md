# Can the play-like-a-child tools see the train table?

Research for the train table deep dive (backlog t-108). Checkout read: `/pantheon/code/worktrees/kids-learning-app/train-dive` at `f2b01185`.

## 0. Short answer

- No tool that plays like a small child looks inside the train table. The tap sweep taps the sign that opens it, sees that something happened, and leaves. The guess sweep, the scribble sweep and the how-to sweep only know the canvas games (118 game kinds). The table is a page dialog, not one of those kinds.
- The same is true of every other page-dialog "studio". There are 17 dialogs in `src/ui/`. None has a screen in any sweep.
- The only things that go inside the table today are scripted: one browser test (`tests/e2e/train.spec.ts`), one unit test of the dialog (`tests/unit/trainUi.test.ts`), and the walk-through written for this dive (`tools/dive/train.dive.ts`). They follow the right path. They do not tap as a child does.
- Four things are missing: a way to open the table in a chosen state, a list of what to tap, something on the page to read (the table writes no state a tool can read, and no tool keeps which line was spoken or when), and rules for what counts as a fault.
- A check built on the rules in section 6 would have caught all five of the founder's faults. Reading the code for it also turned up faults he did not name. The largest: a row of straight pieces tapped left to right is laid as upright pieces side by side that do not join, and a train whose first piece is a straight piece never leaves its square (section 5).
- Of about 8,200 lines of tool code, about 3,100 are general and can move to a shared repository as they are, about 1,200 know the Phaser engine but not this game, and about 3,900 are this game's own (its screens, its game drivers, its letter models). The split and the file list are in section 8.

## 1. How this was done, and its limits

Nothing was run. No build, no test, no browser, no dev server. Every claim comes from reading the code, the docs and the walk-through pictures. Where a claim is about what a browser would do, it is marked "read from the code, not run".

Read: `tools/taps/`, `tools/guess/`, `tools/scribble/`, `tools/howto/`, `tools/motion/sweep.mjs`, `tools/layout/` (headers and the page checks), `tools/dive/`, `package.json`, `docs/dev.md` lines 65 to 279, `.pHive/epics/games-deep-dive/docs/` (design discussion, audit rubric, verify baseline), the stories `gdd-01` and `gdd-02`, `src/ui/train.ts`, `src/ui/studioRack.ts`, `src/ui/train.css`, `src/core/lantern/train.ts`, the sign code in `src/scenes/lantern/`, `tests/e2e/train.spec.ts`, `tests/e2e/helpers.ts`, `tests/unit/train.test.ts`, `tests/unit/trainUi.test.ts`, and the walk `/pantheon/scratch/kids-learning-app/train-dive/walk/steps.md` with pictures 02, 15, 19, 20 and 21.

**The held-press sweep has no story file.** The task names "the story files for the scribble sweep and the held-press sweep". The scribble sweep is `gdd-02-scribble-sweep.yaml`. No story for a held-press sweep exists under `.pHive/epics/*/stories/`, and no such tool exists under `tools/`. What exists is one helper, `holdDesign` (`tests/e2e/helpers.ts:14-28`), and two decision entries on presses and lifts (`docs/decisions.md:137`, `:184`). The project's working notes call a held-press sweep backlog t-105, not built.

## 2. The tools today

"Sweep" below means: a script that visits many screens or games and applies the same check to each.

### 2.1 Summary

| Tool | Run with | Needs | What it does as a child | What it reads | Covers today |
|---|---|---|---|---|---|
| Tap sweep | `npm run taps:sweep` | a build, a browser | One tap on every tappable thing, one at a time | Canvas objects through Phaser, page buttons, `#game` data markers, sounds started, page changes, pixels | 33 screens plus every game's start screen |
| Motion sweep | `npm run motion:sweep` | a build, a browser | Six fast taps on each thing, three fast drags | The game's motion watch (canvas tweens only) | Every game, and the tap sweep's screens |
| Layout sweep | `npm run layout:sweep` | a build, a browser | Nothing: it measures | Boxes of canvas things and of page elements | The tap sweep's screens, the grown-ups area, every game |
| Guess sweep, rules part | `npm run guess:sweep` | Node only | 300 made-up children of 6 kinds pick answers | The game's own rule classes and record | 118 game kinds, of which 20 are "strokes" and a few are "free", and so not played |
| Guess sweep, browser part | `npm run guess:sweep -- --browser` | a build, a browser | A child who waits 15 s, a child who taps after 1 s | `#game` markers `listen`, `heldTaps`, `hint`, `target`, `round`, `guideRing`, `activity` | The same 118 kinds |
| Scribble sweep | `npm run scribble:sweep` | Node only | Careful lines and scribbles handed to the drawing judge | The judge's answer | 20 tracing and writing games, 1,728 models |
| How-to sweep | `npm run howto:sweep` | the dev server, a browser | Nothing: it takes pictures | The tutorial registry | Every game kind's "how to play" card |
| Walk-through | `npx playwright test --config tools/dive/playwright.config.ts train` | a build or a served site, a browser | A fixed script of taps | Spoken text, a picture per step | The train table only |
| Tester walk | `npx simman run ...` | the live site, a vision model key | Opens each game from its sign and judges the picture | The screen as a picture | 26 screens, 110 games |

None of the sweeps is in the `verify:pr`, `verify:epic` or `verify:weekly` tiers (`scripts/verify.mjs:105-136`). The deep dive's stories list them as checks to run by hand.

### 2.2 Tap sweep (`tools/taps/`, 1,889 lines)

Made for the founder's note "many click actions don't seem to work" (`docs/dev.md:88`).

- **Run:** `npm run taps:sweep -- [--build] [--screens map,book] [--games n] [--dist dir] [--url url] [--desktop] [--webgl] [--workers n] [--slow x] [--list]` (`tools/taps/sweep.mjs:41-59`). Port 4382. Output to `/pantheon/scratch/kids-learning-app/tap-sweep/<stamp>/`: `report.json`, `index.html`, crops. `docs/dev.md:92` says a full run takes over two hours on a busy machine.
- **Browser:** a 1180 by 820 touch tablet (`sweep.mjs:81`). Service worker blocked. The site is served on a made-up host name so the dev tools stay hidden (`harness.mjs:17`, `:80-82`). The first-time "how to play" card is switched off (`sweep.mjs:119-121`).
- **Screens** (`tools/taps/screens.mjs:251-306`): the home map, the home map at each of 11 signs, the picture map, two place cards, 10 places, 6 sticker book pages, today's path, the grown-ups' gate. That is 33. Then every game whose card opened on the way becomes a screen (`screens.mjs:281-305`). Each screen has a `reach(h)` function that starts from a fresh visit and gets there with taps, reading `#game` data markers to know it has arrived.
- **What it lists:** every input-enabled Phaser object in the running scenes, with its real hit area found by asking Phaser's hit test on a grid (`probe.mjs:439-625`), and every visible page button outside the canvas (`sweep.mjs:286-320`).
- **What it does:** taps each thing once at its middle with `page.touchscreen.tap` (`harness.mjs:107-110`). That is a press and a lift in one frame.
- **What counts as an answer** (`sweep.mjs:184-269`): a scene starting or stopping, a `#game` marker changing, more sounds than the screen makes by itself, a tween near the tap, a page change, a picture changing frame, pixels changing. None of these: **dead**. Only the guide walking: **walk-only**.
- **What it flags without tapping** (`sweep.mjs:344-360`): a hit area under 44 design px, a hit area under half its picture, a thing covered by another, a picture that looks tappable with nothing on it.
- **Sounds:** the probe counts each sound start by kind (tone, buffer, clip, speech) and time (`probe.mjs:27-61`). It does not keep which line was said.
- **When a tap leaves the screen:** the sweep compares a signature of the running scenes plus 31 named markers (`sweep.mjs:136-140`). If it changed, it reaches the screen again from a fresh visit (`sweep.mjs:466-474`).

### 2.3 Motion sweep (`tools/motion/sweep.mjs`)

Made for "the stone keeps increasing in size slowly as she plays" (`docs/dev.md:115`). It opens each game through a test hook (`__klaOpenGame`, `src/main.ts:179-190`), taps the middle ten times while the guide is talking, then taps each listed thing six times 45 ms apart and drags three fast lines (`sweep.mjs:96-147`, `:173-197`). Then it asks the game's motion watch what did not come back to rest (`sweep.mjs:150-158`). The watch only sees Phaser tweens (`docs/dev.md:130`). It lists things with the tap sweep's probe, taking Phaser targets only (`sweep.mjs:126-127`), so page buttons are never hammered. About 20 minutes. Exits 1 on any fault.

### 2.4 Layout sweep (`tools/layout/`)

Made for "ensure things are centered correctly" (`docs/dev.md:140`). It reuses the tap sweep's screens and helpers and adds the grown-ups area, the caption bubble, the update bar and every game on the map's place cards. Three window sizes: 1180 by 820, a phone on its side at 844 by 390, a desktop at 1920 by 1080 (`docs/dev.md:156`). Its page checks (`tools/layout/probe.mjs:36-43`) are: a dialog off the middle, cut-off content, scrollbars, a button outside the window, a button under 44 px, texts on each other, a bar over the top bar. It has no check for one page button lying over another.

### 2.5 Guess sweep (`tools/guess/`: about 1,360 lines of code, 1,218 lines of drivers in seven files, three data files)

Made for the games deep dive: the founder saw a two-answer game finished by tapping one side (`.pHive/epics/games-deep-dive/docs/audit/RUBRIC.md`).

- **Rules part** (`sweep.mjs`, `rules.ts`, `play.ts`, `children.ts`, `checks.ts`). No browser. Each game kind has a driver in `tools/guess/games/*.ts` that opens a sitting on the game's own rule class and names what can be tapped and which pick is right (`types.ts:34-69`). The children: blind, one-side, each-in-turn, knows-it, puzzle-8, puzzle-5 (`children.ts:23`). 300 of each, seeded. Their rounds go through the real sitting book and the real record (`play.ts:49-102`). Five checks, a to e (`checks.ts:37-46`): a sitting ends; a guess is right first time in at most 40 rounds of 100; fewer than 25 guessers in 100 move up; at least 75 who know it move up; the game has a teaching card. About half a minute.
- **Browser part** (`browser.mjs`). Two children: one waits 15 s after the guide finishes and fails if anything points at the answer; one taps one second after the game opens and fails if the tap is let through where a question is asked (`browser.mjs:126-181`, `:216-226`). About 28 minutes for all games at two pages (`docs/dev.md:220`).
- **Known list.** `tools/guess/known-failures.json` holds 457 lines today. The sweep passes only when what it finds is exactly that list (`known.ts`). A new failure fails it. A listed line that now passes fails it too.
- **Covers:** the registry is typed by game kind, so a new kind with no entry will not compile (`games/index.ts:1-7`). 20 kinds are "strokes", a few are "free" (`games/index.ts:16-31`).
- A note on words: "held" in this tool means the listening wait kept a tap back. It is not a finger held down.

### 2.6 Scribble sweep (`tools/scribble/`: 1,678 lines of code and a known list of 4,777 lines)

No browser. `models.ts` builds every model a level can ask for (1,728) from the game's own writing classes. `hand.ts` draws lines as a small hand does: a point every 24 px, a slow side wave of 15 px, a 3 px shake, and the wrong shapes (circle on a triangle, rounded corners, to-and-fro scribble, oval, zigzag, a mess, a 12 px mark). `lists.ts` says which lines the judge must take and which it must refuse, with a reason each. `run.ts` hands them to the judge. Same exact known list. Under a minute. It judges only the drawing judge (`src/core/activities/writing`).

### 2.7 How-to sweep (`tools/howto/sweep.mjs`, 114 lines)

Needs the dev server on port 4462. It imports the tutorial registry straight from `/src/core/tutorials.ts` in the page, starts each game kind's scene by hand, drives the card's clock to the end of step 1 and step 2, and takes a picture of a fixed rectangle (`sweep.mjs:51-91`). Then it makes contact sheets with ImageMagick. A person looks at them. It checks nothing by itself.

### 2.8 The walk-through (`tools/dive/`, new in this checkout, not committed)

`walk.ts` is a step recorder: run an action, wait, take a picture, note the lines spoken since the last step, write `steps.json` and `steps.md` (`walk.ts:25-55`). `train.dive.ts` is a fixed script of 36 steps for the train table. It hears speech through the browser tests' stub of the device voice, which keeps the text of each line but no time (`tests/e2e/helpers.ts:114-129`). It taps with Playwright's `locator.tap()`, a one-frame tap.

One correction to the walk's notes. Step 20 says the straight pieces laid in step 19 "were turned by the game as their neighbours arrived". Pictures 19 and 20 show the same turns in rows 2 and 4, and the code turns only the square that was tapped (`src/core/lantern/train.ts:360-391`). Nothing was turned later. The pieces were laid upright in step 19 (section 5, finding 6).

## 3. Is the train table covered? Are the other studios?

### 3.1 Tool by tool

| Tool | Sees the train table? | Why |
|---|---|---|
| Tap sweep | Only its sign | The sign is a canvas image named `train-table` (`src/scenes/lantern/WorldScene.ts:289`), so the `place:calm` screen lists and taps it. No screen is defined for the open table (`screens.mjs:251-306`). |
| Motion sweep | No | It hammers Phaser targets only (`motion/sweep.mjs:126-127`). The table moves things with page animations (`train.ts:263`, `:340`), which the motion watch does not see. |
| Layout sweep | No | No studio screen (`tools/layout/screens.mjs`). Its page checks would apply to a dialog if a screen reached one, but none checks a button under another button. |
| Guess sweep, rules | No | The table is not a game kind. Its rules live in `src/core/lantern/train.ts`, outside `src/core/activities`. |
| Guess sweep, browser | No | It opens games with `__klaGames()` and `__klaOpenGame`, which list only map spots with a game kind (`src/main.ts:178-190`). |
| Scribble sweep | No | It judges the drawing judge only. |
| How-to sweep | No | The table has no entry in the tutorial registry. Its help is the `?` button. |
| Tester walk | No | No studio in `tests/simman/walk/screens.json`. |
| Walk-through, browser test, unit tests | Yes | Scripted, right-path only. |

The deep dive that made the guess and scribble sweeps left the studios out on purpose: "Not in this epic: ... the studios" (`.pHive/epics/games-deep-dive/docs/design-discussion.md:52`). The audit's game list has 118 kinds and no studio (`docs/audit/games.txt`).

### 3.2 What happens when the tap sweep taps the sign (read from the code, not run)

1. `place:calm` reaches Cloud Meadow the same way the walk-through did in step 1: map, the calm pin, go, the card's go (`screens.mjs:135-158`).
2. The probe lists the sign. The sweep taps it. The guide walks to (200, 660) and the action runs: the world scene pauses, `data-studio` becomes `train`, the dialog opens and speaks (`WorldScene.ts:290-304`).
3. The sweep records "works" with a marker change, a sound and a page change.
4. Before the next thing, the sweep sees that the list of running scenes changed (the world scene is paused) and starts a fresh visit (`sweep.mjs:466-468`). `studio` is not one of its 31 screen markers (`sweep.mjs:136`), so it does not know why.
5. Nothing inside the dialog is listed or tapped. The sign is counted as one working tap.

So the report says the sign works. It says nothing about the table.

### 3.3 The other dialogs

`grep showModal` finds 17 dialogs in `src/ui/`: bandJam, clay, clinic, greenhouse, jeweler, kitchen, kites, lanternCraft, mailroom, origami, picnic, quilt, salon, theater, toymaker, train, weather.

| State | Studios | Marker while open |
|---|---|---|
| Open to a child from a sign | train (Cloud Meadow), band (Music Pond), greenhouse (Sprout Patch shed), origami (Hop Dock), lantern-craft (Firefly Glen) | `data-studio` |
| Open to a child another way | clinic and salon (the dress-up house), picnic (the home map) | none written (`WorldScene.ts:158-165`, `:780-790`; `HomeScene.ts:488-500`) |
| Closed since 12-23 | jeweler, kitchen, kites, mailroom, quilt, theater, toymaker, weather (`src/core/lantern/studios.ts:11`), clay (`src/core/lantern/clay.ts:16`) | `data-studio` when opened |

None has a screen in the tap, motion or layout sweep. Nine of them use the shared tap-or-drag rack (`rackItem`, `src/ui/studioRack.ts:56-88`): train, quilt, kites, picnic, bandJam, salon, greenhouse, theater, lanternCraft. A fault in the rack is a fault in all nine, and no tool presses it.

## 4. Exactly what is missing

### 4.1 How to open the table

**As a child (works today, slow).** Fresh visit. Load. First tap to unlock sound. Map button at (214, 70). Calm pin at (191, 284). Tap the card's go spot from `data-map-peek-go`. Wait for `data-card` = `calm`. Tap `data-card-go`. Wait for `data-scene` = `world:calm` and `data-place` = `cloud-meadow-sky`. Tap the sign at design (200, 230). Wait for `data-studio` = `train` and `dialog.train[open]`. The tap sweep's `openPlace(h, 'calm')` already does everything up to the sign (`screens.mjs:135-158`). Three more lines finish it. Better than a fixed spot: find the sign by its name through the probe (`__tapProbe.list().targets.find(t => t.name === 'train-table')`), since every studio sign carries a name for tools (`src/scenes/lantern/studioSign.ts:21`).

**In a chosen state (missing).** The table opens on lesson 1 for a new child. Free play, where the founder's faults are, comes only after both lessons or one tap of the mode button. A check needs to start in each state:

- lesson 1, lesson 2: the default, and after lesson 1.
- free play, empty: set the child's save to `{ done: 2, table: [] }` before opening (`src/core/lantern/train.ts:317-320`). The guess sweep's browser part already reaches the game's services this way to set a level (`tools/guess/browser.mjs:99-104`).
- free play, full: a saved table of pieces.

**Fast (missing).** There is no test hook for studios like `__klaOpenGame` for games. Each open by taps costs a fresh visit and a walk. A hook `__klaOpenStudio(id)` next to the game hooks (`src/main.ts:175-190`) would cut that to under a second.

### 4.2 What to tap

All inside `dialog.train`:

- Top row, `header button`: Back, Repeat, the mode button, Help, Whistle, and in free play Passenger and Clear (`train.ts:143-149`, hidden by `:194`).
- The rack, `.train-rack button`: straight, curve, bridge, tunnel, chime, switch, cottage, and in free play the rubber (`train.ts:154-164`). Each answers a tap (pick) or a drag (drop) (`studioRack.ts:56-88`).
- The squares, `button.cell`: 24 in a lesson, 40 in free play. Each is named `<kind> <column> <row>` in its `aria-label` (`train.ts:210`).

The tap sweep's `listDom` would list all of these if it stood on the open table (`sweep.mjs:286-320`). But it taps each thing once, in document order, with nothing chosen first. Back comes first and closes the table. A square tapped with no piece chosen is a different test from a square tapped with a piece chosen. A child's play is a sequence, and the sweep has no notion of one.

### 4.3 What state to read

| Wanted | On the page today | Gap |
|---|---|---|
| Table open or closed | `#game[data-studio]` (`WorldScene.ts:297`, `:300`) | none |
| Lesson or free play | Only the mode button's `aria-label`, which names the other mode (`train.ts:192`) | readable but upside down |
| Piece chosen | `aria-pressed` on the rack button (`train.ts:205`) | none |
| Square wanted by the lesson | class `hint` (`train.ts:204`, `:211`) | none |
| What lies on a square | `aria-label` kind (`train.ts:210`) | the turn of the piece and the side of a switch are not on the page. Only the drawing shows them. |
| Train on the table, where it ends | `.engine` hidden or not, its `left` and `top` (`train.ts:213-214`, `:259-260`) | the path, its length and whether it was a loop are not on the page |
| The 7 seconds after a lesson when taps are ignored | nothing (`train.ts:226`, `:233`, `:301`) | not readable |
| Which line was said, when it began, when it ended | nothing. The tap probe counts sound starts by kind (`probe.mjs:27-61`). The test stub keeps text only (`helpers.ts:114-129`). `data-caption` is written only when captions are on or the sound is off (`src/ui/captionBar.ts:99-100`, `src/core/captions.ts:15-17`). | the main gap for the founder's first fault |
| Did the tap change anything | The probe counts page changes (`probe.mjs:64-77`) | Not usable as is. The table's `draw()` sets `aria-label` and `aria-pressed` on every square and rack button each time (`train.ts:203-212`). Setting an attribute to the value it already has still counts as a change for a `MutationObserver`. So every tap that redraws would read as "works" even when nothing visible changed. Read from the code, not run. |

### 4.4 What counts as a fault

Nothing written. The rules of the canvas games (listening wait, wrong-try ladder, moving up) live in `ActivityScene` and the rule classes. The studios use none of them. Section 6 proposes the list.

## 5. What a small-child check would find, from the code and the pictures

Each line gives the evidence. "Walk" means seen in the walk-through. "Code" means read from the code, not run. In this section and the next, `train.ts` alone is the screen, `src/ui/train.ts`. The rules file, `src/core/lantern/train.ts`, is written `core/train.ts`.

**The founder's five (all confirmed in the brief).**

1. "Lifted off the table." on every rubber tap. Walk steps 23 and 25: three taps, three lines; eight taps, eight lines. Code: `train.ts:235`. A lift plays no tone, only the sentence. Each new line also cuts the one before it (`src/core/lines.ts:222`), so a fast child hears the start of the word again and again.
2. Turning is said only at the end of the Help line (`content/lines/train.json`, `help`).
3. The rainbow is on the Repeat button in free play and on the mode button in a lesson (`train.ts:193`, `:196`). The engine picture is on the Whistle, on the Repeat button for a moment after a lesson, and on the train itself (`train.ts:147`, `:196`, `:213`).
4. The Whistle toots and sends the train. Nothing marks where the train starts. The engine is hidden until it runs (`train.ts:214`).
5. The rack lies over the bottom row of the free table (picture 20, picture 15). It does not in a lesson, where the table is 6 by 4 (picture 02). So a check that only looks at the table as it opens would miss it.

**Found while reading, not on his list.**

6. **A row of straight pieces does not make a line.** Picture 19: the straight piece tapped on all eight squares of row 2 gives eight upright pieces side by side, none joined. Code: the rule that turns a new piece (`fit`, `core/train.ts:89-110`) gives 10 for an end that joins, takes 1 for an end that points off the table or at a piece that does not join, and gives nothing for an end that points at an empty square. At the left edge an upright piece scores 0 and a flat one scores -1, so the first piece stands upright. Each next piece then scores 0 upright and -1 flat for the same reason. The plan says "a three-year-old never has to rotate" (`docs/plan/train-table.md`). For the most likely first build, she has to turn every piece. The unit test knows a part of this: "Laying a curve next to nothing leaves it unturned, so fix each by tapping until it joins" (`tests/unit/train.test.ts:115`).
7. **A train whose first piece is a straight piece never leaves its square.** Code: the train starts on the first track piece in reading order (`depot`, `core/train.ts:151-156`) and leaves by that piece's first end (`ride`, `core/train.ts:129-134`). A straight, bridge, tunnel or chime piece in free play is only ever turned 0 or 1 quarter turns (`core/train.ts:89-110`, `:384`), so its first end points west or north. Nothing joined can lie west or north of the first track piece in reading order. So the ride is one square long and "The train stopped where the track ends. Add more track to keep it going." follows after 0.45 s. The unit test holds the one-piece case (`tests/unit/train.test.ts:151-156`). A flat line of eight joined pieces behaves the same. The train moves only when the first piece is a curve or a switch that happens to face east or south.
8. **With the table covered, the train moved two squares.** Walk step 21 and picture 21: 37 pieces on the table, the engine stops on the third square of its path.
9. **A double tap undoes the game's own fit.** Code: a second tap on a square with the same piece chosen turns it a quarter (`core/train.ts:382-385`). A small child often taps twice. The first tap lays the piece turned to join, the second turns it away.
10. **The first tap on the free table does nothing.** Picture 15: no piece is chosen when free play opens. Code: a square tapped with no piece chosen in free play has no effect and no sound (`src/ui/train.ts:221-223`). In a lesson the same tap lays the wanted piece or repeats the cue.
11. **The game cuts its own lines.** Code: Whistle says "Toot toot! Here comes the train!" and, on an empty table, says "Lay some track first" in the same instant, which stops the first line (`train.ts:300-304`, `:251`; `lines.ts:222`). With a one-square ride the second line comes 0.45 s later. In Calm Mode the ride takes 0 ms (`train.ts:261`), so the stop line always cuts the toot line at once. Walk steps 21, 27 and 33 show both lines logged for one press.
12. **An instruction is not heard in full the first time.** Code: in a lesson every wrong tap, and every right tap that does not finish the lesson, calls `prompt()`, which stops the line being said and starts the cue again (`train.ts:241`, `:244`, `:216`). Walk step 3 and step 11 show the cue said again. The studios have no listening wait (`src/core/listen.ts` is used by the canvas games' panel only). A child who taps once a second never hears the first cue to its end. This breaks the founder's rule "an instruction is heard in full the first time".
13. **Seven seconds of taps that do nothing.** After a lesson is finished, squares and the Whistle ignore taps until the cheer ends, at least 7 s, with nothing on screen to say so (`train.ts:16`, `:226`, `:233`, `:297`, `:301`).
14. **One stray tap on the broom wipes the table.** Code: `train.ts:320-326`. No ask, no way back.
15. **Passenger with no train on the table shows nothing.** Code: the riders are drawn on the engine, which is hidden until a ride (`train.ts:213-214`). The press only speaks. With the sound off it is a dead tap. The fifth press empties the train and says nothing (`train.ts:305-309`).
16. **A finger that slides, a hand that rests (not measured).** Squares act on `click` (`train.ts:176`). Browsers do not send a click when the finger moved before lifting (W3C bug 26809, in Sources). The rack ignores every pointer that is not the first one down (`studioRack.ts:59`). So a slide across the table with a piece chosen probably lays nothing, and a resting palm probably blocks the rack. Both need a browser to confirm.
17. **The size test does not look for cover.** `tests/e2e/train.spec.ts:85-88` checks that every button is at least 88 px and inside the window, at 1024 by 768. It does not ask whether a tap at the button's middle reaches that button. That is why fault 5 passed.

## 6. Design: a small child at the train table

### 6.1 Three layers, cheapest first

The guess sweep has a rules part (Node, seconds) and a browser part (minutes). The same split fits here, with one layer between.

| Layer | Runs in | Time | Plays | Good for |
|---|---|---|---|---|
| A. Rules | Node, no browser | seconds | 300 seeded children on `TrainTable` (`src/core/lantern/train.ts`), calling `place`, `flip`, `lift`, then `depot` and `ride` | Does a child's build join up? Does the train go anywhere? |
| B. Dialog | the unit test's bare page (`tests/unit/trainUi.test.ts:7-29` already opens the dialog with speech and saves recorded) | under a second | The same children, by `click()` on the dialog's buttons, with a fake clock | What is said, how often, what a tap changes |
| C. Finger | a real browser at 1180 by 820, 1024 by 768 and 844 by 390 | a few minutes | Real touches: one-frame tap, held press, slide, double tap, two fingers | Can each square be reached? Does a real finger work? |

### 6.2 The children

| Child | What she does | Layer |
|---|---|---|
| Table tapper | Never touches the rack. Taps squares at random. | A, B, C |
| Row layer | Picks the straight piece, taps a row left to right, then the next row. | A, B |
| Coverer | Picks one piece and taps every square. Then another piece on what is left. This is what the founder's daughter did. | A, B, C |
| Blind | Random control or square, about one press a second. | A, B, C |
| Double tapper | As the row layer, but taps each square twice within 300 ms. | A, B, C |
| Button masher | Presses one top-row button eight times, then the next. | B, C |
| Rubber | Covers the table, then rubs out a row. | B |
| Slider | Puts a finger on a square or a rack piece and slides 20, 60 and 300 px before lifting. Reuses the scribble sweep's hand shapes for the path. | C |
| Rester | Keeps one finger or a palm down on the table and taps with another. | C |
| Holder | Presses each control for 30, 150 and 600 ms. | C |
| Waiter | Opens the table and does nothing for 30 s. | B, C |
| Each-in-turn | Presses every control once, in reading order, and a picture is kept of each. | C |

### 6.3 The rules

Numbers in brackets are starting values to tune. "Founder" names which of his five faults the rule would have caught. "Today" is what the evidence in section 5 says the rule would report now.

**Getting in and out**

| # | Rule | Pass | Fail | Founder | Today |
|---|---|---|---|---|---|
| 1 | The table opens | From a fresh visit, a tap on the sign shows the dialog and `data-studio` = `train` within [15 s] | It does not | | Passes (browser test) |
| 2 | A child can always leave | After any [60] random presses, one press of Back closes the table within [2 s]. Back is never covered, hidden or ignored. | Any state where Back does not close it | | Not measured |
| 3 | No dead stretch | At every moment, a press on a square or a control answers within [1 s], or the thing looks switched off | Presses are ignored for longer with nothing to show it | | Fails (code: 7 s after a lesson) |

**Every square can be tapped**

| # | Rule | Pass | Fail | Founder | Today |
|---|---|---|---|---|---|
| 4 | A tap reaches what it aims at | For every square and control, in every state (lesson 1, lesson 2, free empty, free full) and at all three window sizes, the middle and four inner points belong to that element (`elementFromPoint`) | Any point belongs to something else | 5 | Fails (walk: bottom row, columns 2 to 7, free play at 1180 by 820) |
| 5 | Big enough | Every visible control and square is at least 88 CSS px each way and inside the window, at all three sizes | Smaller or outside | | Passes at 1024 by 768 (browser test). Other sizes not measured. |

**What is said**

| # | Rule | Pass | Fail | Founder | Today |
|---|---|---|---|---|---|
| 6 | No line more than twice in ten seconds | In any 10 s, no line starts more than [2] times, whatever she presses | Three or more starts | 1 | Fails (walk: "Lifted" 8 times; code: the lesson cue on every wrong tap, the Whistle pair on every press) |
| 7 | A thing done many times makes a sound, not a sentence | Lay, lift, turn and switch each play a tone every time and say words at most the first time in a visit | Words on the second use, or no tone | 1 | Fails (code: lift has words and no tone) |
| 8 | An instruction is heard in full the first time | The first time each cue, the free-play line and the Help line is said, it ends by itself before any other line starts, while the blind child keeps tapping | It is cut or started again | | Fails (code, walk step 3) |
| 9 | The game does not cut its own line | No line starts within [1 s] of another unless she pressed something between them | Two lines from one press | 4 | Fails (walk steps 21, 27, 33) |
| 10 | Sound off still works | With the sound off, every press that does something shows it | A press whose only answer is speech | | Fails (code: Passenger with no train out) |

**Every press answers**

| # | Rule | Pass | Fail | Founder | Today |
|---|---|---|---|---|---|
| 11 | No dead press | Each press on a square or control changes pixels at or near it, or plays a sound, within [1 s]. Pixel change is measured against what the screen does by itself, as the tap sweep does. | Neither | | Fails (code: a square in free play with nothing chosen; the rubber on an empty square, walk step 24) |
| 12 | A real finger works | A press of 30, 150 and 600 ms gives the same result as a one-frame tap, on every control | Any difference | | Not measured |
| 13 | A sliding finger is not lost | A press that slides up to [40 px] before lifting still counts as a tap on a square. A slide across squares with a piece chosen lays that piece on each, or does one clear thing. | Nothing happens | | Probably fails (code); not measured |
| 14 | A resting hand does not block play | With one finger down on the table, taps by another finger still work on squares and the rack | They are ignored | | Probably fails for the rack (code); not measured |
| 15 | Two taps are one tap | Two taps within [400 ms] on an empty square leave the table as one tap would | The second tap changes it | 2 | Fails (code: the second tap turns the piece) |

**The build works for a child who does not plan**

| # | Rule | Pass | Fail | Founder | Today |
|---|---|---|---|---|---|
| 16 | A row makes a line | The row layer's eight straight pieces join end to end (7 joins) on an empty table, on every row | Fewer joins | his daughter "just covered the thing in train tracks" | Fails (picture 19: 0 joins in row 2) |
| 17 | The train goes somewhere | After the row layer, the ride passes all eight squares. After the coverer, the ride is at least [8] squares. For 300 blind children with [16] pieces each, the ride is 3 squares or more for at least [75] in 100. | Shorter | 4 | Fails (walk: 2 squares moved with 37 pieces; code: 1 square for any line that starts with a straight piece) |
| 18 | The start is shown before the press | When there is track, something on the table marks where the train will start | Nothing | 4 | Fails (code) |
| 19 | A stop is shown where it happens | When a ride ends early, the end square is marked, and the words are covered by rule 6 | Only a sentence | 4 | Fails (code) |
| 20 | One stray press does not lose her work | No single press removes more than one piece, or it can be taken back with one press | The table is wiped | | Fails (code: Clear) |
| 21 | A lesson can be finished, and not by luck alone | Reported, not failed: how many presses the table tapper needs to finish each lesson, and whether she ever touched the rack | | | Not measured. By the code she can finish both lessons without choosing a piece (`train.ts:221`). |

**Pictures and names**

| # | Rule | Pass | Fail | Founder | Today |
|---|---|---|---|---|---|
| 22 | One picture, one job | Across every state, no two controls with different names show the same picture, and no control takes on another control's picture | A shared picture | 3 | Fails (code: the rainbow, the engine) |
| 23 | Every thing she can do is shown, not only said | The adapter lists each action (lay, turn, lift, switch, send, rider, clear, change mode) and what on screen shows it. Each has something. | An action with words only, or nothing | 2 | Fails (turn has only the end of the Help line; the Help animation shows lay only, `train.ts:328-341`) |
| 24 | Name it | The each-in-turn child's contact sheet (each control, what was heard, the table before and after) is given to a reader, or a vision model, who is not told the names. At least 4 in 5 controls are said right. This is the tester walk's "name-it" method (`docs/dev.md:76-83`) used on buttons. | Under 4 in 5 | 2, 3 | Not measured. The founder's own words are one reading: he could not name the rainbow. |

**Standing checks**

| # | Rule | Pass | Fail | Today |
|---|---|---|---|---|
| 25 | Calm Mode and reduced motion | Rules 3 to 20 hold with Calm Mode on | Any fails only there | Rule 9 fails harder (code: 0 ms ride) |
| 26 | No page errors | Five minutes of blind play gives no page error | Any | Not measured |
| 27 | Kept for the child | After the blind child's play and a reload, the same pieces are on the table | A difference | Passes for one piece (browser test) |

### 6.4 Would it have caught his faults first?

| Founder's fault | Rules that catch it | Cheapest layer |
|---|---|---|
| 1. "Lifted" on every touch | 6, 7 | B, under a second |
| 2. Nothing says a second tap turns | 15, 23, 24 | A for 15; C and a reader for 24 |
| 3. The rainbow | 22, 24 | B for 22 |
| 4. The Whistle, the start, the stop | 9, 17, 18, 19 | A for 17; B for 9 |
| 5. The rack over the bottom row | 4 | C |
| "She just covered the thing in train tracks" | 16, 17 | A, seconds |

Rules 6, 7, 9, 15, 16, 17 and 22 need no browser. They could run in the unit tests on every pull request.

### 6.5 A known list, as the other sweeps keep

The check should keep an exact list of known failures, the way the guess and scribble sweeps do (`tools/guess/known.ts`). The first run writes today's failures. The redo removes them line by line. A new failure fails the check, and so does a listed line that now passes.

## 7. What the game has to give the tools

Small, test-only, and the same for every studio.

1. **A speech log.** Next to `__klaSay` (`src/main.ts:593`): under `navigator.webdriver`, keep `{ id, text, startedAt, endedAt, cutBy }` for every line, from `lines.onSpeak` and `lines.onCaption` (`src/core/lines.ts:259-268`). Rules 6 to 9 for every game and studio then need no stub and work with the recorded voice.
2. **A studio hook.** `__klaStudios()` and `__klaOpenStudio(id, save)` next to `__klaOpenGame` (`src/main.ts:175-190`).
3. **State on the dialog.** `data-mode`, `data-level`, `data-step`, `data-tool`, `data-busy` (the cheer), `data-ride` (idle, running, stopped), `data-ride-length`, `data-ride-end`; on each square `data-kind`, `data-rot`, `data-to`. `markState` already does this for the canvas (`src/services.ts:62-66`).
4. **A `data-studio` marker for clinic, salon and picnic**, which write none.
5. **In the tap sweep:** add `studio` to its screen markers (`tools/taps/sweep.mjs:136`), and count a page change only when a value really changed (`tools/taps/probe.mjs:64-77`).

## 8. What is general and what is this game's

### 8.1 The test: does the file know this game?

A file is general if it would work on another touch game with no edit. It is engine-specific if it knows Phaser 3 but not this game. It is the game's if it names a screen, a marker, a rule class or a line of this game.

| File | Lines | General | Phaser 3 | This game | Notes |
|---|---|---|---|---|---|
| `tools/taps/harness.mjs` | 179 | serving a build, browser flags, the made-up host, slow factor, clearing a visit, `tapPage`, `waitData` | | `DESIGN` 1180 by 820 (`:14`), `#game` and `#game canvas` (`:101-103`), `settled()` reading the camera and the guide (`:125-138`), `load()` waiting for `data-scene` and `__klaGame` (`:139-147`), `unlock()` tapping "open snow" (`:149-153`) | split |
| `tools/taps/probe.mjs` | 707 | sound counter (`:27-61`), page change counter (`:64-77`), `state()` | tween poll, geometry, hit test, `list()`, `receiverAt`, `frames` (`:80-625`, `:643-697`) | the two page globals (`:20`, `:83`), the word list for "looks tappable" (`:23`), 1180 (`:146`), the `ui` scene as the top bar (`:402`), the 120 px top band (`:556`) | split three ways |
| `tools/taps/sweep.mjs` | 590 | the loop, the before and after watch, the pixel diff, crops, `listDom`, flags, finding a thing again, workers, the command line | | the three marker lists (`:133-136`), the wait for the guide's walk (`:223-229`), the dev tool names (`:327`), the tutorial switch (`:119-121`), the home-stop sharing (`:439-449`), the output path (`:67`), 44 px (`:347`) | mostly general; move the lists to config |
| `tools/taps/screens.mjs` | 316 | the shape of a screen: `{ id, title, reach, atStop, collectGames, expand }` | | everything else | stays |
| `tools/taps/report.mjs` | 91 | all of it, bar a few words ("the guide walked") | | | moves |
| `tools/motion/sweep.mjs` | 279 | `hammer`, `drags`, `hammerAll` (`:96-147`) | the motion watch it reads lives in the game (`src/core/motionWatch.ts`) | the game hooks, the listen switch | split |
| `tools/layout/probe.mjs` | 790 | the page checks (`:660-745`) | the canvas checks | the top bar, the medallion, the lantern | split |
| `tools/guess/children.ts` | 108 | all (one type import) | | | moves |
| `tools/guess/known.ts` | 30 | all | | | moves |
| `tools/guess/exact.ts` | 29 | all | | | moves |
| `tools/guess/load.mjs` | 14 | all (needs Vite in the host repo) | | | moves |
| `tools/guess/types.ts` | 154 | `Pick`, `Seat`, `Driver`, `NotPlayed`, `RoundKind`, `row`, `pairPicks`, `seat` | | the `Mark` union and its helpers, which mirror this game's panel (`:19-31`, `:93-119`) | split |
| `tools/guess/play.ts` | 163 | the sitting loop, the tap cap, the give-up rule | | the sitting book, the record, the puzzle count | split behind an interface |
| `tools/guess/rules.ts` | 175 | the runner, the seeds, the figures | | the lists of kinds, worlds and levels | split |
| `tools/guess/checks.ts` | 203 | the five checks as ideas, the exempt and card file formats, the comparison | | the numbers 40, 25, 75 and the rounds 24, 10, 15, which are this game's Rule 5 | moves, with the numbers as config |
| `tools/guess/sweep.mjs` | 258 | workers, the known list, the report, the command line | | the slow-first list (`:68`), paths | moves, with config |
| `tools/guess/browser.mjs` | 228 | the two children as ideas | | every marker it reads, the hooks, the sound and level calls, the bar's names | stays, rewritten on the core later |
| `tools/guess/games/*.ts` (7 files) | 1,218 | | | all: one driver per game | stays |
| `tools/guess/*.json` (3 files) | | | | all: data | stays |
| `tools/scribble/hand.ts` | 297 | all. Its own header says "Geometry only: nothing here knows a game or a judge" (`:4`). It imports six small geometry helpers from the game. | | | moves, with those helpers copied |
| `tools/scribble/turns.ts` | 160 | all, bar a type import | | | moves |
| `tools/scribble/run.ts` | 283 | the two-list runner, the seeds, the known list | | the triangle's "roundest corner" report (`:139-151`) | split |
| `tools/scribble/lists.ts` | 314 | the shape of an entry: id, what, why, asked of, how drawn | | the entries: letters, shapes, bands | stays; the entry type moves |
| `tools/scribble/models.ts` | 410 | | | all | stays |
| `tools/scribble/sweep.mjs` | 214 | workers, known list, report | | printed words, the slow-first list | moves, with config |
| `tools/howto/sweep.mjs` | 114 | the contact sheet (`:102-113`) | | the rest | stays; the sheet moves |
| `tools/dive/walk.ts` | 55 | all, bar the import of `spoken` | | | moves |
| `tools/dive/train.dive.ts` | 141 | | | all | stays |
| `tests/e2e/helpers.ts` | parts | `tapDesign`, `holdDesign` (`:8-28`), `recordSpeech`, `endSpeech`, `spoken` (`:114-141`) | | the rest | these five move |

By my rough count of the tool code (about 8,200 lines in `tools/taps`, `motion`, `layout`, `guess`, `scribble`, `howto` and `dive`, not counting the data files): about 3,100 lines are general, about 1,200 know Phaser 3 only, and about 3,900 are this game's. Most of the game's share is in files that are adapters by nature: the screens (534 lines), the game drivers (1,218), the letter models and lists (724), the guess sweep's browser part (228).

### 8.2 Proposed split

```
shared tools repository
  core/
    serve.mjs        serve a build folder, build, ports            from taps/harness.mjs
    browser.mjs      launch flags, the made-up host, fresh visit   from taps/harness.mjs
    finger.mjs       tap, hold, slide, double tap, two fingers,    from tests/e2e/helpers.ts (tapDesign, holdDesign),
                     hammer, drag                                  motion/sweep.mjs (hammer, drags); slide and two fingers are new
    ears.mjs         sound counter; speech log with times          from taps/probe.mjs (sounds), tests/e2e/helpers.ts (recordSpeech); times are new
    eyes.mjs         screenshots, pixel diff, crops, contact sheet from taps/sweep.mjs (grey, diffFrac, regionAround, saveCrop), howto/sweep.mjs (sheet)
    page-probe.mjs   page buttons, cover, size, page changes        from taps/sweep.mjs (listDom), taps/probe.mjs (page change counter), layout/probe.mjs (page checks)
    tap-sweep.mjs    the one-tap-each loop                          from taps/sweep.mjs
    report.mjs                                                      from taps/report.mjs
    children.ts      the made-up children                           from guess/children.ts; the table children of section 6.2 are new
    sitting.ts       play a child against a driver                  from guess/play.ts, guess/types.ts, guess/rules.ts
    checks.ts        the checks, numbers from config                from guess/checks.ts
    known.ts         the exact known list                           from guess/known.ts
    exact.ts         the arithmetic                                 from guess/exact.ts
    load-ts.mjs      load a repo's TypeScript in Node               from guess/load.mjs
    walk.ts          the step recorder                              from dive/walk.ts
    stroke/hand.ts   a child's lines                                from scribble/hand.ts
    stroke/turns.ts  sharp turns of a shape                         from scribble/turns.ts
    stroke/run.ts    pass list and fail list against any judge      from scribble/run.ts
    rules/           the child-at-a-screen rules of section 6.3     new
  engines/
    phaser3/probe.mjs    list, hit areas, who gets a tap, tweens    from taps/probe.mjs
    phaser3/layout.mjs   canvas layout checks                       from layout/probe.mjs
    dom/probe.mjs        dialogs and buttons                        new, small
  bin/               one command per check
  skill/SKILL.md     how to run them on any game
  adapter.d.ts       what a game must supply

in each game's repository
  play-adapter/
    game.config.mjs  design size, root and canvas selectors, page globals, "loaded" test, unlock tap,
                     marker lists, dev tool names, sizes (44, 88), output folder, build command
    screens.mjs      how a child reaches each screen                today tools/taps/screens.mjs, tools/layout/screens.mjs
    studios.mjs      how to open each dialog in each state, what    new
                     to tap, how to read it, its actions
    guess/           drivers, marks, cards.json, exempt.json,       today tools/guess/games/, browser.mjs, *.json
                     known-failures.json
    scribble/        models, lists, known-failures.json             today tools/scribble/models.ts, lists.ts, *.json
    howto.mjs        which states to picture                        today tools/howto/sweep.mjs
    walks/           *.dive.ts                                      today tools/dive/train.dive.ts
```

### 8.3 What an adapter must supply

For any screen or dialog a child can be on:

- `open(h, state)`: get there from a fresh visit. Returns true, or a sentence saying why not.
- `isOpen(h)` and `leave`: how to tell she is still there, and the control that leaves.
- `things(h)`: what she can press, each with a name and a role (tool, square, control, leave).
- `read(h)`: the state as plain data (mode, chosen tool, what is on each square, busy or not).
- `actions`: each thing she can do, with what on screen shows it (for rule 23).
- `rules`: numbers that differ by game (smallest size, the speech window, the dead-press time).
- Optional `core`: a plain rule class for layer A, with how a made-up child presses it.

For the train table: `open` is section 4.1; `things` is section 4.2; `read` needs the markers of section 7; `core` is `TrainTable`.

### 8.4 What the skill would say

1. What the checks are for and what each made-up child does, in a table.
2. How to write an adapter for a new game: the six parts above, with the train table as the worked example.
3. How to run each check, what it needs (Node only, a build, a browser), how long it takes, and the folder rules for output.
4. How to read a report, and that it is a list to look at before it is a verdict.
5. How the known list works: exact, only gets shorter, a new line needs a reason.
6. What the tools cannot see: whether a picture is understood, whether a child enjoys it. Those need the name-it sheet and a real child.
7. Machine notes: few workers, waits stretched by load, one port per checkout.

### 8.5 Order of work that keeps the game's checks green

1. Build the table check in this repo first, on the existing helpers, with its known list. It is needed now for the redo.
2. Pull out the files marked "moves" with no change in behaviour, and point the game's tools at the shared copy. The guess and scribble known lists must come out the same, line for line.
3. Then split the mixed files (harness, probe, sweep, play, rules, run) behind the adapter.
4. Write the skill last, from what step 2 and 3 taught.

## 9. Open points

- Rules 12, 13 and 14 are read from the code. A ten-minute browser run would settle them.
- The numbers in brackets in section 6.3 are first guesses. The tap sweep's 44 px and the brief's 88 px differ; the adapter should carry 88 for the studios.
- The cause of the rack lying over the bottom row was not measured here. The table keeps its 8 by 5 shape (`src/ui/train.css:40-54`) inside a row that may be shorter than that shape needs.
- Whether the lessons count as "won by a coin flip" when a child who never picks a piece can finish them (rule 21) is the founder's call. In the guess sweep's words these are "shown" levels: the wanted square glows from the start.
- The scribble sweep's own notes say nobody has measured a real child's line on a tablet yet (`docs/dev.md:279`). The same holds for how long a small child's press lasts and how far it slides. The values here come from the hold helper's comment (50 to 200 ms) and from published studies, not from this game's players.

## 10. Sources

Code and docs, all under `/pantheon/code/worktrees/kids-learning-app/train-dive`:

- `tools/taps/sweep.mjs`, `screens.mjs`, `harness.mjs`, `probe.mjs`, `report.mjs`
- `tools/motion/sweep.mjs`, `tools/layout/probe.mjs`, `tools/layout/screens.mjs`
- `tools/guess/sweep.mjs`, `browser.mjs`, `rules.ts`, `play.ts`, `children.ts`, `checks.ts`, `types.ts`, `known.ts`, `exact.ts`, `load.mjs`, `games/index.ts`
- `tools/scribble/sweep.mjs`, `run.ts`, `hand.ts`, `lists.ts`, `models.ts`, `turns.ts`
- `tools/howto/sweep.mjs`, `tools/dive/walk.ts`, `tools/dive/train.dive.ts`, `tools/dive/playwright.config.ts`
- `package.json:34-39` (the scripts), `scripts/verify.mjs:105-136` (the tiers)
- `docs/dev.md:65-279`, `docs/decisions.md:137`, `:184`, `docs/plan/train-table.md`
- `.pHive/epics/games-deep-dive/docs/design-discussion.md:52`, `:177-184`; `docs/audit/RUBRIC.md`; `docs/audit/games.txt`; `docs/verify-baseline.md`
- `.pHive/epics/games-deep-dive/stories/gdd-01-sitting-book-and-guess-sweep.yaml`, `gdd-02-scribble-sweep.yaml`
- `src/ui/train.ts`, `src/ui/studioRack.ts`, `src/ui/train.css`, `src/core/lantern/train.ts`, `src/core/lantern/studios.ts`, `content/lines/train.json`
- `src/scenes/lantern/WorldScene.ts:155-216`, `:265-306`, `:780-790`; `src/scenes/lantern/studioSign.ts:64-90`; `src/scenes/lantern/HomeScene.ts:488-500`; `src/scenes/WalkScene.ts:352-372`
- `src/main.ts:175-190`, `:586-593`; `src/core/lines.ts:216-268`; `src/ui/captionBar.ts:99-145`; `src/core/captions.ts:15-17`; `src/services.ts:62-66`
- `tests/e2e/train.spec.ts`, `tests/e2e/helpers.ts:8-28`, `:114-141`, `tests/unit/train.test.ts:103-157`, `tests/unit/trainUi.test.ts:7-29`
- The walk: `/pantheon/scratch/kids-learning-app/train-dive/walk/steps.md`, pictures 02, 15, 19, 20, 21

Outside reading (all searches were generic):

- Nielsen Norman Group, "Design for Kids Based on Their Stage of Physical Development": at 3 to 5, fine motor skill is very limited; tapping is easiest; precise dragging is hard; offer a tap in place of a drag; targets of at least 2 cm by 2 cm. https://www.nngroup.com/articles/children-ux-physical-development/
- A 2015 conference chapter on young children's touch gestures. It reviews earlier work, among it a study by Vatavu and others of tap, double tap and drag and drop with 89 children aged 3 to 6. https://rd.springer.com/chapter/10.1007/978-3-319-22668-2_42
- Nacher and others, multi-touch gestures for pre-kindergarten children (tap and drag success at ages 2 to 3). https://riunet.upv.es/bitstream/handle/10251/64752/IJHCS-Nacher.pdf?sequence=2
- Anthony and others, a review of children's touch and gesture input: younger children have more trouble hitting targets, and it cites work on children's unintended touches. https://init.cise.ufl.edu/wp-content/uploads/sites/378/2019/03/anthony-et-al-IJHCS2019-MTAGIC-final-preprint.pdf
- W3C bug 26809: a press that moves before release gives no click in the browsers tested. https://www.w3.org/Bugs/Public/show_bug.cgi?id=26809
- MDN, the `pointercancel` event. https://developer.mozilla.org/docs/Web/API/Document/pointercancel_event
- gremlins.js, a library that fires random touches at a page and logs errors: prior art for the blind child, with no rules about what a good answer is. https://www.npmjs.com/package/gremlins.js
