# Grill Record — open-world, land that arrives by itself (ow-25)

**Source draft:** `.pHive/epics/open-world/docs/land-design.md` (draft 1, 2027-01-02, on dev d7074627)
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** present (`research-brief.md:46-51`; the one that applies: "Nothing is fetched while a child plays" against a later download)
**round_number:** 1
**unresolved_count:** 20
**Generated:** 2027-01-02T07:31:02-06:00

## Summary

- Vocabulary mismatches: 2 findings
- Hidden assumptions: 11 findings
- Unresolved tensions: 3 findings
- Convention violations: 3 findings
- Posture mismatches: 1 finding

Most serious first, across all categories: H1, H2, H3, H4, H5, U1, H6, H7, U2, H8, H9, C1, H10, C2, H11, C3, U3, P1, V1, V2. Within each category the order is the same.

"Draft" lines are lines of `land-design.md`. Code was read, not run: no build, no browser test. Four things were measured from files in the repo: the sizes of the tiles, the size of the backdrop picture, the junctions in each column, and the draft's own table. Short names: `HomeScene.ts` is in `src/scenes/lantern/`, `packs.ts`, `boot.ts`, `installHelp.ts` in `src/core/`, `worldMap.ts`, `homeMap.ts`, `tileBlocks.ts` in `src/core/lantern/`, `sw-update.js` in `public/`, `pwa.ts` in `src/`.

Words used here: a tile is one painted picture of the map, 1376 x 768 painting px. The 3 x 3 is the nine tiles round the guide, which the map loads (`worldMap.ts:244-253`). The smear is what the draft calls "the soft picture": the one backdrop picture under all tiles.

## Vocabulary mismatches

- **V1** — "The far land" and "pictures" are the grown-up's words for a thing that is neither far nor, to them, pictures.
  - Draft location: lines 45-49 ("The far land: 5 of 16 pictures saved"), line 22 (`land`)
  - Reference: the pack starts at column 3, the tile next to Shell Shore, and holds Word Beach with its six word games (`docs/decisions.md:317`). The draft's own plan puts the two rows north of the village in it later (lines 13, 20-21: the core "does not grow"), one tile from the village square. The line beside it says "Sharper pictures: 5 of 36 saved" (`installHelp.ts:122-128`): two counts of "pictures" that mean different files. "Land" is also the pack's id, any opened region ("Land never closes again", line 40) and unopened tiles ("land that is not open", line 52).
  - Question for planner: what does a grown-up call this, so that it still fits when the north is in it, and how does it read next to the sharp tiles' line?

- **V2** — Two names in the draft point at the wrong thing in the code.
  - Draft location: line 30 (`?v=<hash>`), line 36 ("not a 'needed' file (`firstLoad.ts`)")
  - Reference: `?v=` already means the build's id, on tiles outside the open block (`HomeScene.ts:1311-1314`); a pack file's hash is `?h=` (`packs.ts:151`, `sw-update.js:191`). Which files are needed is decided in `HomeScene.ts:407-408`, not in `firstLoad.ts`, and the rule that uses it is `mayOpenWithout` (`boot.ts:64-67`), which does more than ask "needed?" (H1).
  - Question for planner: one meaning for `?v=`, or another letter for the second?

## Hidden assumptions

- **H1** — Draft assumes that calling a land tile "not needed" lets the first screen open. It does not, and the child it fails most often stands in the core.
  - Draft location: lines 36-38 (decision 5)
  - Evidence:
    - The game opens without a picture only when it is not needed, at most three are missing, and the page has been loaded again in this visit (`boot.ts:57-67`; `firstLoad.ts:5-12, 35`). Offline the page is not loaded again by itself (`docs/decisions.md:307`: it "asks whether the site answers before any reload"). So the gold button comes first in every case, and with four or more missing it never goes away.
    - The scene loads the whole 3 x 3 before it opens, by the plain address (`HomeScene.ts:412-416`). A guide left on land has up to nine land tiles in it. A guide left in column 2, which is in the core, has the three tiles of column 3 in it: 43 of the 487 junctions are in column 2 (counted from `homeMap.ts`).
    - The draft moves the guide when "the tile under the guide did not come" (line 37). The other eight are not spoken of, and the village's own nine tiles are not in the load that just ran.
    - To know that a tile "did not come" the loader has to wait for it. The loader has no time limit (no `loader` settings in the game's config; Phaser's default is 0, `node_modules/phaser/src/loader/XHRSettings.js:28, 46-47`). On a line that stalls, the loading screen stays.
    - The way of decision 3 (ask the worker, wait for its answer, then load) cannot run inside `preload()`, which queues files at once. Whether a tile is saved is only known after the worker's first answer (`packs.ts:172-174, 191-194`); `HomeScene.ts:1243-1244` already has to treat "not known yet" apart.
  - Why this matters: a child left at the east end of the shore, offline, with the pack not in: a gold button, and after the press a map that may open. A child left on an island: a gold button that cannot work. This is H1 of `grill-record-east.md`, still open, and a test holds today's behaviour (`tests/e2e/open-south.spec.ts:90-124`).
  - Question for planner: which tiles does the first screen load and watch, what decides "wake in the village" before anything is loaded, and what is on screen in the village's 3 x 3 at that moment?

- **H2** — Draft assumes asking again every 10 s is harmless. For a tile the server has in a newer painting it is a download that repeats without end.
  - Draft location: line 33 ("asked for again every 10 s while it is wanted"), line 28 ("the check fails and the soft picture stays until the update")
  - Evidence: the worker fetches the whole file with `cache: 'no-store'`, then checks the hash, and answers `wrong` (`sw-update.js:213-221`). Nothing is kept, so the next try downloads it all again. A land tile is 0.08 to 0.31 MB (measured). An update can wait for its tap for days (`pwa.ts:10-19`; the bar shows only on the map). One repainted tile in view: about 0.2 MB every 10 s, some 70 MB an hour, for as long as the child plays there; a 3 x 3 of them, up to 2 MB every 10 s. The limit on spoilt downloads (`MAX_SPOILT`, `packs.ts:50-51, 279, 303`) is for the background run only.
  - Also: the loader refuses a second file with a key that is still on its way, without a word (`node_modules/phaser/src/loader/LoaderPlugin.js:546, 572-609`). With no time limit (H1), a request that stalls holds its tile's key, and every later try for that tile is dropped: that tile never loads until the scene is started again.
  - Why this matters: the family with "Keep the download small" on is the one that pays for it, and the server does too.
  - Question for planner: which answers are tried again (`offline`, `wrong`, `room`, no answer), how often, and what ends a request that hangs?

- **H3** — Draft assumes land, once saved, stays saved ("Land never closes again"). Every update that repaints a tile takes that tile off the tablet's map until it is fetched again.
  - Draft location: line 40 (decision 6), lines 22-23, line 47
  - Evidence: the new game asks only for its own hashes (`packs.ts:197-201`). The old picture is still in the cache (`packs.ts:304-306`) but nothing asks for it. The install changes over as a whole (`pwa.ts:8-12`); a pack does not. After the tap the new land arrives only after 10 s of map, the voice's later clips, with 150 MB free (draft line 25). While an update is coming in or waits for its tap, no pack file is fetched at all (`pwa.ts:43-44`; `packs.ts:289, 293`), and the draft does not say whether a walked tile is.
  - Who is hit: a grown-up taps the update before a trip, closes the tablet, and the repainted tiles are the smear for the whole trip. The coast and the islands are repainted in most stories now (ow-19 to ow-24). This is U2 of `grill-record-packs.md`: the draft answers "never closes" and the child gets the smear instead.
  - Question for planner: may a game show a saved tile of the version before it until its own has come, and is a walked tile fetched while an update waits?

- **H4** — Draft assumes "soft ground is playable". The soft picture gives one tile 86 x 48 px, and what stands on it is not all in the install.
  - Draft location: lines 39-40 (decision 6), lines 28, 33, 38
  - Evidence:
    - `worlds/backdrop.webp` is 1032 x 576 px for the whole painted block of 12 x 12 tiles (`tileBlocks.ts:13`; `HomeScene.ts:107-108, 489`). One tile is 86 x 48 px of it, stretched 16 times each way: colour, no shapes.
    - A door is a tap area with no picture of its own; the hut it opens is paint in the tile (`HomeScene.ts:2850-2862`). Buildings that answer are outlines of paint (`docs/decisions.md:311, 313`).
    - Parts that are drawn, not cut, still draw: the lighthouse's windows light up as yellow four-sided shapes (`HomeScene.ts:3818-3833`; `worldThings.ts:264-274`), with no lighthouse under them. A picked thing with no mend leaves a patch of soil (`HomeScene.ts:4360-4362`) and nothing comes out of it (`:4363, 4371`).
    - A pin on the picture map moves the guide at once (`HomeScene.ts:1408-1431`): nine missing tiles together. The picture map itself shows that land sharp, from sheets in the install (`HomeScene.ts:112`; `public/assets/lantern/worlds/map/`).
    - The rule is that the game "never opens the map with holes in it" (`docs/decisions.md:307`).
  - Why this matters: a child sees round signs and a guide on a blur, taps where a hut should be, and a window lights up in mid-air. It looks broken, and offline it stays so.
  - Question for planner: what does a child see on a tile that is not there (and for how long on a slow line), and which things may answer before their tile has come?

- **H5** — Draft says nobody loses offline play of a place they have, because the land is not released. The games on it are released.
  - Draft location: lines 22-23 ("None of that land has been released to families, so nobody loses offline play")
  - Evidence: the six word games of Picture Pond now stand at the beach huts on tile 3,1, and the five games of Number Pier at the pier on 4,1; a child who can walk no longer enters those rooms (`docs/decisions.md:317, 322`). Families play all eleven offline today, in rooms. Two tests hold that they play offline on the new land straight after the install: "offline the guide wakes on the beach and a hut game plays (AC10)" (`tests/e2e/open-east.spec.ts:410-430`) and the same at the pier (`tests/e2e/open-islands.spec.ts:432-452`). With the draft the guide wakes in the village and the games are round signs on a smear.
  - Standing rule: "do not switch off or remove what players see without his yes" (`research-brief.md:44`).
  - Question for planner: where do a family's eleven games stand on a tablet that has not got the pack, and is that put to the founder?

- **H6** — Draft assumes a full tablet is a small case with one fallback. The fallback downloads twice, is not checked, and the kept tiles are the first thing an update throws away.
  - Draft location: lines 29-30, line 49, line 25
  - Evidence:
    - "The worker has just checked that the server's picture is the right one": the worker's copy is gone (`no-store`, `sw-update.js:212-213`), and the map's request is a second one, with nothing to check it. A release between the two shows the new painting under old trails (H2 of `grill-record-east.md`). The tile is 0.2 MB twice, at every visit, on the tablet with the least room.
    - `room` is also the answer when the packs were dropped while the file was on its way (`sw-update.js:222`).
    - A failed update with under 150 MB free, or the third failure in a row, deletes every pack file (`pwa.ts:141-147`; `sw-update.js:247-251`): the land with it, also tiles a child walked to with the switch on.
    - The draft does not say whether a walked tile is kept when under 150 MB are free. If it is, it takes the room the rule keeps for the update (`packs.ts:48-49`); if not, line 49 means a download at every visit.
  - Question for planner: under 150 MB free, is a walked tile kept, and what does the no-room branch buy over "the soft picture stays"?

- **H7** — Draft says "same rules as today". Today's first rule is "only a device that draws sharp tiles", and it is built into four places.
  - Draft location: lines 24-25 (decision 2), line 41 (decision 7)
  - Evidence: no download starts unless the device draws them (`packs.ts:279`); the run stops at the first file when it does not (`:293`); there is no switch and no line (`:219-220`); a browser with no worker is told it draws none (`:110`). The files of all packs are one flat list (`:170`), so "land before sharp" is the order of that list, and one stop rule ends both. Two spoilt runs stop everything until the game is opened again (`:50-51, 279`): with 16 land files and later 61, a repainted tile spoils a run more often. Each run starts by reading the worker's list again and replaces what the page knew (`:265-269`), which a walked tile's answer must survive.
  - Question for planner: which rule belongs to which pack, and does a spoilt sharp file stop the land?

- **H8** — Draft treats "no worker in charge" as one case that ends. It is four cases, and in two it does not end.
  - Draft location: lines 31-32
  - Evidence: a first visit (ends when the first worker has saved 46.8 MB and claims the page, `sw-update.js:57-69`); a hard reload, where the page has no worker for its whole life though one is active (`pwa.ts:120-122`); a browser with none (`packs.ts:109-110`); a tablet where the install never finishes for want of room. In all four the tile comes by the plain address, unchecked, with `max-age=0, must-revalidate` (`vercel.json`, `/assets/lantern/(.*)`): no use offline, asked again at every visit. On a first visit the tiles a child walked are then fetched a second time by the pack.
  - Race read and found clean: a tile asked by the plain address just as the worker takes over is passed through to the server (no precache entry, and `PACK_ADDRESS` wants `?h=`, `sw-update.js:191, 259`).
  - Question for planner: what do a hard reload and a never-finished install get, and is the second download on a first visit accepted?

- **H9** — Draft assumes asking the worker for one file is quick enough to show. The page gives up after 30 s, and nine are asked at once.
  - Draft location: lines 26-28
  - Evidence: a question to the worker is dropped after 30 s (`NO_ANSWER_MS`, `packs.ts:46-47, 259-262`). A 0.3 MB tile on a weak line, sharing it with eight others after a pin hop, takes longer. The worker goes on and keeps the file, so the next try finds it; until then the tile under the guide waits behind its neighbours, since nothing orders the nine by nearness once they are asked (the plan's order is only the order of asking, `worldMap.ts:252-262`). The answer can also come after the map has been stopped or started again (into a room, a child switched): `loadingTiles` is emptied at each start (`HomeScene.ts:467`).
  - Question for planner: how many are asked at once, which first, and what does an answer do that arrives for a map that is gone?

- **H10** — Draft assumes "the place where the guide was is not overwritten until the child walks".
  - Draft location: lines 37-38
  - Evidence: the place is written when the guide comes to rest on a junction other than the one he started on (`HomeScene.ts:1134-1141`), and the start is moved off a board by `standClear` (`:1563`). The opening flight ends with a cheer where the guide stands and a pan to him (`:999-1027`); it takes the guide's point before the choice could be changed. `?exitFrom=` makes a first screen that is also "coming out of a room" (`:393`; `src/core/lantern/exitMoments.ts:307-318`), where lines 37 and 38 give two answers.
  - Question for planner: who holds the old place while the guide stands in the village, and when is it let go (a walk, a pin, a room)?

- **H11** — Draft's build step reads as three lines. A pack is a whole folder today, and the split would live in three files.
  - Draft location: lines 51-52 (decision 8)
  - Evidence: one folder per pack, every file in it in the pack or the install (`scripts/packs.mjs:20-21`; `scripts/budget.mjs:103-113`). `worlds/tiles` holds 143 files: 19 core, 16 land, 108 in neither. For `worlds/tiles2x` the same "neither" fails the build on purpose (`packs-design.md` decision 13). `packs.mjs` reads `OPEN_BLOCK` out of the text of `tileBlocks.ts` with one pattern (`:27-35`); `vite.config.ts:35-36` imports it; the worker and the tests have their own. `CORE_BLOCK` is a second rectangle to keep in step in each.
  - Question for planner: is "neither" allowed in both folders or one, and what fails when `CORE_BLOCK` and the list disagree?

## Unresolved tensions

- **U1** — "Keep the download small" now lets a walk download, and starts switched on for the families it was made for.
  - Draft location: lines 34-35 (decision 4), line 48
  - Tension: the switch's promise is that a picture gone from the tablet is a 404, "never the server, so 'Keep the download small' holds" (`sw-update.js:186-187`; `packs-design.md` decision 8; `tests/unit/packs.test.ts:404-414, 466-478`). With the draft a child's walk fetches up to 3 MB, more with H2 and H6. The browser's data saver sets the switch on with nobody choosing (`packs.ts:236-245`), so on those tablets the land never comes in the background and every new tile is a smear first. The draft does not say whether a sharp tile is also fetched on a walk. "The words say so" (line 35) gives no words; the switch has a heading and On/Off only (`src/parent/parentArea.ts:1680-1684`).
  - Question for planner: what does the switch promise from now on, in its own words, and does data saver still set it?

- **U2** — "The first screen never waits for land" against "the tile under the guide did not come".
  - Draft location: lines 36-37
  - Tension: not waiting means deciding from what is already known to be saved; "did not come" means trying. The first leaves a child on an island in the village whenever the worker has not answered yet (H1); the second holds the loading screen on a bad line.
  - Question for planner: which of the two, and what is the longest the loading screen may stand for a land tile?

- **U3** — "The core does not grow" against the draft's own table and the order the land opens in.
  - Draft location: lines 16, 20-21
  - Tension: the two rows north fit under the limit (49.8 + 3.5 = 53.3 of 55 MB; both figures check). They touch the village, where every child starts. Fixing the core now puts the land nearest the start in the pack, and the farm two tiles south in the install.
  - Question for planner: is the core fixed by the date a tile opened, or by how near it is to where a child starts?

## Convention violations

- **C1** — Draft changes a written rule of the painted look without naming it.
  - Draft location: lines 26-31
  - Convention: `docs/lantern/README.md:72`, rule 3: "Everything is cached at install, except the large map tiles... the map never asks the server for it. Play never waits for the network." The same is said in `packs.ts:10-14` and `sw-update.js:186-187`, and it is the risk signal of `research-brief.md:49`.
  - Question for planner: what is rule 3 after this story?

- **C2** — Tests that become untrue are not listed.
  - Draft location: the whole draft (no test is named)
  - Convention: `grill-record-packs.md` C3 asked for this list for ow-07. Read so far:
    - `tests/e2e/open-south.spec.ts:78-88`: the install holds exactly the open tiles.
    - `tests/e2e/open-east.spec.ts:410-430`, `tests/e2e/open-islands.spec.ts:432-452`: offline on the beach and the pier straight after the install (H5).
    - `tests/e2e/packs.spec.ts:139-175`: with a small download "the whole open map... play offline", waking at huts, pier, hamlet and the last island.
    - `tests/unit/packs.test.ts:404-414, 466-478` (the switch, U1), `:207` (a file that cannot be kept "is not fetched again at every visit", against line 30), `:85` (the list is the 36 sharp tiles), `:518-525, 558` (no line, no switch), `:658` (no worker: the server is not asked).
    - `tests/e2e/open-islands.spec.ts:454-`: the flight with the guide left at the island houses and the huts, on a first visit with no worker.
  - Every browser test runs on the built site with a worker, so each walk on land in a test now goes through decision 3.
  - Question for planner: which of these change, which go, and what new test holds "a tile always comes or is asked again"?

- **C3** — The table of words leaves states out.
  - Draft location: lines 43-49
  - Convention: `grill-record-packs.md` C2 and `packs-design.md` decision 12 list every state with its exact words. Missing here: switch on with all 16 saved; switch on with none; too little room with some saved; no worker yet, no answer, install still saving (no line today, `packs.ts:247-248`); both lines and one switch on a device that draws sharp tiles; a device that does not. "It comes from the internet when your child walks there" (line 49) is untrue offline.
  - Question for planner: the full table, and the one line a grown-up reads when the land will not be there on a trip.

## Posture mismatches

- **P1** — The draft builds more ways for a tile to arrive than its own figures call for.
  - Draft location: lines 26-33, 43-49, against line 16
  - Posture reference: "play never waits on a download; nothing a child presses is lost silently" (`research-brief.md:44`); the founder on 2026-12-29, "why is this install so limiting?" (`packs-design.md:10`).
  - What is more than needed, as read:
    - Four ways in (background, on a walk through the worker, straight from the server with `?v=`, the plain file), each with its own failure, to move 3.0 MB today. The north fits without any of it (U3).
    - The no-room branch (line 29-30): a second, unchecked download in place of the soft picture that line 33 already allows.
    - A timer that asks every 10 s (H2), where the map already asks again when the guide has walked half a tile (`HomeScene.ts:650, 1291-1293`).
    - A line and the switch on every device (line 41), five states (lines 45-49), for a pack of 3 MB.
  - Question for planner: which of these does the first story need, and which wait until the land that does not fit is opened?

## Notes

- The draft's figures hold: 35 tiles are 7.23 MB (19 core 4.22, 16 land 3.01); 80 tiles for the 81 are 17.41 MB; the 18 tiles north are 3.50 MB (units of 1,048,576 bytes).
- Read and found clean:
  - Two tabs: two requests for one file share one fetch (`sw-update.js:231-234`), and the switch is read from storage at each use (`packs.ts:236-245`).
  - The tablet apps: no worker, `ask` gives the plain file (`packs.ts:108, 197-198`), and `npx cap sync` copies every tile (`scripts/store-web.mjs:9`). Nothing changes there, as long as the new branch asks "is this the app?" (`link === null`) and not "is a worker in charge?".
  - Memory: a tile keeps one texture key whatever address it came from (`worldMap.ts:85`), the 16-tile rule and the sheets' weight are untouched (`worldMap.ts:136-141`).
  - A tile that arrives while the picture map has the home map paused is put in place on resume (`HomeScene.ts:635, 2740-2746`).
  - The easel's tile, -2,1, is in the core (draft line 40).
  - The picture map's three sheets stay in the install (0.85 MB); the draft says so only by implication (line 16).
- The sharp pack is 23.4 MB for 36 tiles; at 81 tiles it is some 53 MB behind the land. The draft's order (land first) matters more as the land grows.

## Out of scope (this pass)

Grill does NOT propose solutions, score quality, gate work, or prioritize findings beyond the order asked for. Each finding ends with a question for the planner; the planner's job is to revise the draft (or document accepted deviations) before stories are written.
