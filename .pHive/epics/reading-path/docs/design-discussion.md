# Design discussion: the reading path (t-030)

Status: draft 2, revised against `grill-record.md` (round 1, 22 findings; each answer is in the record's
"Planner answers" section and noted below as [Fn]). The founder is busy, so this was run with `--skip-sign-off`:
every open question has a **proposal** in its place, marked **P1**, **P2** and so on, to review later.

Prior decisions honoured: docs/plan/phonics-core.md (founder sign-off 2026-12-16): SATPIN first, the 9-unit skill
tree, the Reading Cabin as the Letter Garden's first room, pure phonemes, and founder recordings dropped in through a
line's `audio` field. One thing changes on purpose: the Sound Bench's first screen (P3, §5).

## 1. Goal

One visible, staged path from sounds to reading. A child at 3 can follow it, a child at 7 can finish it, and a
grown-up can see where the child is on it. It has stars along the way, it saves on the device, and it is built from
the games and data that already exist.

## 2. Words used in this epic (defined once)

```
 the path board (the Sound Bench's first screen, 1180×820 design px)
 ┌────────────────────────────────────────────────────────────────────┐
 │ [x]                                                     [Easy|Hard] │
 │   [Sounds ▓▓░░][Blend ░░░][Words ░░░][Sentences ░░][Stories ░░]     │
 │    ↑ stage ribbon: each segment fills with its own stones at ★★     │
 │                                                                     │
 │    (s a)      (t p)      ((i n))     ( ~ )      ( ~ )      ( · · )  │
 │    ★★★        ★★☆        ☆☆☆                                        │
 │   played     played     GLOWING     later stones, dim, no letters   │
 └────────────────────────────────────────────────────────────────────┘
   7 stones in view, each 116 px across (radius 58), 3 star slots under each
```

- **Stage:** one of five kinds of reading work: **Sounds** (hear a sound, find its letters), **Blend** (push
  sounds into a word), **Words** (read words, tricky words included), **Sentences** and **Stories** (a tiny story of
  3 to 4 pages). Stages are *kinds* of stone, not a line to finish one at a time: they come round again with every
  unit [F2].
- **Unit:** a node of the existing skill tree (`phonemeLadder.ts` `UNITS`, u1 to u9).
- **Step** (in code) = **stone** (on screen): one place on the path. It has one unit and one stage, and it is what a
  child plays in one sitting. "Step" never means the ladder's step-down, which this doc calls the **easy-win swap**.
  The bench's questions are **prompts** [F3].
- **Sitting:** one go at a stone, from the tap on the stone to its stars. The ladder's `rec.sittings` goes up
  **when a stone is tapped**, not when the bench opens. A board visit, or an Easy/Hard switch on the board, counts
  nothing [F1].
- **Met / known:** a sound is **met** once it has been asked (`attempts > 0`). It is **known** once it has been
  mastered by the ladder rule at least once: its stone has ★★★, or `isMastered` is true now. "Known" never goes back
  [F4][F13].
- **Path stars:** 0 to 3 on each stone, kept at their best and separate from the game spot's own star.
- **Open:** a stone that can be played (§4).
- **Glowing stone:** the one stone the board points to (§4).

## 3. The path, in order

Synthetic phonics reads with the sounds as soon as they are taught (Letters and Sounds 2007, The reading framework
2023). So per unit the stones go Sounds → Blend → Words → Sentences, plus a Story from u3 on.

1. **Sounds stones:** one or two *new* sounds each, in the ladder's order [F16]. u1 `s a` · `t p` · `i n`;
   u2 `m d` · `g o`; u3 `c k` · `ck e`; u4 `u r` · `h b`; u5 `f l` · `ff ll ss` (three new *spellings*, but of
   sounds already known); u6 `j v` · `w x` · `y z` · `qu`; u7 `sh ch` · `th ng` · `wh`; u9 `ge ce` · `a_e i_e` ·
   `o_e u_e` · `ai ee` · `oa oo`. **u8 has no Sounds stone**: `st sp sn tr bl gr fl cr` are two known sounds side by
   side, and the ladder already splits them for the slide.
2. **Blend stone** (slice 2): the unit's picture words on the Slide Sled.
3. **Words stone** (slice 2): the unit's words plus its **tricky words** [F21]. **P1**, following Letters and Sounds:
   u5 gets the Phase 2 tricky words `the to I no go into` (L&S teaches them at the end of Phase 2, which our u5
   ends). u6 gets `he she we me be` and u7 gets `was you they all are`, both Phase 3. `my` and `her` wait for a later
   unit that teaches `y` as /igh/ and `er`.
4. **Sentences stone** (slice 3): from **u1** on [F19] (u1 already has `an ant sat`, `tap a pan`,
   `a pin in a tin`).
5. **Story stone** (slice 4): from u3 on, 3 to 4 pages, one sentence and one existing picture per page.

**Decodable, defined [F11]:** a word is decodable at a stone when every sound in it (`soundsOf`) was taught on a
Sounds stone at or before that stone. `a` counts as decodable from u1 (Letters and Sounds treats it so). A tricky
word may appear only at or after its Words stone. A test checks every word of every sentence and story against
this. **P2:** the sentences and stories are our own writing.

The order is built in code (`readingPath.ts`) from `UNITS`, so the count comes from the code, not this doc:
23 Sounds + 9 Blend + 9 Words + 9 Sentences + 7 Stories = **57 stones**.

## 4. Stars, opening and the glowing stone

| Stage | ★ | ★★ | ★★★ |
| :--- | :--- | :--- | :--- |
| Sounds | every sound on the stone met | every sound found right on the first try **twice in total** (lifetime `firstTryHits ≥ 2`) [F7] | every sound mastered by the ladder rule: 3 first-try hits over 2 or more sittings |
| Blend … Stories (slices 2–4) | stone finished | finished with at most 1 helped answer | finished like that again in a later sitting |

- **Kept at their best.** Stars are worked out from the ladder's records after every sitting and whenever the
  board opens, for every stone, and only ever go up [F14]. So a sound mastered as a win on another stone still
  fills its own stone's third star.
- **Opening [F5][F6]:** the first stone is open. Any other stone opens when the playable stone before it has ★★,
  **and** the stone's unit is open in the ladder (`unitUnlocked`, which needs the unit before it to be 80%
  mastered). So the path can never ask a sound from a unit the ladder still calls `locked`. Inside a unit, the path
  moves at ★★; at a unit's edge it waits for the same mastery the free-play games wait for. The two gates agree at
  every unit boundary.
- **The glowing stone:** the first open stone below ★★. If there is none (the next unit is waiting on mastery), it
  is the earliest open stone of the current unit below ★★★, and the guide says "Let's get the third star!". The
  board always has a stone to play, and that play is exactly what opens the next unit [F17].
- **Slice 1 plays Sounds stones only.** Blend, Words, Sentences and Story stones are drawn dim and are skipped by
  the opening rule until their slice lands. Then they slot in with no change to saved stars.
- Nothing fails. A miss replays the sound, the second miss makes the right tile glow, and the easy-win swap after 2
  misses in a row is unchanged.

## 5. Where it lives: the Sound Bench opens on the path (P3)

**P3:** the path board is the Sound Bench's first screen. It is not a new game spot.

- The bench is the cabin's core call-out: the big glowing spot in the first room. A new game kind would need a
  themed sticker WebP, sign art, simman entries and a 1:1 sticker test, and the install budget is nearly full.
- **What changes in the signed-off Core Call-Out [F22]:** the bench used to start straight on a sitting the ladder
  planned at the child's frontier. Now it starts on the board, and the sitting is planned around the tapped stone.
  Inside the sitting nothing else changes: mostly wins, the stone's sounds as the stretch, review every 4th sitting,
  the easy-win swap, and the closing blend word when two words are readable [F3]. For a child who taps the glowing
  stone, the stone's sounds *are* the ladder's next sounds, so the experience matches. The founder should look at
  this change.
- **The end [F12]:** after the sitting the board comes back, the stone's stars fill in with a chime, the next
  stone lights up if it just opened, and the game ends with the bench's usual star and sticker. One stone per visit.
  The board sets `data-target` on the glowing stone, so `playToEnd` and the nothing-closed walk tap through it. In
  Play mode the board and stars work the same (stars are not pressure), and hints glow from the first miss as they
  do today.
- **The window [F15]:** 7 stones: 2 before the glowing one, the glowing one, and 4 after. The 2 before can be
  replayed (review). Swiping along the whole path is a later proposal (**P6**).
- **Stage marks [F18]:** Sounds stones show their letters. Other stones are dim in slice 1. When their slices land,
  each shows a picture it already uses (a Blend stone the sled, a Words stone its first word's picture, a Story
  stone its first page's picture), so a non-reader can tell them apart without new art.
- The other cabin and garden games stay as free play and review, on the same ladder records.

## 6. A Sounds sitting

`planStepSitting(rec, rng, step)` gives **6 prompts** [F8]:

- When there are wins (sounds already sure from earlier stones): each stone sound twice, the rest wins, and one
  review prompt from an earlier unit every 4th sitting. The first prompt is a win, so a sitting opens on a success.
  A 2-sound stone gets 4 stone prompts and 2 wins; a 3-spelling stone (`ff ll ss`) gets 6 stone prompts.
- With no wins (the very first stone): the stone's sounds, three times each.
- It runs through the existing `PhonicsSitting`, so every answer is written to the ladder and the easy-win swap still
  works.
- **Tiles [F9]:** the board's other tiles come from sounds the child has met or is meeting now, and **never from a
  sound that sounds the same as the answer**: `c k ck`, `f ff`, `l ll`, `s ss ce`, `j ge`, `a_e ai`, `o_e oa`,
  `u_e oo`. This also fixes the bench today, which can ask for /k/ with both `c` and `k` on the board. The first
  stone has only 2 tiles (2 sounds exist), as the bench does today.
- **Sound lines [F10]:** `th ng ge ce a_e i_e o_e u_e ai ee oa oo` get their own phoneme lines (text now, voiced
  later), so no stone ever plays the wrong sound. Today `th` falls back to "Tuh" and `ge` to a hard g. `ck ff ll ss
  wh` correctly share the sound of their letter.

## 7. Saved on the device

Path stars go in the existing per-child ladder record, `LadderRecord.path?: Record<stepId, 0..3>`, under
`kla.phonics`. One store, one reset path (`LadderStore.forget` is already wired to "reset progress" and "remove
child"), and one reader for the grown-ups' view. `parseLadders` drops unknown step ids and clamps values to 0–3, so
old saves load unchanged. Nothing is sent anywhere, and nothing is fetched during play.

## 8. The grown-ups' view

In the parent area (behind the gate), the Learning tab gets a **Reading path** block in plain words:

> Reading path: Sounds, stone 3 of 57 (i n). Knows: s, a, t. Learning: p, i, n. 7 path stars.

"Knows" and "Learning" follow §2: known never goes back.

## 9. Today's path (slice 2)

The adaptive engine gives the Sound Bench a bonus, with the reason "next stone on the reading path", when the
glowing stone is below ★★ **and** the bench was not played today. A child who stays on a stone is not pushed back
to it all day [F17]. **P4:** in the Reading Only preset, the path is the first stop of the day.

## 10. Voice: pure sounds

- New lines go in `content/lines/letters.json` (`letters.path.*` and the new `letters.phoneme.*`). Text-only lines
  work: the caption shows. Leda voices them on the next voice build, and the founder's takes come in through the
  Voice Studio.
- **P5:** the stop clips are re-recorded as pure sounds, from the cue sheets in
  `docs/plan/phonics-voiceover-script.md` (Parts 1 and 4).
- **Ratchet test [F20]:** a stop's phoneme line is "vowel-tailed" when its text adds a vowel ("Tuh.", "Chuh.") and
  its clip is still the Leda one (no founder `audio`). The test keeps a list of today's vowel-tailed lines
  (`b c d g h j k p q t w y`, `ch`, and the `.bounce` lines of `b` and `ch`). A new vowel-tailed line fails it, and
  so does a listed line once it is fixed: the list may only get shorter.

## 11. Microphone (t-031), later

Answers reach the step through one method (`answer(choice)`). A later epic can let a child *say* the sound, with an
on-device recogniser turning speech into the same call. It must be behind the grown-ups' gate, off by default,
on-device only, store and send no audio, and leave the game fully playable without it. No microphone code ships
now.

## 12. Risks

| Risk | Mitigation |
| :--- | :--- |
| Tests and walks expect the find round first | The board sets `data-target`. `SoundBench` keeps its old constructor (the plan is an optional argument), so `readingCabin.test.ts` still covers the old behaviour. The SimMan screens text gets the board. |
| A crowded board | Positions live in `src/core/layout.ts`, and a unit test keeps every stone inside the panel and at least 96 px. |
| Path stars confused with game stars | The grown-ups' view says "path stars". The child sees them only on the stones. |
| Install budget | No images; everything is drawn in code. |
| Stops still say "uh" | P5 and the ratchet, called out in the PR. |

## 13. Slices

1. **Slice 1 (this PR):** the path model (all 57 stones), Sounds stones playable from the board, path stars saved,
   the sound-alike fix, the missing phoneme lines, the grown-ups' line, the ratchet, sources.
2. **Slice 2:** Blend and Words stones (tricky words and their lines), and today's path aims at the stone.
3. **Slice 3:** Sentences stones.
4. **Slice 4:** Story stones.
5. **Voice (founder, any time):** pure stop clips and stretched sounds.
6. **Verify (each slice):** a SimMan zero-reading walk, plus a check on the deployed preview the way the founder
   looks.

## 14. Scale

Medium overall, small per slice. The H/V plan is folded into §13 (one vertical slice per stage group).

## Addendum, slice 2 (2026-12-19): Blend and Words stones, today's path

**A1. Tricky words (P1, refined).** u5: the, to, I, no, go, into. u6: he, we, me, be. u7: she, was, you, they,
all, are. "she" moves from u6 to u7 because it needs sh. A Words stone teaches up to 3 of its unit's new
tricky words per sitting and reviews 1 from an earlier unit. The 3 are the next few each time that stone is
played (`LadderRecord.pathPlays`), so all of them come round whatever else the child plays in between. A tricky word is never a word to sound out (a test checks this): the guide says it ("Tap the
word: she") and the child finds it among 2 word cards (3 on Hard). The first one in a sitting says what a
tricky word is.

**A2. Lines.** The tricky words reuse `words.sight.<word>`, which already exist and say the same words. 42
decodable words on the stones had no spoken line (sap, puff, chin, rope...). They are added to
`content/lines/words.json`, and the device voice says them until the next Leda run. The voice-coverage floor
moves from 0.76 to 0.75, with a dated note (the same handling as earlier epics).

**A3. Decodable only.** A stone's words are its unit's words plus a few pictured extras
(`EXTRA_WORDS`, using art we already have: pig, bug, duck, fish, shell, drum, bee, hive...). They are kept
only when every sound in them was taught on a Sounds stone at or before the stone. Before u8, words that start
or end on two consonants (spin, ant) wait for u8, the blends unit. Picture choices are other words that decode
at the stone, with a different picture (and a different first letter on Easy). `tests/unit/pathWords.test.ts`
walks every Blend and Words stone (6 seeds, Easy and Hard, 4 sittings each) and checks every word shown or said.

**A4. Rounds.**
- **Blend** (4 rounds): the child slides under the sounds and hears them run into the word, then taps its
  picture (2 pictures on Easy, 3 on Hard). A word with no picture yet is slide-and-hear only (nothing to get
  wrong). There are at least 2 pictured rounds, with review pictures from earlier units when a unit has few.
- **Words** (4 to 6 rounds): it opens on a whole word to read, then the child taps its picture. Tapping the
  word says its sounds and then the word; that counts once as a help. The tricky rounds are mixed in.

**A5. Stars.** ★ means the stone is finished. ★★ means it was finished with at most one helped answer (a
wrong tap or a "say it for me" tap). ★★★ means a second finish like that in a later sitting
(`LadderRecord.pathClean` keeps the sitting of the first). Stars never go down. A stone that has stars is
always open, so a save from slice 1 keeps every stone it had, and the glow takes the child back to the first
stone still to play.

**A6. Today's path.** PR #253 made the path rotate its lead subject day by day, and `path-gate.spec` expects at
most one letters stop on the default mix, so the bench is not pinned everywhere. On Reading Only it is pinned
first (P4), right after any stops already lit (and only when each lit stone has its own stop, so the bench is
never marked done before it is played). On other mixes the engine leans towards it (+6 review) while a stone waits below two stars.

**A7. Taps.** A tap on a stone that is not open yet, or on a picture before the slide, gets the shared
`tapNudge` answer (the tap sound and a bounce), plus the guide's pointer.

**A8. Budget.** No new images. The Blend stone shows the sled and the Words stone one of its own pictures.
The board and cards are drawn in code.
