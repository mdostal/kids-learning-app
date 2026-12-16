# Phonics Core Call-Out: plan (PANT-2635, Epic PANT-2634)

The Stage 1 plan for Epic 2: the phoneme ladder for Unit 1, how the Reading Cabin room is laid out (the Core Call-Out plus 3 light companions), the *Sleepy Owlet's Hush-Song* story, and the phoneme audio list. Stage 2 builds from this: PANT-2636 (Core Call-Out + companions) and PANT-2637 (Hush-Song), then PANT-2638 runs the verify pass.

The README's rules still hold: free, no reading needed to play, no fail screens, no network, original art only. Anything below marked **(founder)** waits on the questions at the end. The recommended answer is used as the default so Stage 2 is not stuck.

## 1. What is on `dev` today (checked 2026-12-15, `9bf9546`)

- **Phoneme lines.** All 26 `letters.phoneme.<letter>` lines in `content/lines/letters.json` have a Leda clip (`audio/voice/leda/*.ogg`). So `soundsRecorded()` is true, and letter sounds, first sound and blend it already open all their levels (`src/core/activities/letters/phonics.ts`).
- **The clips are not pure phonemes.** The text the clips were made from adds a vowel to every stop: `Buh.`, `Tuh.`, `Puh.`, `Kuh.`, `Duh.`, `Guh.`, `Juh.`, `Wuh.`, `Yuh.`, `Hah.`. Children who hear "tuh-a-puh" blend it to "tuhapuh", not "tap". The continuous sounds (`Sss.`, `Mmm.`, `Nnn.`, `Fff.`, `Lll.`, `Rrr.`, `Vvv.`, `Zzz.`) are fine. There are no digraph lines (`sh`, `ch`, `th`, `ng`).
- **Existing phonics games** (Letter Garden, PANT-1662): `letter-sounds` (SP-03, the bee in Sprout Patch), `first-sound` (SP-04, the lily pad in Picture Pond) and `blend-it` (SP-16, the robot in Picture Pond). All three are `ChoiceGame`s in `src/core/activities/letters/` with levels in `content/letters/levels.json`. They are spread over three rooms and use the whole alphabet. There is no single place where the steps run in order.
- **Words.** `content/words/cvc.json` has 25 pictured CVC words. Only **`pan` and `pin`** use only SATPIN letters. Unit 1 needs about 10 new word pictures (§5).
- **There is no Reading Cabin.** The Letter Garden's painted rooms are `sprout-patch-shed` → `block-bridge-playroom` → `picture-pond-clearing` → `word-tree-library` (`src/core/lantern/places.ts`). The only cabin is Doodle Path's `big-letters-cabin` (writing).
- **Whisper Woods** (`id: 'woods'`) is a world with finds and walks (`leaf-sort`, `letter-leaves`, `first-sound-hunt`, `firefly-glen`, ...). It has no pine-woods zone.
- **Art I can reuse:** `docs/art/critter-owlet.svg` (the shy critter owlet), `pinecone.svg`, and `badge-owl.svg` (a profile badge, so I won't use it for the story).
- **Voice pipeline:** lines are spoken by the Leda voice, made at build time and named by a hash of their text (`tools/voice/pack.py`). A line's own `audio` field takes precedence, which is the path for the founder's recordings (`docs/dev.md`, "To re-voice a line"). `tests/unit/lineAudio.test.ts` keeps every named clip present.

## 2. Phoneme ladder (scope and sequence)

**Recommendation: SATPIN first (founder Q1).** With six sounds a child can already read real words (`sat`, `pin`, `tap`, `nap`, `tin`, `ant`, `sit`, `pan`, `tip`, `pat`, `nip`, `pit`, `sip`, `spin`). With A–Z order, `a b c d` gives almost no words until late in the alphabet. The order is the familiar synthetic-phonics one (UK *Letters and Sounds* phase 2/3, also used by Jolly Phonics-style programs). Letter names are never the taught unit; the sound comes first and the name is only a label.

| Unit | New sounds | First words it opens | Notes |
| :--- | :--- | :--- | :--- |
| **1** | s a t p i n | sat, pin, tap, pan, nap, tin, ant, sit, tip, pit, sip, nip | **This epic.** Continuous sounds s, a, i, n make blending easy; t, p are the only stops. |
| 2 | m d g o | mat, dog, dig, mop, map, pod, nod | |
| 3 | c k ck e | cat, kit, pet, neck, kick | c and k are one sound, two letters |
| 4 | u r h b | sun, rug, hat, bed, bus, hen | |
| 5 | f l ff ll ss | fan, log, puff, bell, kiss | doubled ends |
| 6 | j v w x y z qu | jam, van, web, fox, yes, zip, quiz | |
| 7 | sh ch th ng | ship, chin, moth, ring | digraphs, which the Hush-Song story previews (§4) |

Each unit is one data entry (sounds, words, distractor sounds), so later units are content only. Within a unit the steps are always the same four:

1. **Hear it.** Pure sound + mouth cue + a picture that starts with it (/s/: snake hiss).
2. **Find it.** Hear the sound, tap its letter among 2–3.
3. **Blend it.** Slide a finger under 2–3 letters; each sound plays and stretches while the finger is on it; the word pops out at the end.
4. **Read it.** See a decodable word, slide to read it, the picture appears (the payoff).

A unit's sounds are added one or two at a time: s a → t → p → i → n. As soon as there are 3 sounds there is a word (`sat`, `at`), so blending starts early.

**Adaptive, no fail states.** A wrong tap gets a gentle replay of the sound and the right letter glows (Easy) or wobbles softly (Hard). Never a buzz, never a lost star. The progress model stays per-child in `localStorage` (existing `progress.ts`). A sound is *known* after 3 correct first tries across two sessions; the Call-Out moves on, and known sounds come back as review 1 in 4 rounds.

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

- **PANT-2636 (Core + companions):** `phonemeLadder.ts` (unit data and "known" tracking, pure, unit tests), `SoundBench` rules + view, `sound-bee` level entry, `SlideBlend` rules + view, `ReadReveal` rules + view, the `reading-cabin` place and zone order, the medallion prop, Unit 1 word lines and pictures. Ship it behind the existing voice gate: the bench uses the `.long`/`.bounce` lines once they exist and falls back to the short clip otherwise.
- **PANT-2637 (Hush-Song):** the `whispering-pines` place, `HushSong` rules (landmarks found, any order, done) + view, owlet lines, music and SFX, sticker.
- **PANT-2638 (Verify):** listen to every phoneme clip for an added vowel; a zero-reading walk by SimMan over the cabin and pines; check target sizes ≥ 96 px; check that nothing fails or buzzes.

## 7. Founder questions (answer before Stage 2)

1. **Unit 1 sequence.** SATPIN (recommended) or A–Z with a phoneme focus?
2. **Call-Out placement.** Cabin interior with the bench and 3 companions in the room, plus a small Letter Garden medallion that walks to it (recommended)? Or no medallion?
3. **Where the Reading Cabin sits.** A new first room of the Letter Garden, with Sprout Patch moving to second (recommended)? Or a 5th room after Word Tree?
4. **Story sounds.** Keep /b/, /sh/, /ch/ as sound play with a letter preview only (recommended), or retarget the landmarks to Unit 1 sounds (s, t, p)?
5. **Who records the pure phonemes?** You offered to voice over (decision 2026-12-05). Unit 1 needs 12 short clips (§5.1) plus 5 for the story (§5.4); the stops (t, p, b) are the ones TTS gets wrong. Will you record them, or should we try Leda with tuned text and accept the risk? Should the owlet use Leda or a second voice?
