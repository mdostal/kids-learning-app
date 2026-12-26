# PANT-2831 · Tiny Train & Village Track Builder (Meadow Overlook Table)

A wooden railway table beside the Cloud Meadow games. Keep the other places, games and
the learning graph unchanged. The table opens from a painted sign at the top left of
Cloud Meadow; it is one more studio in the Icebox suite (PANT-2830).

* **Guided Light:** a loop of track with four gaps. Fill a straight gap, then the curve
  where the track turns right, then the bridge over the river and the tunnel through the
  hill. The loop closes and the train runs. Words taught: straight, curve, right, over,
  through, loop.
* **Guided Deeper:** lay the line from the Bakery to the Reading Cabin, then tap the
  switch so the track turns left to Shell Shore instead of the dead end, and lay the last
  curve. The train visits the three stops in order.
* **Free play:** an 8 by 5 table with straight, curve, bridge, tunnel, chime crossing,
  switch, cottage and plush passenger pieces, a rubber, and an engine button (Go) that
  runs the train along whatever was built: round a closed loop when there is one, else
  from one end of the longest run of track to its other end (`journey`). A press of Go
  while the train is on its way only toots. Free play opens after the two guided goals,
  is always one tap away, and is where a child lands when her free table holds pieces.
  The free table is saved per child (bounded, validated, reset with progress).
* Placing a piece turns it to join its neighbours, and turns a loose neighbour (one that
  joins nothing) to join it, so a row tapped from the table's edge lies as a line and a
  three-year-old seldom has to rotate. A piece that already joins something, and a
  lesson's piece, is never turned by the game. The piece just laid shows a round-arrow
  turn mark on its corner for four seconds; a tap on it while the mark shows turns it.
  Tapping a placed piece with the same piece in hand still turns it. A second tap on
  the square just laid, within 0.6 s, does nothing (a double tap). A wrong piece in a
  lesson gives the cue again: no failure screen, no lost track.
* Every cue is spoken (content/lines/train.json). Small actions have a sound, not a
  sentence: rubbing out and flipping a switch never speak, and the lines of the teddy,
  the engine, "the train stopped", "lay some track first" and the broom are each said
  once in an opening of the table, never over a line that is being said. After a
  finished lesson the table stays locked until the celebration line has ended.
* The top bar, left to right: Back, Again (says the instruction again: the piece the
  lesson wants, a speaker in free play), Build or Lessons (a piece of track leads to the
  free table, a clipboard to the lessons), Help, Go, Friend, Clear. Each has a short
  word under its picture for grown-ups; nothing depends on reading it. After Clear the
  same button is Undo for eight seconds and brings the table back exactly.
* Controls are at least 88 CSS pixels. On a tablet the free table fits above the rack:
  squares are 102 by 100 px at 1180 by 820 and 92 by 90 px at 1024 by 768. A phone in
  landscape is not laid out for yet (the table spills under the rack there, as before).
  The `?` button replays the cue and animates the right piece to its gap, and Calm Mode
  or reduced motion jumps the train instead of sliding it.
* Flat canvas tiles and the existing emoji picture style (the Picnic Glade pattern). No
  new art assets, no network, nothing leaves the device. The turn mark and the undo
  arrow are drawn by code.
* Check the rules (track joins, loops, routes through switches, saving), the dialog on a
  tablet viewport, and the local typecheck, lint, unit tests and build.
* This is the first-aid state of 2026-12-26 (backlog t-108, `docs/decisions.md`). A full
  redo of the table (new pictures, drawing track with a finger, stations) comes later;
  the deep dive behind it is in `.pHive/epics/train-table/docs/`.
