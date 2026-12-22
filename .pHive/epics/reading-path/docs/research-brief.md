# Research brief: reading path (triage t-030)

Written 2026-12-19 by the implementation agent, on `feat/reading-path` (from `origin/dev` at `40b803ce`).

## The ask

Founder, triage t-030 (2026-12-13): "we need HEAVY leaning into the phonics and helping to teach reading and
learning sounds so that can move through from just the sounds to light reading to full reading and have stars
in there."

Related items that must plug in later, not be built now:

- **t-031:** "prep and piggy back the mic and interaction as well if needed for voice and TTS ... tablets and comps
  often have it built in now". Standing proposal: on-device speech only, behind the grown-ups' gate, the game fully
  usable without it, no audio leaves the device.
- **t-032:** more to tap and do.

## What already exists (checked on dev, 2026-12-19)

The reading base is much bigger than the triage note implies. The work is to join it up, not to start it.

| Piece | Where | What it does today |
| :--- | :--- | :--- |
| Phonics skill tree | `src/core/activities/letters/phonemeLadder.ts` (625 lines) | 9 units, SATPIN first (`s a t p i n` → `m d g o` → `c k ck e` → `u r h b` → `f l ff ll ss` → `j v w x y z qu` → digraphs → blends → soft c/g, magic e, vowel teams). Per-child, per-sound stats (`attempts`, `firstTryHits`, `streak`, `consecutiveMisses`, `sessionsSeen`, `lastHit`). Mastery = 3 first-try hits over 2 or more sittings with the last answer right. A unit opens when 80% of the one before is mastered. Plans 5–6 prompt sittings (wins + 1–2 stretch + review every 4th sitting), with a step-down after 2 misses in a row. Saved under `localStorage` key `kla.phonics` (`LadderStore`, per child, `forget()` on reset). |
| Reading Cabin | `src/core/worlds.ts` (letters world, first zone), `src/core/lantern/places.ts` (`reading-cabin`) | The Letter Garden's first room. 4 spots: **Sound Bench** (`sound-bench`, the core call-out: hear a sound with a mouth card, tap its tile; ends on one blend word), **Sound Bee** (`sound-bee`), **Slide Sled** (`slide-sled`, blend by dragging), **Story Book** (`read-reveal`, slide under a word and its picture paints in; a sentence page on Hard). |
| Other reading games | `src/core/activities/letters/*.ts`, `src/scenes/activities/letters/*View.ts` | About 25 more Letter Garden games in 4 more rooms: letter sounds, first sound, blend it, picture word, missing letter, word family, sight pop/memory (Dolch), sentence builder, spelling bee, compound words, rhyme, syllable clap, Hush-Song. |
| Word content | `content/words/*.json` | `satpin.json` (unit 1 picture words), `cvc.json`, `four.json`, `families.json`, `sight.json` (Dolch pre-primer + primer), `sentences.json` (sentence builder), `beats.json`, `big.json`, `compound.json`, `holiday.json`. Decodable sentences per unit live in `UNITS[].sentences` (15 of them, one picture each in `read-reveal.ts`). |
| Voice lines | `content/lines/*.json`, `src/core/lines.ts`, `src/core/voicePack.ts` | Every spoken line has text (shown as a caption) and a Leda clip made at build time; a line's own `audio` field wins (founder recordings). `?voiceStudio=1` records takes per line. |
| **Phoneme clips** | `content/lines/letters.json` `letters.phoneme.*` | **Stops still carry an added vowel**: `Tuh.`, `Puh.`, `Buh.`, `Kuh.`, `Duh.`, `Guh.`, `Juh.`, `Wuh.`, `Yuh.`, `Hah.`, `Kwuh.`, `Chuh.`. Continuous sounds (`Sss.`, `Mmm.`, `Nnn.`, `Fff.`) are fine. The recording kit is ready (`docs/plan/phonics-voiceover-script.md`, the Voice Studio) but nothing has been recorded yet. |
| Stars and stickers | `src/core/progress.ts` | One star per game spot, earned by finishing it; a themed sticker per game (`content/stickers.json`, test-enforced 1:1). No stars inside a game or per skill step. |
| Adaptive engine / today's path | `src/core/learningGraph.ts`, `learningEngine.ts`, `learningSession.ts`, `src/ui/learningTrailOverlay.ts`, `src/scenes/lantern/pathLantern.ts` | Reading rungs R0–R5 over all reading games; "Reading Only" preset already describes "Phonemes → Blending → Words → Sentences". The engine adds points to `sound-bench` when the ladder has a shaky sound and to sled/book when 2+ words are readable. Today's path is the lantern pill on the home map. |
| Grown-ups' view | `src/parent/parentArea.ts` Learning tab | Mastery pills, skill bars (BKT), "why this game next". It reads the ladder (`learn.readLadder`) but **never shows it in plain words**: nothing says which sounds the child knows or where they are on the reading path. |
| Mic / speech | none | No microphone code anywhere (privacy test forbids network; nothing records). |

## Gaps against the founder's ask

1. **No visible path.** Steps exist inside the ladder, but neither the child nor the grown-up can see "sounds → light
   reading → full reading". The cabin's 4 games and the garden's 25 sit side by side, not in a line.
2. **No stars along the path.** Stars come from finishing a game, not from learning a sound or reading a word.
3. **Light and full reading are thin.** There are words and one-line sentences, but no **tricky words** taught inside
   the phonics order (the, to, I, no, go, he, she...) and **no tiny stories** (several pages that carry a meaning).
4. **Pure sounds.** The stop clips add "uh", which teaches blending wrong ("tuh-a-puh"). The rule is in the plan
   and the recording kit already exists. Only the recording is missing.
5. **Grown-ups can't see the reading level.**
6. **Today's path doesn't aim at the reading step** the child is on; it picks among all reading games by rung.

## Constraints

- Kid rules (CONTRIBUTING.md, tests/unit/privacy.test.ts): no network, no accounts/ads/IAP/chat/analytics, nothing
  leaves the device, no reading needed to play (everything spoken), targets ≥ 64 px (cabin uses ≥ 96), no failure
  screens, sound only after a tap, mute always visible, original art, generative models only at build time with
  human review.
- **Install budget:** `scripts/budget.mjs`, first visit ≤ 550 files and ≤ 55 MiB; dev is at about 495 files and
  53.4 MB. So slice 1 adds no images; it draws in code.
- A new game kind costs a sticker WebP, sign art, simman walk entries and 1:1 sticker tests. A new **screen inside
  an existing game** costs none of that.
- `tests/e2e/nothing-closed.spec.ts` opens every spot and needs it to open a real activity. `playToEnd` taps
  `data-target`, so any new first screen must set a target.

## Phonics correctness (sources, in docs/sources.md)

- The unit order matches the DfES *Letters and Sounds* (2007) Phase 2 sets 1–5 (s a t p / i n m d / g o c k /
  ck e u r / h b f ff l ll ss) and Phase 3 (j v w x / y z zz qu / ch sh th ng ...). The Phase 2 tricky words are
  the, to, I, no, go, into.
- Pure sounds, decodable text only for taught sounds, blending from the first week: DfE *The reading framework*
  (2021, updated 2023), the Rose Review (2006), and the US National Reading Panel (2000).
- `wh` sits in unit 7 (US programmes treat it as an early digraph, while Letters and Sounds puts it in Phase 5).
  Kept, and noted.
- Unit 8 "sounds" (`st sp sn ...`) are adjacent consonants, not new sounds. The ladder already splits them into two
  sounds for the slide. The path treats unit 8 as blending, not as sounds to find.

## Inconsistency risk signals

- **Two gates:** the ladder opens a unit at 80% mastered, and a path that opens steps by stars could disagree with
  it.
- **Stars that go down:** `isMastered` needs `lastHit`, so one miss un-masters a sound. Path stars must be kept at
  their best.
- **"Sitting"** means one opening of the Sound Bench (`rec.sittings++` in the constructor). A path board that opens
  before a sitting starts must not count a visit that never asked anything.
- **"Stage" vs "unit" vs "step":** the epic needs fixed words (defined in the design discussion §2).
- Existing simman walks and e2e tests open the Sound Bench and expect its first screen to be the find round.
