# Grill Record — open-world, background packs

**Source draft:** `.pHive/epics/open-world/docs/packs-design.md` (draft 1), with stories ow-07 and ow-08
**CONTEXT.md substrate:** absent (reduced fidelity)
**inconsistency_risk_signals:** absent (heuristic pass)
**round_number:** 1
**unresolved_count:** 20
**Generated:** 2026-12-29T23:49:54-06:00

## Summary
- Vocabulary mismatches: 2 findings
- Hidden assumptions: 11 findings
- Unresolved tensions: 4 findings
- Convention violations: 3 findings (criteria and story files)
- Posture mismatches: clean

Most serious first within each category. "Draft" lines are lines of packs-design.md. Code was read, not run. Short names: `HomeScene.ts` is in `src/scenes/lantern/`, `sw-update.js` in `public/`.

## Vocabulary mismatches
- **V1** — "There" means two things: one file has arrived, or the whole pack has.
  - Draft location: line 24 ("until the sharp one is there", per tile); line 26 ("A pack counts as there when all its files are"); line 22 (the worker "answers from it")
  - Reference: ow-07 AC2 (line 12) and AC4 (line 14) do not say what a half-arrived pack shows. The voice puts its index in last, so a half save is never read (`sw-update.js:223-224`).
  - Question for planner: with 5 of 12 files saved and the device offline, does the worker serve those 5 or none?
- **V2** — "Hold all of `dist`" is not true of the tablet apps.
  - Draft location: line 18
  - Reference: `scripts/store-web.mjs:4-14` removes the voice pack folders after `cap sync`, because no worker reads them. New files in `dist/packs/` would be the same kind of dead weight, though tiny.
  - Question for planner: do the pack lists ship in the apps, and what in the app says "this land is inside" if they do not?

## Hidden assumptions
- **H1** — Draft assumes that not fetching a pack stops the download. The map still asks the server for the same tiles.
  - Draft location: line 27 ("With it on, no pack is fetched"); ow-07 AC6 (line 16)
  - Evidence: `syncLarge` loads `worlds/tiles2x/*` for every tile in view whenever `largeOn` is true (`HomeScene.ts:1101-1129`). `largeOn` depends on screen, memory and quality tier only (`HomeScene.ts:824-834`, `worldMap.ts:122-129`). Today the precache answers. Once the tiles leave it, neither Workbox nor `sw-update.js:178-199` answers, so the request goes to the network.
  - Why this matters: a grown-up who chose the small download, or a browser with data saver on, still pays for each sharp tile the child walks past, and none of it is kept for offline.
  - Question for planner: with the switch on and no pack saved, may the game ask the server for sharp tiles at all?
- **H2** — Draft assumes an old sharp tile beside a new one is a brief join fault that a reload fixes.
  - Draft location: line 40; also lines 26 ("keeps the old ones until the new pack is whole") and 27 ("what is there stays")
  - Evidence: small tiles are in the install and change with the update; the sharp one replaces the small one on the same tile (`HomeScene.ts:1067-1080`). Trails and tap areas come with the code.
  - Why this matters: after an update that repaints a tile, a slow or offline device draws the old painting over the new map until the pack is whole, across reloads. With the switch on, that is for good: a child sees an old path or door where the trail no longer goes.
  - Question for planner: may a sharp tile be shown when it was made for a different version of its small tile, and what would tell the worker?
- **H3** — Draft does not say which version's worker and which version's list are in play while an update waits.
  - Draft location: lines 22, 25, 26
  - Evidence: a new worker waits for a tap (`src/pwa.ts:8-13`), possibly for days. The voice pattern posts to `registration.active` (`src/core/voiceDownload.ts:104-106`), which is then the old worker. The worker from today's version ignores any unknown message without an answer (`sw-update.js:264`). `saveVoice` reads its list from the server, not from its own build (`sw-update.js:235`).
  - Why this matters: from the second release on, an old game with an old worker fetches the new release's list and swaps in new tiles under old small ones. In ow-08 an old game could judge a land by a list it was not built for.
  - Question for planner: does a build fetch only the pack version it was built with? What does it do when the server has already moved on, and what does the page show when the worker never answers?
- **H4** — Draft assumes that if the browser clears saved files, the normal tiles survive.
  - Draft location: line 39 ("the normal tiles are in the install")
  - Evidence: the install and the packs are both Cache Storage of one origin, and browsers normally evict an origin as a whole, with localStorage (the child's progress) included. No code in `src` or `public/*.js` asks for persistent storage or an estimate.
  - Question for planner: does the draft accept that eviction means no game offline and no stars, and does storing more make that more likely on a small tablet?
- **H5** — Draft assumes the switch reaches a download that is already running, and that only one runs.
  - Draft location: line 27; line 25 ("one file at a time")
  - Evidence: a worker cannot read localStorage, where this app keeps its settings, and no stop message is named. Each tab asks at launch (`src/main.ts:699-703`); two `saveVoice` runs on one cache both miss and both fetch (`sw-update.js:239-251`), and each then deletes what its own list does not name (`:253-258`).
  - Why this matters: turning the switch on mid-download does nothing until the pack is done. Two tabs fetch up to 16.4 MB, and with a deploy between them one can delete the other's files.
  - Question for planner: what stops a running download, how soon, and what makes two tabs share one?
- **H6** — Draft assumes a pack may use the store room without harm to the app itself.
  - Draft location: line 28 (only the pack's own failure is covered)
  - Evidence: an update is saved while the old copy is still there; one failed file throws the whole install away, and the page then retries every 30 s (`src/pwa.ts:121-125`; Workbox `_handleInstall`).
  - Why this matters: on a nearly full tablet, a saved pack can be what stops the next version from installing, and nothing gives the room back.
  - Question for planner: does a pack give way to an update that has no room, and who notices?
- **H7** — Draft assumes nothing on screen changes when a pack arrives. The retry breaks that.
  - Draft location: line 24 ("nothing pops while they look at it"); ow-07 AC3 (line 13)
  - Evidence: a sharp tile that failed is asked for again after 30 s while still in view (`LARGE_RETRY_MS`, `HomeScene.ts:105, 1115-1121`), and `showLarge` swaps the texture at once (`:1077`). With a connection, the server's copy also swaps in under the child's eyes, pack or no pack.
  - Question for planner: is the rule "no swap in view" or "no swap in view because of a pack"? On a slow connection the child sees the same pop either way.
- **H8** — Draft assumes the "ask once the game is saved" pattern meets "never before the game is on screen", and that a launch comes often enough.
  - Draft location: line 25; ow-07 AC4 (line 14, "at the next launch")
  - Evidence: the page asks right after registering (`src/main.ts:699-703`). On a return visit `ready` resolves at once, during the boot load. The later voice clips are asked for at the same moment. A browser may also stop a worker during a long `waitUntil`, and an installed app can stay open for days with no new launch.
  - Question for planner: what event means "on screen", which goes first (voice or tiles), and what restarts a stopped download without a launch?
- **H9** — Draft assumes every device wants the sharp pack.
  - Draft location: lines 24 and 25
  - Evidence: `wantLargeTiles` is false under 4 GB of memory, for small texture limits, or at 1.1 screen pixels or fewer per painting pixel (`worldMap.ts:122-129`); the lite tier turns them off too (`quality.ts:87`).
  - Why this matters: the weakest tablets, with the least room, fetch and keep 8.20 MB they never draw.
  - Question for planner: is the pack for all devices or only those that will use it, and what happens when the tier changes later?
- **H10** — Draft assumes the game asks a land's tiles at "the same address as before", and that opening a land is a change of block.
  - Draft location: lines 22 and 29; ow-08 description (line 9)
  - Evidence: tiles outside `OPEN_BLOCK` are asked with `?v=<build>` (`HomeScene.ts:1170-1173`), but without it in the preload (`:347-349`). `SHOWN_BLOCK`, `WORLD_TILES`, `WORLD_BOUNDS` and the tile maps are constants fixed at import (`worldMap.ts:67, 92, 194`; `HomeScene.ts:95-99`), before any cache can be read. A block is one rectangle, and the picture map divides its width by it (`tileBlocks.ts:7-10`, `MapScene.ts:302-305`). `openEdges` knows only secret trails (`HomeScene.ts:2261-2263`), so nothing closes a land's trails today.
  - Question for planner: what is the shown world when two lands do not make a rectangle, and what closes trails, signs, critters, finds and errands on a missing land?
- **H11** — Draft assumes something cleans up a pack that no build names any more.
  - Draft location: line 26; ow-07 AC5 (line 15, "files that no pack names are removed")
  - Evidence: activation keeps every cache starting `kla-v2-` (`sw-update.js:57-69`), and `kla-v2-pack-<id>` does. Per-pack lists cannot reveal a whole pack that is gone, renamed, or moved back into the install.
  - Question for planner: who knows the full set of packs, and when is a dropped one deleted? Also with the switch on?

## Unresolved tensions
- **U1** — Files keep their addresses, yet the old ones stay until the new pack is whole.
  - Draft location: line 22 (one cache, `kla-v2-pack-<id>`, same addresses) against line 26
  - Tension: a cache holds one answer per address, so saving a new `c0r0.webp` replaces the old one at once. The voice avoids this because a pack's name changes with its content (`sw-update.js:253`).
  - Question for planner: where do new files wait, how is the change-over made in one step, and does it need room for both copies?
- **U2** — A land is open when its pack is whole, but every update can make the pack not whole.
  - Draft location: lines 26, 29, 39; ow-08 AC1 and AC2 (lines 11-12)
  - Tension: one repaired tile in a new version leaves the pack incomplete until it is fetched. Either the land a child played on yesterday closes, or it stays open with files from another version (H2). ow-08 covers waking up on a lost land, not the land vanishing after an update tap, nor stickers, errands or games reached only there.
  - Question for planner: once opened, may a land ever close on a device, and which of the two does the child get?
- **U3** — The switch is honest about size, but silently closes land.
  - Draft location: line 27 against line 29 ("no word about it to the child")
  - Tension: from ow-08 on, "Keep the download small" also means "the west never opens", and data saver decides it with nobody choosing. The grown-up is told only how much is saved.
  - Question for planner: what do the words by the switch say about lands, and can a grown-up overrule the browser's data saver?
- **U4** — A land opens at the next map entry, or at the next launch.
  - Draft location: line 29 gives no moment. ow-08 AC2 (line 12) and its HomeScene note (line 49) say when the map is entered; its worldMap note (line 47) says "for this launch".
  - Tension: with today's import-time constants (H10) only a launch works, and coming out of any room is a map entry.
  - Question for planner: which one, and does the picture map change size at that same moment?

## Convention violations
- **C1** — ow-07 AC8 would fail every build as written.
  - Location: ow-07 line 18 ("fails when a file is in both the install and a pack, or in neither")
  - Convention: `vite.config.ts:144` leaves files out on purpose: 132 outer small tiles, single voice clips, later voice packs, studio code, `og-share.jpg`, `assets/lantern/manifest.json`, `landing.webp`. All are in neither.
  - Question for planner: neither, among which files?
- **C2** — Several criteria cannot be checked as worded.
  - AC1 (line 11), "play offline from it alone": AC2 starts the pack with no tap, and no way to hold it back is given. Blocking a picture has already been defeated by the saved copy once (commit 74a9587c).
  - AC6 (line 16), "true in every state": neither the states nor the words are listed. At least: no worker, install still saving, pack partly there, old pack kept, update waiting, offline, no room, data saver, small screen that needs none. Today's "Ready to play offline" (`installHelp.ts:101`) shows as soon as the install is saved.
  - AC4 (line 14), "cut short or changed": no test level is named. The worker's own unit harness (`tests/unit/voicePacks.test.ts:41`) can do it; the preview server serves good files only.
  - Also open: the page may not call `fetch` (`tests/unit/privacy.test.ts`), so the pack's size and progress must come from the worker or the cache.
  - Question for planner: what are the states and their exact words, and at which level is each criterion proved?
- **C3** — ow-07's file list leaves out files the work must touch or could break.
  - Location: ow-07 lines 56-74
  - Evidence: `package.json:12` runs the build steps in order. If the pack lists exist before `vite build`, the install pattern takes them (`json`, `vite.config.ts:137`). `tests/e2e/open-south.spec.ts:96-103` needs a sharp tile offline straight after the install, not only the list at line 76. `tests/unit/openSouth.test.ts:78-86` and `tests/unit/lantern.test.ts:372-377` state that the build installs large tiles. `src/pwa.ts` and `src/core/installHelp.ts` hold the "On this tablet" facts and words.
  - Question for planner: when are the lists written, and which of these tests become untrue?
## Posture mismatches
Clean. Same-site only, no identifier, and play that never waits match the kids rules.
## Notes
- The draft's sizes hold where checked: the 12 sharp files add up to 8.20 MB (units of 1,048,576 bytes). 54.68 - 8.20 = 46.48 and 544 - 12 = 532, so AC1's 46.7 and 535 leave 0.2 MB and 3 files.
- That lower figure is held only by a browser test; `scripts/budget.mjs` would still pass at 55 (draft line 30).
