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

Every activity has numbered levels (L1, L2, ...). The README's Easy and Hard stay: **Easy** starts at the activity's lowest level and **Hard** at its highest, and the child can still switch them in the activity panel (one star or three stars). An activity with one level shows no Easy and Hard buttons. Inside that, difficulty adjusts to the child (section 3). Levels are data (JSON next to the word or number lists), not code.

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
- Listening first, and shown: while the guide explains a game, asks a round's question or says a hint, taps on the game wait (`src/core/listen.ts`), and the child can see it. A little curtain of see-through cloth hangs in front of each answer (one over the whole surface in a drawing or tracing game), the guide grows a little, and when taps count again the curtains roll up, "your turn" sounds once and within half a second nothing of the cue is left (`src/core/listenCue.ts`; decisions, 2026-12-26 and 2026-12-27). The rule: a curtain is down if and only if a tap on that thing would be held, and nothing she must read is ever hidden. Every wait of 600 ms or more is shown, also one in the middle of a round; the bar's buttons stay free; in Calm the cue only fades.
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
9. It passes the listening-cue sweep (`node tools/listen-cue/sweep.mjs`, seven checks): every thing of its that takes a tap has a curtain while taps wait, nothing else has one, no solid part of a curtain lies on an answer, the question or anything read, and nothing of the cue is left half a second after taps count. A thing that takes a tap and is not an answer is marked with `notAnAnswer`; a game the scene itself listens on names its surface with `playSurface` (docs/dev.md "The listening cue").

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
    WL["Winter Lane<br/>daily finds (CO-07)"]
    LL["Learning Lane<br/>season tree (BD-10)"]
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

## 5. Activity catalog

How to read an entry:

- **Heading:** catalog id, progress id (`<world>/<activity>`) and name.
- **Where:** world and zone. **Ages:** bands (section 1). **Skill:** the skill record it feeds. **Mechanic:** tap, drag, trace, walk-and-collect, build/decorate (or spin, draw, listen).
- **Goal:** what the child learns.
- **Play:** one round, in a sentence or two.
- **Levels:** L1 is the Easy start; the last level is the Hard start.
- **Reward:** star plus the named sticker (a new SVG unless it already exists).
- **Lines:** the lines it adds, beyond the shared letters, numbers, colors and shapes.
- **Assets:** new original art.
- **A11y:** anything beyond the baseline.
- **Accept:** checks beyond the acceptance baseline.
- **Story:** the build story in section 6.

### 5.1 Spelling (20): Letter Garden

Letters are drawn from the shared stroke data and always spoken with their name; letter sounds are spoken as sounds ("mmm"), not names. Word lists live in `content/words/*.json` by level, each word with its picture, its spoken line and its letter sounds. First lists: 3-letter CVC words with pictures (cat, dog, sun, hat, bus, pig, cup, bed, fox, map, ...), then 4-letter words, then sight words (the public-domain Dolch pre-primer and primer lists), then holiday words.

#### SP-01 `letters/find-letter` Find the letter
- **Where:** Letter Garden, Sprout Patch. **Ages:** A, B. **Skill:** `letter-names`. **Mechanic:** tap.
- **Goal:** recognize capital letters by name.
- **Play:** Nubbin names a letter; letter flowers pop up; the child taps the one named and it blooms.
- **Levels:** L1 three flowers and the target letter shown on Nubbin's sign to match by shape; L2 four flowers, voice only; L3 six flowers including look-alikes (E/F, O/Q, M/W).
- **Reward:** sticker `letter-flower`.
- **Lines:** `letters.find-letter.intro`, `.ask.<a-z>` (26), `.again.<a-z>` ("Look for the letter with ..."), `.done`.
- **Assets:** letter flower (stem, petals, a round face holding the letter), Letter Garden zone background.
- **A11y:** L1 is shape matching, so no letter knowledge is needed to finish it.
- **Accept:** the same letter is never asked twice in a row; look-alikes only from L3.
- **Story:** K3.

#### SP-02 `letters/letter-pairs` Big and little letters
- **Where:** Sprout Patch. **Ages:** A, B. **Skill:** `letter-case`. **Mechanic:** drag.
- **Goal:** match each capital to its small letter.
- **Play:** a capital letter sits in a pot; the child drags the matching small letter seed into it and it sprouts.
- **Levels:** L1 pairs that look alike (C c, O o, S s, W w); L2 any pair, three choices; L3 pairs that look different (A a, G g, R r), four choices, b/d/p/q only here.
- **Reward:** sticker `seed-pot`.
- **Lines:** `.intro`, `.ask.<a-z>`, `.again.<a-z>`, `.done`.
- **Assets:** pots, seeds with letters.
- **Accept:** b, d, p and q never appear together before L3.
- **Story:** K10.

#### SP-03 `letters/letter-sounds` Letter sounds
- **Where:** Sprout Patch. **Ages:** B. **Skill:** `letter-sounds`. **Mechanic:** tap.
- **Goal:** link each letter to its most common sound.
- **Play:** a bee buzzes a sound ("sss"); the child taps the letter that makes it.
- **Levels:** L1 continuous sounds (m, s, f, l, n, r) with three choices; L2 stop sounds (b, d, t, p, k, g); L3 short vowels (a, e, i, o, u).
- **Reward:** sticker `bee`.
- **Lines:** `letters.sound.<a-z>` (shared, recorded as sounds), `.intro`, `.again.<a-z>`, `.done`.
- **Assets:** bee, hive.
- **A11y:** the sound replays on tapping the bee.
- **Accept:** each level only uses its letter set; recorded clips are flagged as required for sounds before release (TTS cannot say a bare sound well).
- **Story:** K10.

#### SP-04 `letters/first-sound` First sound
- **Where:** Picture Pond. **Ages:** A, B. **Skill:** `initial-sound`. **Mechanic:** tap.
- **Goal:** hear the first sound of a word.
- **Play:** a picture floats up on a lily pad ("sun"); the child taps the letter it starts with.
- **Levels:** L1 two letter choices that sound very different; L2 three choices; L3 four choices with similar sounds (b/p, d/t).
- **Reward:** sticker `lily-pad`.
- **Lines:** `.intro`, word lines from the word list, `.again` ("Listen: sss-un. Sss!"), `.done`.
- **Assets:** lily pads; word pictures (shared word art, see SP-08).
- **Accept:** the right letter is the word's first sound, not just its first letter (no "knee" with k).
- **Story:** K10.

#### SP-05 `letters/abc-train` ABC train
- **Where:** Sprout Patch. **Ages:** A, B. **Skill:** `alphabet-order`. **Mechanic:** drag.
- **Goal:** know the order of the alphabet.
- **Play:** a train with letter cars has gaps; the child drags the missing letters into place; the train toots off singing the letters.
- **Levels:** L1 one gap in a run of 4 (A B _ D); L2 two gaps in a run of 6; L3 put 5 shuffled letters in order.
- **Reward:** sticker `train`.
- **Lines:** `.intro`, `.again` ("What comes after B?"), `.done`; the train names its letters with the shared letter lines.
- **Assets:** engine, cars.
- **Accept:** runs can start anywhere from A to V; the train plays its letters in order on finishing.
- **Story:** K10.

#### SP-06 `letters/spin-blocks` Spinning blocks (Easy spelling)
- **Where:** Block Bridge. **Ages:** B. **Skill:** `spell-cvc`. **Mechanic:** spin (tap or swipe a block).
- **Goal:** spell short words by matching letters (README Phase 2, PANT-1548 Easy).
- **Play:** an object picture and its spoken word; under it, one block per letter; the word is shown above to copy from. The child spins each block to the right letter; it locks with a click; a full word gives the check and points.
- **Levels:** L1 3-letter words, each block offers 3 letters; L2 each block cycles all letters, word shown; L3 word shown for 3 seconds then hidden (tap the picture to peek).
- **Reward:** sticker `letter-block`.
- **Lines:** `.intro`, word lines, `.again` (says the letter's sound), `.locked`, `.done` ("You spelled cat! C, a, t.").
- **Assets:** wooden letter blocks, bridge.
- **Accept:** PANT-1548's acceptance: block spin and lock, wrong-letter hint, word complete gives the check and points, Easy vs Hard.
- **Story:** K3.

#### SP-07 `letters/letter-wheel` Letter wheel (Hard spelling)
- **Where:** Block Bridge. **Ages:** B, C. **Skill:** `spell-cvc`. **Mechanic:** tap.
- **Goal:** spell a word with no letters to copy (README Phase 2, PANT-1548 Hard).
- **Play:** the object and its spoken word, empty blocks, and a wheel of all 26 letters. The child taps letters in order; each right letter flies into its block.
- **Levels:** L1 3-letter words, the next letter's sound is said again on a wrong pick; L2 3-letter words, no extra help before the glow; L3 4-letter words.
- **Reward:** sticker `letter-wheel`.
- **Lines:** reuses SP-06 lines plus `.intro`.
- **Assets:** letter wheel.
- **A11y:** the wheel letters are 72 px, in two rings, with a 24 px gap.
- **Accept:** PANT-1548's Hard acceptance; a wrong letter never fills a block.
- **Story:** K3.

#### SP-08 `letters/picture-word` Picture and word
- **Where:** Picture Pond. **Ages:** B. **Skill:** `read-cvc`. **Mechanic:** drag.
- **Goal:** read short words and match them to pictures.
- **Play:** three pictures and three word cards; drag each word to its picture. Tapping a word card says it only from L1.
- **Levels:** L1 words spoken when tapped, words differ in the first letter; L2 not spoken, differ in the first letter; L3 differ only in the middle letter (cat, cot, cut).
- **Reward:** sticker `frog`.
- **Lines:** `.intro`, word lines, `.again`, `.done`.
- **Assets:** word pictures for the first 60 words (shared by all spelling activities); frog.
- **Accept:** every word in the list has a picture (unit test).
- **Story:** K3.

#### SP-09 `letters/missing-letter` Missing letter
- **Where:** Picture Pond. **Ages:** B, C. **Skill:** `spell-cvc`. **Mechanic:** tap.
- **Goal:** hear and fill in one sound in a word.
- **Play:** a picture and its word with one letter gone (c _ t); three letter bubbles; tap the missing one.
- **Levels:** L1 the first letter is missing; L2 the last; L3 the middle vowel.
- **Reward:** sticker `bubble-letter`.
- **Lines:** `.intro`, `.again` (stretches the word: "c-aaa-t"), `.done`.
- **Assets:** bubbles.
- **Accept:** the distractors never make another real word in the list (no "cot" for c_t at L3 unless that word is the answer).
- **Story:** K3.

#### SP-10 `letters/rhyme-time` Rhyme time
- **Where:** Picture Pond. **Ages:** A, B. **Skill:** `rhyme`. **Mechanic:** tap.
- **Goal:** hear words that rhyme.
- **Play:** Nubbin says a word with a picture ("cat"); the child taps the picture that rhymes (hat, not dog).
- **Levels:** L1 two pictures; L2 three; L3 three, where one starts with the same sound but does not rhyme (cat, hat, cup).
- **Reward:** sticker `drum`.
- **Lines:** `.intro`, `.again` ("Cat, hat. They sound the same at the end!"), `.done`.
- **Assets:** rhyme picture pairs (shared word art).
- **A11y:** no letters at all.
- **Story:** K10.

#### SP-11 `letters/word-family` Word families
- **Where:** Word Tree. **Ages:** B, C. **Skill:** `word-families`. **Mechanic:** spin.
- **Goal:** change one letter to make new words (-at, -ig, -op, -un, -ed).
- **Play:** a block word on the tree ("cat"); the child spins the first block to make the word Nubbin asks for ("hat"); each new word grows a fruit.
- **Levels:** L1 first letter only, three choices; L2 first letter, whole alphabet; L3 change the last letter or the vowel (cat to cap, cat to cut).
- **Reward:** sticker `word-tree`.
- **Lines:** `.intro`, family words, `.again`, `.done`.
- **Assets:** word tree, fruit.
- **Accept:** only real words from the list count; spinning to a non-word gives a soft "hmm" and the hint.
- **Story:** K11.

#### SP-12 `letters/sight-pop` Sight word pop
- **Where:** Word Tree. **Ages:** B, C. **Skill:** `sight-words`. **Mechanic:** tap.
- **Goal:** know common sight words on sight (Dolch pre-primer, then primer).
- **Play:** bubbles float up with words; Nubbin says one; tap that bubble to pop it.
- **Levels:** L1 two bubbles, pre-primer list; L2 four bubbles; L3 primer list, four bubbles with look-alikes (was, saw).
- **Reward:** sticker `bubble-wand`.
- **Lines:** a line per sight word (`words.sight.<word>`), `.intro`, `.again`, `.done`.
- **Assets:** bubbles (shared with SP-09).
- **A11y:** bubbles drift slowly and stop while a finger is down; nothing pops by itself.
- **Accept:** the lists are the Dolch lists (public domain), source noted in `docs/sources.md`.
- **Story:** K11.

#### SP-13 `letters/sight-memory` Sight word memory
- **Where:** Word Tree. **Ages:** B, C. **Skill:** `sight-words`. **Mechanic:** tap.
- **Goal:** remember and read sight words.
- **Play:** cards face down; turn two; matching words stay up and are read aloud.
- **Levels:** L1 4 pairs, each card says its word when turned; L2 6 pairs, silent; L3 6 pairs of word and picture (for picturable words) or word and word.
- **Reward:** sticker `card`.
- **Lines:** sight word lines, `.intro`, `.match`, `.done`.
- **Assets:** card back.
- **Accept:** a "wrong" pair is not a wrong answer (cards flip back after 1.2 s, no hint sound); the star comes for finding all pairs. The rules are the "finding pairs" rules of section 5.6: a third card flips the two back at once, help comes at 14 misses on 8 cards and 21 on 12 (first every face-down card shows for 2.5 s, then the partner of her first card glows), and no card's word or "A match!" holds the next tap. A word is never cut by the next card's word: a word that comes while another is being said waits its turn. A found pair's word is always said, and two that wait are both said, in the order she found them; of the plain cards' words one waits at most, the newest, and it gives way to its own pair's word; "A match!" is left out when its word has to wait; a card that has flipped back by its turn is not said (`src/core/saidInTurn.ts`). The last pair's word waits its turn too and the game ends after it: the 3.5 s that end the game when a word cannot be said run from when the word begins.
- **Story:** K11.

#### SP-14 `letters/sentence-builder` Sentence builder
- **Where:** Word Tree. **Ages:** C. **Skill:** `sentences`. **Mechanic:** drag.
- **Goal:** put words in order to make a sentence that matches a picture.
- **Play:** a picture (a dog running) and word cards (runs, The, dog); drag them into order; the sentence is read aloud and the picture moves.
- **Levels:** L1 3 words, the first word glows; L2 4 words; L3 5 words with one extra word that does not belong.
- **Reward:** sticker `speech-bubble`.
- **Lines:** a line per sentence, `.intro`, `.again`, `.done`.
- **Assets:** 20 sentence pictures with simple animations.
- **Accept:** a sentence counts only in its one right order; capital at the start and full stop are shown.
- **Story:** K9.

#### SP-15 `letters/syllable-clap` Clap the beats
- **Where:** Picture Pond. **Ages:** A. **Skill:** `syllables`. **Mechanic:** tap (a drum).
- **Goal:** hear syllables in words.
- **Play:** Nubbin says a word with a picture (but-ter-fly); the child taps the drum once per beat; the drum lights a dot per tap.
- **Levels:** L1 one- and two-beat words; L2 up to three; L3 up to four.
- **Reward:** sticker `drum-sticks`.
- **Lines:** `.intro`, word lines spoken in beats, `.again` ("Let's clap it together: but-ter-fly"), `.done`.
- **Assets:** drum.
- **A11y:** no letters; taps can be slow, the round ends a second after the last tap.
- **Story:** K10.

#### SP-16 `letters/blend-it` Blend it
- **Where:** Picture Pond. **Ages:** B. **Skill:** `blending`. **Mechanic:** tap.
- **Goal:** blend sounds into a word.
- **Play:** a robot says sounds slowly ("c ... a ... t"); the child taps the picture of the word.
- **Levels:** L1 two pictures; L2 three; L3 three with 4-sound words (f-r-o-g).
- **Reward:** sticker `robot`.
- **Lines:** `.intro`, segmented word clips (recorded), `.again`, `.done`.
- **Assets:** robot.
- **Accept:** needs recorded segmented clips before release, like SP-03.
- **Story:** K10.

#### SP-17 `letters/big-blocks` Bigger words
- **Where:** Block Bridge. **Ages:** C. **Skill:** `spell-ccvc`. **Mechanic:** spin.
- **Goal:** spell 4- and 5-letter words with blends (frog, milk, stop, plant).
- **Play:** as SP-06 with four or five blocks.
- **Levels:** L1 word shown, 4 letters; L2 word hidden after a peek; L3 5 letters, hidden.
- **Reward:** sticker `big-block`.
- **Lines:** word lines, reuses SP-06 lines.
- **Assets:** none beyond SP-06.
- **Story:** K11.

#### SP-18 `letters/spelling-bee` Spelling bee
- **Where:** Word Tree. **Ages:** C. **Skill:** `spell-words`. **Mechanic:** tap.
- **Goal:** spell a heard word with no picture.
- **Play:** Nubbin says a word and uses it in a short sentence; the child spells it on big letter tiles (a 3-row letter board); then hears it read back.
- **Levels:** L1 3-letter words, the tiles offer only the word's letters plus two; L2 full board; L3 4- and 5-letter words and sight words.
- **Reward:** sticker `bee-badge`.
- **Lines:** a sentence line per word, `.intro`, `.again`, `.done`.
- **Assets:** letter board.
- **Story:** K9.

#### SP-19 `letters/compound-words` Word puzzles
- **Where:** Word Tree. **Ages:** C. **Skill:** `compound-words`. **Mechanic:** drag.
- **Goal:** join two small words into one (sun + flower).
- **Play:** two picture-and-word halves fit together like a puzzle; the joined word is read and its picture appears.
- **Levels:** L1 two choices for the second half, with pictures; L2 three choices; L3 words only.
- **Reward:** sticker `puzzle-piece`.
- **Lines:** `.intro`, compound word lines, `.done`.
- **Assets:** picture halves for 15 compound words.
- **Story:** K11.

#### SP-20 `letters/holiday-words` Holiday words
- **Where:** Block Bridge (and a sign in each holiday world's zone 2 that opens it with that world's words). **Ages:** B, C. **Skill:** `spell-words`. **Mechanic:** spin.
- **Goal:** spell words from the winter holidays and learn what they mean.
- **Play:** as SP-06 with holiday words and a one-line meaning after each word ("Gelt: chocolate coins for Hanukkah").
- **Levels:** L1 3-letter words with pictures (fir, hat, gift with 4); L2 4- and 5-letter words (star, bell, candle with 6, corn, cup); L3 hidden after a peek.
- **Reward:** sticker `holiday-block`.
- **Lines:** a word and meaning line per word, `.intro`, `.done`.
- **Assets:** holiday word pictures (most exist in `docs/art/`).
- **Accept:** meanings sourced in `docs/sources.md`; each world's sign uses only that world's words, nothing mixed together.
- **Story:** K3.

#### SP-22 `letters/letter-tiles` Letter tiles
- **Where:** Block Bridge. **Ages:** B. **Skill:** `spell-cvc`. **Mechanic:** drag (tap also works).
- **Goal:** build a word from its picture by placing each letter tile in its slot.
- **Play:** the word's picture sits above a tray of empty slots, one per letter; the word's letters (plus a few extras from L2) lie below as tiles. The child drags or taps each tile into the slot it belongs in, in any order; a wrong tile floats back with a hint. When the tray is full, the word is spelled out loud.
- **Levels:** L1 3-letter words, only the word's own tiles; L2 3-letter words with two extra tiles; L3 4-letter words with three extra tiles.
- **Reward:** sticker `letter-tiles`.
- **Lines:** `letters.tiles.intro`, `.again`, `.done`, plus the shared word and letter-name lines.
- **Assets:** none beyond the shared word pictures and the sticker.
- **Accept:** the extra tiles are never letters the word already has; a word with a doubled letter (pup) gets one tile per letter.
- **Story:** W10 (PANT-1776), tiles first.

#### SP-23 `letters/letter-dice` Letter dice
- **Where:** Block Bridge. **Ages:** A, B. **Skill:** `letter-names`. **Mechanic:** tap.
- **Goal:** know a capital letter by its name.
- **Play:** 3 to 6 big dice tumble onto the table, each showing a capital letter. Nubbin names a letter and the child taps the die that shows it; the tapped die rolls over and the next ask comes with a fresh roll. A wrong die is a hint (first the name again, then the right die glows), never a loss.
- **Levels:** L1 three dice, the letter also on Nubbin's sign; L2 four dice, voice only; L3 six dice with look-alikes (E/F, O/Q, M/W, from `LOOK_ALIKE` in `find-letter`).
- **Reward:** sticker `letter-dice` (a big dotted die showing a letter).
- **Lines:** `letters.dice.intro`, `.ask`, `.hint`, `.hint-hard`, `.done`, plus the shared letter-name and letter-sound lines.
- **Assets:** the sticker only; the dice are drawn.
- **Accept:** look-alikes share the table only at L3; never the same letter asked twice in a row.
- **Story:** W10b (PANT-2155).

#### SP-24 `letters/look-find` Look and find
- **Where:** Letter Garden, Sprout Patch. **Ages:** A, B. **Skill:** `look-find`. **Mechanic:** tap.
- **Goal:** find named things in one busy painted picture.
- **Play:** one painted meadow (default flat look, original art) holds many small things: flowers, bugs, a leaf, clouds, a kite. Nubbin names one ("Can you find the ladybug?"); the child taps it; it pops and is ticked on a little picture checklist in the corner. A wrong tap says the name again and the right thing glows; never a loss. No timer. Tapping the checklist repeats the ask.
- **Levels:** L1 four things (band A, 96 px targets); L2 six things, voice only (band B, 80 px); L3 eight things, with look-alikes (ladybug and bee, white cloud and rain cloud).
- **Reward:** sticker `look-find` (a painted meadow in a round frame; `magnifier` is already used on another sign).
- **Lines:** `letters.lookfind.intro`, `.ask`, `.again`, `.found`, `.done`, plus the shared `words.*` names.
- **Assets:** `look-find.svg`, `leaf.svg`, `look-cloud.svg`, `look-rain-cloud.svg`; the rest are existing art.
- **Accept:** every thing is tappable at its band's minimum size; never the same thing asked twice in a row; things never overlap.
- **Story:** W10 (PANT-1776), look and find (PANT-2156).

### 5.2 Letter tracing and handwriting (20): Doodle Path

All use the trace engine (section 4). "Model" is the gray letter with the start dot and numbered arrows. Every letter has a line naming it and a line describing its strokes ("Big line down. Little line across.").

#### WR-01 `writing/warm-up-lines` Warm-up lines
- **Where:** Doodle Path, Big Letters. **Ages:** A. **Skill:** `pre-writing`. **Mechanic:** trace.
- **Goal:** control a line: down, across, slant, curve, zigzag, loop.
- **Play:** help a ladybug get home by tracing its path; the path fills with color as the finger moves.
- **Levels:** L1 wide straight paths; L2 curves and slants; L3 zigzags and loops, drawn narrower. The levels differ by the shape of the path and how narrow it is drawn; a finger on the ladybug's picture pulls it on every level.
- **Reward:** sticker `ladybug`.
- **Lines:** `.intro`, `.again` ("The ladybug is waiting for you. Put your finger on it. Then pull it along the path": said when a finger goes down away from the ladybug, and as help when the child keeps drawing off the ladybug and it is not coming along), `.done`.
- **Assets:** ladybug, homes.
- **Accept:** leaving the path never fails a round; the bug just waits at the edge until the finger comes back. A finger anywhere on the ladybug's picture pulls it, on every level (the picture is wider than the narrow paths), and a finger going down within a fingertip of the picture picks it up with no hint (founder, 2026-12-23). The words are about the ladybug, never the green dot: the dot stays at the start and the ladybug does not.
- **Story:** K6.

#### WR-02 `writing/trace-shapes` Trace shapes
- **Where:** Big Letters. **Ages:** A. **Skill:** `pre-writing`. **Mechanic:** trace.
- **Goal:** draw circles, squares, triangles, crosses (the shapes inside letters).
- **Play:** trace a shape; it turns into something (a circle into a sun).
- **Levels:** L1 circle and cross; L2 square and triangle; L3 draw the shape again with no model next to the traced one.
- **Reward:** sticker `sun-shape`.
- **Lines:** shape lines (shared), `.intro`, `.done`.
- **Assets:** shape-to-object transforms.
- **Story:** K6.

#### WR-03 `writing/print-upper-lines` Capitals with lines
- **Where:** Big Letters. **Ages:** A, B. **Skill:** `print-upper`. **Mechanic:** trace.
- **Goal:** write capitals made of straight lines: L, T, I, E, F, H.
- **Play:** trace the model stroke by stroke; each finished letter stamps onto a banner.
- **Levels:** L1 big model, wide corridor, the stroke star leads the way; L2 normal corridor; L3 dotted model, then once on lines with no model (free writing check).
- **Reward:** sticker `banner`.
- **Lines:** per letter: name and strokes; `.again.start`, `.again.direction`, `.again.order`; `.done`.
- **Assets:** banner.
- **Accept:** starting at the wrong end gives the direction hint; strokes out of order give the order hint; stroke data for these letters has unit tests (stays on the grid, right count).
- **Story:** K6.

#### WR-04 `writing/print-upper-slants` Capitals with slants
- **Where:** Big Letters. **Ages:** B. **Skill:** `print-upper`. **Mechanic:** trace.
- **Goal:** A, K, M, N, V, W, X, Y, Z.
- **Play / Levels / Lines / Accept:** as WR-03.
- **Reward:** sticker `kite`.
- **Story:** K6.

#### WR-05 `writing/print-upper-curves` Capitals with curves
- **Where:** Big Letters. **Ages:** B. **Skill:** `print-upper`. **Mechanic:** trace.
- **Goal:** B, C, D, G, J, O, P, Q, R, S, U.
- **Play / Levels / Lines / Accept:** as WR-03; curves are checked for direction (C and O go counterclockwise from the top).
- **Reward:** sticker `rainbow`.
- **Story:** K6.

#### WR-06 `writing/trace-numbers` Trace numbers
- **Where:** Big Letters. **Ages:** A, B. **Skill:** `write-numerals`. **Mechanic:** trace.
- **Goal:** write 0 to 9 (L3 adds 10 to 20).
- **Play:** trace the numeral, then that many little fish swim into the bowl and Nubbin counts them.
- **Levels:** L1 0 to 5 with model; L2 0 to 9; L3 free writing on lines, then 10 to 20. In free writing there is no model, so the fish are in the bowl before the child writes, a note at the top asks "fish = ?", and Nubbin names the number; the written number then lands in the note and the fish are counted.
- **Reward:** sticker `fishbowl`.
- **Lines:** numeral strokes per digit; counting uses the shared number lines.
- **Assets:** fish bowl, fish.
- **Accept:** also feeds the math skill `numerals` (a skill can be fed by two areas).
- **Story:** K6.

#### WR-07 `writing/print-lower-c` Little letters: round
- **Where:** Little Letters. **Ages:** B. **Skill:** `print-lower`. **Mechanic:** trace.
- **Goal:** the letters that start with a "c" curve: c, a, d, g, o, q.
- **Play / Levels:** as WR-03, on handwriting lines from L1 (the model shows which letters sit between the midline and baseline, and which go up or down).
- **Reward:** sticker `snail`.
- **Lines:** per letter: name and strokes ("Curve around like a c, then up and down").
- **Accept:** stroke data checks the midline and descender (g, q go below the baseline).
- **Story:** K7.

#### WR-08 `writing/print-lower-down` Little letters: down lines
- **Where:** Little Letters. **Ages:** B. **Skill:** `print-lower`. **Mechanic:** trace.
- **Goal:** l, i, t, j, u, y, k, f.
- **Play / Levels / Accept:** as WR-07; dots on i and j are a separate last stroke.
- **Reward:** sticker `ladder`.
- **Story:** K7.

#### WR-09 `writing/print-lower-humps` Little letters: humps
- **Where:** Little Letters. **Ages:** B. **Skill:** `print-lower`. **Mechanic:** trace.
- **Goal:** h, n, m, r, b, p.
- **Play / Levels / Accept:** as WR-07.
- **Reward:** sticker `camel-hills` (rolling hills, not an animal mascot).
- **Story:** K7.

#### WR-10 `writing/print-lower-rest` Little letters: the rest
- **Where:** Little Letters. **Ages:** B. **Skill:** `print-lower`. **Mechanic:** trace.
- **Goal:** e, s, v, w, x, z.
- **Play / Levels / Accept:** as WR-07.
- **Reward:** sticker `zigzag-ribbon`.
- **Story:** K7.

#### WR-11 `writing/letter-partners` Letter partners
- **Where:** Little Letters. **Ages:** B. **Skill:** `letter-case`. **Mechanic:** trace.
- **Goal:** write a capital and its small letter side by side.
- **Play:** Nubbin names a letter; trace the capital, then write its partner on the lines next to it. Follows the child's print or cursive setting.
- **Levels:** L1 both traced; L2 capital traced, small letter free; L3 both free.
- **Reward:** sticker `two-hearts`.
- **Lines:** shared letter lines, `.intro`, `.done`.
- **Story:** K7.

#### WR-12 `writing/free-letters` Write it yourself
- **Where:** Paper Porch. **Ages:** B, C. **Skill:** `free-writing`. **Mechanic:** trace (free).
- **Goal:** write a named letter from memory, with gentle shape checking.
- **Play:** Nubbin names a letter; the child writes it on lines with no model; close enough shines, not yet shows the model under it once.
- **Levels:** L1 letters already traced at top level, with a tiny model in the corner; L2 no model, letters already traced; L3 any letter, lower and upper case.
- **Reward:** sticker `pencil`.
- **Lines:** `.intro`, `.ask.<letter>` (shared letter lines), `.shine`, `.model`, `.done`.
- **A11y:** never a wrong sound; three tries then the model animates and the letter counts.
- **Accept:** the checker accepts the stroke data itself with noise added and rejects a different letter's strokes (unit test with sample traces for every letter); follows the child's print or cursive setting.
- **Story:** K7.

#### WR-13 `writing/cursive-warm-up` Cursive warm-ups
- **Where:** Loop Lane. **Ages:** B, C. **Skill:** `cursive-strokes`. **Mechanic:** trace.
- **Goal:** the moves cursive is made of: undercurve, overcurve, loops, waves, joining swings.
- **Play:** trace a long ribbon path behind a flying kite without lifting.
- **Levels:** L1 one move, wide path; L2 two moves joined; L3 a row of moves, drawn narrower.
- **Reward:** sticker `ribbon`.
- **Lines:** a line per move ("Swing up like a smile"), `.intro`, `.done`.
- **Assets:** kite with ribbon.
- **Accept:** lifting the finger pauses; it resumes from where it lifted. The kite is picked up and pulled like the ladybug of WR-01 (anywhere on its picture, a fingertip of room around it, and help when the child draws without it).
- **Story:** K8.

#### WR-14 `writing/cursive-lower-1` Cursive little letters: swing up
- **Where:** Loop Lane. **Ages:** B, C. **Skill:** `cursive-lower`. **Mechanic:** trace.
- **Goal:** the letters that start with an undercurve: i, t, u, w, e, l, b, h, f, k, r, s, j, p.
- **Play / Levels:** as WR-03, on lines, with the lead-in and exit strokes that will later join letters.
- **Reward:** sticker `swing`.
- **Lines:** per letter: cursive name and strokes ("Swing up, down, and swing up again").
- **Accept:** cursive stroke data for these letters: right count, starts on the baseline, ends with the exit stroke.
- **Story:** K8.

#### WR-15 `writing/cursive-lower-2` Cursive little letters: round and hump
- **Where:** Loop Lane. **Ages:** B, C. **Skill:** `cursive-lower`. **Mechanic:** trace.
- **Goal:** a, c, d, g, o, q (round) and m, n, v, x, y, z (hump).
- **Play / Levels / Accept:** as WR-14.
- **Reward:** sticker `wave`.
- **Story:** K8.

#### WR-16 `writing/cursive-upper` Cursive capitals
- **Where:** Loop Lane. **Ages:** C. **Skill:** `cursive-upper`. **Mechanic:** trace.
- **Goal:** all 26 cursive capitals.
- **Play / Levels:** as WR-03, in groups of five.
- **Reward:** sticker `crown`.
- **Accept:** as WR-14 for capitals.
- **Story:** K8.

#### WR-17 `writing/cursive-joins` Joining letters
- **Where:** Loop Lane. **Ages:** C. **Skill:** `cursive-joins`. **Mechanic:** trace.
- **Goal:** join two or three letters without lifting (an, it, on, ow, the).
- **Play:** a caterpillar grows a segment for each joined letter.
- **Levels:** L1 easy joins from the baseline (in, it); L2 joins from the top (on, ow, we); L3 three-letter words.
- **Reward:** sticker `caterpillar`.
- **Lines:** a line per join, `.intro`, `.done`.
- **Accept:** joined stroke data is generated from the letters' exit and entry strokes and unit tested (no gaps).
- **Story:** K8.

#### WR-18 `writing/write-words` Write words
- **Where:** Paper Porch. **Ages:** B, C. **Skill:** `write-words`. **Mechanic:** trace.
- **Goal:** write whole short words, print or cursive per child.
- **Play:** a picture and its spoken word; trace it, then write it on lines; the picture comes to life.
- **Levels:** L1 trace a 3-letter word; L2 trace then write; L3 write from hearing it (spelling and handwriting together).
- **Reward:** sticker `notebook`.
- **Lines:** word lines (shared), `.intro`, `.done`.
- **Story:** K9.

#### WR-19 `writing/my-name` My name
- **Where:** Paper Porch. **Ages:** A, B, C. **Skill:** `write-name`. **Mechanic:** trace.
- **Goal:** recognize and write one's own first name.
- **Play:** the child's name (typed by a grown-up in the child's profile) is shown and spoken; trace it letter by letter; it goes on a door sign for the child's own room in Maker Barn (BD-07).
- **Levels:** L1 find the first letter of the name among three, then trace it; L2 trace the whole name; L3 write it with no model, capital first.
- **Reward:** sticker `name-sign`.
- **Lines:** "This is your name!" and the letter lines (the name is spoken by the device voice from the stored name, the one place TTS stays on purpose).
- **A11y:** without a name set, the activity uses the child's badge animal name and tells the grown-up (in the report) where to add a name.
- **Accept:** the name never leaves the device (no network code path; covered by the existing offline e2e); names with letters outside a to z show only the letters we have stroke data for.
- **Story:** K9.

#### WR-20 `writing/greeting-card` Make a card
- **Where:** Paper Porch (and each holiday world's zone 2 in December). **Ages:** B, C. **Skill:** `free-writing`. **Mechanic:** trace and draw.
- **Goal:** write a short word or the child's name on a card and decorate it.
- **Play:** pick a card picture, write a word from a short list ("love", "joy", "hi", the child's name) traced or free, then add stickers; the card saves to My pictures.
- **Levels:** L1 trace the word; L2 write with a tiny model; L3 free.
- **Reward:** sticker `card-envelope`.
- **Lines:** `.intro`, `.pick`, `.saved`, `.done`.
- **Assets:** card fronts (winter, flowers, animals; one plain card per holiday world, drawn to that holiday's own symbols).
- **Accept:** saving the card to the tablet's photos is behind the grown-up gate; inside the app it saves to IndexedDB only.
- **Story:** K9.

### 5.3 Math, several ways (20): Counting Cove

Problems are generated from config (`content/numbers/*.json`: ranges, which operations, how many choices per level), never hard-coded. Numbers are always spoken. Pictures before numerals for band A.

#### MA-01 `numbers/count-tap` Count and tap
- **Where:** Counting Cove, Tide Pools. **Ages:** A, B. **Skill:** `count`. **Mechanic:** tap.
- **Goal:** count a group and say how many.
- **Play:** crabs scuttle onto a rock; tap each crab to count it (it waves and Nubbin says the number); then tap the answer.
- **Levels:** L1 1 to 5, answers as dot cards; L2 1 to 10, numerals with dots; L3 1 to 20, numerals only, crabs in a messy group.
- **Reward:** sticker `crab`.
- **Lines:** `.intro`, `.ask`, `.again` ("Let's count together"), `.done`.
- **Assets:** crab, rock pool.
- **Accept:** a counted crab can't be counted twice; the answer choices always include the right one once.
- **Story:** K5.

#### MA-02 `numbers/match-amount` Match the amount
- **Where:** Tide Pools. **Ages:** A. **Skill:** `numerals`. **Mechanic:** drag.
- **Goal:** link a numeral to a quantity.
- **Play:** drag each numeral flag to the bucket with that many shells.
- **Levels:** L1 1 to 3, two buckets; L2 1 to 5, three buckets; L3 1 to 10, four buckets.
- **Reward:** sticker `bucket`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Assets:** buckets, flags.
- **Story:** K5.

#### MA-03 `numbers/quick-look` Quick look
- **Where:** Tide Pools. **Ages:** B. **Skill:** `subitize`. **Mechanic:** tap.
- **Goal:** see small amounts without counting.
- **Play:** a dot pattern on a turtle shell shows, then the turtle tucks in; tap how many it had. Tap the turtle to peek again.
- **Levels:** L1 1 to 4 in dice patterns; L2 1 to 6 scattered; L3 5 to 10 as two groups (5 and 3).
- **Reward:** sticker `turtle`.
- **Lines:** `.intro`, `.peek`, `.again`, `.done`.
- **Assets:** turtle.
- **A11y:** the peek is unlimited; the look time is long (2 s) and doubles in fewer-animations mode.
- **Story:** K12.

#### MA-04 `numbers/ten-frame` Ten-frame boats
- **Where:** Tide Pools. **Ages:** A, B. **Skill:** `ten-frame`. **Mechanic:** tap.
- **Goal:** see numbers as parts of 5 and 10.
- **Play:** a boat has ten seats in two rows of five; seat the number of passengers Nubbin asks for by tapping seats.
- **Levels:** L1 make 1 to 5; L2 make 6 to 10; L3 "how many more to fill the boat?"
- **Reward:** sticker `ten-boat`.
- **Lines:** `.intro`, `.ask.<n>`, `.again`, `.done`.
- **Assets:** boat with ten seats, passengers (round animal friends, original).
- **Accept:** seats fill left to right, top row first (a standard ten-frame).
- **Story:** K5.

#### MA-05 `numbers/hop-in` Hop in (adding)
- **Where:** Hop Dock. **Ages:** A, B. **Skill:** `add`. **Mechanic:** tap or drag.
- **Goal:** adding as "more join in" (README Phase 2, PANT-1549).
- **Play:** frogs sit on a log; more frogs hop on one by one while Nubbin counts; the child answers how many now, by tapping a number or dragging that many frogs.
- **Levels:** L1 sums to 5 with pictures; L2 sums to 10; L3 sums to 20, number-only answers (README Hard).
- **Reward:** sticker `frog-log`.
- **Lines:** `.intro`, `.story` ("Three frogs. Two more hop on!"), `.again`, `.done`.
- **Assets:** frogs, log.
- **Accept:** PANT-1549's acceptance: generation in range, right/wrong/hint, points.
- **Story:** K5.

#### MA-06 `numbers/fly-away` Fly away (taking away)
- **Where:** Hop Dock. **Ages:** A, B. **Skill:** `subtract`. **Mechanic:** tap or drag.
- **Goal:** taking away as "some leave" (PANT-1549).
- **Play:** birds on a wire; some fly away while Nubbin counts; how many are left?
- **Levels:** L1 within 5 with pictures; L2 within 10; L3 within 20, number-only.
- **Reward:** sticker `bird`.
- **Lines:** `.intro`, `.story`, `.again`, `.done`.
- **Assets:** birds, wire.
- **Accept:** as MA-05; never a negative answer.
- **Story:** K5.

#### MA-07 `numbers/make-ten` Make five, make ten
- **Where:** Hop Dock. **Ages:** B. **Skill:** `number-bonds`. **Mechanic:** drag.
- **Goal:** know the pairs that make 5 and 10.
- **Play:** two baskets on a balance; drag apples into the empty basket until it balances at 5 (then 10).
- **Levels:** L1 make 5 with pictures; L2 make 10; L3 "what number goes with 7 to make 10?" numerals only.
- **Reward:** sticker `apple-basket`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Assets:** balance with baskets, apples.
- **Story:** K12.

#### MA-08 `numbers/number-line` Number line jumps
- **Where:** Number Pier. **Ages:** B, C. **Skill:** `number-line`. **Mechanic:** tap.
- **Goal:** add and take away as jumps on a number line.
- **Play:** a frog stands on a numbered plank; Nubbin says "jump 3 forward"; tap the plank where it lands (the frog jumps, counting).
- **Levels:** L1 0 to 10, forward; L2 0 to 10, forward and back; L3 0 to 20, two jumps.
- **Reward:** sticker `pier`.
- **Lines:** `.intro`, `.ask.forward.<n>`, `.ask.back.<n>`, `.again`, `.done`.
- **Assets:** pier planks with numerals.
- **Story:** K12.

#### MA-09 `numbers/missing-number` Missing numbers
- **Where:** Number Pier. **Ages:** B. **Skill:** `number-order`. **Mechanic:** drag.
- **Goal:** know what comes before, after and between.
- **Play:** some planks are missing numbers; drag the right number buoy into each gap.
- **Levels:** L1 one gap in 1 to 10; L2 two gaps in 1 to 20; L3 counting back (10, 9, _, 7).
- **Reward:** sticker `buoy`.
- **Lines:** `.intro`, `.again` ("What comes after 4?"), `.done`.
- **Story:** K12.

#### MA-10 `numbers/more-or-less` More or less
- **Where:** Tide Pools. **Ages:** A. **Skill:** `compare`. **Mechanic:** tap.
- **Goal:** compare two groups.
- **Play:** two nets of fish; Nubbin asks which has more (or fewer); tap that net.
- **Levels:** L1 very different amounts (2 and 6); L2 close amounts (5 and 6); L3 "fewer" questions and "the same" as a third choice.
- **Reward:** sticker `fish-net`.
- **Lines:** `.intro`, `.ask.more`, `.ask.fewer`, `.ask.same`, `.again` (lines the fish up one to one), `.done`.
- **Assets:** nets.
- **A11y:** the hint lines up the two groups side by side so the difference is seen.
- **Story:** K5.

#### MA-11 `numbers/hungry-fish` Bigger number
- **Where:** Number Pier. **Ages:** C. **Skill:** `compare-numerals`. **Mechanic:** tap.
- **Goal:** compare numerals and meet the >, < and = signs.
- **Play:** a hungry fish always swims to the bigger number; tap the number it wants; at L3 the fish becomes the sign between the numbers.
- **Levels:** L1 numbers to 10; L2 numbers to 20; L3 to 100 with the signs shown.
- **Reward:** sticker `hungry-fish`.
- **Lines:** `.intro`, `.again`, `.signs` (explains > and <), `.done`.
- **Assets:** fish (our own design).
- **Story:** K12.

#### MA-12 `numbers/order-numbers` Small to big
- **Where:** Number Pier. **Ages:** B. **Skill:** `number-order`. **Mechanic:** drag.
- **Goal:** put numbers in order.
- **Play:** seals hold number balls; drag them into a row from smallest to biggest; they clap in order.
- **Levels:** L1 three numbers to 10; L2 four numbers to 20; L3 five numbers, biggest to smallest.
- **Reward:** sticker `seal`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Story:** K12.

#### MA-13 `numbers/shape-hunt` Find the shape
- **Where:** Shape Shop. **Ages:** A. **Skill:** `shapes`. **Mechanic:** tap.
- **Goal:** name circles, squares, triangles, rectangles, then ovals, stars, hearts.
- **Play:** a shop shelf full of things; Nubbin asks for "something shaped like a circle"; tap it.
- **Levels:** L1 circle, square, triangle; L2 add rectangle, oval; L3 add star, heart, diamond, turned shapes.
- **Reward:** sticker `shop-awning`.
- **Lines:** shape lines (shared), `.intro`, `.again`, `.done`.
- **Assets:** shop items drawn from simple shapes.
- **Accept:** turned and stretched shapes count from L3 (a turned square is still a square).
- **Story:** K13.

#### MA-14 `numbers/shape-sort` Shape sorting
- **Where:** Shape Shop. **Ages:** A, B. **Skill:** `shapes`. **Mechanic:** drag.
- **Goal:** sort shapes by kind, then by number of sides and corners (PANT-1550's shape sorting).
- **Play:** drag blocks into the right hole of a sorter box.
- **Levels:** L1 three holes; L2 four holes, mixed sizes and colors; L3 sort into "3 sides", "4 sides", "no corners".
- **Reward:** sticker `sorter-box`.
- **Lines:** `.intro`, `.again`, `.sides.<n>`, `.done`.
- **Assets:** sorter box, blocks.
- **Story:** K13.

#### MA-15 `numbers/patterns` What comes next?
- **Where:** Shape Shop. **Ages:** A, B. **Skill:** `patterns`. **Mechanic:** drag.
- **Goal:** continue and make patterns with shapes, colors and sounds.
- **Play:** a bead string with a gap at the end; drag the bead that comes next; L3 adds sound patterns (clap, stomp).
- **Levels:** L1 AB; L2 ABC and AAB; L3 ABB and AABB, the gap anywhere, plus sound patterns.
- **Reward:** sticker `bead-string`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Assets:** beads (shape plus color, as the Kwanzaa beads).
- **Accept:** reuses the Kwanzaa pattern rules (`src/core/activities/pattern.ts`) generalized to any bead set.
- **Story:** K13.

#### MA-16 `numbers/skip-count` Skip counting
- **Where:** Number Pier. **Ages:** C. **Skill:** `skip-count`. **Mechanic:** tap.
- **Goal:** count by 2s, 5s and 10s.
- **Play:** stepping stones across the water; tap the stones in the skip order (2, 4, 6) to cross.
- **Levels:** L1 by 10s to 100; L2 by 5s to 50; L3 by 2s to 20.
- **Reward:** sticker `stepping-stones`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Story:** K12.

#### MA-17 `numbers/coins` Play coins
- **Where:** Shape Shop. **Ages:** B, C. **Skill:** `money`. **Mechanic:** drag.
- **Goal:** know coin values and count small amounts.
- **Play:** a toy costs a few cents; drag play coins to the counter to pay exactly.
- **Levels:** L1 only 1-cent coins, prices to 10; L2 1 and 5; L3 1, 5, 10 and 25, prices to 50.
- **Reward:** sticker `piggy-coin`.
- **Lines:** `.intro`, `.price.<n>`, `.again`, `.done`.
- **Assets:** play coins in our own design: four sizes and colors with a big numeral and a matching number of dots, not copies of real coins.
- **Accept:** the coin values and the currency word are config, so other currencies can come later; see the open question in section 7.
- **Story:** K13.

#### MA-18 `numbers/shop-change` Shopkeeper
- **Where:** Shape Shop. **Ages:** C. **Skill:** `money`. **Mechanic:** tap.
- **Goal:** add two prices and give change by counting up.
- **Play:** a customer buys two things; tap the total, then count up the change from their coins.
- **Levels:** L1 add two prices to 10; L2 to 20; L3 give change from 25 or 50.
- **Reward:** sticker `shop-bell`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Assets:** customers (round animal friends from MA-04).
- **Story:** K13.

#### MA-19 `numbers/measure` Measuring
- **Where:** Shape Shop. **Ages:** A, B. **Skill:** `measure`. **Mechanic:** tap and drag.
- **Goal:** compare length and height, then measure with units.
- **Play:** which ribbon is longer, which plant is taller; at L3 line up blocks to measure a ribbon and tap how many blocks.
- **Levels:** L1 longer or shorter of two; L2 order three by height; L3 measure with blocks (1 to 10).
- **Reward:** sticker `ruler-ribbon`.
- **Lines:** `.intro`, `.ask.longer`, `.ask.shorter`, `.ask.taller`, `.again`, `.done`.
- **Accept:** at L3 the blocks must start at the end of the ribbon and have no gaps.
- **Story:** K13.

#### MA-20 `numbers/balance` Heavier or lighter
- **Where:** Shape Shop. **Ages:** B, C. **Skill:** `measure`. **Mechanic:** drag.
- **Goal:** compare weight with a balance and make it level.
- **Play:** put things on the balance and see which side goes down; L3 makes both sides equal with number weights (4 + 3 = 7).
- **Levels:** L1 heavier or lighter of two; L2 order three; L3 balance with number weights.
- **Reward:** sticker `balance`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Assets:** balance (shared with MA-07).
- **Story:** K13.

### 5.4 Collection and exploration (20)

All use the walk-and-collect engine: tap an item, Nubbin walks to it, it flies into the basket with a sound. A picture checklist in the corner shows what is left. Found items go on the "My finds" shelf. No time limit.

#### CO-01 `christmas/ornament-hunt` Ornament hunt
- **Where:** Christmas world, Gingerbread Lane. **Ages:** A. **Skill:** `colors`. **Mechanic:** walk-and-collect.
- **Goal:** find and sort by color while exploring.
- **Play:** ornaments have rolled into the snow around the lane; collect the color the basket shows and Nubbin says, then hang them on the big tree.
- **Levels:** L1 5 ornaments, one color; L2 8, two colors into two baskets; L3 10, collect a counted number of each ("3 red, 4 blue").
- **Reward:** sticker `ornament-basket`.
- **Lines:** `christmas.ornament-hunt.intro`, `.ask.<color>`, `.again`, `.done`.
- **Assets:** Gingerbread Lane zone, ornaments (existing), basket.
- **Accept:** ornament spots change daily (daily spawn seed); the wrong color goes back with a hint, never into the basket.
- **Story:** K1.

#### CO-02 `christmas/wreath-walk` Wreath walk
- **Where:** Gingerbread Lane. **Ages:** A, B. **Skill:** `count`. **Mechanic:** walk-and-collect.
- **Goal:** count while collecting.
- **Play:** collect pinecones and holly leaves for a wreath; the wreath shows empty spots for how many are needed.
- **Levels:** L1 4 pinecones; L2 6 pinecones and 3 holly; L3 "collect 10, in twos".
- **Reward:** sticker `wreath`.
- **Lines:** `.intro`, `.count.<n>`, `.done` (a fact about evergreen wreaths, sourced).
- **Assets:** pinecone, holly, wreath.
- **Accept:** Christmas facts sourced in `docs/sources.md`.
- **Story:** K1.

#### CO-03 `hanukkah/gelt-hunt` Gelt hunt
- **Where:** Hanukkah world, Window Street. **Ages:** A. **Skill:** `count`. **Mechanic:** walk-and-collect.
- **Goal:** count found coins.
- **Play:** chocolate coins (gelt) hide behind things on Window Street; find them and count them into a pouch; Nubbin says gelt is a Hanukkah treat.
- **Levels:** L1 5 coins, easy to see; L2 8, some peeking out; L3 12, count them out in fives.
- **Reward:** sticker `gelt-pouch`.
- **Lines:** `hanukkah.gelt-hunt.intro`, `.count.<n>`, `.done`.
- **Assets:** Window Street zone, gelt (existing), pouch.
- **Accept:** facts follow the existing Hanukkah sources; nothing from other holidays in this world.
- **Story:** K1.

#### CO-04 `hanukkah/dreidel-letters` Dreidel letter hunt
- **Where:** Window Street. **Ages:** B. **Skill:** `letter-shapes`. **Mechanic:** walk-and-collect.
- **Goal:** recognize the four dreidel letters (nun, gimel, hei, shin) by shape and name.
- **Play:** the four letters hide along the street; find the one Nubbin names and put it on its side of a big dreidel.
- **Levels:** L1 find the letter that matches the one shown; L2 find by name only; L3 find in the order the dreidel game uses them, saying what each one means in the game.
- **Reward:** sticker `dreidel-letters`.
- **Lines:** reuses the dreidel letter lines, `.intro`, `.done`.
- **Assets:** existing letter SVGs.
- **Accept:** letter names and meanings match `docs/sources.md` (PANT-1546).
- **Story:** K1.

#### CO-05 `kwanzaa/harvest-walk` Harvest walk
- **Where:** Kwanzaa world, Harvest Yard. **Ages:** A. **Skill:** `sorting`. **Mechanic:** walk-and-collect.
- **Goal:** sort by kind while collecting the harvest (mazao).
- **Play:** fruit and vegetables grow around the yard; collect them into the right basket (fruit or vegetables); Nubbin says mazao remind us of the harvest and working together.
- **Levels:** L1 one kind, 5 items; L2 two baskets; L3 three baskets (fruit, vegetables, grains).
- **Reward:** sticker `mazao`.
- **Lines:** `kwanzaa.harvest-walk.intro`, `.ask.<kind>`, `.again`, `.done`.
- **Assets:** Harvest Yard zone, produce, baskets (existing basket).
- **Accept:** facts follow the existing Kwanzaa sources.
- **Story:** K1.

#### CO-06 `kwanzaa/corn-for-each` Corn for each child
- **Where:** Harvest Yard. **Ages:** A, B. **Skill:** `one-to-one`. **Mechanic:** walk-and-collect.
- **Goal:** one-to-one matching; learn that each ear of corn (muhindi) stands for a child.
- **Play:** a family picture shows some children; collect one ear of corn for each child and lay it on the mkeka.
- **Levels:** L1 2 to 3 children; L2 4 to 6; L3 the family picture hides after a look ("how many children were there?").
- **Reward:** sticker `muhindi`.
- **Lines:** `.intro`, `.again`, `.done` (reuses the sourced muhindi fact).
- **Assets:** family pictures (several original families), corn (existing).
- **Story:** K1.

#### CO-07 `hub/daily-finds` Daily finds
- **Where:** hub, both lanes. **Ages:** A, B, C. **Skill:** `explore`. **Mechanic:** walk-and-collect.
- **Goal:** explore and notice; a reason to come back each day.
- **Play:** three new things appear in the hub each day (a butterfly, a shiny pebble, a feather, ...); find them for the My finds shelf.
- **Levels:** L1 in plain sight; L2 one tucked behind something; L3 a picture clue shows where.
- **Reward:** sticker `magnifier` (first time); afterwards each find is a shelf item.
- **Lines:** `finds.daily.intro`, `.found.<item>`, `.all`.
- **Assets:** 30 find items.
- **Accept:** same items for the same day and child; new set the next day; no network.
- **Story:** K14.

#### CO-08 `hub/peekaboo` Peek-a-boo critters
- **Where:** one critter hidden in every zone of every world. **Ages:** A, B, C. **Skill:** `explore`. **Mechanic:** walk-and-collect.
- **Goal:** look closely; reward wandering.
- **Play:** a tiny shy critter peeks out somewhere in each zone; tap it and it joins the parade on the My finds shelf.
- **Levels:** one level; a picture map of zones shows which still have a critter (filled or empty dot).
- **Reward:** sticker `critter-parade` when all are found.
- **Lines:** `finds.peekaboo.found`, `.all`.
- **Assets:** one critter per zone (about 25), original.
- **Accept:** the star comes when all critters in worlds already built are found; adding a world adds critters without taking the star away.
- **Story:** K14.

#### CO-09 `woods/letter-leaves` Letter leaves
- **Where:** Whisper Woods, Leafy Trail. **Ages:** B. **Skill:** `spell-cvc`. **Mechanic:** walk-and-collect.
- **Goal:** spell a word by collecting its letters in order.
- **Play:** a picture on a sign ("sun"); leaves with letters fall around the trail; collect s, u, n in order.
- **Levels:** L1 3-letter words, only the needed letters fall; L2 two extra letters; L3 4-letter words, no picture until the end.
- **Reward:** sticker `letter-leaf`.
- **Lines:** `.intro`, word lines, `.again`, `.done`.
- **Assets:** Leafy Trail zone, leaves with letters.
- **Story:** K15.

#### CO-10 `woods/firefly-numbers` Firefly numbers
- **Where:** Firefly Glen. **Ages:** A, B. **Skill:** `number-order`. **Mechanic:** walk-and-collect.
- **Goal:** count in order.
- **Play:** fireflies with numbers glow in the evening glen; catch them in order into a jar, which lights up brighter.
- **Levels:** L1 1 to 5; L2 1 to 10; L3 1 to 20, or by 2s.
- **Reward:** sticker `firefly-jar`.
- **Lines:** `.intro`, `.again` ("What comes after 3?"), `.done`; fireflies are let go at the end.
- **Assets:** Firefly Glen zone, fireflies, jar.
- **Story:** K14.

#### CO-11 `woods/leaf-sort` Leaf collector
- **Where:** Leafy Trail. **Ages:** A. **Skill:** `sorting`. **Mechanic:** walk-and-collect.
- **Goal:** sort by shape and color.
- **Play:** collect leaves into baskets marked by leaf shape (round, pointy, three-part); L3 by shape and color.
- **Levels:** L1 two baskets; L2 three; L3 two features at once.
- **Reward:** sticker `leaf-basket`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Story:** K14.

#### CO-12 `shore/shell-sort` Shell sizes
- **Where:** Shell Shore, Sandy Bay. **Ages:** A. **Skill:** `size`. **Mechanic:** walk-and-collect.
- **Goal:** compare and sort by size.
- **Play:** collect shells into small, medium and large buckets.
- **Levels:** L1 small and large; L2 three sizes; L3 order 5 shells smallest to largest.
- **Reward:** sticker `shell`.
- **Lines:** `.intro`, `.again`, `.done`.
- **Assets:** Sandy Bay zone, shells.
- **Story:** K14.

#### CO-13 `shore/tide-pool-count` Tide pool count
- **Where:** Tide Rocks. **Ages:** A, B. **Skill:** `count`. **Mechanic:** walk-and-collect.
- **Goal:** count and tally different kinds.
- **Play:** visit three pools; count the starfish, crabs and snails; a picture tally fills in (no collecting live animals: the child "spots" them and a photo goes in the field book).
- **Levels:** L1 one kind; L2 two kinds; L3 three kinds and "which pool had the most?"
- **Reward:** sticker `field-book`.
- **Lines:** `.intro`, `.again`, `.done` (a gentle "we look and leave them in their home").
- **Assets:** Tide Rocks zone, pool creatures.
- **Story:** K14.

#### CO-14 `woods/shape-walk` Shape walk
- **Where:** Leafy Trail. **Ages:** A, B. **Skill:** `shapes`. **Mechanic:** walk-and-collect.
- **Goal:** see shapes in the world.
- **Play:** find things shaped like the shape on the sign (round: a wheel, a sun, a pebble).
- **Levels:** L1 circle or square; L2 triangle or rectangle; L3 two shapes at once.
- **Reward:** sticker `shape-sign`.
- **Lines:** shape lines (shared), `.intro`, `.done`.
- **Story:** K15.

#### CO-15 `shore/rhyme-basket` Rhyme basket
- **Where:** Sandy Bay. **Ages:** B. **Skill:** `rhyme`. **Mechanic:** walk-and-collect.
- **Goal:** hear rhymes while exploring.
- **Play:** collect only the things that rhyme with the word on the basket (cat: hat, bat, mat).
- **Levels:** L1 two rhyming items among four; L2 three among six; L3 two baskets with different rhymes.
- **Reward:** sticker `rhyme-basket`.
- **Lines:** `.intro`, word lines, `.again`, `.done`.
- **Story:** K15.

#### CO-16 `woods/first-sound-hunt` Sound hunt
- **Where:** Leafy Trail. **Ages:** B. **Skill:** `initial-sound`. **Mechanic:** walk-and-collect.
- **Goal:** hear first sounds.
- **Play:** collect things that start with the sound Nubbin says ("b": ball, bee, boat).
- **Levels:** L1 continuous sounds; L2 stop sounds; L3 two sounds into two baskets.
- **Reward:** sticker `sound-basket`.
- **Lines:** shared letter sounds, `.intro`, `.again`, `.done`.
- **Story:** K15.

#### CO-17 `woods/scavenger-list` Scavenger hunt
- **Where:** across Whisper Woods and Shell Shore. **Ages:** B. **Skill:** `explore`. **Mechanic:** walk-and-collect.
- **Goal:** follow a picture list across zones (planning and memory).
- **Play:** a picture list of four things in different zones; tick each off by finding it.
- **Levels:** L1 four things in one zone; L2 across two zones; L3 six things across all four zones, the list shown at the start and on tap.
- **Reward:** sticker `checklist`.
- **Lines:** `.intro`, `.found.<item>`, `.done`.
- **Story:** K15.

#### CO-18 `shore/color-hunt` Color hunt
- **Where:** Sandy Bay. **Ages:** A. **Skill:** `colors`. **Mechanic:** walk-and-collect.
- **Goal:** name colors.
- **Play:** collect everything of one color into the bucket (a red ball, a red crab, a red flag).
- **Levels:** L1 one color, primary colors; L2 secondary colors; L3 two colors into two buckets.
- **Reward:** sticker `color-bucket`.
- **Lines:** shared color lines, `.intro`, `.done`.
- **A11y:** items of a color share a pattern mark too, for color-blind players.
- **Story:** K14.

#### CO-19 `woods/season-sort` Four seasons
- **Where:** Leafy Trail. **Ages:** B. **Skill:** `seasons`. **Mechanic:** walk-and-collect.
- **Goal:** know what goes with each season.
- **Play:** collect things (a snow hat, a blossom, a sun hat, an orange leaf) and put each in its season's tree.
- **Levels:** L1 winter or summer; L2 four seasons; L3 order the seasons around the year.
- **Reward:** sticker `season-tree`.
- **Lines:** `.intro`, `.season.<name>`, `.again`, `.done`.
- **Story:** K15.

#### CO-20 `shore/treasure-map` Treasure map
- **Where:** Shell Shore, both zones. **Ages:** B, C. **Skill:** `directions`. **Mechanic:** walk-and-collect.
- **Goal:** read a simple map and follow directions (left, right, up, down, next to, behind).
- **Play:** a picture map shows where the treasure is; walk there and dig. L3 gives spoken directions only.
- **Levels:** L1 the map has an X next to a big landmark; L2 two steps ("go to the boat, then the palm"); L3 spoken steps with left and right.
- **Reward:** sticker `treasure-chest`.
- **Lines:** `.intro`, `.step.*`, `.again`, `.done`.
- **Assets:** map, chest, digging animation.
- **A11y:** left and right are always shown with a hand picture as well.
- **Story:** K15.

### 5.5 Build and decorate (10)

All use the decorate engine: a tray of pieces, drag onto the scene, pinch or two buttons to resize and turn, an undo arrow, and a camera button that saves the scene to My pictures. No wrong answers; the star comes when the child taps "done" after placing at least five pieces. L2 and L3 add gentle goals ("put three stars at the top") that are spoken but optional.

#### BD-01 `christmas/trim-the-tree` Trim the big tree
- **Where:** Christmas world, Gingerbread Lane. **Ages:** A, B, C. **Skill:** `create`, `position`. **Mechanic:** decorate.
- **Goal:** free decorating; position words (top, bottom, next to).
- **Play:** a big tree with lights, garland, ornaments and a topper; the ornaments collected in CO-01 are in the tray first. Unlike the existing `christmas/tree` (one ornament per tap), pieces go anywhere.
- **Levels:** L1 free; L2 "put the star on top", "a red one at the bottom"; L3 make a pattern along the garland.
- **Reward:** sticker `big-tree`; the picture goes to My pictures.
- **Lines:** `maker.tree.intro`, `.goal.*`, `.done`.
- **Assets:** big tree, garland, lights, toppers (star, angel-free generic topper set).
- **Accept:** pieces snap only to the tree; a saved picture reopens with the same pieces in place.
- **Story:** K2.

#### BD-02 `christmas/gingerbread-house` Gingerbread house
- **Where:** Gingerbread Lane. **Ages:** A, B, C. **Skill:** `create`, `shapes`. **Mechanic:** decorate.
- **Goal:** build from shapes, then decorate.
- **Play:** build walls and roof from shape pieces (squares and triangles), then add icing, sweets and a door.
- **Levels:** L1 the house is built, decorate only; L2 build from three pieces, then decorate; L3 a picture card to copy.
- **Reward:** sticker `gingerbread-house`.
- **Lines:** `.intro`, shape lines, `.done`.
- **Assets:** house pieces, sweets.
- **Story:** K2.

#### BD-03 `hanukkah/window` Hanukkah window
- **Where:** Hanukkah world, Window Street. **Ages:** A, B, C. **Skill:** `create`, `count`. **Mechanic:** decorate.
- **Goal:** decorate a window for Hanukkah; learn the custom of placing the menorah where it can be seen.
- **Play:** choose a menorah for the window, set the candles for tonight (count from the night picker), add blue-and-white paper decorations, dreidels and gelt.
- **Levels:** L1 free; L2 "set the candles for night 3" (shamash plus 3); L3 candles placed right to left, lit left to right, as in the existing menorah activity.
- **Reward:** sticker `window`.
- **Lines:** `.intro`, `.goal.night.<n>`, `.done` (the sourced window custom).
- **Assets:** window frame, decorations.
- **Accept:** candle rules reuse `src/core/activities/menorah.ts` rules and sources; nothing from other holidays in the tray.
- **Story:** K2.

#### BD-04 `kwanzaa/table` Kwanzaa table
- **Where:** Kwanzaa world, Harvest Yard. **Ages:** A, B, C. **Skill:** `create`, `culture`. **Mechanic:** decorate.
- **Goal:** set a Kwanzaa table with its seven symbols.
- **Play:** lay the mkeka, then place the kinara, candles (mishumaa saba), mazao, muhindi, the unity cup (kikombe cha umoja) and gifts (zawadi); each says its name when placed; then decorate with kente-inspired cloth patterns of our own.
- **Levels:** L1 free, symbols named when placed; L2 "place the unity cup"; L3 all seven symbols placed, each named by the child picking the right label.
- **Reward:** sticker `kwanzaa-table`.
- **Lines:** `.intro`, `.symbol.<name>`, `.done`.
- **Assets:** symbols (existing kinara, corn, basket; new cup, gifts, cloth patterns).
- **Accept:** symbol names and meanings match `docs/sources.md`; patterns are original, not copied from real kente designs.
- **Story:** K2.

#### BD-05 `maker/sticker-scene` Sticker scene
- **Where:** Maker Barn, Workbench. **Ages:** A, B, C. **Skill:** `create`, `story`. **Mechanic:** decorate.
- **Goal:** make a scene and tell a story about it.
- **Play:** pick a background (snow, beach, woods, space), then place every sticker earned so far; a "tell it" button records nothing but plays a prompt ("Who lives here? What happens next?") to talk with a grown-up.
- **Levels:** one level (earned stickers are the progression).
- **Reward:** sticker `scene-frame`.
- **Lines:** `maker.scene.intro`, `.prompt.*`.
- **Accept:** only stickers already earned show; no audio is ever recorded.
- **Story:** K2.

#### BD-06 `maker/build-house` Build a house
- **Where:** Workbench. **Ages:** A, B. **Skill:** `shapes`, `position`. **Mechanic:** decorate.
- **Goal:** build with shapes; copy a design.
- **Play:** build a house from shape blocks, then add windows, a door, a chimney and a garden.
- **Levels:** L1 free; L2 copy a simple picture card; L3 copy a card with position words ("the door under the round window").
- **Reward:** sticker `block-house`.
- **Lines:** `.intro`, `.goal.*`, `.done`.
- **Story:** K16.

#### BD-07 `maker/my-room` My room
- **Where:** Workbench. **Ages:** A, B, C. **Skill:** `create`, `position`. **Mechanic:** decorate.
- **Goal:** arrange a room; position words.
- **Play:** furnish a room with a bed, rug, shelves, lamp and pets; it becomes Nubbin's room in the hub (visible through a window).
- **Levels:** L1 free; L2 "put the lamp next to the bed"; L3 three-step directions.
- **Reward:** sticker `my-room`.
- **Lines:** `.intro`, `.goal.*`, `.done`.
- **Accept:** one room per child, saved in the profile.
- **Story:** K16.

#### BD-08 `maker/snow-friend` Snow friend
- **Where:** Maker Barn, Snow Yard. **Ages:** A, B. **Skill:** `size`, `create`. **Mechanic:** decorate.
- **Goal:** order by size; dress up a snow friend.
- **Play:** roll three snowballs and stack them biggest to smallest, then add a face, hat, scarf and arms.
- **Levels:** L1 stack the big one first with a glow; L2 no glow; L3 build two friends of different heights and say which is taller.
- **Reward:** sticker `snow-friend`.
- **Lines:** `.intro`, `.again` (size hint), `.done`.
- **Assets:** Snow Yard zone, snowballs, clothes.
- **Accept:** stacking order is checked; dressing up has no wrong answers.
- **Story:** K2.

#### BD-09 `maker/pattern-quilt` Pattern quilt
- **Where:** Workbench. **Ages:** B, C. **Skill:** `patterns`, `symmetry`. **Mechanic:** decorate.
- **Goal:** make patterns and mirror images.
- **Play:** fill a quilt grid with colored squares; L3 turns on a mirror line so the other half copies itself.
- **Levels:** L1 4 by 4 free; L2 copy a repeating row pattern; L3 mirror (symmetry) and 6 by 6.
- **Reward:** sticker `quilt`.
- **Lines:** `.intro`, `.goal.*`, `.done`.
- **A11y:** squares carry pattern marks as well as colors.
- **Story:** K16.

#### BD-10 `hub/season-tree` Seasonal hub tree
- **Where:** hub, Learning Lane. **Ages:** A, B, C. **Skill:** `seasons`, `create`. **Mechanic:** decorate.
- **Goal:** notice the seasons; a decoration that changes all year.
- **Play:** the big hub tree is decorated with things that fit the current season (snowflakes, blossoms, sun, leaves); the season follows the device date and can be changed in the grown-up area.
- **Levels:** one level per season.
- **Reward:** sticker `season-badge` per season decorated.
- **Lines:** `.intro.<season>`, `.done`.
- **Accept:** in December the Winter Lane tree stays the Christmas world's tree; the seasonal tree is on Learning Lane.
- **Story:** K16.

### 5.6 Calm and creative (10): Cloud Meadow

No stars for speed and no wrong answers except where noted (mazes, dot-to-dot). Soft music that can be turned off. Every calm activity can be opened from the grown-up area's "quiet time" list.

**Finding pairs** (memory match CA-09, sound memory in CA-06, and sight word memory SP-13 in the Letter Garden) share one set of rules, `src/core/activities/pairs.ts` (backlog t-118, 2026-12-26). Two terms: a **miss** is a turn whose two cards do not match; the **look** is the 1.2 s both then stay face up before they flip back together.

- A miss is looking, not a wrong answer. Nothing is judged: no hint line, no "oops" sound, no wait on the next tap, no "Slow down. Listen first.", no step toward the glow, and nothing in the child's record. Each pair found is a round.
- Moving up takes memory, not luck. A **forgot-miss** is a miss where she could have known better: the first card's partner had already been turned before this turn, or the second card had already been turned before this turn. A miss where neither is true is a **clean miss** (she is still finding out what is there) and never counts against her. A pair is written "right first time" when there was no forgot-miss since the last pair, and "hint" when there was one: "hint" blocks moving up and never moves her down. A **guessed pair** is "hint" too: her first card one she had turned before, her second one she had never turned (she turned a card she knew and guessed where its partner was). A new card and then its partner she had seen is remembering, and a pair on two cards both new to her is finding out what is there: both stay "right first time". (Measured: `npm run guess:memory`, docs/decisions.md 2026-12-26.)
- The last pair is neutral. With two cards left it cannot be missed, so it is written "hint" (neither up nor down), never "right first time", and it is not one of the rounds the learning engine hears of: it is never help she needed. A board of two cards would be all last pair; no game has one.
- No press is lost. A press on a third face-down card during the look flips the two back at once and turns the third as the first card of a new turn. A press on a card that is face up does nothing. Two fingers down at once are a turn. There are never more than two unmatched cards face up.
- The opening is held as in every game: the first hearing to its end; in a later sitting the first tap cuts the explanation short and is not a turn, and the next tap turns a card. After the opening taps wait only during the look-help below: a miss, a pair found, a card's word and "A match!" hold nothing, and nothing is held after the tap that cut the opening.
- Help comes late and by the size of the board. Misses are counted since the last pair found. Help is due when the count reaches max(6, round(1.75 x the cards still face down)) and every card still face down has been turned at least once. A child stuck on a few cards still gets it: at one and a half times that number help is due whether or not she has turned every card.

  | Cards still face down | 6 | 8 | 12 | 16 | 20 |
  |---|---|---|---|---|---|
  | Misses before help, every card turned | 11 | 14 | 21 | 28 | 35 |
  | Misses before help in any case | 17 | 21 | 32 | 42 | 53 |

- The help has two steps. First **the look-help**: every face-down card shows together for 2.5 s (all of them turned before, except for the stuck child) and all flip back (a fade, not a flip, in Calm Mode and with reduced motion); taps wait and a tap gets the guide's listening cue; the count starts again; the pair found next is written "hint". Where a line is said with it ("Remember where they are!" in memory match and sound memory; in sound memory once the card's sound is over), the cards stay up and taps wait until the line has been said, so her next card never talks over it; with the sound off it is 2.5 s. If help is due again with no pair found in between, **the glow**: the partner of each first card she turns glows until she finds a pair, and that pair is written "glow". The glow is one ring round the edge of the partner card, wide and warm, and it belongs to the turn: it stays until her next press that does something, or until the look after a miss ends, and there is never more than one. It pulses; in Calm Mode and with reduced motion it is steady. A pair found resets everything.

#### CA-01 `calm/coloring` Tap to color
- **Where:** Cloud Meadow, Crayon Hill. **Ages:** A, B, C. **Skill:** `create`. **Mechanic:** paint (tap-fill).
- **Goal:** calm coloring (PANT-1550).
- **Play:** tap a color, tap an area to fill it; a picture book of 20 pages (animals, vehicles, the worlds' scenes) beside the holiday coloring pages that exist.
- **Levels:** L1 big areas; L2 medium; L3 detailed pages.
- **Reward:** sticker `crayon-box`; each finished page goes to My pictures.
- **Lines:** `calm.coloring.intro`, `.done`.
- **Accept:** shares the fill engine and page format of the existing world coloring (PANT-1544 and later).
- **Story:** K17.

#### CA-02 `calm/free-draw` Free draw
- **Where:** Crayon Hill. **Ages:** A, B, C. **Skill:** `create`. **Mechanic:** paint.
- **Goal:** draw anything (PANT-1550).
- **Play:** crayon, marker and glitter brushes, three sizes, a stamp tray, an eraser and a clear button that asks "are you sure?" with pictures.
- **Levels:** one level.
- **Reward:** sticker `paintbrush`.
- **Accept:** works with finger, mouse and Apple Pencil (pressure changes width only when a pen is used); saves to My pictures.
- **Story:** K17.

#### CA-03 `calm/mazes` Mazes
- **Where:** Crayon Hill. **Ages:** A, B, C. **Skill:** `planning`, `fine-motor`. **Mechanic:** trace.
- **Goal:** plan a path (PANT-1550).
- **Play:** draw a path with a finger from Nubbin to a friend; walls stop the line gently.
- **Levels:** L1 wide paths, one turn; L2 several turns; L3 dead ends and generated mazes.
- **Reward:** sticker `maze`.
- **Lines:** `.intro`, `.done`.
- **Accept:** generated mazes (seeded) always have exactly one path; reuses the existing Christmas maze engine.
- **Story:** K17.

#### CA-04 `calm/dot-to-dot` Dot to dot
- **Where:** Crayon Hill. **Ages:** A, B, C. **Skill:** `number-order`, `letter-order`. **Mechanic:** trace.
- **Goal:** count in order to reveal a picture.
- **Play:** join numbered dots in order; the picture colors itself in when done.
- **Levels:** L1 1 to 10; L2 1 to 20; L3 by 2s, or letters a to z.
- **Reward:** sticker `dot-picture`.
- **Lines:** `.intro`, `.again` (the next dot glows), `.done`.
- **Story:** K17.

#### CA-05 `calm/xylophone` Rainbow xylophone
- **Where:** Cloud Meadow, Music Pond. **Ages:** A, B, C. **Skill:** `music`. **Mechanic:** tune.
- **Goal:** free play with notes; echo short tunes.
- **Play:** eight colored bars play a scale; "echo" mode plays a short tune for the child to copy.
- **Levels:** L1 free play; L2 echo two notes; L3 echo four notes.
- **Reward:** sticker `xylophone`.
- **Lines:** `calm.music.intro`, `.echo`, `.done`.
- **Assets:** sounds made by us (synthesized in code), no sampled recordings.
- **A11y:** bars carry numbers and shapes as well as colors.
- **Story:** K18.

#### CA-06 `calm/sound-match` Sound match
- **Where:** Music Pond. **Ages:** A, B. **Skill:** `listening`. **Mechanic:** choice.
- **Goal:** careful listening.
- **Play:** hear an animal or thing sound, then tap its picture; L3 pairs two cards with the same sound.
- **Levels:** L1 two pictures; L2 four; L3 sound memory: 6 cards, 3 pairs, by the "finding pairs" rules above. A card plays its sound when it opens; two that sound different stay open until the second sound has played out (1.2 s at least) and turn back. Help at 11 misses (17 for a child who keeps to a few cards): the look-help shows the picture of every face-down card. It is the top level, so nothing moves up from it; its pairs are written by the same rule.
- **Reward:** sticker `ear`.
- **Lines:** `.intro`, `.pairs`, `.again`, `.done`; `.miss` ("Those sound different. Remember where they are!") is said once, with the look-help, not at every miss.
- **Assets:** sounds from public domain or CC0 libraries, each recorded in `docs/sources.md`, or made by us.
- **A11y:** captions for every sound (a picture caption for band A).
- **Story:** K18.

#### CA-07 `calm/rhythm` Rhythm drums
- **Where:** Music Pond. **Ages:** A, B, C. **Skill:** `rhythm`. **Mechanic:** tune.
- **Goal:** keep a beat and copy rhythms.
- **Play:** tap a drum along with a bouncing frog; then copy a short rhythm.
- **Levels:** L1 tap along freely (any tap counts); L2 copy 3 beats; L3 copy rhythms with long and short beats.
- **Reward:** sticker `drum`.
- **Lines:** `.intro`, `.done`.
- **Accept:** timing windows are wide (±250 ms) and widen further at the slow-tempo setting.
- **Story:** K18.

#### CA-08 `calm/breathing` Breathing buddy
- **Where:** Cloud Meadow. **Ages:** A, B, C. **Skill:** `calm`. **Mechanic:** tune (guided).
- **Goal:** calm down with slow breathing.
- **Play:** Nubbin's balloon grows as Nubbin says "breathe in" and shrinks for "breathe out"; five breaths; also reachable from a cloud button on the hub.
- **Levels:** one level; the grown-up can set 3, 5 or 10 breaths.
- **Reward:** sticker `cloud` (first time only; no streaks).
- **Lines:** `calm.breathe.in`, `.out`, `.done`.
- **A11y:** no flashing; the balloon motion is slow and respects fewer animations.
- **Story:** K18.

#### CA-09 `calm/memory` Memory match
- **Where:** Crayon Hill. **Ages:** A, B, C. **Skill:** `memory`. **Mechanic:** choice.
- **Goal:** visual memory (PANT-1550).
- **Play:** turn cards two at a time to find pairs, by the "finding pairs" rules above: two that do not match show for 1.2 s and flip back, and nothing is judged.
- **Levels:** L1 6 cards; L2 12; L3 16. Help comes at 11, 21 and 28 misses since the last pair, once she has turned every card (17, 32 and 42 if she has not). (A bigger board is a later story; the rules have no biggest board.)
- **Reward:** sticker `cards`.
- **Lines:** `.intro`, `.match`, `.done`; `.again` ("Not a match. Remember where they are!") is said once, with the look-help, not at every miss.
- **Accept:** layouts are seeded and solvable; no move counter shown to the child; a miss is never a wrong try; no press on a face-down card is lost.
- **Story:** K17.

#### CA-10 `calm/jigsaw` Jigsaw
- **Where:** Crayon Hill. **Ages:** A, B, C. **Skill:** `spatial`. **Mechanic:** drag.
- **Goal:** spatial reasoning.
- **Play:** drag real jigsaw pieces (knobs and hollows inside, flat sides on the picture's border, cut by code) onto a board that shows the cut as faint lines; pieces snap when close; a small framed picture in the bar shows the finished picture for six seconds or for as long as her finger rests on it, as often as she likes and whoever is talking; no two pieces have the same flat, knob and hollow sides; pictures are the jigsaw's own three scenes (beach day, woods walk, play room: sixteen different stickers each, so no two pieces look the same) and the child's own My pictures.
- **Levels:** L1 4 pieces; L2 9; L3 16, no faint picture on the board.
- **Reward:** sticker `puzzle-piece`.
- **Lines:** `.intro`, `.done`.
- **Story:** K16.

## 6. Build plan

There are 18 stories: one foundation story (K4) with no activities, and 17 stories of 4 to 7 activities each (100 in total). Following the README, each story is one PR to `main` and comes with its own tests: unit tests for rules and generators, a Playwright run through each activity, and an art test for new SVGs. Each story also adds its own spoken lines and sources.

The holiday stories come first so they can ship by **12/10**. They only need the zone and walk engines, not profiles. PANT-1644 (Vercel deploy) must be unblocked for the 12/10 date to mean anything to families.

| Story | Ticket | Name | Activities | Count | Depends on | Stage |
| --- | --- | --- | --- | --- | --- | --- |
| K1 | PANT-1658 | Holiday finds: zones and the walk-and-collect engine | CO-01 to CO-06 | 6 | none | 1 (12/10) |
| K2 | PANT-1659 | Holiday decorating: the decorate engine | BD-01 to BD-05, BD-08 (Snow Yard zone) | 6 | K1 | 1 (12/10) |
| K3 | PANT-1548 | Letter Garden opens: spin blocks (= **PANT-1548**) | SP-01, SP-06 to SP-09, SP-20 | 6 | none | 1 (12/10) |
| K4 | PANT-1660 | Foundation: child profiles, progress v2, skills and adapting, Progress page, two-screen hub, map button | (none) | 0 | K1 | 2 |
| K5 | PANT-1549 | Counting Cove opens: counting, adding, taking away (= **PANT-1549**) | MA-01, MA-02, MA-04 to MA-06, MA-10 | 6 | K4 | 3 |
| K6 | PANT-1661 | Doodle Path opens: the trace engine, print capitals, numerals | WR-01 to WR-06 | 6 | K4 | 3 |
| K10 | PANT-1662 | Letter sounds and phonics | SP-02 to SP-05, SP-10, SP-15, SP-16 | 7 | K3, K4 | 3 |
| K14 | PANT-1663 | Finds everywhere: daily finds, critters, Whisper Woods and Shell Shore | CO-07, CO-08, CO-10 to CO-13, CO-18 | 7 | K1, K4 | 3 |
| K17 | PANT-1550 | Cloud Meadow opens: coloring, drawing, mazes (= **PANT-1550**) | CA-01 to CA-04, CA-09 | 5 | K4 | 3 |
| K7 | PANT-1664 | Print lowercase and free writing | WR-07 to WR-12 | 6 | K6 | 4 |
| K8 | PANT-1665 | Cursive | WR-13 to WR-17 | 5 | K6, K4 | 4 |
| K11 | PANT-1666 | Words: families, sight words, bigger spelling | SP-11 to SP-13, SP-17, SP-19 | 5 | K10 | 4 |
| K12 | PANT-1667 | Number sense: bonds, number line, comparing | MA-03, MA-07 to MA-09, MA-11, MA-12, MA-16 | 7 | K5 | 4 |
| K13 | PANT-1668 | Shape Shop: shapes, patterns, coins, measuring | MA-13 to MA-15, MA-17 to MA-20 | 7 | K5 | 4 |
| K15 | PANT-1669 | Learning walks: letters, sounds and maps while exploring | CO-09, CO-14 to CO-17, CO-19, CO-20 | 7 | K14, K10 | 4 |
| K16 | PANT-1670 | Maker Barn: building, my room, quilts, season tree, jigsaw | BD-06, BD-07, BD-09, BD-10, CA-10 | 5 | K2, K4 | 4 |
| K18 | PANT-1671 | Music Pond and breathing | CA-05 to CA-08 | 4 | K4 | 4 |
| K9 | PANT-1672 | Writing words: words, my name, sentences, cards, spelling bee | SP-14, SP-18, WR-18 to WR-20 | 5 | K7, K8, K11 | 5 |

Total: K1 to K3 18, K5 to K9 28, K10 to K13 26, K14 to K18 28 = **100**.

```mermaid title="Story dependencies"
flowchart LR
  K1 --> K2
  K1 --> K4
  K1 --> K14
  K3 --> K10
  K4 --> K5 & K6 & K10 & K14 & K17 & K8 & K16 & K18
  K2 --> K16
  K5 --> K12 & K13
  K6 --> K7 & K8
  K10 --> K11 & K15
  K14 --> K15
  K7 --> K9
  K8 --> K9
  K11 --> K9
```

Epic: PANT-1656.

Notes:

- **K3 before K4.** The Letter Garden opens in the old stub door with 6 spots in one zone, so it needs neither zones nor profiles. K10 adds its other zones once K4 lands.
- **Zones are built in K1** (holiday worlds get their second zone). **K4 owns** the rest of sections 2 and 3: the two-screen hub, progress v2 with v1 migration, skill records, adaptive levels and the Progress page. It records them in `docs/decisions.md`.
- **Engines arrive with their first user:** choice and spin blocks in K3, walk in K1, decorate in K2, hop counting in K5, trace in K6, paint in K17 (it merges the existing coloring), tune in K18.
- **Folded tickets:** PANT-1548 is K3, PANT-1549 is K5 and PANT-1550 is K17. Shape sorting moves from PANT-1550 to MA-14 in K13.
- **Out of scope:** tablet builds (PANT-1551) and the Vercel deploy (PANT-1644) are separate tickets.

## 7. Open questions for the founder

None of these block stage 1.

1. **Names.** Should the world names (Letter Garden, Doodle Path, Counting Cove, Whisper Woods, Shell Shore, Maker Barn, Cloud Meadow) stay or change? The README leaves naming for later.
2. **Voice.** Letter sounds (SP-03, SP-04, SP-16) sound poor with the device's text-to-speech. Can we record a human voice for about 60 short sounds, and whose voice would it be? Until we know, those activities use TTS and stay at their lowest level of phonics difficulty.
3. **Money.** Which currency should the play coins use? The plan shows generic coins with cents, kept in config.
4. **Cursive model.** Which cursive style should we teach? The plan uses a plain, modern school cursive drawn by us. Should the uppercase letters be the simple style or the traditional loopy one?
5. **Child names.** The optional first name is used only on the device, for WR-19. Is storing it locally acceptable, or should WR-19 use letters chosen by a grown-up without saving them?
6. **Christmas content.** The plan keeps Christmas secular (trees, wreaths, gingerbread, snow), like the current world. Should a nativity scene be added?
7. **Order after 12/10.** Stages 3 to 5 lead with reading and math. Should writing or collection come first instead?
