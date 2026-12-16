# Phonics Core Call-Out: plan (PANT-2635, Epic PANT-2634)

The Stage 1 plan for Epic 2: the SATPIN-first natural phonetic skill tree and adaptive mastery loop, how the Reading Cabin room is laid out (the Core Call-Out plus 3 light companions), the *Sleepy Owlet's Hush-Song* story, and the phoneme audio list + founder voiceover recording kit. Stage 2 builds from this: PANT-2636 (Core Call-Out + companions + adaptive skill-tree engine) and PANT-2637 (Hush-Song), then PANT-2638 runs the verify pass.

The README's rules still hold: free, no reading needed to play, no fail screens, no network, original art only. **All founder questions (§7) were signed off on 2026-12-16** — Stage 2 is unblocked.

## 1. What is on `dev` today (checked 2026-12-15, `9bf9546`)

- **Phoneme lines.** All 26 `letters.phoneme.<letter>` lines in `content/lines/letters.json` have a Leda clip (`audio/voice/leda/*.ogg`). So `soundsRecorded()` is true, and letter sounds, first sound and blend it already open all their levels (`src/core/activities/letters/phonics.ts`).
- **The clips are not pure phonemes.** The text the clips were made from adds a vowel to every stop: `Buh.`, `Tuh.`, `Puh.`, `Kuh.`, `Duh.`, `Guh.`, `Juh.`, `Wuh.`, `Yuh.`, `Hah.`. Children who hear "tuh-a-puh" blend it to "tuhapuh", not "tap". The continuous sounds (`Sss.`, `Mmm.`, `Nnn.`, `Fff.`, `Lll.`, `Rrr.`, `Vvv.`, `Zzz.`) are fine. There are no digraph lines (`sh`, `ch`, `th`, `ng`).
- **Existing phonics games** (Letter Garden, PANT-1662): `letter-sounds` (SP-03, the bee in Sprout Patch), `first-sound` (SP-04, the lily pad in Picture Pond) and `blend-it` (SP-16, the robot in Picture Pond). All three are `ChoiceGame`s in `src/core/activities/letters/` with levels in `content/letters/levels.json`. They are spread over three rooms and use the whole alphabet. There is no single place where the steps run in order.
- **Words.** `content/words/cvc.json` has 25 pictured CVC words. Only **`pan` and `pin`** use only SATPIN letters. Unit 1 needs about 10 new word pictures (§5).
- **There is no Reading Cabin.** The Letter Garden's painted rooms are `sprout-patch-shed` → `block-bridge-playroom` → `picture-pond-clearing` → `word-tree-library` (`src/core/lantern/places.ts`). The only cabin is Doodle Path's `big-letters-cabin` (writing).
- **Whisper Woods** (`id: 'woods'`) is a world with finds and walks (`leaf-sort`, `letter-leaves`, `first-sound-hunt`, `firefly-glen`, ...). It has no pine-woods zone.
- **Art I can reuse:** `docs/art/critter-owlet.svg` (the shy critter owlet), `pinecone.svg`, and `badge-owl.svg` (a profile badge, so I won't use it for the story).
- **Voice pipeline:** lines are spoken by the Leda voice, made at build time and named by a hash of their text (`tools/voice/pack.py`). A line's own `audio` field takes precedence, which is the path for the founder's recordings (`docs/dev.md`, "To re-voice a line"). `tests/unit/lineAudio.test.ts` keeps every named clip present.

## 2. Natural Phonetic Skill Tree & Adaptive Mastery Engine

**Signed off (Q1 — 2026-12-16): SATPIN-first, building upward through a mastery-gated phonetic skill tree.** With six sounds (`s a t p i n`), a child can immediately read 14+ real words (`sat`, `pin`, `tap`, `nap`, `tin`, `ant`, `sit`, `pan`, `tip`, `pat`, `nip`, `pit`, `sip`, `spin`) in their first week. Letter names are never the taught unit; the pure phoneme comes first and the letter name is only a label.

Foundational single-letter sounds must be mastered solidly before harder multi-letter patterns and positional/soft-hard rules unlock and interleave.

| Unit | Tier | New sounds / rules | Prerequisites | First words it opens | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | Foundation 1 (SATPIN) | `s a t p i n` | None | sat, pin, tap, pan, nap, tin, ant, sit, tip, pit, sip, nip, spin | **Built & wired in this epic.** Continuous `s, a, i, n` make early blending click; `t, p` are crisp unvoiced stops. |
| **2** | Foundation 2 | `m d g o` (hard `/g/`) | Unit 1 mastered | mat, dog, dig, mop, map, pod, nod, gap | Data-defined in skill tree; unlocks automatically on mastery |
| **3** | Foundation 3 | `c k ck e` (hard `/k/`) | Unit 2 mastered | cat, kit, pet, neck, kick, pen | `c`, `k`, and `ck` map to one sound |
| **4** | Foundation 4 | `u r h b` | Unit 3 mastered | sun, rug, hat, bed, bus, hen, rub | |
| **5** | Foundation 5 | `f l ff ll ss` | Unit 4 mastered | fan, log, puff, bell, kiss, hill | Doubled-consonant endings |
| **6** | Foundation 6 (A–Z complete) | `j v w x y z qu` | Unit 5 mastered | jam, van, web, fox, yes, zip, quiz | Completes all 26 basic single-letter sounds |
| **7** | Digraphs | `sh ch th ng wh` | Units 1–6 mastered | ship, chin, moth, ring, whip, hush | *Hush-Song* (§4) previews `/sh/` and `/ch/` as sound play earlier |
| **8** | Blends & Clusters | `st sp sn tr bl gr fl cr` | Unit 7 mastered | stop, spin, snap, frog, clap, grin | Adjacent consonant blending without vowel insertion |
| **9** | Positional, Soft/Hard & Long Vowels | Soft `g` (`ge/gi/gy` → `/j/`), soft `c` (`ce/ci/cy` → `/s/`), CVCe magic-e (`a_e, i_e, o_e, u_e`), vowel teams (`ai, ee, oa, oo`) | Unit 8 mastered | gem, cage, page, cent, ice, cake, kite, rain, tree, boat, moon | Builds directly on solid hard `g`/`c` & short-vowel mastery so rules contrast cleanly |

Each unit is a pure data node in `phonemeLadder.ts` (sounds, prerequisite unit IDs, words, curated distractors, and mouth cues), so Stage 2 ships the full skill-tree schema and unlock engine immediately while Unit 1 content + art lands first and Units 2–9 drop in cleanly as content packs.

Within every unit, the four steps stay consistent:

1. **Hear it.** Pure sound + mouth cue + a picture that starts with it (`/s/`: snake hiss).
2. **Find it.** Hear the sound, tap its letter/grapheme among 2–3 choices.
3. **Blend it.** Slide a finger under 2–3 tiles; each sound plays and stretches while the finger is on it; the word pops out at the end.
4. **Read it.** See a decodable word, slide to read it, and the picture paints itself in (the payoff).

Within a unit, sounds introduce 1–2 at a time (`s a → t → p → i → n`). As soon as 3 sounds exist there is a real word (`sat`, `at`), so blending begins right away.

### Adaptive Mastery Heuristic (Healthy ZPD / Variable-Ratio Loop)

Rather than a rigid linear drill, `phonemeLadder.ts` tracks per-node mastery in `localStorage` (`attempts`, `firstTryHits`, `streak`, `consecutiveMisses`, `sessionsSeen`, `state: 'locked' | 'frontier' | 'practicing' | 'mastered'`) and drives every Sound Bench sitting (5–6 prompts) using a healthy Zone of Proximal Development (ZPD) loop:

- **Mastery threshold:** A phoneme/pattern becomes `mastered` after **3 correct first-try responses across at least 2 sessions** (with no miss on the most recent attempt). A unit unlocks its child tier in the skill tree once ≥ 80% of its sounds are `mastered` and every sound in the unit is at least `practicing`.
- **Expected-win + stretch ratio (healthy engagement loop):** Every 5–6 prompt round blends:
  - **3–4 expected-win / consolidation prompts** (already `mastered` or high-confidence `practicing` sounds) so the child stays in joyful flow and experiences frequent earned wins.
  - **1–2 frontier stretch prompts** (a newly introduced sound, a sound with recent hesitation, or a newly unlocked next-tier sound once prerequisites are mastered) so the child is gently pulled upward without hitting a wall.
- **Automatic step-down on repeated misses (never lose the child):**
  - **1st miss on a prompt:** Gentle replay of the pure sound + soft visual cue (target glows on Easy, soft wobble on Hard). Never a buzz, never a red X, never a lost star.
  - **2 consecutive misses:** Immediately step down on the **next prompt** to an easier, already-`mastered` confidence-builder to bring the child right back in with a win. Then re-surface the missed sound 1–2 prompts later with stronger scaffolding (larger mouth cue + stretched audio cue + 2-choice board).
- **Spaced review:** Mastered sounds from earlier units return periodically (~1 in 4 rounds) so foundations stay warm as the tree grows into digraphs, blends, and soft/hard rules (`g` vs `ge`, `c` vs `ce`).

## 3. Reading Cabin: Core Call-Out + 3 light companions

**Recommendation (founder Q2): the cabin interior opens straight onto the Core Call-Out bench, with the 3 companions around the same room, plus a small outdoor medallion in the Letter Garden that walks the child to the cabin.** The medallion is one prop and one tap, not a second copy of the game, so it costs almost nothing and gives the "front-and-center" call-out on the map.

### Where the cabin goes (founder Q3)

Recommendation: a **new first zone of the Letter Garden**, `reading-cabin` (a `PaintedPlace`, `worldId: 'letters'`, `zoneId: 'main'`). Sprout Patch becomes the second zone, and the existing zone chain moves one step along. That makes reading the first thing a child walks into from the Letter Garden door. The cabin's `wayOn` is the door to Sprout Patch. A second back door, `wayStory`, opens onto the Whispering Pine Woods (§4).

The other option is to leave Sprout Patch first and put the cabin as a 5th zone after Word Tree. That is less work but buries the hero activity four rooms deep, so I don't recommend it.

### Room layout (1180×820 design px, same frame as the other places)

```
 ┌──────────────────────────────────────────────────────────────┐
 │  [door back]        window: snowy pines   [back door → Pine   │
 │                                              Woods (story)]   │
 │   (C1) Sound Bee     ┌──────────────────┐     (C3) Story      │
 │   hive on shelf      │  CORE CALL-OUT   │     Book on lectern │
 │                      │  "Sound Bench"   │                     │
 │                      │  big felt board  │                     │
 │   (C2) Slide Sled    │  + bench, glow   │     [door on →      │
 │   toy sled on rug    └──────────────────┘      Sprout Patch]  │
 │          ~~~~~~~~~~~~~~~~ floor / guide walks ~~~~~~~~~~~~~~   │
 └──────────────────────────────────────────────────────────────┘
```

- **Core Call-Out, "Sound Bench"** (`kind: 'sound-bench'`): the big felt board in the middle, about 2× the size of the other spots and the only one with a steady warm glow. It runs the four ladder steps above in one sitting (about 2–3 minutes, 4–6 rounds), always on the child's current unit position. Finishing earns the star and a `sound-bench` sticker. This is the game the child is walked to on a first visit.
- **C1, "Sound Bee"** (`kind: 'sound-bee'`, step 2 only): a bee says a sound, the child taps the flower with its letter. It reuses `LetterSounds` rules with a new `letters` list per unit (a new level entry, no new rules). 3 choices on Easy, 4 with a look-alike on Hard.
- **C2, "Slide Sled"** (`kind: 'slide-sled'`, step 3 only): letters on a snowy track; drag the sled along, each sound stretches while it is under the sled, and the word pops out at the end. New rules: `SlideBlend` in `src/core/activities/letters/` (no Phaser, unit-tested). It replaces "robot says c ... a ... t" with a continuous blend, which is easier for 3–5-year-olds.
- **C3, "Story Book"** (`kind: 'read-reveal'`, step 4 only): a page with one decodable word; slide to read it, the picture paints itself in. 3 pages per visit, and the last page is a tiny 3–4-word sentence on Hard (`an ant sat`).

Every target is at least 96 px (band A), spots sit where the guide can stand in front of them (`standAt`), and the star and plaque rules are the same as other places (`pinAt`, `plaqueAt`). The existing SP-03/04/16 games stay where they are, for older children and review.

### Mouth cues

Each sound gets a small mouth card beside the letter: an illustrated plush mouth (the guide's own face), not a photo, so it is original art and has no real child or adult face. Six cards for Unit 1 (s: teeth together, smile; a: wide open; t: tongue tip up; p: lips pop; i: small smile; n: tongue up, hum) and three for the story (b, sh, ch). The card animates in 3 frames while the sound plays.

## 4. *The Sleepy Owlet's Hush-Song* (Reading Cabin → Whispering Pine Woods)

**Where:** the cabin's back door opens onto a new painted place, `whispering-pines` (`worldId: 'letters'`, its own zone after `reading-cabin`, back door only). It is in the Letter Garden, not in Whisper Woods, so the story stays one tap from the Call-Out. A sign post in Whisper Woods can point to it later.

**Beat sheet (about 90 seconds, no reading):**

1. **Wake.** Dusk in the pines. The owlet (the existing `critter-owlet` art, now a speaking character) is in a nest, yawning and unable to sleep: "My hush-song lost its notes!" Three dim notes hang in the air.
2. **Landmark 1: the bubbling brook, /b/.** The child taps the brook; it says *b-b-b*; the child taps it again (or says it, but the mic is optional and off by default). A glowing note floats free.
3. **Landmark 2: the swaying pines, /sh/.** The pines lean and *sh-sh-sh*. Note 2.
4. **Landmark 3: the wooden chime, /ch/.** The chime clinks *ch-ch-ch*. Note 3.
5. **Stitch.** The three notes fly to the owlet and line up. Each plays its sound as a note of the lullaby.
6. **Payoff.** The lullaby plays (about 12 s), the owlet does a wing-hug to the guide, and musical hearts rise. Star + `owlet-nest` sticker. Then the owlet sleeps, and the place is quiet and dim on later visits (a re-tap replays the song).

Landmarks can be tapped in any order; each one glows until it is found. Tapping the wrong thing (a rock, a mushroom) gives a small, friendly sound and nothing else. There is no fail.

**Fit with Unit 1 (founder Q4).** /b/, /sh/, /ch/ are not SATPIN sounds; sh and ch are Unit 7 digraphs. The story works fine as **sound play** (hearing and copying sounds, phonological awareness), and that is the recommendation: keep the founder's three sounds, show no letters in the story itself, and show the letter only on the note at the end as a preview. The alternative is to retarget the landmarks to Unit 1 sounds (a hissing *s-s-s* stream, a *t-t-t* woodpecker, a *p-p-p* popping pinecone), but that changes the brief.

## 5. Phoneme and story audio asset list

The voice rule: **pure phonemes, no added vowel.** Stops are cut short and breathy (/t/ is a puff of air, not "tuh"). Continuous sounds are held: one clip about 0.4 s and one stretched about 1.2 s for the blend slide.

### 5.1 Unit 1 phoneme clips (12 new clips, replacing or adding to `letters.phoneme.*`)

| Line id | Sound | Clip | Note |
| :--- | :--- | :--- | :--- |
| `letters.phoneme.s` | /s/ | short 0.4 s | current `Sss.` clip can stay |
| `letters.phoneme.s.long` | /s/ | stretched 1.2 s | new, for the slide |
| `letters.phoneme.a` | /a/ (as in *apple*) | short | current `Aah.` reads as /ɑ/; re-record as /æ/ |
| `letters.phoneme.a.long` | /a/ | stretched | new |
| `letters.phoneme.t` | /t/ | short, no vowel | **re-record** (now `Tuh.`) |
| `letters.phoneme.t.bounce` | /t/ ×3 | "t-t-t" | new, the stop's "stretch" for the slide |
| `letters.phoneme.p` | /p/ | short, no vowel | **re-record** (now `Puh.`) |
| `letters.phoneme.p.bounce` | /p/ ×3 | "p-p-p" | new |
| `letters.phoneme.i` | /i/ (as in *igloo*) | short | current `Ih.` probably fine; check |
| `letters.phoneme.i.long` | /i/ | stretched | new |
| `letters.phoneme.n` | /n/ | short | current `Nnn.` can stay |
| `letters.phoneme.n.long` | /n/ | stretched | new |

The other stop lines (`b c d g j k w y h`) get the same no-vowel re-record when their units are built. Until then they stay as they are.

### 5.2 Unit 1 word clips (Leda is fine for whole words)

`sat pin tap pan nap tin ant sit tip pat pit sip nip at in it an` (whole word each), plus the 3 Hard sentences, which use Unit 1 letters only: `a pin in a tin`, `tap a pan`, `an ant sat`. These are ordinary lines, so the Leda build makes them; no recording is needed.

**New word pictures** (original art, `docs/art/`): `tap` (faucet), `nap` (sleeping bunny), `tin` (can), `ant`, `sit` (bunny on stool), `tip` (pencil tip), `pit` (peach pit), `sip` (cup + straw), `pat` (paw on head). `nip` stays a read-only word (it is hard to picture). `pan` and `pin` exist.

### 5.3 Call-Out and companion lines (Leda)

About 40 lines: the bench's intro, one prompt per step ("Listen...", "Find the sound...", "Slide and say it...", "Read it!"), praise variety (6), gentle retry (4, never "wrong"), and one opening line per companion. Ids go under `letters.bench.*`, `letters.bee2.*`, `letters.sled.*`, `letters.book.*`.

### 5.4 Hush-Song audio

| Asset | Kind | Note |
| :--- | :--- | :--- |
| `letters.phoneme.b.bounce` | voice | "b-b-b", pure, no vowel |
| `letters.phoneme.sh` / `.long` | voice | new digraph line |
| `letters.phoneme.ch` / `.bounce` | voice | new digraph line |
| owlet lines ×8 | voice (Leda, or a second higher voice: founder Q5) | yawn, "lost its notes", thanks ×3, goodnight |
| brook / pines / chime loops | SFX | soft ambient beds under each sound, `content/music.json` style |
| note stems ×3 | music | 3 notes, one per landmark, in the lullaby's key |
| hush-song lullaby | music | about 12 s, original, the 3 stems + pad |
| wing-hug + hearts | SFX | soft whoosh + chimes |

### 5.5 Art

`reading-cabin.jpg` and `whispering-pines.jpg` (painted places, the same pipeline as `public/assets/lantern/places/`), 6 + 3 mouth cards, the bench board, sled, bee hive, story book props, the owlet with 4 poses (yawn, listen, hug, sleep), 3 glowing notes, and the medallion prop for the Letter Garden.

## 6. Build split for Stage 2

- **PANT-2636 (Core + companions + adaptive skill tree):** `phonemeLadder.ts` (full Units 1–9 skill-tree schema, prerequisite unlock gates, and adaptive ZPD mastery/stretch-ratio/step-down engine, pure, unit-tested), `SoundBench` rules + view, `sound-bee` level entry, `SlideBlend` rules + view, `ReadReveal` rules + view, the `reading-cabin` place and zone order (Reading Cabin 1st, Sprout Patch 2nd), the Letter Garden medallion prop, Unit 1 word lines and pictures. Ship immediately with tuned Leda TTS clips while supporting drop-in founder recordings via each line's `audio` override (`public/audio/voice/founder/<line-id>.ogg|wav`); the bench uses `.long`/`.bounce` lines when present and falls back cleanly otherwise.
- **PANT-2637 (Hush-Song):** the `whispering-pines` place, `HushSong` rules (landmarks found, any order, done) + view, owlet lines (distinct second higher voice by default, overridable by founder voice pack), music and SFX, sticker.
- **PANT-2638 (Verify):** listen to every phoneme clip for an added vowel; verify adaptive mastery unlock & 2-miss step-down behavior in unit + E2E tests; a zero-reading walk by SimMan over the cabin and pines; check target sizes ≥ 96 px; check that nothing fails or buzzes.

## 7. Founder decisions (signed off 2026-12-16)

1. **Unit 1 sequence & progression (Q1) — SATPIN + upward skill tree.** Start with SATPIN (`s, a, t, p, i, n`) and grow upward through the natural phonetic skill tree (all 26 single-letter foundations → digraphs → blends → positional & soft/hard rules like `ge`, soft `g`/`c`, magic-e, vowel teams), driven by the adaptive ZPD mastery & step-down heuristic (§2).
2. **Call-Out placement (Q2) — Approved.** Reading Cabin interior with the Sound Bench and 3 companions in the room, plus the small Letter Garden medallion that walks the child to the cabin.
3. **Where the Reading Cabin sits (Q3) — Approved.** New first zone of the Letter Garden (`reading-cabin`), with Sprout Patch moving to second; review live after build.
4. **Story sounds (Q4) — Approved.** Keep `/b/`, `/sh/`, `/ch/` in *Sleepy Owlet's Hush-Song* as sound play with letter preview at the end.
5. **Voice & recordings (Q5) — Dual Voice + Founder Recording Kit.** Ship Stage 2 right away with tuned Leda TTS + a distinct second higher voice for the sleepy owlet so nothing waits, AND wire drop-in founder voiceover support (`audio` override slot). Mathew will record the pure-phoneme + story clips using **Flayr Voice Clone Studio** (and/or the companion browser recorder `tools/phonics/voiceover-recorder.html`) following `docs/plan/phonics-voiceover-script.md`; dropping those takes in replaces the TTS stops cleanly without code changes.
