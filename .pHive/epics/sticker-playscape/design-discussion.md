# Sticker book play pages: design discussion

Date: 2026-12-18. Inputs: the founder's words on the book (epic.yaml `source`), the ui-redo sticker
book (PR 240, `ui-redo-2`), CONTRIBUTING.md's kid rules, and the code on `feat/ui-redo-book`.

## The shape

The book has two sections. **Play pages** open first: three painted pages (snowy meadow, seashore,
night sky) and a tray of stickers along the bottom. **My stickers** is the ui-redo achievement view:
place tabs, each game's sticker faint until earned, and the finds basket. Earning a game gives a
themed sticker (the Shell Sort game gives a scallop shell, the Christmas tree game a tree...). That
sticker then appears in the tray, and in My stickers in full colour.

## The hardest questions

### 1. How do earned games map to themed stickers when a place has many games?

The Letter Garden has 28 games, Numbers 20, Writing 20. Sharing one sticker between games would make
a game "give nothing new", and choosing which game gives which shared sticker is arbitrary. So
**every game has its own sticker**: 124 game stickers, plus 6 free starters (130 in all). A big
place gets a family of things that belong there (the Letter Garden's flowers, bugs and garden tools;
Numbers' abacus, dice, blocks...). The mapping is one table, `content/stickers.json`, with a test
that every game in `src/core/worlds` maps to exactly one sticker and no sticker is used twice. A new
game without a sticker fails that test, so the next game can't ship without one.

The game's own picture is not lost: My stickers' spotlight shows it as a small badge beside the
themed sticker, so a child (or grown-up) can still tell which game gave it.

### 2. Will 40 stickers on a page be fast enough on a slow iPad?

- **Textures:** 130 stickers at 256x256 RGBA are about 34 MB of GPU memory if all loaded. They ship
  as one sprite sheet per place (11 sheets, tools/stickers/pack.py), so loading is per place: the
  play pages load the sheets of the places the child owns or has placed stickers from, and My
  stickers loads only the open place's sheet, on demand (Phaser's loader, then draw). A new child
  loads the starters' sheets and the pages. Stickers of one place share a texture, so they batch.
- **Draw cost:** one image per placed sticker; the die-cut edge and shadow are baked into the WebP,
  so there are no per-sticker graphics, filters or masks. 40 images is well within Canvas on a slow
  device. The cap is 40 per page (the founder asked for "a couple of pages", and 40 already covers a
  page edge to edge at sticker size), with 200 kept in all.
- **Input:** hit areas are circles (cheaper and fairer than pixel tests). The tray clips with one
  GeometryMask, the only mask on the screen.
- **Saving:** only when a sticker is dropped, removed or moved, never during a drag.

### 3. Touch and mouse dragging

One pointer state machine handles both. A press on the tray becomes a **peel** once it has moved
10 px mostly upward, a **swipe** of the tray if it moved mostly sideways, and a **tap** if it never
moved 10 px. Children drag on a slant, so a press that started as a swipe becomes a peel as soon
as the finger leaves the tray going up: the tray slides back and the sticker comes with the finger.
(Found on the preview: two of seven long, flat pulls toward the far side of the page scrolled the
tray instead.) A press on a placed sticker becomes a move, or a tap. The handlers are scene-level
(`pointermove`, `pointerup`, `pointerupoutside`), so a finger that leaves the sticker or the
canvas still drops it. Each press remembers its finger and ignores the others, so a second
finger can't move or drop a sticker the first is holding. Small children press and wiggle: the 10 px threshold keeps a shaky tap a tap. A drop
outside the page is clamped 34 px inside the edge, so a sticker is never lost off-page.

### 4. What happens when a sticker id changes?

Saved pages store sticker ids. `RENAMES` in `src/core/stickerPlay.ts` maps old ids to new ones when
a save loads. An id that no longer exists is **kept** in the save but not drawn or counted. A
sticker removed by mistake and brought back reappears where the child put it. Nothing a child made
is thrown away by an update. Broken entries (bad numbers, pages that don't exist) are dropped.
The save is capped at 200 placements, so it can't grow without bound.

### 5. No wrong moves

There is no score, timer or "wrong" sound. A full page says so kindly and the tray gives a small
shake; nothing is lost. A sticker dropped back on the tray simply comes off. Every placement says
the sticker's name, so a child who can't read still hears what they placed.

## Changes from the brief (and why)

- **The section switch is a tab, not a separate toggle.** The play pages' column of tabs (three
  page pictures, then a star for My stickers) sits where the place tabs start. In My stickers, the
  first tab of the strip is the play tab (the meadow picture with a seahorse sticker), in the same
  spot as the first page tab. A child switches back and forth by tapping the same corner. On the
  play pages the place and finds tabs are hidden, so the column doesn't fight the strip.
- **The tab pitch went from 90 to 86 px** so 13 tabs fit (play, 10 places, home, finds). Each tab is
  still 84x76, above the 64 px minimum.
- **The opening line moved.** "Here are your stickers" (`guide.book.open/empty`) is said when My
  stickers opens; the play pages say their own line (`stickers.play.open`).
- **Placement numbers** are "one past the highest saved", so a removed sticker's number can be
  reused. Only the order within a page matters, and this keeps the numbers small.
- **The voice-pack coverage floor** dropped from 0.82 to 0.77: 135 new lines have no recorded clip
  yet and use the device voice until the voice studio records them.

## Risks

- **Install size:** the art adds 1.53 MiB (11 sticker sheets, 1.31 MiB, and 3 pages). As 130 single
  files it took the install list to 624 files, over the 550 budget; packed, it is 495 files,
  53.41 MiB of the budget script's 55 MiB (`npm run build`).
- **Art approval:** manifest records have `approved_by: null` until the founder looks at the
  contact sheet.
