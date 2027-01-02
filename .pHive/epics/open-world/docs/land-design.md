# Land that arrives by itself (ow-25, revision 2 after the grill)

Triage t-146. Written 2027-01-02 on dev d7074627. Builds on `packs-design.md` (ow-07, built). Draft 1 let a child's walk
download tiles and moved a child who woke on missing land back to the village. `grill-record-land.md` (20 findings) was made
against that draft; finding H4 led to a much smaller plan.

## Why

The first download is 49.8 of 55 MB (his limit). He wants 81 open tiles; 36 are open. The next 18 to the north are 3.5 MB and
would just fit. All 81 are 17.4 MB, 10 MB more than today, with signs, sheets and voice lines on top.

## The idea

The picture map's sheets (`worlds/map/`, 0.8 MB for all 36 tiles) are in the install and show every open tile at 564 x 315 px.
That is close to the real tile (1376 x 768); the old blurred backdrop has 86 x 48. So land whose tiles have not
arrived is drawn from its sheet, and the tiles themselves are one more background pack, as the sharp ones are.

## Decisions

1. **The install keeps a core:** `CORE_BLOCK`, columns -2..2, rows -1..2 (20 tiles): village, south, west and shore. Every other
   open tile is in the pack `land`: today the coast and the islands, 16 tiles, 3.0 MB. New land goes in the pack, its sheet in the install. (U3)
2. **A tile that is not saved is cut from its sheet** and stored under the tile's own texture key. So what reads the painting (picked
   lemons, swings, doors) works the same, only softer. Every game on that land plays offline straight after the install. (H1, H4, H5)
3. **Nothing is fetched because a child walks somewhere.** The switch "Keep the download small" keeps its promise. (H2, H6, U1, P1)
4. **No swap in view.** A tile that arrives is used the next time it comes near, or the map is entered: the sharp tiles' rule.
5. **After an update** a repainted tile comes from the sheet of the new version until its own file is there, so old paint never
   lies under new trails. Land never closes. (H3)
6. **No worker in charge of the page** (a first visit, a hard reload, a browser without one): the tile comes straight from the server, as
   today. If that fails, from the sheet. (H8)
7. **A saved tile the browser has lost** (a 404 from the worker): from the sheet.
8. **Every device that can save the game fetches `land`**, also one that draws no sharp tiles, and `land` comes before `sharp`. The
   rest of the rules are those of `packs-design.md`. (H7)
9. **Grown-ups:** the same line and switch as now, on every device with a worker. The count is of the files this device wants: "Sharper
   pictures: 5 of 52 saved." It is true for both packs: the map is whole without them, and sharper with them. No new words. (V1, C3)
10. **Build.** `packs.mjs` lists both packs; `vite.config.ts` leaves out every tile outside `CORE_BLOCK`; `budget.mjs` fails when an open
    tile is in both the install and the pack, or in neither. Tiles of land that is not open may be in neither. (H11)
11. The tablet apps hold every tile; nothing changes there.

## Accepted

- On a first visit by a slow line, or with the switch on, the coast and the islands look a little soft.
- On a first visit, a tile that comes as something that is no picture (the sign-in page of a hotel's Wi-Fi) is not replaced by its sheet:
  Phaser tells nobody. The game then offers "try again", as today; such a line spoils every other file of a first visit too. A saved tile
  cannot be damaged: the worker checks it against its hash.
- A game of the pier or the beach opens over the map, so the land behind it stays soft until the map is made again or the child comes back to it.
- Two downloads that meet a repainted tile stop both packs until the game is opened again, as today.

## Not in this plan

Fewer map objects far from the screen (t-176), opening more land.
