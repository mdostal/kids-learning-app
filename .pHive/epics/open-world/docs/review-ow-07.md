# Review: ow-07-the-sharp-pack (7f1dcbc8 against origin/dev)

**Verdict: passed.** No path found that strands a family, blocks play, or shows a wrong, stale or blank tile. One medium finding should be fixed before release. Three low ones and two test gaps can follow.

## Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC1 | supported | My own build: 532 files, 46.49 MB. vite.config.ts:144; limits held in tests/e2e/open-south.spec.ts:71-80, offline play in tests/e2e/packs.spec.ts:111 (read, not run here). The build itself still only enforces 55 MB. |
| AC2 | supported | src/core/packs.ts:193-200, 277-287; packs.spec.ts:40. Real Chromium: 12 requests, 12 addresses, then sharp offline. |
| AC3 | supported | HomeScene.ts:1121-1134; packs.spec.ts:59. |
| AC4 | supported | public/sw-update.js:203-234; packs.test.ts:183. Removing the hash check or the joining of requests fails the tests. |
| AC5 | supported, test weak | packs.ts:187-191, 289-290; packs.test.ts:271. See T1. |
| AC6 | supported | packs.ts:281; sw-update.js fetch handler gives 404, never the server; installHelp.ts:120 matches decision 12's table; packs.spec.ts:80. |
| AC7 | supported, wiring untested | packs.ts:106, 188, 210; packs.test.ts:468. See T2. |
| AC8 | supported | scripts/budget.mjs:100; budget.test.ts runs the script for both, neither and missing. |
| AC9 | supported as written | packs.ts:261-264, 281; src/pwa.ts:138; packsUpdate.test.ts. See F1. |

## Findings

### Medium

**F1. One lost request during an update deletes all the sharp pictures, however much room there is.** src/pwa.ts:138 sends the drop on any failed install. Workbox fails the whole install if one file of about 530 fails, so a lost connection is treated the same as no room.
- For a family: the map goes back to normal tiles, offline too, and 8.2 MB is downloaded again after the update. With "Keep the download small" on, the pictures do not come back at all, although decision 12 says the switch never deletes a saved file of this build. The line goes from "saved on this tablet (8 MB)" to "not downloaded".
- Proof (review/drop.mjs, real Chromium, 10 GB free): pack at 12, switch on, one update file answered with 503, pack at 0. The retry then worked; after the change-over and 25 s on the map, still 0.
- AC9 and decision 10 ask for this drop, so it is a flaw in the rule, not a slip in the code. Suggested: drop only when the reported free room is low, or on a second failed try in a row (which covers a browser that reports room wrongly).

### Low

**F2. A download that cannot be kept is repeated at every map entry.** packs.ts:284-286 remembers no failure. If storage refuses the file while the browser reports plenty of room, one file (up to 1 MB) is fetched and thrown away each time the child has been back on the map for 10 s. If the site already has repainted tiles and this page has not noticed the update yet, every missing repainted tile is fetched and thrown away each time; the update check (launch, return to view, every 15 min) limits that one. Proof: scratch unit test with a 5-file pack, five map entries: 5 requests (store full), 25 requests (site moved on).

**F3. Under 150 MB free, old pictures no build can show are kept.** packs.ts:281 stops the download and :289 then skips the clean-up. After an update that repaints tiles, up to 8 MB stays on exactly the tablets that lack room. Proof: scratch unit test, 100 MB free, all 5 old files still held after three map entries. It follows decision 11 as written.

**F4. The line can promise what is paused.** While an update waits for its tap no file is fetched (packs.ts:278), but the line still says "The rest arrive while the game is open." By reading only. Decision 12's table has no words for this state.

### Test gaps (the code is right today)

**T1 (AC5).** Making the page tidy after any ended download, complete or not (packs.ts:289), passes packs, packsUpdate, installHelp, voicePacks and privacy unit tests. The AC5 test looks only while a file is on its way, never after a download that ended early. Dropping the "no tidy during an update" check also passes.

**T2 (AC7, decisions 7 and 10).** The wiring in src/main.ts:298 is not held by those unit tests: `web: true` (tablet apps would silently lose all sharp tiles), `updating: () => false` and a missing `estimate` all pass. I found no browser test for these three. A storage write that fails is not tested either: reporting it as saved passes.

## Checked and sound

- Real Chromium, 1.1.6 (origin/main build) to this build, review/update.mjs: update cut part way, 1.1.6 still opens offline; retry succeeds; two tabs open, the old one keeps running after the change-over; old install files removed only at the change-over; pack arrives; sharp offline. No page errors.
- The worker of 1.1.6 does not know the new messages; the page waits 30 s, or 5 s before an update retry, and goes on.
- A worker stopped mid-file: nothing partial is kept, and the next map entry goes on with that file (reading, and the unit tests with a silent and a restarted worker).
- Play, the map and the first picture never wait on a pack: the normal tile is always loaded first.
- Memory: one listener and one timer per page, cleared on leaving the map; ports closed; large textures dropped as before.
- Privacy: same site, GET, only `?h=<hash>` added.

Not run: the browser suite (GitHub runs it), Safari, a real tablet, a really full disk.

## After the review (2026-12-30)

F1 to F4, T1, T2 and the failed-write gap are fixed. Each new test was shown to fail with its fix taken out.
