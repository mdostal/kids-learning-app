# Kids app v2 plan: 100 activities

Ticket: PANT-1645. Written 2026-12-02, before any v2 build work.

Founder, 2026-12-01: "the kids app goes to vercel and we tack on a spelling area, a trace the letters and practice writing game in there -- it does cursive and normal -- we do a math game in there a few different ways -- we do some collection games just walking around and picking things up and decorating trees, it needs about 100 activites well planned and throughout and detailed through for an awesome free kids game"

This plan builds on what is on `main` today (2026-12-02, `8a930db`): the Phaser 3 PWA, the walkable hub with four doors, stars and stickers, the sticker book, on-device progress (`kla.progress`), the grown-up gate, Nubbin and the spoken-line system, and the Christmas (5), Hanukkah (4) and Kwanzaa (4) worlds. Those 13 activities stay as they are. The **100 new activities** below come on top of them. Nothing here changes the README's rules (free, no ads, no accounts, no tracking, original art only, no reading needed to play); where the plan changes a README structure rule, it says so and the change goes in `docs/decisions.md` with the story that builds it.

Contents:

1. [Rules every activity follows](#1-rules-every-activity-follows)
2. [World map](#2-world-map)
3. [Progression, levels and the grown-up report](#3-progression-levels-and-the-grown-up-report)
4. [Shared engines](#4-shared-engines)
5. [Activity catalog](#5-activity-catalog) (Spelling 20, Writing 20, Math 20, Collection 20, Build and decorate 10, Calm and creative 10)
6. [Build plan: epic and stories](#6-build-plan-epic-and-stories)
7. [Open questions for the founder](#7-open-questions-for-the-founder)

## 1. Rules every activity follows

These apply to all 100 activities. The catalog lists only what an activity adds to them.

### Age bands

| Band | Ages | What it means for play |
| --- | --- | --- |
| **A** | 3 to 5 | No reading at all. Every choice is a picture, a shape or a sound. Targets at least 96 px. Two to four choices. |
| **B** | 5 to 7 | Letters and numerals appear, always with a spoken name. Words are short and always spoken. Targets at least 80 px. |
| **C** | 7 to 9 | Reading short words is part of the task, but every instruction is still spoken. Targets at least 64 px (the README minimum). |

An activity lists the bands it is made for. Its levels (below) step through those bands, so one activity can start a 4-year-old at level 1 and keep an 8-year-old busy at level 4.

### Levels

Every activity has numbered levels (L1, L2, ...). The README's Easy and Hard stay: **Easy** starts at the activity's lowest level and **Hard** at its highest, and the child can still switch them in the activity panel (one star or three stars). Inside that, difficulty adjusts to the child (section 3). Levels are data (JSON next to the word or number lists), not code.

### Rewards

- **One star per activity**, the first time it is finished at any level (the current rule, `Progress.complete`). Re-playing never costs anything.
- **One sticker per activity.** Each catalog entry names its sticker. A new sticker means a new original SVG in `docs/art/` (the art test checks the palette).
- **Level badges**: reaching an activity's top level puts a small gold ring around its sticker in the sticker book. No numbers, no scores on screen.
- **Collections** (collection activities): found items go on a "My finds" shelf in the sticker book.
- **Saved pictures** (coloring, drawing, decorating, writing cards): kept on the device in a "My pictures" page.

No failure screens, no timers that end a round, no lives, no losing stars.

### Spoken lines

Every word is a line in `content/lines/<file>.json` (one file per area: `letters.json`, `writing.json`, `numbers.json`, `finds.json`, `maker.json`, `calm.json`, plus the existing world files). Ids follow `<file>.<activity>.<key>`. Each activity has at least:

- `intro` (and `intro-hard` when Hard asks differently): what to do, in 20 words or fewer;
- `ask.*`: the per-round prompt (one line per letter, number, word or color used);
- `again.*`: the hint for a wrong try;
- `done`: the finish line, which names what was learned.

Lines shared by many activities (letter names, letter sounds, numbers 0 to 20, colors, shapes, "Yes!", "Try again") live once in `letters.json`, `numbers.json` and `activity.json` and are reused, so the voice cast records each once. The existing line test (every id used exists, every line is spoken) covers the new files.

### Art

Original art only, in the default look (`docs/art/README.md`): flat palette colors, one ink outline, rounded, no text inside art. Letters and numerals are drawn from our own stroke data (section 4), never from a font file, so the same shapes are used for display and for tracing. No licensed characters, no lookalikes of any show or app. Coins are our own play coins, not copies of real money.

### Accessibility baseline

- Every instruction is spoken; the guide button replays it; a picture shows the goal too.
- Targets at least the band's size above; spacing between targets at least 24 px.
- Color is never the only cue: color plus shape or pattern (as the Kwanzaa beads already do).
- Left-handed friendly: models and answer trays can sit on either side (a grown-up setting), and the trace hand never covers the model.
- No time pressure. Anything that hides (a flash card) can be peeked again.
- Sound starts only after a tap; mute is always on screen; with sound off the activity still works from pictures and glows.
- Gentle feedback: a soft sound and a hint for a wrong try, the right answer glows from the second wrong try (the existing hint ladder).
- A "fewer animations" grown-up setting slows or removes bouncing, flashing and screen shake.

### Acceptance baseline

Each activity is done when:

1. Its rules are a Phaser-free class in `src/core/activities/<area>/` with unit tests for right, wrong (hint then glow), done once, points, and each level's generation (seeded random).
2. It runs in the shared activity panel (`ActivityScene`), with the guide button, Easy/Hard, the hint ladder and the close button that never costs anything.
3. An e2e test plays it to its star at its lowest level, and closes it early without a star.
4. Every line it speaks is in a lines file and passes the line test; nothing it says is shown as text.
5. Its art passes the art test; its targets meet the band's size (a layout unit test, like `HUB_DOOR` today).
6. Holiday or cultural facts are listed with sources in `docs/sources.md`.
7. Its level and results feed the child's skill record (section 3), once that exists.
8. The PR has a screenshot at 1180x820 (and a short recording for each new world or zone).

## 2. World map

### What changes

The README says each world has 3 to 6 activity spots. With 100 more activities that would mean about 20 doors in the hub. Instead:

- **Zones.** A world can have up to four zones: screens joined by a path. Nubbin walks off the right edge into the next zone (a big arrow sign marks the way, no words). Each zone keeps the 3 to 6 spot rule, so every screen stays simple. Progress keys stay `<world>/<activity>`.
- **A wider hub.** The hub becomes two screens wide and the camera follows Nubbin. The left half is **Winter Lane** (the three holiday worlds); the right half is **Learning Lane** (the new areas). The stub world is retired; its door becomes the Letter Garden.
- Collection activities also sit in the hub and the holiday worlds, because walking around is the point.

### Places

| World id | Name (working) | Area | Zones | New spots |
| --- | --- | --- | --- | --- |
| `hub` | The hub | Collection, Build | Winter Lane, Learning Lane | 2 |
| `christmas` | Christmas world (existing) | Collection, Build | 1 existing + **Gingerbread Lane** | 5 |
| `hanukkah` | Hanukkah world (existing) | Collection, Build | 1 existing + **Window Street** | 3 |
| `kwanzaa` | Kwanzaa world (existing) | Collection, Build | 1 existing + **Harvest Yard** | 3 |
| `letters` | Letter Garden (replaces the stub) | Spelling | Sprout Patch, Block Bridge, Picture Pond, Word Tree | 20 |
| `writing` | Doodle Path | Writing | Big Letters, Little Letters, Loop Lane, Paper Porch | 20 |
| `numbers` | Counting Cove | Math | Tide Pools, Hop Dock, Number Pier, Shape Shop | 20 |
| `woods` | Whisper Woods | Collection | Leafy Trail, Firefly Glen | 8 |
| `shore` | Shell Shore | Collection | Sandy Bay, Tide Rocks | 6 |
| `maker` | Maker Barn | Build | Workbench, Snow Yard | 5 |
| `calm` | Cloud Meadow | Calm and creative | Crayon Hill, Music Pond | 10 |

The names are working names; the founder can rename any of them (README: names chosen later).

```mermaid title="Kids app v2 world map"
flowchart LR
  subgraph HUB["Hub (two screens, camera follows Nubbin)"]
    direction LR
    WL["Winter Lane<br/>hub tree (BD-10), daily finds (CO-07)"]
    LL["Learning Lane"]
    WL --- LL
  end
  WL --> KW["Kwanzaa<br/>+ Harvest Yard"]
  WL --> CH["Christmas<br/>+ Gingerbread Lane"]
  WL --> HA["Hanukkah<br/>+ Window Street"]
  LL --> LG["Letter Garden<br/>spelling, 4 zones"]
  LL --> DP["Doodle Path<br/>writing, 4 zones"]
  LL --> CC["Counting Cove<br/>math, 4 zones"]
  LL --> WW["Whisper Woods<br/>collection"]
  LL --> SS["Shell Shore<br/>collection"]
  LL --> MB["Maker Barn<br/>build"]
  LL --> CM["Cloud Meadow<br/>calm and creative"]
```

### Moving between places

- Tap or drag to walk (as now). Doors in the hub; a house door in every world goes back to the hub (as now).
- Zone paths: walk to the arrow sign at a zone's edge. The zone's spots glow in the area color so the child sees where to go.
- A **map button** in the HUD (a folded-map picture) opens a picture map of all places. Tapping a place walks Nubbin to its door (in the hub) or jumps there with a door animation. Each place shows its stars found out of total as filled and empty dots, no numbers.
- **Hidden finds** (CO-08) reward wandering: one small critter hides in every zone.
- Holiday worlds stay open all year. From Dec 1 to Jan 6 (device date) the hub's Winter Lane shows snow and lights; the rest of the year the Learning Lane is where Nubbin starts.

## 3. Progression, levels and the grown-up report

Everything stays on the device. No accounts, no sign-in, no sync, no ads, no analytics, ever.

### Child profiles

- Up to four children per device, each with a picture (one of eight original animal badges) and an optional first name typed by a grown-up. No age, birthday, photo or anything else. The name is used only to speak and trace it (WR-19) and never leaves the device.
- A picker at launch shows the badges (one tap, no reading). With one child it is skipped.
- Per child, set in the grown-up area: starting band (A, B or C), **writing style (print or cursive)**, Easy or Hard default, left- or right-handed layout, fewer animations.

### Skills

Each activity names one skill (the catalog's **Skill** field), for example `letter-names`, `print-upper`, `add-within-10`. A skill can be practiced by several activities. The skill record keeps, per child:

- the current level for each activity;
- the last 10 rounds as right first time, right after a hint, or needed the glow;
- the date it was last played (day only).

### Difficulty that adjusts

After each round:

- **Up:** 4 of the last 5 rounds right first time, and the activity has a higher level → next level at the start of the next round. Nubbin cheers ("You're getting so good at this!").
- **Down:** 3 of the last 5 rounds needed the glow → one level down, without comment. The child never hears that it went down.
- Otherwise stay. A new activity starts at the child's band level, or the highest level the child reached in another activity with the same skill.
- The Easy/Hard buttons still work: Easy goes to the lowest level, Hard to the highest; the child's next results move it from there.

### Grown-up report

A new **Progress** page in the grown-up area (behind the gate, plain DOM, on the device only):

- per child, per area: stars found out of total, activities at their top level, time of last play (day only);
- per skill: current level in words ("Adds within 10 with pictures"), and what was practiced most recently (for example "letters traced: a, b, c, d" or "facts that needed help: 7 + 5, 8 + 6");
- a plain list, readable at a glance; no charts needed for v2.

Nothing is exported. Anything that leaves the app (saving a picture to the tablet's photos, printing) is a grown-up action behind the gate.

### Storage

- `kla.progress` moves to version 2: `{ v: 2, children: [{ id, badge, name?, band, style, mode, hand, calm, done[], skills{}, finds[] }], current }`. A v1 record becomes the first child (its stars and mode kept). Bad data still loads as a fresh start.
- Saved pictures go to IndexedDB (device only), at most 30 per child; when full, a grown-up chooses which to remove. The progress record stays in `localStorage` because it is small.

## 4. Shared engines

Most activities are a skin on a few engines. Building the engine once is what makes 100 activities possible.

| Engine | Used by | What it does |
| --- | --- | --- |
| **Choice** | Most spelling and math | Show 2 to 6 targets, ask by voice, check a tap. Exists in spirit in the Christmas views; generalize. |
| **Drag and drop** | Sorting, ordering, matching, sentence building | Drag pieces to slots with big snap zones; tap-to-pick then tap-to-place as an alternative for small hands. |
| **Spin blocks / letter wheel** | SP-06, SP-07, SP-17, SP-20 | Blocks that spin to the next letter on tap or swipe; the Hard wheel of all 26 letters (PANT-1548). |
| **Hop counting** | MA-05, MA-06, MA-07, MA-08 | Objects hop in or fly away one at a time while Nubbin counts aloud (PANT-1549). |
| **Trace** | All writing, CA-03, CA-04 | Stroke data plus a checker (below). |
| **Walk and collect** | All collection activities | Items placed in a zone; Nubbin walks to a tapped item, it flies into a basket; a picture checklist shows what is left. |
| **Decorate** | All build activities, BD-05 | Free placement of pieces on a scene, with optional guided goals; save the picture. |
| **Paint** | CA-01, CA-02, WR-20 | Tap-fill regions and free drawing; merges the Christmas and Hanukkah coloring models (follow-up from PANT-1546). |
| **Tune** | CA-05, CA-07, SP-15 | Notes and beats synthesized in code (as the current sounds are), echo and copy games. |

### Tracing and handwriting

- **Stroke data.** Each letter and numeral, print and cursive, upper and lower case, is a list of strokes in `content/letters/print.json` and `content/letters/cursive.json`. A stroke is a polyline on a 100-unit grid with the four handwriting lines (top, midline, baseline, descender). We draw the shapes ourselves, in a plain school style; nothing is traced from a font or a commercial handwriting program. The same data draws letters everywhere in the app, so what a child sees is what they trace.
- **Guided tracing** shows a fat gray letter, a green start dot, a numbered arrow per stroke in order, and a little star that slides along the path to show direction (tap the guide button to see it again). The child's line must start near the dot, stay inside a corridor around the stroke, go in the right direction and cover most of the path. Corridor width and start tolerance get tighter with each level.
- **Free writing** is on handwriting lines with no model. When the child lifts off for a moment, the checker resamples the strokes and compares them to the model (point-cloud match, plus stroke count and direction). Close enough → the letter glows and Nubbin cheers. Not yet → the model fades in under the child's letter and animates once; the child tries again. There is no "wrong" sound in free writing.
- **Pencil, finger, Apple Pencil.** All through pointer events. When a pen is detected, touch input is ignored while the pen is down (palm rejection). Pressure is not used. Lines are smoothed and drawn thick enough to see at arm's length.
- **Print or cursive per child**, set in the grown-up area. Activities that are not specifically print or cursive (WR-11, WR-12, WR-18 to WR-20) follow that setting.

### Daily spawns

Collection items that change daily are placed from a seed made of the device's local date and the child's id. Same day, same places; tomorrow, new ones. No server, no network.
