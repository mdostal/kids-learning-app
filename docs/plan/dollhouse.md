# PANT-2823 · Dollhouse Decorator (Plushie Bedroom)

Children tap the little dollhouse on the Dress-up House wall (between the mirror and
the hanging lamp) to decorate three rooms: sleeping 🌙, reading 📖 and eating 🍽️.
Each room has three wall slots, three floor slots, a rug under each floor slot and
a plush guest on it. Rooms carry an icon and a wallpaper pattern, never color alone.

- Guided Light: send a piece to its room (bed, bookshelf, teapot), then put a piece
  under, next to, above or between pieces already in a room. Another piece names
  itself and goes back to the tray; a wrong slot bounces back and the right one glows.
- Guided Deeper: a picture clue card per friend (Pip's reading nook: a lamp, a rug,
  two bookshelves). The card ticks off as it matches; the friend moves in when done.
- Free play: unlocks after two guided goals and is one tap away at any time. Anything
  goes anywhere, a day/night switch lights the lamps, and plush friends nap on beds,
  read by the books or snack at the table. The free house is kept per child and drawn
  on the dollhouse in the room.
- No printed text: spoken cues, a pictured clue card, and an animated `?` hint. Controls
  are at least 88 CSS pixels; drops snap to the nearest slot. Calm mode and reduced
  motion drop the animations. Art is emoji, CSS and the shipped plush sheets, so no new
  3D assets and no change to the 55 MiB precache.

Rules live in `src/core/lantern/dollhouse.ts`, the dialog in `src/ui/dollhouse.ts`.
The room pauses while the dialog is open, and closing it stops speech and resumes it.
