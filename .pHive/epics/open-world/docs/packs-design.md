# Background packs: the part the west needs (addendum, revision 2 after the grill)

Triage t-145. Written 2026-12-30 by the orchestrator. It takes the smallest useful part out of story gpu3d-5
(`.pHive/epics/gpu-and-3d-flyover/`, pull request 275, design section A5), which was researched and grilled there.

## What he asked for

- 2026-12-04: a multi-gigabyte game is fine, with a small first download that grows.
- 2026-12-20: a light core first, then packs pulled down in the background and layered in.
- 2026-12-29: "why is this install so limiting? i know many games with more flex".

## Where it stands (dev ad519fe1)

- The first web visit holds 544 files, 54.68 MB. Our own limits: 550 files, 55 MB. 7 files and 0.3 MB are free.
- Sharp map tiles (`worlds/tiles2x/`, 12 files, 8.20 MB) are only shown near the guide. Without one the normal tile stays: `tests/e2e/lantern.spec.ts` refuses them all and the map is whole.
- Normal tiles are 143 files, 31.57 MB for the whole painted world; the 11 open ones are in the install. Tiles outside `OPEN_BLOCK` are asked from the server.
- The voice's later clips already arrive by themselves: `src/core/voiceDownload.ts` asks, `public/sw-update.js` `saveVoice` fetches them into a cache of their own, the index last.
- The tablet apps run no service worker and hold every picture and clip inside. Packs are for the website only.

## Decisions

1. **A pack is a list of files, and the build knows its own list.** `scripts/packs.mjs` writes it into the code before the build: for each file its path, size and the start of its content hash. Nothing about packs is read from the server, so an old game never follows a newer release's list. (H3, C3)
2. **A pack file is asked for by its content:** `worlds/tiles2x/c0r0.webp?h=<hash>`. A repainted tile is a new address, so an old picture can never lie over a new map, and old and new are kept side by side until the old game is gone. The bytes are checked against the hash before they are kept; when the server already has a newer picture the check fails, nothing is kept, and the normal tile stays. (H2, U1)
3. **First pack: `sharp`**, the 12 sharp tiles: the install loses 8.20 MB and 12 files.
4. **Each file counts alone.** With 5 of 12 saved, those 5 show. (V1)
5. **The page leads, one file at a time.** It asks the worker "which of these do you have?", then for the next missing one, and waits for the answer. The switch therefore stops a download at the file it is on. The worker joins two requests for one file, so two tabs share it. No answer in 30 s (a worker of 1.1.6, or one that was stopped): try again at the next map entry. (H3, H5, H8)
6. **When.** Once the map has been on screen for 10 s and the worker is in charge; after the voice's later clips. (H8) Whether and when is one pure function, `packStart` in `src/core/packs.ts`, that `main.ts` hands the device's facts. (added at implementation)
7. **Only a device that will draw them** (`wantLargeTiles`, the rich tier) fetches the pack. (H9)
8. **On the web the map asks for a sharp tile only when the worker has it**, so no sharp tile ever comes straight from the server and the switch really saves data. In the tablet apps and on a dev server it asks as today. (H1)
9. **No swap in view because of a pack:** a tile that arrives is used the next time that tile comes into view or the map is entered. (H7)
10. **Room.** No pack while the browser reports less than 150 MB free (room for a whole update twice over). An update that fails to save asks the worker to drop the packs before the next try, when the browser reports less than 150 MB free or does not say; with room to spare a failure is most likely the line, and the packs stay until the third in a row. (H6, changed after the review: one lost request threw 8 MB away) From the moment an update is found until it is in (coming, failed and waiting to be tried again, or waiting for its tap) no pack file is fetched; the pack goes on after it. (added at implementation)
11. **Clean-up.** All packs are in one cache, `kla-v2-packs`. When this build's files are all there, the switch is on or there is too little room, addresses this build does not name are deleted. (H11)
12. **The grown-ups' area,** "On this tablet", has one switch and one line. The browser's data saver sets the switch's first position; a grown-up can change it. (U3, C2) With all 12 saved and the switch on, the line is that of "all saved": turning the switch on never deletes a saved file of this build, it only stops new ones. (added at implementation)

    | State | Words |
    |---|---|
    | all saved | Sharper pictures: saved on this tablet (8 MB). |
    | some saved, on the way | Sharper pictures: 5 of 12 saved. The rest arrive while the game is open. |
    | an update on its way, or waiting for its tap | Sharper pictures: 5 of 12 saved. The rest arrive after the game's update. |
    | switch "Keep the download small" on | Sharper pictures: not downloaded. (with files saved: 5 of 12 saved, no more are downloaded.) |
    | under 150 MB free | Sharper pictures: this tablet has too little free space. |
    | no worker yet, no answer, install still saving | no line |
    | a device that does not draw them, tablet apps | no line, no switch |

13. **Limits.** The first visit's 55 MB and 550 files stay. The build prints each pack, and fails when a file under a pack's folder is in both the install and a pack, or in neither. (C1) A sharp tile of land that is not open is in neither, so it fails the build: a tile joins the repo when its land opens. (added at implementation)
14. **Kid rules.** Only from our own site; the only thing in the address is the picture's own hash; nothing is sent; play never waits.

## The west does not need a gate

The first draft had a second story: a land opens only once its pack has arrived. The grill showed it is a large change (H10: the shown world is fixed when the code loads) with hard questions (U2: may a land close again?). It is not needed now. The four normal tiles of the next column west are about 1 MB together, and this story frees 8. So the west's normal tiles go in the install and its sharp tiles in this pack. Lands as packs stay in the backlog, for when normal tiles no longer fit.

## Accepted

- A browser that runs out of room clears a site as a whole: the install and the child's stars with it (H4). That is so today. The tablet apps are the answer to it; the "Keep the progress" copy in the grown-ups' area is the other.
- On the first visit a child sees normal tiles until the pack is there. Today the sharp ones come with the install or straight from the server.
- After the update from today's version the sharp tiles are fetched once more: 8 MB.

## Not in this plan

The map loader, compressed textures, the 3D arrival's pack, room pictures (t-136 first). They stay in gpu3d-5 and later.
