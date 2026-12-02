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
- **Accept:** a "wrong" pair is not a wrong answer (cards flip back, no hint sound); the star comes for finding all pairs.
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

### 5.2 Letter tracing and handwriting (20): Doodle Path

All use the trace engine (section 4). "Model" is the gray letter with the start dot and numbered arrows. Every letter has a line naming it and a line describing its strokes ("Big line down. Little line across.").

#### WR-01 `writing/warm-up-lines` Warm-up lines
- **Where:** Doodle Path, Big Letters. **Ages:** A. **Skill:** `pre-writing`. **Mechanic:** trace.
- **Goal:** control a line: down, across, slant, curve, zigzag, loop.
- **Play:** help a ladybug get home by tracing its path; the path fills with color as the finger moves.
- **Levels:** L1 wide straight paths; L2 curves and slants; L3 zigzags and loops, narrower.
- **Reward:** sticker `ladybug`.
- **Lines:** `.intro`, `.again` ("Start at the green dot"), `.done`.
- **Assets:** ladybug, homes.
- **Accept:** leaving the path never fails a round; the bug just waits at the edge until the finger comes back.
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
- **Levels:** L1 0 to 5 with model; L2 0 to 9; L3 free writing on lines, then 10 to 20.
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
- **Levels:** L1 one move, wide path; L2 two moves joined; L3 a row of moves, narrower.
- **Reward:** sticker `ribbon`.
- **Lines:** a line per move ("Swing up like a smile"), `.intro`, `.done`.
- **Assets:** kite with ribbon.
- **Accept:** lifting the finger pauses; it resumes from where it lifted.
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
