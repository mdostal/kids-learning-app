# Interface redo: design discussion

Date: 2026-12-18. Inputs: the Ariadne mockup (`proto/index.html`), its findings page, the 30-persona
review (`persona-judge.md`), and the code on `dev` at 3e364683.

## What the redo keeps from the mockup

- **Top bar:** play things top left (the book carries the star jar, then the map), grown-up things
  top right in one cream corner (padlock, then sound), nothing in the middle. The guide is one
  medallion bottom left; today's path is a lantern bottom right.
- **Sheets:** the book, the map and today's path are paper sheets with a wooden rim. They slide up
  from the bottom with a slight overshoot, and the world behind them dims and blurs. A cream
  chevron button puts a sheet away. It replaces the red X, which reads as "wrong" in a learning game.
- **Pictures first:** place signs, game pictures and star pips instead of words and fractions.
- **Motion:** button squash on press, sheet spring, the next sticker glowing, the "you are here"
  bob, and the guide tray popping in one by one. Each has a still or fade version under reduced motion.

## Where the redo was weak, and what we do about it

| Weakness (persona review) | Decision |
|---|---|
| Hearing-impaired child: words removed, read-aloud added, nothing visible while audio plays | Names stay visible as short captions under place tabs, pins and game tiles (slices 2 and 3). A caption bubble shows every spoken line. It is on by default when sound is muted and can be switched on by grown-ups. It also fires while muted, because a deaf child's tablet is often muted (slice 5). The hear-the-name button animates while it speaks, so a child who can't hear still sees that something is happening. |
| Teacher and progress-checking parent: skill labels gone | Each place tab and place card keeps a small skill line ("Letters and reading") under the name. A child can ignore it; a grown-up can read it. The grown-ups' area keeps the full report. |
| Slow device: blurred backdrop and many photo thumbnails | No real-time blur on Lite. The dim is one flat rectangle on every tier; blur is a CSS filter that only Rich gets (slice 3). Thumbnails come from textures that are already loaded (signs, sticker art), so a sheet adds no new downloads. The sheet draws its content once on open, not each frame. The glow on the next sticker is one tween, not a particle effect. |
| Stickers were the map signs | The book shows each activity's own sticker art (124 stickers with home, 119 different pictures). A sticker not earned yet shows its own picture, faint (30% opacity on a pale disc), not an empty ring. It is not a tinted silhouette, because the repo forbids tints (Canvas can't draw them; tests/unit/art.test.ts). |
| Book duplicated the place card (same list, same stars) | The book is a collection: place tabs and stickers. It has no game list and no play buttons. Games are reached from the map's place card, the signs in the world and today's path. |
| "Hear" bubbles nested inside tappable cards | The hear button sits outside the tile's hit area, in a separate 72 px target, with a gap of at least 12 px (slice 3). |
| Two speaker icons with two meanings | The hear-the-name button uses a speech-bubble-with-sound-waves picture, never the speaker (slice 3). |
| Close button far from the thumbs | The chevron sits at the lower corner of the sheet, on the side of the child's hand (the grown-ups already set `hand`), within about 100 px of the bottom edge. Tapping the dimmed band above the sheet, or the book or map button again, also closes the sheet. |
| Lock beside the sound in one pill is easy to hit by mistake | The hit areas stay apart (an 18 px gap). The padlock only opens the gate, and slice 4 makes the gate hard to pass by accident. |
| Star rating per place has no meaning for places with 3 to 28 games | Map pins show earned stars as a count chip (a star and a number), never a fraction or a fixed three-pip rating (slice 3). |
| Trail's done state is weak, and there is no sense of travel | The stones fill as the guide hops along them; the done stone keeps its picture with a sticker pressed onto it (slice 4). |

## Findings mapped to slices

| Finding | Slice |
|---|---|
| Heart counter alone mid-bar; two counters both reading 0 | 1 |
| Sign labels cut off at the top; see-through place labels running off the edge | 1 |
| Mute state differs between screens | 1 (see grill Q4: the capture caused it; we add a check) |
| Guide tray covers the art; can't tell which guide is picked | 1 |
| About 100 empty dashed rings; rows told apart only by colour dots; basket unexplained | 2 |
| Four ways into the same games on the map; "0/28" fractions; wrong legend icons; Rooms dropdown | 3 |
| Dense place panel (about 9 px text, 22 px "Play" chips, X over the tabs) | 3 |
| Adult wording on today's path ("Auto-Mix", "10 min left") | 4 |
| Weak 3-second-hold gate that doesn't say what it protects | 4 |
| No accessibility tree; captions; reduced motion across the board | 5 |

## Grill: the hardest questions

**Q1. A slow tablet (2 GB, old GPU, Lite tier). Do the sheets and glows cost frames?**
The sheet is a Phaser container drawn once on open; it slides in with one camera or container tween
(about 350 ms), not per-frame redraws. On Lite, the world behind is dimmed with one rectangle and
never blurred; Phaser has no cheap blur on Canvas. The "next sticker" glow is a single alpha/scale
tween. Sticker pictures come from textures already in the texture cache (the flat sticker set loads
at boot), so opening the book costs no network and no new texture uploads, and stickers still to earn are the same
texture drawn faint, not a second texture. The HUD chips are a Graphics, an image and a text each; they redraw
only when a count changes. The walker tray builds its medallions when it opens and destroys them
when it closes, as it does today. Test: the build's install budget (`npm run build`) must pass with
no new assets. The canvas-renderer Playwright run (the default config) covers devices without WebGL.

**Q2. A child who can't hear. Is anything in slices 1 and 2 only spoken?**
Slice 1 adds no new speech. Slice 2 gives every place tab its name as a caption under the sign. The
page header shows the name and a skill line, so the place a child is looking at is readable without
sound. Stickers are pictures. The book's "open" line ("Here are your stickers") is spoken as before;
the caption bubble for every spoken line is slice 5, because it needs a grown-up switch and a
`LinePlayer` change: today `say()` returns early while muted, so a caption would never fire for a
child whose tablet is muted. Until slice 5 ships, a deaf child still has every picture; nothing in
slices 1 and 2 is sound-only.

**Q3. Many end-to-end tests tap fixed HUD coordinates (book 72,70; map 356,70; book tabs 290,170;
next arrow 1096,440; walker 60,760). How do we move things without breaking them, or worse, without
them passing for the wrong reason?**
Every spot a test taps comes from one exported constant: `HUD` and `HUD_CHIP` in
src/core/layout.ts, `BOOK` (the sheet, its tabs, its arrows and its close button) in
src/core/layout.ts, and `WALKER_SWITCH` next to the switcher. `tests/e2e/helpers.ts` builds `SPOTS`
from them instead of repeating numbers. Each spec that taps a literal (button, soup-shell, lantern,
everywhere, finds, media walks/finds-everywhere) is changed to the constant. A tap that misses fails
loudly, because every tap is followed by a `data-*` state assertion (`data-book`, `data-book-page`,
`data-walker`). A new `hud.spec.ts` taps every HUD button at its layout spot and asserts the state
it opens. That guards the constants against drifting from what is drawn, and a unit test checks
that the drawn hit areas are the layout boxes.

**Q4. The findings say the mute icon differs between screens. Is it a bug?**
No. The capture script (`ariadne/capture.mjs`) tapped the mute spot (1116,64) after opening the
book, and the mute choice is saved in local storage, so after the reload the map and gate screens
showed muted correctly. The top bar is one UiScene for every screen, so the icon cannot differ by
screen. We add a check that `data-muted` and the speaker picture (`data-mute-icon`) agree after
opening the book and the map, so a later change can't split them.

**Q5. Moving the hearts out of the middle: where do they go, and does anything fly to the old spot?**
The hearts become a chip on the map button's corner, the same cream chip as the star jar on the
book. It shows only once the child has a heart, so a new child sees one counter, not two zeros.
Cocoa delivery and the shop fly hearts to `HUD.hearts`, which is now the chip's place, so they still
land on it. The first heart that lands pops the chip in. The activity name plate no longer collides
with anything, so the hearts no longer need to hide while a game is open.

**Q6. The founder is moving world objects in Dev Mode this weekend. Does the label fix move anything?**
No world object moves. Only the skill-label tags change, at draw time: they are fully opaque (no
see-through fade), hidden when far from the guide, and kept inside the screen below the top bar by
a per-frame offset from their own spot. The offset is a pure function, `keepInView`, tested on its
own. The sign, its foot and the Dev Mode patch coordinates are untouched.

**Q7. Eleven places do not fit a left tab rail at 64 px or more (the mockup showed seven).**
The sheet is 672 px tall: eleven 64 px tabs plus the finds basket need 768. The tabs run across the
top of the sheet instead: 12 tabs of 84 px fit the 1116 px inner width with room to spare. This is
the one structural change from the mockup. The tab art and the "pulled forward" look of the
selected tab are kept.

**Q8. Reduced motion: where does the flag come from?**
`prefers-reduced-motion` (already read by `detectDeviceFacts`) or the grown-ups' Calm setting
(`progress.child.calm`). One helper, `reducedMotion(progress)` in src/core/motion.ts, answers for
both. Every new tween checks it: sheets fade in 120 ms instead of springing, the walker tray appears
at once, the next-sticker glow is a still gold ring, and chip pops are a plain count change.

**Q9. Will the chips on the book cover the book so it can't be tapped?**
The chips only show; they take no taps. A tap on a chip falls through to the book or map button
under it, because the chip is drawn in the same UiScene with no interactive area. The kid hit areas
stay 112 px.

## Slice 3 (map and place card): what building showed

**Q10. Tests tapped the old map by numbers (the Rooms dropdown, the quick bar, a copy of the place
spots in helpers.ts). How do they keep working, and not pass by accident?**
The pins, the sheet, the place card and the path lantern are constants in src/core/layout.ts
(`MAP_SHEET`, `MAP_PINS`, `placeCardLayout(hand, rooms, games)`, `PATH_LANTERN`). The map draws from
them and `tests/e2e/helpers.ts` taps from them: `mapSpot()` reads `MAP_PINS` (the copied table in
helpers.ts is gone), `SPOTS.mapClose` is the book's chevron spot, and a tile's play and hear boxes
come from `placeCardLayout`. Every tap is followed by a state mark: `data-map-sheet` ("opening",
then "open"), `data-map-card-sheet`, `data-map-card`, `data-map-rooms`, `data-map-heard`,
`data-map-caption`, `data-labels-shown`, `data-path-lantern`. `openMap` and `tapMapPlace` wait for
the sheet and the card to settle before they tap, because a pin is somewhere else while its sheet
slides. A unit test (`mapLayout.test.ts`) checks the layout itself for both hands and every world and
room: pins, plates and chips on the paper and clear of the chevron, the globe and each other; tiles
at least 120 px; hear buttons 72 px and 12 px clear of play; no text under 18 px.

Building found one trap: Phaser 3.60+ times its tweens with `Date.now()`, and several specs freeze
the page clock (`page.clock.setFixedTime`) to pick a season. Under a frozen clock the slide-in never
finished, so the map stayed "opening". The same would happen on a tablet whose clock stalls. Every map
motion now runs through one helper, `glide()`: the tween draws the motion and a scene-clock timer
(game-loop time, not `Date.now`) lands it at `duration + 80 ms` regardless. A second trap was a quick
close-and-open: `close()` clears `data-map` at once, but the scene fades for 160 ms, and the top bar
ignored the book and map buttons while the map scene was still active. A map that is fading now
counts as gone (`MapScene.isClosing`): the book opens over it, and the map button ends the fade and
opens a fresh map.

**Q11. Slow devices: is the map heavier than before?**
It is lighter. The old map drew four ways into the games (pins, the Rooms dropdown, the room strip
and the trail pill). Now it draws one sheet container: the painted tiles (already cached by the home
map) under one geometry mask, eleven pins and plates, and a chip only where a place has stars. The
sign pictures are textures already in the cache. The place card loads one room photo, lazily and once
per card (`map-peek:` key, as before), and draws an illustrated room while it loads. There is no blur,
only one dim rectangle. Masks don't follow containers in Phaser, so their graphics move with the
sheet in the same callback (no per-frame redraw). Under reduced motion (`reducedMotion(progress)`) the
sheet fades in 120 ms, the card shows at once, and the "you are here" medallion stands still.

**Q12. A child who can't hear: is anything on the map only spoken?**
No. Every pin has its name on a cream plate under it (18 px), and every tile has its game's name
under the picture (20 px). The hear button shows the name in a bubble for at least 1.6 s even when
the tablet is muted, because the map draws the caption itself rather than waiting for `say()` (which
returns false while muted). The card's band shows the place name and its skill. The spoken
"Letters! This way to the Letter Garden" when a card opens has its words on the card already.
Hooks for slice 5: `MapScene.showCaption` is the caption bubble, which `LinePlayer.onSpeak` can drive
for every line; slice 4 adds the grown-ups' switch (`progress.child.captions`) it will read.

**Q13. Today's path lost its pill on the map. Where does a child find it?**
It has its own lantern at the bottom right of the home map (`PATH_LANTERN`), in thumb reach. The
lantern is a red paper lantern on a gold pill with the path's stones beside it, lit as they are done.
It opens the same path overlay. It hides when a grown-up has locked the device to one area.

**Slice 2 follow-ups, done here.** The home map's floating labels hide while the book or the map is
open (the home scene pauses, so the PAUSE event hides them), and come back on resume. The book's Home
tab spotlight speaks its sticker names from content/lines (`finds.home.daily-finds`,
`finds.home.peekaboo`). The season-tree stickers reuse the recorded `games.name.season-tree`. Only
two new lines were added because the recorded-voice coverage test floor is 0.82 and every unrecorded
line lowers it.

## Slice 4 (today's path and the gate): the gate choice, and what building showed

**Q14. Which gate, and why this one?**
The choice is a 3-second hold, then a two-step sum typed on a number pad, and a 30-second rest after three
wrong answers. A grown-up's PIN replaces the sum when one is set.

- *What it has to stop.* A child aged 3 to 7 who taps, holds and mashes. A child can find a 3 s hold
  by chance (a resting palm does it), so the hold alone never opens anything; it only shows the sum.
- *Why a typed sum.* The old gate offered four answers to tap, so one random tap was right 1 time in 4, and three tries got through more often than not. Now
  the answer is a two-digit number typed on a pad: 12 to 19, plus 6 to 9, plus 6 to 9 (24 to 37).
  The pad checks itself at two digits, so random tapping is right about 1 time in 100. Three tries
  then a 30 s rest that closing the area doesn't skip makes a random round about 3 %, and a minute of
  mashing about 6 % at most (a unit test does this arithmetic). A pre-reader can't read the question.
  A 6 or 7 year old who adds well could solve it, so the grown-ups who want more set the PIN.
- *Why it's easy for an adult.* Holding for 3 s and doing one mental sum takes a few seconds.
  The question is plain words ("What is 14 + 7 + 9?"). A slip can be taken back with ⌫.
- *Why not a long-press pattern, swipe shapes or "tap the word ‘adult’".* Patterns and swipes are
  found by chance by children who explore. Reading tasks shut out grown-ups who don't read English,
  and some 6 year olds read. Birth-year questions are easy for a child to learn. Number-pad sums are
  what store reviewers expect of a kids-category app and need no language beyond the digits.
- *Saying it's for grown-ups without reading.* The gate's left side is a picture: a padlock between a
  grown-up and a child. Below it, four small pictures with words for the grown-up show what the gate
  keeps safe: settings, progress, no ads, no buying. "Back to play" is the cream chevron the book and
  the map use, in the same corner on the child's hand side.

**Q15. What moved off the child's path?**
These moved: the "Auto-Mix" preset pill, the "10 min left" timer, the "More Reading / More Math"
steer buttons, the "Step 2 of 4" line, the "✕ Village" text exit and the "Trail Complete! +2 ❤️
Cozy Shop Hearts!" words. The mix, the minutes, calm breaks and the full skill report were already
in the grown-ups' area (the Learning tab) and stay there. The clock still runs underneath, so the
engine can suggest a calm game near the end, but nothing on the child's sheet counts down. What the
child has: stones with pictures, the next game as a big picture whose name is spoken, one play
button, a round "another" button and the chevron. A finished path shows a lit lantern, the hearts
as heart pictures and a play button for a new path.

**Q16. Tests that tapped the old gate and path.**
`passGate` (e2e) and the unit helpers now read "What is a + b + c?" and type the digits on
`.p-num-key`. The sum's pad has its own class, so a check for the PIN pad (`.p-pin-pad`) still
means the PIN pad. The gate's chevron keeps the accessible name "Back to play", so
`getByRole('button', { name: 'Back to play' })` still finds it. The path's buttons are found by
their accessible names ("Play", "Another game", "Back to play", "Grown-ups") and its state by
`data-trail`, `data-trail-stones`, `data-trail-pick`, `data-trail-said` and `data-gate` ("hold",
"sum", "pin", "resting"). New: `todaysPath.test.ts`, `path-gate.spec.ts`, and rest and chance tests
in `gate.test.ts` and `parentArea.test.ts`.

**Q17. Slow devices and a child who can't hear, on the path and the gate.**
Both are DOM, as before. There is one sheet with CSS shadows (no blur filter), and game pictures
come from the sticker art already cached. The glows and the lantern's sway stop under
`prefers-reduced-motion`. For a child who can't hear, the next game's name is written under its
picture, every button is a picture, and nothing is only spoken. The `say` hook on the path marks
`data-trail-said`, so slice 5's captions can show the words. The grown-ups' switch "Show words when
the guide talks" (`child.captions`, off by default, saved per child) is the setting slice 5 reads.
No new spoken lines were added, because the recorded-voice coverage floor is at its limit, and the
path speaks the already recorded `games.name.*` lines.

## Slice 5 (mirrors, captions, reduced motion): the grill, and what building showed

**Q18. The mirrors are DOM buttons over a scaled canvas. Do they drift when the window resizes, the
home map scrolls or a sheet slides?**
No, because nothing is placed twice. One layer (`#a11y-mirrors`) is the design size, 1180 by 820, and
one CSS transform puts it over the canvas: `translate(canvas left, top) scale(canvas width / 1180)`
(`layerTransform` in src/core/mirrorLayout.ts). Inside it, each button's box is worked out from its own
game object every time: the input hit area, through the object's world matrix (so containers, scale
and tweens count), through its camera (scroll, scroll factor and the hi-DPI zoom). The layer syncs
on Phaser's resize event, on window resize, every frame while a mirror has focus (so the ring follows
a sliding sheet) and every sixth frame otherwise. Only changed styles are written. A control that is off
screen, invisible, not interactive, or in a scene that is not running has no button. A unit test covers the
sums (`mirrorLayout.test.ts`). The e2e checks that each named button is at least 64 px in the layer,
so a mirror that drifted or shrank fails there.

**Q19. Focus order. What does Tab do on home, in the book and on the map?**
The child's own buttons come first and the grown-ups' corner comes last. The order is
`FOCUS` in mirrorLayout.ts: the top bar's Sticker book and Map, then the home controls (Who walks,
its choices, Today's path), then an open sheet's tabs, its body, its tray, its chevron, and the
grown-ups' Grown-ups and Sound last. A modal card (the go-or-stay card, the "who is playing" badges)
hides every other mirror while it shows, so Tab can't leave it. When the focused control goes away
(its sheet closed), focus goes back down the list of mirrors used to the latest one still showing:
closing the book puts focus back on Sticker book. The map's chevron first puts a place card away,
and focus stays on the chevron because it is still there. When a DOM sheet closes (today's path, the
grown-ups' area), focus returns to the mirror that opened it. A finger never uses a mirror, so a touch
player's focus is never moved.

**Q20. A screen reader reading to a 4-year-old. How much does it say?**
As little as a grown-up pointing would. Names are one to three words a child knows ("Map", "Sticker
book", "Who walks", "Letter Garden", "Put a seahorse on the page"), taken from the words the game
already says or shows. No role word is added beyond the screen reader's own "button". Only real
toggles carry `aria-pressed` (Sound, Who walks and its choices, Easy, Hard, Just play, a place card's
open room). One hint (`aria-description`) is on a placed sticker only, "Arrow keys move it. Delete
takes it off the page.", because that is the one control with keys beyond Enter. A sticker still to
win says "Seahorse, still to win". The caption bubble is `aria-hidden` and nothing is a live region,
because the guide's voice is already speaking the line, and reading it again over the voice would
say everything twice.

**Q21. Captions for long lines. How long does each show?**
The words come from the line itself (`LinePlayer.onCaption` fires for every `say()`, muted or not,
before or after the first tap). Nothing is fetched. The bubble holds three lines of 22 px text, about
150 characters; every line the game says today fits (a unit test checks all of content/lines). A
longer line splits at sentence ends (between words if it must), and each piece shows for its share
of the time. With the voice on, the words stay until the voice ends plus 600 ms, but never less than
1.6 to 5 s, depending on length (a 4-year-old's look-up time). Muted, nothing reports an end, so the
words stay for the time saying them would take plus 800 ms, between 2 and 9 s. If the voice never
reports an end, the bubble goes after 12 s. A new line takes over at once. Captions show when the
grown-ups' switch is on, and always while muted.

**Q22. Captions and a game's name plate.**
A game's plate has the top bar's middle while the game is open. The bubble never covers it: it moves
down to just under the plate (`captionPlace` → `under-plate`, top 136) and goes back up when the game
closes. It does not hide, because a muted child in a game would then miss every line. The bubble takes
no pointer events, so a target under it can still be tapped. The story's AC2 text was "hides under the
plate". It now says "moves to just under the plate".

**Q23. What does "settled" mean for a glow that loops?**
Under reduced motion (the device setting) or Calm (the grown-ups' setting), a loop is never
started. A glow draws at its resting look (the next-sticker ring is a still gold ring, a sign's glow
stays still), and bobs, sways, puffs and steam aren't added at all. Things may still
arrive: a sheet fades in for 120 ms, a sticker is set where it lands. Every such tween ends.
"Settled" is: after the last input, within 10 s, `__klaTweens()` (every running tween in every running
scene, set only when `navigator.webdriver`) is empty, and `document.getAnimations()` has no endless
CSS animation running. Today's path is DOM: its glows stop under the media query and under
`html[data-calm='1']`, which main.ts keeps in step with Calm. `reduced-motion.spec.ts` walks home, the
walker tray, the book's two kinds of page, the map, a place card and today's path, once with emulated
reduced motion and once with Calm. The Calm run first checks that loops do run with motion on, so the
check can fail.

**Q24. The grown-ups' gate by keyboard.**
The hold button takes Space or Enter held down (repeats ignored), and letting go is the same as lifting a
finger. Focus moves to the hold button, then to the sum when it shows, then to the first tab once open
(or to the PIN prompt). The number pad keys are already 66 to 72 px buttons. The gate is no easier
by keyboard: it is still a 3 s hold and a typed two-digit sum.

**Q25. Slice-4 leftovers.**
- *A map tap while the book fades out did nothing.* The map button checked "is the book open?" and
  the closing book still counted. The top bar now asks `bookShowing()` (open and not closing). When
  a sheet is closing, it ends that close at once (`endClosing`) and opens the new sheet, the way
  `MapScene.isClosing` already let the book open over a closing map. The e2e presses the chevron and
  Map in the same moment.
- *Home labels under other things.* Each was checked:
  - **Walker tray:** labels peeked over it. Fixed: the switcher reports open and close
    (`coverLabels('walker-tray')`).
  - **Cocoa:** its payoff (hearts and glow) already draws above the labels (`payoffDepth` is
    label depth + 10), and it has no sheet.
  - **Shop:** it opens only from the lantern WorldScene, never over home.
  - **Finds:** they open in the book, which pauses home and hides the labels, or as a game through
    `open()`, which hides them too.

**Q26. What has no mirror yet.**
The interface controls listed in AC1 have mirrors, and so do the go-or-stay card, the "who is playing"
badges and a game's own frame (help, say it again, Easy or Hard, close). Two kinds don't, and they are
follow-ups:
- the signs standing on the home map;
- the pictures inside a game (letters on flowers, puzzle pieces).

A keyboard child still reaches every game, through the map's place cards and today's path. Inside a
game, a keyboard child can hear the instruction again and close it, but can't play it yet. Each game
needs its own design for that (which target is "next"), so it is out of this slice.
