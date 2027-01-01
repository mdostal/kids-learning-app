# Picture map slides: accessibility constraints

Design-level advice, WCAG 2.1 AA plus our own child rules. Sizes are design px (1180 x 820). On a 1024 x 768 screen everything
shrinks to 0.87: 64 becomes 55, 96 becomes 83, 112 becomes 97. WCAG numbers are in brackets.

## Touch: a fat thumb, a resting palm, a wobbly drag
1. **Must.** Arrow touch area at least 96 x 96, the same as a pin; 112 is better. 64 is the floor for anything else. The picture and the
   arrow are one button, never two.
2. **Must.** At least 16 px between the arrow's touch area and any pin, name plate, star chip or the close chevron, and 24 px to the
   chevron if they share a side. Feed the arrow into the pin settling (`mapPins.ts` `buttons`) on every stop, so pins move away from it.
3. **Must.** Tapping alone reaches every stop and every pin. The drag is an extra, never the only way [2.5.1].
4. **Should.** Arrows in the upper or middle part of the sheet's sides, not the lower corners: a palm rests there, and the chevron is there.
   Free today at the right edge of stop west: about y 154 to 350 (sea and sand). Shell Shore and Dress-Up House fill y 360 to 660.
   The left edge of stop east is tighter (Christmas and Counting Cove sit close to it): work that stop out first.
5. **Must.** Act on lift, not on press. Up to 28 px of movement is still a tap. Sliding off the arrow and lifting cancels it [2.5.2].
6. **Must.** From 28 px the land follows the finger at once. Past about 140 px (an eighth of the sheet, about 25 mm on a 10-inch tablet)
   a lift goes to the next stop; less settles back. Distance decides, not speed: slow drags must work, and no flick is needed.
7. **Must.** A slanted or wobbly drag counts by its larger direction. One drag moves one stop at most, however long or fast.
8. **Must.** A drag can start anywhere on the land, pins included. It then opens nothing and sends the guide nowhere.
9. **Must.** The first finger that moves past 28 px owns the drag. A palm or second finger that stays still must not block it, cancel it or
   count as a tap. The map keeps one shared press today (`pressed`, `downPt` in `MapScene.onTap`): track it per finger.
10. **Must.** A finger lost (lifted outside, a system gesture, the app hidden) settles to the nearest stop. Never left between two.
11. **Must.** Guard the double tap. After an arrow tap its spot holds bare land or a pin, and a second tap there would send the guide off
    and close the map. Until about 400 ms after settling, a tap on that spot only gets a small squash and the tap sound.
12. **Should.** Nothing needs a drag that starts within 24 px of the screen edge: tablets use that strip for their own back gesture.
13. **Must.** At the last stop a further drag gives a little (at most 24 px) and returns. No "wrong" sound.

## Contrast, measured on the pictures
Method: the outer 112 px of each picture at design size. "Covered" is the share of edge pixels with 3:1 or more [1.4.11].

| Surface on the land | West stop, right edge | East stop, left edge | Worst pixel |
|---|---|---|---|
| Cream `#fff3d6` alone | 41% | 35% | fails |
| Wood `#a0643a` alone | 6% | 31% | fails |
| Navy `#1a2f4e` alone | 71% | 74% | fails |
| Gold `#ffd34d` alone | 31% | 27% | fails |
| Cream + wood (today's chevron colours) | 47% | 65% | 2.09 |
| Cream + dark wood `#7a4a2a` | 69% | 84% | 2.59 |
| **Cream + title brown `#3a2415`** | **100%** | **100%** | **3.63** |
| **Cream + felt navy `#1a2f4e`** | **100%** | **100%** | **3.49** |

14. **Must.** No single colour works: the edges hold snow, sand, sea and dark trees. Use a light and a dark part together: cream face and
    wood rim as on the chevron, plus an unbroken outer line of title brown, at least 3 px, full strength. A soft shadow does not count.
15. **Must.** The arrow sign is dark on cream: dark wood on cream is 6.7, title brown on cream 13.2. Stroke at least 9 px, as on the
    chevron. Never lay it straight on the small land picture, whose colours change: give it its own cream patch.
16. **Must.** The small lantern sits on cream, in a cream disc with a brown line. Its red `#d8402e` is 4.06 on cream but 1.07 on wood
    (gone without colour) and 3.01 on navy. Its dark red rim is 9.4 on cream and 2.15 on wood. Draw it at least 36 px high.
17. **Must.** Keep gold for glow only. Gold on cream is 1.3, so a gold ring on a cream arrow cannot be the only "go here" sign.
18. **Should.** Any word on the sheet stays ink on cream (10.35), 18 px or larger.

## A child who cannot see colour
19. **Must.** "Today's place is over there" is told by the lantern's shape, not a tint, ring or glow [1.4.1]. The test: a grey screenshot,
    shown at 1024 x 768, still shows which arrow has the lantern.
20. **Must.** Yes, the suggested pin wears the same lantern, in the same style. Else a child follows the lantern, lands on the other stop
    and finds 10 to 16 pins with nothing to match. Put it on the upper left shoulder (the star chip has the upper right), and count it
    as part of the pin's box when pins settle.
21. **Must.** An arrow reads by its arrow shape. The small picture helps, but must not be the only sign of direction or of "press me".

## Keyboard and switch
22. **Must.** Each arrow is a real button through `mirror()`. Enter or Space goes to the stop; it must not depend on a drag [2.1.1].
23. **Must.** After a slide the pressed arrow is gone. Move focus on purpose to the arrow that leads back: the general rescue goes to the
    last button used that still shows, or the first one, which is a jump the child did not ask for [2.4.3].
24. **Must.** Only the shown stop's pins take focus. While it slides no pin does, and a press is held until it settles, not dropped.
25. **Must.** Order: pins of this stop left to right, then arrows (left, right, later up, down), then "Back to play". With one switch
    that is 16 pins before the arrow on stop west, so **should** put the lantern pin, or the arrow wearing the lantern, first.
26. **Should.** Arrow keys do not slide the land by surprise when a pin has focus. If added, they work only on a focused arrow button.
27. **Must.** The yellow and navy focus ring (`style.css`) fits whole inside the screen: it needs 14 px of room round the arrow [2.4.7].
28. **Must.** With a place card open the arrows are hidden or off for touch and keyboard alike, and do not look pressable. Focus goes to
    the card and returns to its pin.

## Names and structure for a screen reader
29. **Must.** Name by where it goes, not its shape: "See the beach side" and "See the orchard side", not "Next" or "Right arrow" [4.1.2].
    With the lantern add "today's place is there". The pin adds "today's place". These are labels only: no recording needed.
30. **Must.** Plain buttons are right. Not a carousel, tabs, slider or `aria-pressed`, and no dots to press.
31. **Should.** After settling, one polite status line says what shows ("The beach side") [4.1.3]. Nothing is said while dragging.
32. **Must.** The lantern, small picture and land picture are never separate stops for focus. When a picture fails to load, names and
    pins stay the same; arrow and name plates must also pass on the pale land, which the cream and brown pair does.

## Motion, hints, understanding
33. **Must.** Calm or reduced motion: a fade of about 120 ms, like the sheet's. No overshoot, peek, sway or bob. Following a finger is
    fine, as the child moves it; the settle after it is a fade or a cut.
34. **Must.** The normal slide ends within about 400 ms, without a zoom. A tap during it is kept or answered, never silently lost.
35. **Must.** A drag hint plays once when the map opens, ends by itself within 5 s [2.2.2], stops at the first touch, and never covers
    or moves a pin under a finger. Missing it costs nothing, as the arrow is always there.
36. **Should.** Arrows keep the same place and look on every stop, and the land always moves opposite to the arrow [3.2.3]. Reserve the
    places for up and down now, by the same rules 1, 2 and 14. Whisper Woods sits near the top middle.
37. **Must.** No new spoken line is needed. A sound may support the slide, but the screen is complete with the sound off.
