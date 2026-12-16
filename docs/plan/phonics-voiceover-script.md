# Ramble Hollow Phonics — Founder Voiceover Script & Recording Guide

This cue sheet covers the **17 high-priority pure-phoneme clips** for Epic 2 (Unit 1 SATPIN + *Sleepy Owlet's Hush-Song*) plus optional **Sleepy Owlet character lines** and **Units 2–6 pure stops** if you want to knock them out in the same session.

## Golden Rule: Pure Phonemes (No "uh" Schwa Tail!)
- **Stops (`/t/`, `/p/`, `/b/`, `/ch/`):** Keep them crisp, light, and cut off cleanly — a quick puff of air, **not** "tuh", "puh", or "buh".
- **Continuous sounds (`/s/`, `/a/`, `/i/`, `/n/`, `/sh/`):** Hold smoothly without wobbling pitch.
  - **Short** clip: ~0.4 s
  - **Long** clip (for finger-slide blending): ~1.2 s steady hold
- **Tone:** Warm, gentle, cozy bedtime-storyteller voice — slow enough for a 3–5-year-old, never cartoonish or loud.

## How to Record & Drop In
Pick whichever workflow feels fastest:
1. **Browser Recorder (zero setup):** Open `tools/phonics/voiceover-recorder.html` in Chrome/Safari/Firefox, step through each cue card, record, play back, and export the `.wav` files (already named with the exact IDs below).
2. **Flayr Voice Clone Studio:** Paste any section below into Flayr Voice Studio, record your live takes (or roll 3–5 clone takes on the story lines), pick the cleanest take per line, normalize to ~−16 LUFS, and export as `.wav` or `.ogg` using the filenames in column 1.
3. **Where files land:** Drop recorded files into `public/audio/voice/founder/` (matching `<line-id>.wav` or `<line-id>.ogg`), and we convert/wire them straight into `content/lines/letters.json` (`audio` field takes precedence over Leda TTS).

---

## Part 1 — Unit 1 SATPIN Pure Phonemes (12 clips — highest priority)

| Filename (`<id>.wav`) | Sound | Target Length | How to Say It |
| :--- | :--- | :--- | :--- |
| `letters.phoneme.s` | `/s/` | ~0.4 s | Clean snake hiss: **"sss"** (teeth lightly together, no "suh") |
| `letters.phoneme.s.long` | `/s/` (slide) | ~1.2 s | Smooth steady hiss: **"sssssssss"** |
| `letters.phoneme.a` | `/æ/` (*apple*) | ~0.4 s | Short flat **a** as in *apple / ant* (NOT "ah" or "ay") |
| `letters.phoneme.a.long` | `/æ/` (slide) | ~1.2 s | Steady short-a stretch: **"aaaaaaa"** (as in *aaaaant*) |
| `letters.phoneme.t` | `/t/` | ~0.2 s | Crisp unvoiced tongue-tip tap: **"t"** (tiny puff, NO "tuh") |
| `letters.phoneme.t.bounce` | `/t/` ×3 | ~0.9 s | Three light taps: **"t · t · t"** (no "tuh") |
| `letters.phoneme.p` | `/p/` | ~0.2 s | Crisp unvoiced lip pop: **"p"** (tiny puff, NO "puh") |
| `letters.phoneme.p.bounce` | `/p/` ×3 | ~0.9 s | Three light lip pops: **"p · p · p"** (no "puh") |
| `letters.phoneme.i` | `/ɪ/` (*igloo*) | ~0.4 s | Short **i** as in *igloo / pin* (relaxed small smile) |
| `letters.phoneme.i.long` | `/ɪ/` (slide) | ~1.2 s | Steady short-i stretch: **"iiiiiii"** (as in *iiiiigloo*) |
| `letters.phoneme.n` | `/n/` | ~0.4 s | Warm nose hum: **"nnn"** (tongue behind top teeth, no "nuh") |
| `letters.phoneme.n.long` | `/n/` (slide) | ~1.2 s | Steady warm hum: **"nnnnnnnnn"** |

---

## Part 2 — *Sleepy Owlet's Hush-Song* Phonemes (5 clips — high priority)

| Filename (`<id>.wav`) | Sound | Target Length | How to Say It |
| :--- | :--- | :--- | :--- |
| `letters.phoneme.b.bounce` | `/b/` ×3 | ~0.9 s | Three soft bubbling pops: **"b · b · b"** (clip the vowel!) |
| `letters.phoneme.sh` | `/ʃ/` | ~0.4 s | Soft lullaby hush: **"shh"** |
| `letters.phoneme.sh.long` | `/ʃ/` (slide) | ~1.2 s | Long gentle wind hush: **"shhhhhhhh"** |
| `letters.phoneme.ch` | `/tʃ/` | ~0.25 s | Crisp wooden chime click/train puff: **"ch"** (no "chuh") |
| `letters.phoneme.ch.bounce` | `/tʃ/` ×3 | ~0.9 s | Three crisp chimes: **"ch · ch · ch"** |

---

## Part 3 — *Sleepy Owlet* Character Lines (8 clips — optional; Leda/2nd voice covers if skipped)

Delivery note: Small, drowsy, gentle whisper-smile.

| Filename (`<id>.wav`) | Spoken Line |
| :--- | :--- |
| `letters.hush.yawn` | *(soft sleepy yawn)* "Ohhh... I'm so sleepy..." |
| `letters.hush.lost` | "My hush-song lost its notes! Will you help me find them?" |
| `letters.hush.found.brook` | "Ooh, listen! The brook's soft note!" |
| `letters.hush.found.pines` | "Mmm... the pines are whispering!" |
| `letters.hush.found.chime` | "Oh, lovely... the wooden chime!" |
| `letters.hush.stitch` | "You found all three! Listen..." |
| `letters.hush.hug` | "Thank you, little friend." |
| `letters.hush.goodnight` | *(tiny yawn)* "Goodnight... sweet dreams..." |

---

## Part 4 — Bonus Future-Unit Pure Stops (9 clips — optional, future-proofs Units 2–6)

Recording these now eliminates the TTS schwa across the rest of the alphabet before Units 2–6 even launch:

| Filename (`<id>.wav`) | Sound | How to Say It |
| :--- | :--- | :--- |
| `letters.phoneme.d` | `/d/` | Light clipped **"d"** (as in *dog*, no "duh") |
| `letters.phoneme.g` | `/g/` (hard) | Light clipped **"g"** (as in *goat*, no "guh") |
| `letters.phoneme.k` | `/k/` (`c/k/ck`) | Crisp unvoiced **"k"** puff (as in *cat*, no "kuh") |
| `letters.phoneme.h` | `/h/` | Soft warm breath **"h"** (as in *hat*, no "hah") |
| `letters.phoneme.b` | `/b/` | Light clipped **"b"** (as in *bed*, no "buh") |
| `letters.phoneme.j` | `/dʒ/` (also soft `g`) | Light clipped **"j"** (as in *jam / gem*, no "juh") |
| `letters.phoneme.w` | `/w/` | Quick rounded-lip glide **"w"** (as in *web*, minimal vowel) |
| `letters.phoneme.y` | `/j/` | Quick palatal glide **"y"** (as in *yes*, minimal vowel) |
| `letters.phoneme.th` | `/θ/` | Soft unvoiced tongue-between-teeth **"thhh"** (as in *moth*) |
